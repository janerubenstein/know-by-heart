// API route: POST /api/generate-report
// Fetches the user's profile, check-ins, and appointments for a date range,
// calls claude-sonnet-4-6 to generate a structured clinical summary,
// and saves the report to the database so providers can view it.

import Anthropic from "@anthropic-ai/sdk";
import { createClient } from "@/lib/supabase/server";
import type { MedicationEntry, Appointment, WearableRow, WearableDataPoint, ReportData, ReportVitalPoint, ComputedScore } from "@/lib/types";

// ─── PRO score helpers ────────────────────────────────────────────────────────

function proClinicLabel(score: number): string {
  if (score >= 85) return "Mild / no limitation";
  if (score >= 70) return "Mild-to-moderate limitation";
  if (score >= 50) return "Moderate limitation";
  return "Severe limitation";
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function rowToProScore(row: any): ComputedScore {
  return {
    composite_score:              row.composite_score,
    subscale_scores:              (row.subscale_scores as Record<string, number | null>) ?? {},
    baseline_subscale_scores_30d: (row.baseline_subscale_scores_30d as Record<string, number | null>) ?? {},
    items_answered:               row.items_answered ?? 0,
    items_total:                  row.items_total ?? 9,
    baseline_30d:                 row.baseline_30d,
    trend_direction:              row.trend_direction as ComputedScore["trend_direction"],
    window_start:                 row.window_start ?? "",
    window_end:                   row.window_end ?? "",
  };
}

export async function POST(req: Request) {
  try {
    return await handlePost(req);
  } catch (err) {
    // Log the real error server-side so it appears in the terminal/Vercel logs.
    console.error("[generate-report] Unhandled error:", err);
    return Response.json(
      { error: err instanceof Error ? err.message : "An unexpected error occurred generating the report." },
      { status: 500 }
    );
  }
}

async function handlePost(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { from, to } = await req.json();

  // Fetch user profile — include name, DOB, and sex for the PDF header
  const { data: profile } = await supabase
    .from("user_profiles")
    .select("condition, medications, has_pacemaker, display_name, first_name, last_name, date_of_birth, biological_sex")
    .eq("user_id", user.id)
    .single();

  // Fetch check-ins in range, oldest first
  const { data: entries, error } = await supabase
    .from("check_ins")
    .select("*")
    .eq("user_id", user.id)
    .gte("created_at", from)
    .lte("created_at", to)
    .order("created_at", { ascending: true });

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  if (!entries || entries.length === 0) {
    return Response.json(
      { error: "No check-ins found in this date range. Please log some entries first." },
      { status: 400 }
    );
  }

  const fromDate = new Date(from).toISOString().split("T")[0];
  const toDate   = new Date(to).toISOString().split("T")[0];

  // Fetch appointments, wearable data, PRO score, and most recent past appointment in parallel.
  // pro_scores is always the most recent row — it's a 14-day rolling window,
  // independent of the report's date range.
  // lastPastAppt: most recent appointment BEFORE the report window, for clinical context.
  const [{ data: appointments }, { data: wearableRows }, { data: proScoreRows }, { data: lastPastApptRows }] = await Promise.all([
    supabase
      .from("appointments")
      .select("*")
      .eq("user_id", user.id)
      .gte("appointment_date", fromDate)
      .lte("appointment_date", toDate)
      .order("appointment_date", { ascending: true }),
    supabase
      .from("wearable_data_resolved")
      .select("*")
      .eq("user_id", user.id)
      .gte("date", fromDate)
      .lte("date", toDate),
    supabase
      .from("pro_scores")
      .select("composite_score, subscale_scores, baseline_subscale_scores_30d, items_answered, items_total, baseline_30d, trend_direction, window_start, window_end")
      .eq("user_id", user.id)
      .order("computed_at", { ascending: false })
      .limit(1),
    // Most recent appointment BEFORE the report window — used for PDF clinical context line
    supabase
      .from("appointments")
      .select("appointment_date, specialty, doctor_name, lab_values, summary")
      .eq("user_id", user.id)
      .lt("appointment_date", fromDate)
      .order("appointment_date", { ascending: false })
      .limit(1),
  ]);

  // Format each check-in entry as structured text
  const formattedEntries = entries
    .map((e) => {
      const date = new Date(e.created_at).toLocaleDateString("en-US", {
        weekday: "short", month: "short", day: "numeric", year: "numeric",
      });

      const bp =
        e.blood_pressure_systolic && e.blood_pressure_diastolic
          ? `${e.blood_pressure_systolic}/${e.blood_pressure_diastolic} mmHg`
          : "not recorded";

      const medsTaken =
        Array.isArray(e.medications_taken) && e.medications_taken.length > 0
          ? e.medications_taken.join(", ")
          : null;

      return [
        `Date: ${date}`,
        `Energy: ${e.energy_level ?? "—"}/10`,
        `Sleep: ${e.sleep_hours != null ? `${e.sleep_hours} hours` : "—"}`,
        `Stress: ${e.stress_level ?? "—"}/10`,
        `Mood: ${e.mood ?? "—"}/10`,
        `Blood pressure: ${bp}`,
        `Weight: ${e.weight_lbs != null ? `${e.weight_lbs} lbs` : "not recorded"}`,
        `Sodium intake: ${e.sodium_intake ?? "not recorded"}`,
        `Symptoms: ${e.symptoms || "none reported"}`,
        `Medication adherence: ${e.medication_adherence ?? "not recorded"}`,
        ...(medsTaken ? [`Medications taken today: ${medsTaken}`] : []),
        `Medication notes: ${e.medications || "—"}`,
        `Diet: ${e.diet_notes || "—"}`,
        `Exercise: ${e.exercise || "—"}`,
        `Additional notes: ${e.additional_notes || "—"}`,
      ].join("\n");
    })
    .join("\n\n---\n\n");

  // ── Patient name + context line (injected into JSON after LLM parse) ─────────

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const prof = profile as any;
  // Prefer display_name (set during onboarding as first+last joined), then combine first+last,
  // then fall back to null so the PDF shows "Patient" only as a last resort.
  const patientName: string | null =
    prof?.display_name ||
    [prof?.first_name, prof?.last_name].filter(Boolean).join(" ") ||
    null;

  // Build a one-line clinical context: "67yo F · NSTEMI 9/2023 with LAD stent placement · CAD"
  function calcAge(dob: string): number {
    const today = new Date();
    const birth = new Date(dob);
    let age = today.getFullYear() - birth.getFullYear();
    const m = today.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
    return age;
  }

  const lastPastAppt = lastPastApptRows?.[0] ?? null;
  const contextParts: string[] = [];
  if (prof?.date_of_birth) {
    const sex = prof?.biological_sex ? ` ${prof.biological_sex}` : "";
    contextParts.push(`${calcAge(prof.date_of_birth)}yo${sex}`);
  }
  // TODO: Replace this hardcoded cardiac history with dynamic data from the appointments table
  // once a structured "diagnosis history" field is available on the patient profile.
  contextParts.push("NSTEMI 9/2023 with LAD stent placement");
  if (profile?.condition) contextParts.push(profile.condition);
  if (lastPastAppt) {
    const d = new Date(lastPastAppt.appointment_date + "T00:00:00");
    const dateStr = d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    const labs = (lastPastAppt.lab_values ?? {}) as Record<string, number | null>;
    const labParts: string[] = [];
    if (labs.cholesterol_ldl != null) labParts.push(`LDL ${labs.cholesterol_ldl}`);
    if (labs.bp_systolic != null && labs.bp_diastolic != null) {
      labParts.push(`BP ${labs.bp_systolic}/${labs.bp_diastolic}`);
    }
    const labStr = labParts.length > 0 ? ` (${labParts.join(", ")})` : "";
    contextParts.push(`Last visit: ${dateStr}${labStr}`);
  }
  const patientContext: string | null = contextParts.length > 0 ? contextParts.join(" · ") : null;

  // Format medications (structured MedicationEntry objects)
  const meds = (profile?.medications ?? []) as MedicationEntry[];
  const activeMeds = meds.filter((m) => m.active);
  const discontinuedMeds = meds.filter((m) => !m.active);

  const medsText =
    activeMeds.length > 0
      ? activeMeds
          .map((m) => `${m.name}${m.dose ? ` ${m.dose}` : ""}${m.frequency ? `, ${m.frequency.toLowerCase()}` : ""}`)
          .join("; ")
      : "none listed";

  const discontinuedText =
    discontinuedMeds.length > 0
      ? discontinuedMeds
          .map((m) => `${m.name}${m.discontinued_date ? ` (discontinued ${m.discontinued_date})` : ""}`)
          .join("; ")
      : null;

  // Build profile context
  const profileContext = profile
    ? [
        `Patient condition: ${profile.condition}`,
        `Current medications: ${medsText}`,
        ...(discontinuedText ? [`Recently discontinued: ${discontinuedText}`] : []),
        `Has pacemaker or ICD: ${profile.has_pacemaker ? "Yes" : "No"}`,
      ].join("\n")
    : "Patient profile not available.";

  // Format appointments if any
  let appointmentsContext = "";
  if (appointments && appointments.length > 0) {
    appointmentsContext = "\n\nAPPOINTMENTS IN THIS PERIOD:\n" + (appointments as Appointment[]).map((a) => {
      const parts = [
        `Date: ${a.appointment_date}`,
        `Specialty: ${a.specialty}`,
        ...(a.doctor_name ? [`Doctor: ${a.doctor_name}`] : []),
        ...(a.summary ? [`Summary: ${a.summary}`] : []),
        ...(a.medication_changes ? [`Medication changes: ${a.medication_changes}`] : []),
        ...(a.doctor_instructions ? [`Doctor's instructions: ${a.doctor_instructions}`] : []),
      ];
      if (a.lab_values) {
        const labs = Object.entries(a.lab_values)
          .filter(([, v]) => v != null)
          .map(([k, v]) => `${k}: ${v}`);
        if (labs.length > 0) parts.push(`Lab values: ${labs.join(", ")}`);
      }
      return parts.join("\n");
    }).join("\n\n---\n\n");
  }

  // Build wearable data context from any rows in the date range.
  let wearableContext = "";
  const typedWearable = (wearableRows ?? []) as WearableRow[];
  if (typedWearable.length > 0) {
    // Compute averages for each metric, ignoring null values.
    function avg(vals: (number | null)[]): number | null {
      const valid = vals.filter((v): v is number => v != null);
      return valid.length > 0 ? valid.reduce((a, b) => a + b, 0) / valid.length : null;
    }
    function fmt(n: number | null, decimals = 1): string {
      return n != null ? n.toFixed(decimals) : "not available";
    }

    const avgRHR  = avg(typedWearable.map((r) => r.resting_heart_rate));
    const avgHRV  = avg(typedWearable.map((r) => r.hrv_ms));
    const avgSpO2 = avg(typedWearable.map((r) => r.oxygen_saturation));
    const avgSteps = avg(typedWearable.map((r) => r.step_count));
    const avgSleep = avg(typedWearable.map((r) => r.sleep_hours));

    wearableContext = `\n\nWEARABLE DATA (${typedWearable.length} days, Apple Health):
Average resting heart rate: ${fmt(avgRHR, 0)} bpm
Average heart rate variability (HRV SDNN): ${fmt(avgHRV)} ms
Average blood oxygen (SpO2): ${fmt(avgSpO2)}%
Average daily step count: ${avgSteps != null ? Math.round(avgSteps).toLocaleString() : "not available"}
Average sleep: ${fmt(avgSleep)} hours/night`;
  }

  // Build PRO Health Status context from the most recent pro_scores row.
  // Only included in the prompt when composite_score is not null.
  const proScoreRow = proScoreRows?.[0] ?? null;
  const proScore: ComputedScore | null = proScoreRow ? rowToProScore(proScoreRow) : null;

  let proScoreContext = "";
  if (proScore?.composite_score != null) {
    const label  = proClinicLabel(proScore.composite_score);
    const delta  = proScore.baseline_30d != null
      ? proScore.composite_score - proScore.baseline_30d
      : null;
    const deltaStr = delta != null
      ? `${delta >= 0 ? "+" : ""}${Math.round(delta)} points`
      : "baseline not yet available";

    const subscaleLines = Object.entries(proScore.subscale_scores)
      .filter(([, v]) => v != null)
      .map(([k, v]) => `    - ${k.replace(/_/g, " ")}: ${Math.round(v!)}/100`)
      .join("\n");

    proScoreContext = `

HEALTH STATUS SCORE (Know by Heart proprietary instrument — 14-day rolling window):
- Composite: ${Math.round(proScore.composite_score)}/100, classified as "${label}"
- 30-day baseline: ${proScore.baseline_30d != null ? `${Math.round(proScore.baseline_30d)}/100` : "not yet available"}
- Delta from baseline: ${deltaStr}
- Trend over last 14 days: ${proScore.trend_direction ?? "unknown"}
- Subscale scores:
${subscaleLines}
- Based on ${proScore.items_answered} of ${proScore.items_total} items answered in last 14 days`;
  }

  // Explicitly pass the key so a missing/wrong var surfaces as a clear error
  // in the terminal rather than a cryptic network failure on the client.
  if (!process.env.ANTHROPIC_API_KEY) {
    console.error("[generate-report] ANTHROPIC_API_KEY is not set");
    return Response.json({ error: "Report generation is not configured (missing API key)." }, { status: 500 });
  }
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

  // Date range label for the report header
  const dateRangeForPrompt = `${new Date(from).toLocaleDateString("en-US", { month: "long", day: "numeric" })} – ${new Date(to).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}`;

  const message = await client.messages.create({
    model: "claude-sonnet-4-6",
    max_tokens: 2048,
    system: `You are a clinical care coordinator analyzing a heart disease patient's health log. Return ONLY valid JSON — no markdown, no preamble, no code fences. Follow the provided schema exactly. All numeric averages should be rounded to 1 decimal place.

If a HEALTH STATUS SCORE section is present in the input, use it as follows:
- In notable_concerns: flag any subscale that has dropped 10 or more points from its 30-day baseline as a concern worth noting.
- In positive_findings: mention if the composite score has improved from its 30-day baseline (positive delta).
- In one_line_summary: integrate the Health Status score naturally — e.g. "This CAD patient with a Health Status score of 72/100 (mild-to-moderate limitation, down 8 points from baseline) reported..."`,
    messages: [
      {
        role: "user",
        content: `Analyze this patient's health data and return a JSON object matching this exact schema:

{
  "patient_summary": {
    "name": null,
    "condition": "<from profile>",
    "has_pacemaker": <boolean from profile>,
    "date_range": "${dateRangeForPrompt}",
    "check_in_count": ${entries.length},
    "days_covered": <number of calendar days between first and last check-in>
  },
  "key_averages": {
    "energy": <average energy 1-10 across check-ins, or null if never recorded>,
    "stress": <average stress 1-10, or null>,
    "mood": <average mood 1-10, or null>,
    "sleep_hours": <average sleep hours, or null>,
    "bp_systolic": <average systolic mmHg, or null if never recorded>,
    "bp_diastolic": <average diastolic mmHg, or null if never recorded>,
    "medication_adherence_pct": <compute as: yes=100, partial=50, no=0; average over entries where adherence was recorded; null if never recorded>
  },
  "wearable_averages": {
    "resting_hr": <average resting heart rate bpm, or null>,
    "hrv_ms": <average HRV ms, or null>,
    "spo2_pct": <average SpO2 %, or null>,
    "avg_daily_steps": <average daily steps, or null>
  },
  "symptom_frequency": [
    { "symptom": "<symptom name>", "count": <number of days reported> }
  ],
  "notable_concerns": [
    "<clinical observation — max 5 items, each under 20 words; name specific dates and values when possible>"
  ],
  "positive_findings": [
    "<positive clinical finding — max 2 items>"
  ],
  "one_line_summary": "<one sentence for the cardiologist highlighting the single most clinically important pattern>",
  "suggested_next_steps": "<3 sentences max — specific clinical actions the cardiologist should consider given the data: tests, referrals, medication review, follow-up cadence. Cite the data that drives each recommendation.>"
}

Rules:
- notable_concerns: maximum 5 bullets; be specific (e.g. "Stress peaked at 9/10 on April 13–14, coinciding with shortness of breath")
- positive_findings: maximum 2 items
- Do not include lifestyle commentary unless clinically significant (diet, beverage choices are not clinically significant)
- symptom_frequency: all symptoms that appeared at least once, sorted by count descending
- All numeric fields should be null if no data exists, never "N/A" or a string
- suggested_next_steps: write as a paragraph, not bullet points; 3 sentences maximum

PATIENT PROFILE:
${profileContext}${proScoreContext}

HEALTH LOG (${entries.length} entries, ${dateRangeForPrompt}):
${formattedEntries}${appointmentsContext}${wearableContext}`,
      },
    ],
  });

  const rawText = message.content[0].type === "text" ? message.content[0].text : "";

  // Strip markdown code fences in case Claude wraps the JSON
  const cleaned = rawText.replace(/^```json\n?/, "").replace(/^```\n?/, "").replace(/\n?```$/, "").trim();

  let parsedReport: ReportData;
  try {
    parsedReport = JSON.parse(cleaned) as ReportData;
    // Inject server-side values the LLM cannot know
    parsedReport.patient_summary.name = patientName;
    parsedReport.patient_summary.patient_context = patientContext;
    // Null-safe: old prompts or failed generations may omit this field
    if (!parsedReport.suggested_next_steps) parsedReport.suggested_next_steps = null;
  } catch {
    console.error("[generate-report] JSON parse failed. Raw output:", rawText.slice(0, 300));
    return Response.json(
      { error: "Report generation produced an unexpected format. Please try again." },
      { status: 500 }
    );
  }

  // Build per-day chart data from the already-fetched entries and wearable rows.
  // This is returned alongside the JSON summary so the client can render timeline charts
  // without an additional network request.
  const vitalPoints: ReportVitalPoint[] = entries.map((e) => ({
    date: new Date(e.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
    timestamp: new Date(e.created_at).getTime(),
    energy: e.energy_level,
    stress: e.stress_level,
    sleep: e.sleep_hours,
    bp_systolic: e.blood_pressure_systolic,
    bp_diastolic: e.blood_pressure_diastolic,
    hasSymptoms: !!(e.symptoms && e.symptoms.trim() && e.symptoms.toLowerCase() !== "none"),
  }));

  const wearableChartData: WearableDataPoint[] = typedWearable.map((row: WearableRow) => {
    const [y, m, d] = row.date.split("-").map(Number);
    return {
      date: new Date(y, m - 1, d).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      timestamp: new Date(y, m - 1, d).getTime(),
      resting_heart_rate: row.resting_heart_rate ?? null,
      hrv_ms: row.hrv_ms ?? null,
      oxygen_saturation: row.oxygen_saturation ?? null,
      step_count: row.step_count ?? null,
      sleep_hours: row.sleep_hours ?? null,
      flights_climbed: row.flights_climbed ?? null,
      recovery_score: row.recovery_score ?? null,
      strain_score: row.strain_score ?? null,
    };
  });

  // Save as JSON string — the content column is text, so stringify the parsed object.
  // The provider patient page uses JSON.parse with a prose fallback, so old reports
  // still render correctly.
  const { data: savedReport } = await supabase
    .from("reports")
    .insert({
      user_id: user.id,
      content: JSON.stringify(parsedReport),
      date_range_from: fromDate,
      date_range_to: toDate,
    })
    .select("id")
    .single();

  return Response.json({
    report: parsedReport,
    entryCount: entries.length,
    reportId: savedReport?.id ?? null,
    chartData: { vitalPoints, wearableData: wearableChartData },
    proScore: proScore ?? null,
  });
}
