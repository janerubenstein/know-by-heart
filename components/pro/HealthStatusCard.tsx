"use client";

// Patient-facing Health Status card.
// Shown at the top of the Analytics tab on /dashboard/health.
// Displays the composite PRO score, sparkline, and expandable subscale/response details.

import { useState } from "react";
import type { ComputedScore, ProScorePoint, ProResponseDetail } from "@/lib/types";

// ─── Patient-friendly subscale names ─────────────────────────────────────────

const SUBSCALE_LABELS: Record<string, string> = {
  physical_limitation:  "Physical activity",
  angina_frequency:     "Chest symptoms",
  symptom_frequency:    "Symptoms",
  symptoms:             "Symptoms",
  daily_activities:     "Daily activities",
  treatment_concerns:   "Treatment concerns",
  lifestyle_adherence:  "Healthy habits",
  medication_qol:       "Medication & quality of life",
  quality_of_life:      "Quality of life",
};

function subscaleLabel(key: string): string {
  return SUBSCALE_LABELS[key] ?? key.replace(/_/g, " ");
}

// ─── Score colour helper ──────────────────────────────────────────────────────

function scoreColor(score: number | null): {
  bg: string; border: string; text: string; dot: string;
} {
  if (score === null) return { bg: "bg-gray-50", border: "border-gray-200", text: "text-gray-400", dot: "bg-gray-300" };
  if (score >= 75) return { bg: "bg-emerald-50", border: "border-emerald-200", text: "text-emerald-700", dot: "bg-emerald-400" };
  if (score >= 50) return { bg: "bg-amber-50",   border: "border-amber-200",   text: "text-amber-700",   dot: "bg-amber-400"   };
  return              { bg: "bg-rose-50",    border: "border-rose-200",    text: "text-rose-700",    dot: "bg-rose-400"    };
}

// ─── Sparkline ────────────────────────────────────────────────────────────────

function Sparkline({ points, color }: { points: (number | null)[]; color: string }) {
  const vals = points.filter((v): v is number => v !== null);
  if (vals.length < 2) return null;

  const W = 120, H = 28;
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const range = max - min || 1;

  const coords = vals.map((v, i) => {
    const x = (i / (vals.length - 1)) * W;
    const y = H - ((v - min) / range) * (H - 4) - 2;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  return (
    <svg width={W} height={H} className="overflow-visible">
      <polyline
        points={coords.join(" ")}
        fill="none"
        stroke={color}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity={0.8}
      />
      {/* End dot */}
      {(() => {
        const last = coords[coords.length - 1].split(",");
        return <circle cx={last[0]} cy={last[1]} r="2.5" fill={color} />;
      })()}
    </svg>
  );
}

// ─── Props ────────────────────────────────────────────────────────────────────

type Props = {
  score: ComputedScore | null;
  scoreHistory: ProScorePoint[];      // ≤8 rows, ascending, for sparkline
  recentResponses: ProResponseDetail[]; // most recent answered, for details panel
};

// ─── Main component ───────────────────────────────────────────────────────────

export default function HealthStatusCard({ score, scoreHistory, recentResponses }: Props) {
  const [expanded, setExpanded] = useState(false);

  const composite = score?.composite_score ?? null;
  const colors = scoreColor(composite);

  // Sparkline data — composite scores from history
  const sparkValues = scoreHistory.map((p) => p.composite_score);

  // Subscale entries from current score
  const subscaleEntries = score
    ? Object.entries(score.subscale_scores).map(([key, val]) => ({
        key,
        label: subscaleLabel(key),
        value: val,
      }))
    : [];

  // Recent responses — deduplicated by item_id (keep latest)
  const seenItems = new Set<string>();
  const deduped = recentResponses.filter((r) => {
    if (seenItems.has(r.item_id)) return false;
    seenItems.add(r.item_id);
    return true;
  });
  const recent3 = deduped.slice(0, 3);

  return (
    <div className={`rounded-2xl border ${colors.border} ${colors.bg} ${composite !== null ? "p-5 space-y-3" : "p-3"}`}>
      {/* ── Header ── */}
      <p className="text-sm font-semibold uppercase tracking-widest text-gray-400">
        My Health Status
      </p>

      {composite !== null ? (
        <>
          {/* ── Score + sparkline row ── */}
          <div className="flex items-end gap-4">
            {/* Big number */}
            <div className="flex items-baseline gap-1">
              <span className={`text-5xl font-bold tabular-nums ${colors.text}`}>
                {Math.round(composite)}
              </span>
              <span className="text-base text-gray-400 mb-1">out of 100</span>
            </div>

            {/* Sparkline */}
            {sparkValues.length >= 2 && (
              <div className="mb-1 opacity-70">
                <Sparkline
                  points={sparkValues}
                  color={
                    composite >= 75 ? "#10b981"
                    : composite >= 50 ? "#f59e0b"
                    : "#f43f5e"
                  }
                />
              </div>
            )}
          </div>

          {/* Coverage note */}
          <p className="text-sm text-gray-500">
            Based on {score?.items_answered ?? 0} of {score?.items_total ?? 9} questions answered in the last 14 days
          </p>

          {/* Expandable details */}
          <button
            onClick={() => setExpanded((v) => !v)}
            className="text-sm font-medium text-rose-600 hover:text-rose-700 transition-colors"
          >
            {expanded ? "Hide details ▲" : "Show details ▼"}
          </button>

          {expanded && (
            <div className="space-y-4 pt-1">
              {/* Subscale scores */}
              {subscaleEntries.length > 0 && (
                <div className="space-y-2">
                  {subscaleEntries.map(({ key, label, value }) => (
                    <div key={key} className="flex items-center gap-3">
                      <span className="text-base text-gray-600 w-44 shrink-0">{label}</span>
                      {value !== null ? (
                        <>
                          <div className="flex-1 bg-white rounded-full h-1.5 border border-gray-200">
                            <div
                              className={`h-1.5 rounded-full ${colors.dot}`}
                              style={{ width: `${value}%` }}
                            />
                          </div>
                          <span className="text-base font-medium text-gray-700 w-8 text-right tabular-nums">
                            {Math.round(value)}
                          </span>
                        </>
                      ) : (
                        <span className="text-sm text-gray-400 italic">Not enough answers yet</span>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Recent individual answers */}
              {recent3.length > 0 && (
                <div className="space-y-2">
                  <p className="text-sm font-semibold text-gray-400 uppercase tracking-wide">
                    Recent answers
                  </p>
                  {recent3.map((r, i) => (
                    <div key={i} className="rounded-lg bg-white border border-gray-100 px-4 py-3 space-y-0.5">
                      <p className="text-sm text-gray-600 leading-snug">{r.question}</p>
                      <p className="text-sm font-medium text-gray-800">{r.response_label}</p>
                      <p className="text-sm text-gray-400">
                        {new Date(r.created_at).toLocaleDateString("en-US", {
                          month: "short", day: "numeric",
                        })}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      ) : (
        /* ── Empty state ── */
        <div className="flex items-start gap-2.5">
          <svg className="w-4 h-4 text-gray-300 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <div className="space-y-0.5">
            <p className="text-base text-gray-600">Complete a few more check-ins to see your Health Status score.</p>
            <p className="text-sm text-gray-400">{score?.items_answered ?? 0} of {score?.items_total ?? 9} questions answered so far.</p>
          </div>
        </div>
      )}
    </div>
  );
}
