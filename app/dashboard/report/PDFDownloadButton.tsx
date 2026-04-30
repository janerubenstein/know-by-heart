"use client";

// PDFDownloadButton — @react-pdf/renderer single-page clinical summary.
//
// US Letter, wrap={false}, one page only.
//
// Layout (top to bottom):
//   1. Headline score banner (if pro score exists)
//   2. Header: app label · patient name · context line / date range
//   3. One-line summary
//   4. Stats chips: all self-reported + wearable averages in one flex-wrap row
//   5. Symptom chips (if any)
//   6. Vital trend sparklines 2×2 (Resting HR, HRV, Steps, Sleep)
//   7. Concerns | Positive Findings (two columns)
//   8. Suggested Next Steps (if present)
//   9. Footer (absolute)
//
// Dynamically imported with ssr:false in ReportClient.tsx.

import {
  Document,
  Page,
  Text,
  View,
  StyleSheet,
  PDFDownloadLink,
  Svg,
  Polyline,
  Rect,
} from "@react-pdf/renderer";
import type { ReportData, ReportChartData, ComputedScore } from "@/lib/types";

// ─── Sparkline helper ─────────────────────────────────────────────────────────
// Returns a "x1,y1 x2,y2 …" string for react-pdf <Polyline>.
// Only non-null values are plotted; null values leave a visual gap.

function sparkPoints(vals: (number | null)[], w: number, h: number): string {
  const idxs = vals
    .map((v, i) => (v != null ? i : -1))
    .filter((i) => i >= 0);
  if (idxs.length < 2) return "";
  const nums = idxs.map((i) => vals[i] as number);
  const lo = Math.min(...nums);
  const hi = Math.max(...nums);
  const range = hi - lo || 1;
  const pad = 3;
  const xStep = w / Math.max(vals.length - 1, 1);
  return idxs
    .map((i) => {
      const x = +(i * xStep).toFixed(1);
      const y = +(h - pad - ((vals[i]! - lo) / range) * (h - pad * 2)).toFixed(1);
      return `${x},${y}`;
    })
    .join(" ");
}

function fmtLabel(v: number, unit: string): string {
  if (unit === "") return v >= 1000 ? `${(v / 1000).toFixed(1)}k` : `${Math.round(v)}`;
  return `${v % 1 === 0 ? v : v.toFixed(1)}${unit}`;
}

// ─── Color palette ────────────────────────────────────────────────────────────

const C = {
  black:  "#111827",
  dark:   "#374151",
  mid:    "#6b7280",
  light:  "#9ca3af",
  border: "#e5e7eb",
  bgGray: "#f9fafb",
  rose:   "#f43f5e",
  amber:  "#f59e0b",
  green:  "#10b981",
  blue:   "#3b82f6",
  purple: "#a855f7",
  orange: "#f97316",
  cyan:   "#06b6d4",
};

function scoreColor(v: number): string {
  if (v >= 75) return C.green;
  if (v >= 50) return C.amber;
  return C.rose;
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  page: {
    fontFamily: "Helvetica",
    fontSize: 9,
    color: C.dark,
    backgroundColor: "#ffffff",
    paddingTop: 28,
    paddingBottom: 38,
    paddingHorizontal: 36,
    flexDirection: "column",
  },

  // Headline score banner
  banner: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 4,
    marginBottom: 8,
  },
  bannerLabel: { fontSize: 7.5, color: C.mid, marginRight: 6 },
  bannerScore: { fontSize: 11, fontFamily: "Helvetica-Bold", marginRight: 5 },
  bannerDetail: { fontSize: 8, color: C.mid },

  // Header
  headerRow:   { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  appLabel:    { fontSize: 6.5, color: C.light, letterSpacing: 0.8, textTransform: "uppercase" },
  patientName: { fontSize: 13, fontFamily: "Helvetica-Bold", color: C.black, marginTop: 2 },
  contextLine: { fontSize: 7.5, color: C.mid, marginTop: 1.5 },
  headerRight: { textAlign: "right" },
  headerMeta:  { fontSize: 7.5, color: C.mid, marginTop: 1 },
  divider:     { borderBottomWidth: 0.5, borderBottomColor: C.border, marginTop: 6, marginBottom: 5 },

  // Section titles
  sectionTitle: {
    fontSize: 6.5,
    fontFamily: "Helvetica-Bold",
    color: C.light,
    textTransform: "uppercase",
    letterSpacing: 0.7,
    marginBottom: 4,
  },
  gap8: { marginTop: 8 },
  gap6: { marginTop: 6 },

  // One-line summary
  summary: {
    fontSize: 8,
    color: C.dark,
    lineHeight: 1.5,
    fontFamily: "Helvetica-Oblique",
    marginBottom: 6,
  },

  // Stats chips
  chipRow:  { flexDirection: "row", flexWrap: "wrap" },
  chip: {
    backgroundColor: C.bgGray,
    borderRadius: 3,
    borderWidth: 0.5,
    borderColor: C.border,
    paddingHorizontal: 5,
    paddingVertical: 3,
    marginRight: 4,
    marginBottom: 4,
  },
  chipLabel: { fontSize: 5.5, color: C.light, textTransform: "uppercase", letterSpacing: 0.4 },
  chipValue: { fontSize: 8, fontFamily: "Helvetica-Bold", color: C.dark },

  symptomChip: {
    backgroundColor: "#fff1f2",
    borderRadius: 3,
    borderWidth: 0.5,
    borderColor: "#fecdd3",
    paddingHorizontal: 5,
    paddingVertical: 3,
    marginRight: 4,
    marginBottom: 4,
  },
  symptomText: { fontSize: 7.5, color: "#be123c" },

  // Sparkline charts
  chartsSection: { marginTop: 8 },
  chartRow:      { flexDirection: "row", marginBottom: 6 },
  chartWrap:     { flex: 1, marginRight: 8 },
  chartWrapLast: { flex: 1 },
  chartTitle:    { fontSize: 6.5, color: C.mid, textTransform: "uppercase", letterSpacing: 0.4, marginBottom: 2 },
  chartMinMax:   { flexDirection: "row", justifyContent: "space-between", marginTop: 2 },
  chartMMLabel:  { fontSize: 6, color: C.light },

  // Concerns / findings
  concernRow:      { flexDirection: "row", marginTop: 8 },
  concernCol:      { flex: 1, marginRight: 10 },
  concernColLast:  { flex: 1 },
  labelRow:        { flexDirection: "row", alignItems: "center", marginBottom: 3 },
  accentBar:       { width: 3, borderRadius: 1, marginRight: 5 },
  bulletLine:      { flexDirection: "row", marginBottom: 2.5 },
  bulletDot:       { width: 8, fontSize: 8, color: C.mid },
  bulletText:      { flex: 1, fontSize: 7.5, color: C.dark, lineHeight: 1.4 },

  // Suggested next steps
  nextStepsSection: { marginTop: 8 },
  nextStepsText:    { fontSize: 7.5, color: C.dark, lineHeight: 1.55 },

  // Footer
  footer: {
    position: "absolute",
    bottom: 20,
    left: 36,
    right: 36,
    borderTopWidth: 0.5,
    borderTopColor: C.border,
    paddingTop: 5,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  footerText: { fontSize: 6, color: C.light },
});

// ─── Mini sparkline chart ─────────────────────────────────────────────────────

// Chart height inside SVG. Keep compact to leave room for all sections.
const CHART_H = 44;
// SVG width: (540 content - 8 gap) / 2 = 266. Use 262 for a small safety margin.
const CHART_W = 262;

function MiniChart({
  vals,
  color,
  title,
  unit,
  last,
}: {
  vals: (number | null)[];
  color: string;
  title: string;
  unit: string;
  last?: boolean;
}) {
  const nums = vals.filter((v): v is number => v != null);
  const lo = nums.length ? Math.min(...nums) : null;
  const hi = nums.length ? Math.max(...nums) : null;
  const pts = sparkPoints(vals, CHART_W, CHART_H);

  return (
    <View style={last ? s.chartWrapLast : s.chartWrap}>
      <Text style={s.chartTitle}>{title}</Text>
      <Svg width={CHART_W} height={CHART_H}>
        {/* Light grey background */}
        <Rect x="0" y="0" width={String(CHART_W)} height={String(CHART_H)} fill={C.bgGray} />
        {/* Trend line — only rendered when 2+ non-null points exist */}
        {pts ? (
          <Polyline
            points={pts}
            stroke={color}
            strokeWidth="1.8"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : null}
      </Svg>
      {lo != null && hi != null && (
        <View style={s.chartMinMax}>
          <Text style={s.chartMMLabel}>{fmtLabel(lo, unit)}</Text>
          <Text style={s.chartMMLabel}>{fmtLabel(hi, unit)}</Text>
        </View>
      )}
    </View>
  );
}

// ─── PDF Document ─────────────────────────────────────────────────────────────

function ClinicalReportPDF({
  data,
  chartData,
  proScore,
  dateRangeLabel,
  entryCount,
  generatedOn,
}: {
  data: ReportData;
  chartData: ReportChartData;
  proScore?: ComputedScore | null;
  dateRangeLabel: string;
  entryCount: number;
  generatedOn: string;
}) {
  const patientName = data.patient_summary.name ?? "Patient";

  // ── PRO score display
  const composite   = proScore?.composite_score ?? null;
  const baseline30d = proScore?.baseline_30d ?? null;
  const trend       = proScore?.trend_direction;
  // Use text only — Unicode arrows may not render in Helvetica
  const trendWord   = trend === "improving" ? "Improving" : trend === "worsening" ? "Worsening" : "Stable";
  const trendColor  = trend === "improving" ? C.green : trend === "worsening" ? C.rose : C.mid;
  const subscales   = proScore
    ? Object.entries(proScore.subscale_scores).filter(([, v]) => v != null)
    : [];

  // ── Chart arrays for sparklines
  const rhrVals   = chartData.wearableData.map((d) => d.resting_heart_rate);
  const hrvVals   = chartData.wearableData.map((d) => d.hrv_ms);
  const stepsVals = chartData.wearableData.map((d) => d.step_count);
  // Sleep: prefer wearable, fall back to check-in
  const sleepVals = chartData.wearableData.some((d) => d.sleep_hours != null)
    ? chartData.wearableData.map((d) => d.sleep_hours)
    : chartData.vitalPoints.map((v) => v.sleep);
  const energyVals = chartData.vitalPoints.map((v) => v.energy);
  const stressVals = chartData.vitalPoints.map((v) => v.stress);

  // Build chart slots: wearable first, self-reported as fill
  const allCharts: { vals: (number | null)[]; color: string; title: string; unit: string }[] = [];
  if (rhrVals.some((v) => v != null))   allCharts.push({ vals: rhrVals,   color: C.rose,   title: "Resting HR",  unit: " bpm" });
  if (hrvVals.some((v) => v != null))   allCharts.push({ vals: hrvVals,   color: C.purple, title: "HRV",         unit: " ms"  });
  if (stepsVals.some((v) => v != null)) allCharts.push({ vals: stepsVals, color: C.green,  title: "Steps / Day", unit: ""     });
  if (sleepVals.some((v) => v != null)) allCharts.push({ vals: sleepVals, color: C.cyan,   title: "Sleep",       unit: "h"    });
  if (allCharts.length < 2 && energyVals.some((v) => v != null))
    allCharts.push({ vals: energyVals, color: C.rose,   title: "Energy", unit: "/10" });
  if (allCharts.length < 2 && stressVals.some((v) => v != null))
    allCharts.push({ vals: stressVals, color: C.orange, title: "Stress", unit: "/10" });

  const chartSlots = allCharts.slice(0, 4);
  const row1 = chartSlots.slice(0, 2);
  const row2 = chartSlots.slice(2, 4);

  // ── Stats chip helpers
  const ka = data.key_averages;
  const wa = data.wearable_averages;

  const selfReportedChips: { label: string; value: string }[] = [];
  if (ka.energy != null)                  selfReportedChips.push({ label: "Energy",       value: `${ka.energy.toFixed(1)}/10` });
  if (ka.stress != null)                  selfReportedChips.push({ label: "Stress",       value: `${ka.stress.toFixed(1)}/10` });
  if (ka.mood != null)                    selfReportedChips.push({ label: "Mood",         value: `${ka.mood.toFixed(1)}/10` });
  if (ka.sleep_hours != null)             selfReportedChips.push({ label: "Sleep",        value: `${ka.sleep_hours.toFixed(1)}h` });
  if (ka.bp_systolic != null)             selfReportedChips.push({ label: "BP",           value: `${ka.bp_systolic}/${ka.bp_diastolic} mmHg` });
  if (ka.medication_adherence_pct != null) selfReportedChips.push({ label: "Adherence",   value: `${ka.medication_adherence_pct.toFixed(0)}%` });

  const wearableChips: { label: string; value: string }[] = [];
  if (wa.resting_hr != null)       wearableChips.push({ label: "Resting HR", value: `${Math.round(wa.resting_hr)} bpm` });
  if (wa.hrv_ms != null)           wearableChips.push({ label: "HRV",        value: `${wa.hrv_ms.toFixed(1)} ms` });
  if (wa.spo2_pct != null)         wearableChips.push({ label: "SpO2",       value: `${wa.spo2_pct.toFixed(1)}%` });
  if (wa.avg_daily_steps != null)  wearableChips.push({ label: "Steps",      value: `${Math.round(wa.avg_daily_steps).toLocaleString()}/day` });

  return (
    <Document title={`Clinical Summary — ${patientName}`} author="Know by Heart">
      {/* wrap={false} prevents react-pdf from auto-paginating */}
      <Page size="LETTER" style={s.page} wrap={false}>

        {/* ── 1. HEADLINE SCORE BANNER ───────────────────────────────────── */}
        {composite != null && (
          <View style={[s.banner, { backgroundColor: composite >= 75 ? "#ecfdf5" : composite >= 50 ? "#fffbeb" : "#fff1f2" }]}>
            <Text style={s.bannerLabel}>Health Status:</Text>
            <Text style={[s.bannerScore, { color: scoreColor(composite) }]}>
              {Math.round(composite)}/100
            </Text>
            <Text style={[s.bannerDetail, { color: trendColor }]}>{trendWord}</Text>
            {baseline30d != null && (
              <Text style={s.bannerDetail}>
                {"  ·  "}30-day baseline: {Math.round(baseline30d)}
              </Text>
            )}
            {subscales.length > 0 && (
              <Text style={s.bannerDetail}>
                {"  ·  "}
                {subscales.map(([k, v]) => `${k.replace(/_/g, " ")}: ${Math.round(v as number)}`).join("  ")}
              </Text>
            )}
          </View>
        )}

        {/* ── 2. HEADER ──────────────────────────────────────────���───────── */}
        <View style={s.headerRow}>
          <View>
            <Text style={s.appLabel}>Know by Heart  ·  Clinical Summary</Text>
            <Text style={s.patientName}>{patientName}</Text>
            {data.patient_summary.patient_context && (
              <Text style={s.contextLine}>{data.patient_summary.patient_context}</Text>
            )}
          </View>
          <View style={s.headerRight}>
            <Text style={s.headerMeta}>{dateRangeLabel}</Text>
            <Text style={s.headerMeta}>
              {entryCount} check-in{entryCount !== 1 ? "s" : ""}{"  ·  "}{data.patient_summary.days_covered} days
            </Text>
            <Text style={s.headerMeta}>Generated {generatedOn}</Text>
          </View>
        </View>
        <View style={s.divider} />

        {/* ── 3. ONE-LINE SUMMARY ────────────────────────────────────────── */}
        <Text style={s.summary}>{data.one_line_summary}</Text>

        {/* ── 4. STATS CHIPS — self-reported + wearable in one row ───────── */}
        {(selfReportedChips.length > 0 || wearableChips.length > 0) && (
          <View style={s.chipRow}>
            {selfReportedChips.map((c) => (
              <View key={c.label} style={s.chip}>
                <Text style={s.chipLabel}>{c.label}</Text>
                <Text style={s.chipValue}>{c.value}</Text>
              </View>
            ))}
            {wearableChips.map((c) => (
              <View key={c.label} style={[s.chip, { borderColor: "#c7d2fe", backgroundColor: "#eef2ff" }]}>
                <Text style={[s.chipLabel, { color: "#6366f1" }]}>{c.label}</Text>
                <Text style={[s.chipValue, { color: "#3730a3" }]}>{c.value}</Text>
              </View>
            ))}
          </View>
        )}

        {/* ── 5. SYMPTOM CHIPS ───────────────────────────────────────────── */}
        {data.symptom_frequency.length > 0 && (
          <View style={[s.chipRow, { marginTop: 2 }]}>
            {data.symptom_frequency.map((sf) => (
              <View key={sf.symptom} style={s.symptomChip}>
                <Text style={s.symptomText}>
                  {sf.symptom} ({sf.count}x)
                </Text>
              </View>
            ))}
          </View>
        )}

        {/* ── 6. VITAL TREND SPARKLINES ──────────────────────────────────── */}
        {chartSlots.length >= 2 && (
          <View style={s.chartsSection}>
            <Text style={s.sectionTitle}>Vital Trends</Text>
            <View style={s.chartRow}>
              {row1.map((c, i) => (
                <MiniChart
                  key={c.title}
                  vals={c.vals}
                  color={c.color}
                  title={c.title}
                  unit={c.unit}
                  last={i === row1.length - 1}
                />
              ))}
            </View>
            {row2.length >= 2 && (
              <View style={s.chartRow}>
                {row2.map((c, i) => (
                  <MiniChart
                    key={c.title}
                    vals={c.vals}
                    color={c.color}
                    title={c.title}
                    unit={c.unit}
                    last={i === row2.length - 1}
                  />
                ))}
              </View>
            )}
          </View>
        )}

        {/* ── 7. CONCERNS + POSITIVE FINDINGS ───────────────────────────── */}
        <View style={s.concernRow}>
          <View style={s.concernCol}>
            <View style={s.labelRow}>
              <View style={[s.accentBar, { backgroundColor: C.rose, height: 8 }]} />
              <Text style={[s.sectionTitle, { marginBottom: 0 }]}>Concerns</Text>
            </View>
            {data.notable_concerns.length === 0 ? (
              <Text style={{ fontSize: 7.5, color: C.light, fontFamily: "Helvetica-Oblique" }}>
                No notable concerns flagged
              </Text>
            ) : (
              data.notable_concerns.map((c, i) => (
                <View key={i} style={s.bulletLine}>
                  <Text style={s.bulletDot}>•</Text>
                  <Text style={s.bulletText}>{c}</Text>
                </View>
              ))
            )}
          </View>

          <View style={s.concernColLast}>
            <View style={s.labelRow}>
              <View style={[s.accentBar, { backgroundColor: C.green, height: 8 }]} />
              <Text style={[s.sectionTitle, { marginBottom: 0 }]}>Positive Findings</Text>
            </View>
            {data.positive_findings.length === 0 ? (
              <Text style={{ fontSize: 7.5, color: C.light, fontFamily: "Helvetica-Oblique" }}>None flagged</Text>
            ) : (
              data.positive_findings.map((f, i) => (
                <View key={i} style={s.bulletLine}>
                  <Text style={s.bulletDot}>•</Text>
                  <Text style={s.bulletText}>{f}</Text>
                </View>
              ))
            )}
          </View>
        </View>

        {/* ── 8. SUGGESTED NEXT STEPS ────────────────────────────────────── */}
        {data.suggested_next_steps && (
          <View style={s.nextStepsSection}>
            <View style={s.labelRow}>
              <View style={[s.accentBar, { backgroundColor: C.blue, height: 8 }]} />
              <Text style={[s.sectionTitle, { marginBottom: 0 }]}>Suggested Next Steps</Text>
            </View>
            <Text style={s.nextStepsText}>{data.suggested_next_steps}</Text>
          </View>
        )}

        {/* ── 9. FOOTER (absolute — always at page bottom) ───────────────── */}
        <View style={s.footer}>
          <Text style={s.footerText}>
            Know by Heart  ·  AI-assisted summary  ·  Not a medical diagnosis
          </Text>
          <Text style={s.footerText}>
            Generated {generatedOn}  ·  For discussion with your cardiologist
          </Text>
        </View>

      </Page>
    </Document>
  );
}

// ─── Download button ──────────────────────────────────────────────────────────

export default function PDFDownloadButton({
  data,
  chartData,
  proScore,
  dateRangeLabel,
  entryCount,
}: {
  data: ReportData;
  chartData: ReportChartData;
  proScore?: ComputedScore | null;
  dateRangeLabel: string;
  entryCount: number;
}) {
  const today = new Date().toISOString().split("T")[0];
  const patientSlug = (data.patient_summary.name ?? "patient")
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "");
  const filename = `cardiac-report-${patientSlug}-${today}.pdf`;

  const generatedOn = new Date().toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  return (
    <PDFDownloadLink
      document={
        <ClinicalReportPDF
          data={data}
          chartData={chartData}
          proScore={proScore}
          dateRangeLabel={dateRangeLabel}
          entryCount={entryCount}
          generatedOn={generatedOn}
        />
      }
      fileName={filename}
    >
      {({ loading }) => (
        <span className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-3 text-lg font-medium text-gray-700 hover:bg-gray-50 transition-colors cursor-pointer">
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" className="text-gray-500">
            <path
              d="M8 1v9M4 7l4 4 4-4M2 13h12"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          {loading ? "Preparing PDF…" : "Download as PDF"}
        </span>
      )}
    </PDFDownloadLink>
  );
}
