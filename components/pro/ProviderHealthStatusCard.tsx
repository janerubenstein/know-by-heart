"use client";

// Provider-facing Health Status card.
// Shown at the top of /provider/[patientId]/analytics.
// Displays composite score, clinical interpretation, subscale table with Δ from 30-day baseline,
// expandable individual responses, and collapsible disclaimer.

import { useState } from "react";
import type { ComputedScore, ProResponseDetail } from "@/lib/types";

// ─── Clinical subscale labels (provider-facing) ───────────────────────────────

const SUBSCALE_LABELS_CLINICAL: Record<string, string> = {
  physical_limitation:  "Physical Limitation",
  angina_frequency:     "Angina Frequency",
  symptom_frequency:    "Symptom Frequency",
  symptoms:             "Symptom Burden",
  daily_activities:     "Daily Activities",
  treatment_concerns:   "Treatment Concerns",
  lifestyle_adherence:  "Lifestyle Adherence",
  medication_qol:       "Medication & QoL",
  quality_of_life:      "Quality of Life",
};

function clinicalSubscaleLabel(key: string): string {
  return SUBSCALE_LABELS_CLINICAL[key] ?? key.replace(/_/g, " ");
}

// ─── Clinical interpretation text ────────────────────────────────────────────

function clinicalInterpretation(score: number | null): string {
  if (score === null) return "Insufficient data";
  if (score >= 85) return "Mild / no limitation";
  if (score >= 70) return "Mild-to-moderate limitation";
  if (score >= 50) return "Moderate limitation";
  return "Severe limitation";
}

// ─── Trend arrow ──────────────────────────────────────────────────────────────

function TrendBadge({
  direction,
  delta,
}: {
  direction: ComputedScore["trend_direction"];
  delta: number | null;
}) {
  if (!direction) return null;

  const arrow = direction === "improving" ? "↑" : direction === "worsening" ? "↓" : "→";
  const colorClass =
    direction === "improving" ? "text-emerald-600"
    : direction === "worsening" ? "text-rose-600"
    : "text-gray-500";
  const label =
    direction === "improving" && delta !== null ? `+${Math.round(delta)} pts`
    : direction === "worsening" && delta !== null ? `${Math.round(delta)} pts`
    : "stable";

  return (
    <span className={`text-base font-medium ${colorClass}`}>
      {arrow} {label}
    </span>
  );
}

// ─── Props ────────────────────────────────────────────────────────────────────

type Props = {
  score: ComputedScore | null;
  allResponses: ProResponseDetail[];  // last 14 days, reverse-chron
  lastAssessmentDate: string | null;  // ISO string of most recent pro_scores row
};

// ─── Main component ───────────────────────────────────────────────────────────

export default function ProviderHealthStatusCard({ score, allResponses, lastAssessmentDate }: Props) {
  const [responsesExpanded, setResponsesExpanded] = useState(false);
  const [disclaimerExpanded, setDisclaimerExpanded] = useState(false);

  const composite = score?.composite_score ?? null;
  const baseline  = score?.baseline_30d ?? null;

  // Delta from 30d baseline (composite)
  const compositeDelta =
    composite !== null && baseline !== null ? composite - baseline : null;

  // Days since last assessment
  const daysSince = lastAssessmentDate
    ? Math.floor((Date.now() - new Date(lastAssessmentDate).getTime()) / 86400000)
    : null;

  // Subscale table rows
  const subscaleRows = score
    ? Object.entries(score.subscale_scores).map(([key, current]) => {
        const baseline30sub = score.baseline_subscale_scores_30d[key] ?? null;
        const delta =
          current !== null && baseline30sub !== null ? current - baseline30sub : null;
        return { key, current, delta };
      })
    : [];

  // Score colour
  const scoreColor =
    composite === null ? "text-gray-400"
    : composite >= 75  ? "text-emerald-600"
    : composite >= 50  ? "text-amber-600"
    : "text-rose-600";

  return (
    <div className="rounded-2xl border border-gray-200 bg-white shadow-sm overflow-hidden">
      {/* ── Card header ── */}
      <div className="px-6 pt-5 pb-4 border-b border-gray-100 space-y-1">
        <p className="text-sm font-semibold uppercase tracking-widest text-gray-400">
          Health Status
        </p>
        <p className="text-sm text-gray-400">
          Know by Heart proprietary score · 14-day rolling window
        </p>
      </div>

      <div className="px-6 py-5 space-y-5">
        {composite !== null ? (
          <>
            {/* ── Score headline row ── */}
            <div className="flex items-center gap-6 flex-wrap">
              {/* Big number */}
              <div className="flex items-baseline gap-1">
                <span className={`text-5xl font-bold tabular-nums ${scoreColor}`}>
                  {Math.round(composite)}
                </span>
                <span className="text-xl text-gray-300 ml-0.5">/ 100</span>
              </div>

              {/* Clinical interpretation + trend */}
              <div className="space-y-1">
                <p className="text-base font-medium text-gray-700">
                  {clinicalInterpretation(composite)}
                </p>
                {baseline !== null && (
                  <div className="flex items-center gap-2 text-sm text-gray-500">
                    <TrendBadge direction={score?.trend_direction ?? null} delta={compositeDelta} />
                    <span>from 30-day baseline of {Math.round(baseline)}</span>
                  </div>
                )}
              </div>
            </div>

            {/* ── Subscale breakdown table ── */}
            {subscaleRows.length > 0 && (
              <div className="rounded-xl border border-gray-100 overflow-hidden">
                <table className="w-full text-base">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-100">
                      <th className="text-left px-4 py-3 text-sm font-semibold text-gray-500 uppercase tracking-wide">
                        Domain
                      </th>
                      <th className="text-right px-4 py-3 text-sm font-semibold text-gray-500 uppercase tracking-wide">
                        Score
                      </th>
                      <th className="text-right px-4 py-3 text-sm font-semibold text-gray-500 uppercase tracking-wide">
                        Δ 30d
                      </th>
                      <th className="px-4 py-3 w-6"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {subscaleRows.map(({ key, current, delta }) => (
                      <tr key={key} className="border-t border-gray-50 hover:bg-gray-50/50">
                        <td className="px-4 py-3 text-gray-700">
                          {clinicalSubscaleLabel(key)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums font-medium text-gray-800">
                          {current !== null ? Math.round(current) : <span className="text-gray-400 font-normal">—</span>}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {delta !== null ? (
                            <span
                              className={
                                delta >= 5 ? "text-emerald-600 font-medium"
                                : delta <= -5 ? "text-rose-600 font-medium"
                                : "text-gray-500"
                              }
                            >
                              {delta > 0 ? "+" : ""}{Math.round(delta)} pts
                            </span>
                          ) : (
                            <span className="text-gray-300">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-center">
                          {delta !== null && delta <= -10 ? (
                            <span title="Dropped 10+ points from baseline" className="text-rose-500">⚠</span>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* ── Meta line ── */}
            <p className="text-sm text-gray-400">
              {daysSince !== null && (
                <>Last assessment: {daysSince === 0 ? "today" : `${daysSince}d ago`} · </>
              )}
              Based on {score?.items_answered ?? 0} of {score?.items_total ?? 9} items answered in last 14 days
            </p>

            {/* ── Individual responses expandable ── */}
            <div>
              <button
                onClick={() => setResponsesExpanded((v) => !v)}
                className="text-sm font-medium text-rose-600 hover:text-rose-700 transition-colors"
              >
                {responsesExpanded ? "Hide individual responses ▲" : "View all individual responses ▼"}
              </button>

              {responsesExpanded && (
                <div className="mt-3 space-y-2">
                  {allResponses.length === 0 ? (
                    <p className="text-base text-gray-400">No responses in the last 14 days.</p>
                  ) : (
                    allResponses.map((r, i) => (
                      <div
                        key={i}
                        className="rounded-lg border border-gray-100 px-4 py-3 flex items-start justify-between gap-3"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <p className="text-sm text-gray-600 leading-snug">{r.question}</p>
                          <p className="text-sm font-medium text-gray-800">{r.response_label}</p>
                        </div>
                        <div className="text-right shrink-0 space-y-0.5">
                          {r.response_value !== null && (
                            <p className="text-sm font-medium text-gray-500 tabular-nums">{r.response_value}</p>
                          )}
                          <p className="text-sm text-gray-400">
                            {new Date(r.created_at).toLocaleDateString("en-US", {
                              month: "short", day: "numeric",
                            })}
                          </p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </>
        ) : (
          /* ── Empty state ── */
          <p className="text-base text-gray-500">
            No score yet — patient needs to complete a few Daily Function items first.
          </p>
        )}

        {/* ── Disclaimer (collapsible) ── */}
        <div className="border-t border-gray-100 pt-3">
          <button
            onClick={() => setDisclaimerExpanded((v) => !v)}
            className="text-sm text-gray-400 hover:text-gray-500 transition-colors"
          >
            {disclaimerExpanded ? "Hide about this score ▲" : "About this score ▼"}
          </button>
          {disclaimerExpanded && (
            <p className="mt-2 text-sm text-gray-400 leading-relaxed">
              Computed using Know by Heart&apos;s proprietary instrument, modeled on established
              cardiology PROs (SAQ-7, KCCQ-12, AFEQT) but not formally validated against them.
              Scores range 0–100; higher indicates better health status. Use as a directional
              signal, not a clinical diagnostic.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
