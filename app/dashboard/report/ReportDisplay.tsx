"use client";

// ReportDisplay — pure display component for the clinical report.
// Receives already-parsed ReportData + per-day chart arrays from ReportClient.
// Page 1: header, stats cards, timeline chart, concerns/findings.
// Page 2: supporting charts (hidden on screen by default, always printed).
//
// All time-series charts use timestamp-based x-axes (type="number" scale="time")
// so gaps between check-ins are rendered honestly.
// Check-in charts: explicit dots (6–8 px based on density), line breaks at gaps > 3 days.
// Wearable charts: dot={false}, activeDot only on hover.

import Image from "next/image";
import { useState } from "react";
import type { ReactNode } from "react";
import {
  ComposedChart,
  LineChart,
  Line,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import type { ReportData, ReportChartData, ReportVitalPoint, WearableDataPoint, ComputedScore } from "@/lib/types";

// ─── Constants ────────────────────────────────────────────────────────────────

const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;

// ─── Gap-breaking utility ──────────────────────────────────────────────────────

function withGaps(points: ReportVitalPoint[]): ReportVitalPoint[] {
  if (points.length < 2) return points;
  const out: ReportVitalPoint[] = [];
  for (let i = 0; i < points.length; i++) {
    out.push(points[i]);
    if (i < points.length - 1) {
      const gap = points[i + 1].timestamp - points[i].timestamp;
      if (gap > THREE_DAYS_MS) {
        out.push({
          timestamp: points[i].timestamp + gap / 2,
          date: "",
          energy: null,
          stress: null,
          sleep: null,
          bp_systolic: null,
          bp_diastolic: null,
          hasSymptoms: false,
        });
      }
    }
  }
  return out;
}

// ─── Dot renderers ────────────────────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function checkInDot(fill: string, r = 6) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (props: any) => {
    if (props.value == null) return <g key={props.key} />;
    return (
      <circle
        key={props.key}
        cx={props.cx}
        cy={props.cy}
        r={r}
        fill={fill}
        stroke="white"
        strokeWidth={2}
      />
    );
  };
}

// ─── Tick formatter ───────────────────────────────────────────────────────────

function makeTickFormatter(rangeMs: number) {
  if (rangeMs > 90 * 24 * 60 * 60 * 1000) {
    return (ts: number) =>
      new Date(ts).toLocaleDateString("en-US", { month: "short", year: "numeric" });
  }
  return (ts: number) =>
    new Date(ts).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

const fullDateLabel = (ts: number) =>
  new Date(ts).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });

// ─── Triangle marker on symptom days ─────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function TriangleDot(props: any) {
  if (!props.payload?.hasSymptoms) return <g key={props.key} />;
  const { cx, cy } = props;
  if (cx == null || cy == null) return <g key={props.key} />;
  return (
    <polygon
      key={props.key}
      points={`${cx},${cy - 7} ${cx - 5},${cy + 3} ${cx + 5},${cy + 3}`}
      fill="#f43f5e"
      opacity={0.8}
    />
  );
}

// ─── Stat row helper ──────────────────────────────────────────────────────────

function StatRow({
  label,
  value,
  dotColor,
}: {
  label: string;
  value: string;
  dotColor: string;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-sm text-gray-500">{label}</span>
      <div className="flex items-center gap-1.5">
        <span className="text-sm font-semibold text-gray-800">{value}</span>
        <span className={`h-2 w-2 rounded-full shrink-0 ${dotColor}`} />
      </div>
    </div>
  );
}

// ─── Supporting chart card wrapper ────────────────────────────────────────────

function SupportingChartCard({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="report-chart-card rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
      <p className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-3">
        {title}
      </p>
      {children}
    </div>
  );
}

// ─── Legend notes ─────────────────────────────────────────────────────────────

function CheckInNote() {
  return (
    <p className="mt-2 text-sm text-gray-400">
      ● = check-in entry · line connects entries within 3 days
    </p>
  );
}

function MixedNote() {
  return (
    <p className="mt-2 text-sm text-gray-400">
      ● = check-in entry · ─ wearable daily reading
    </p>
  );
}

// ─── PRO Health Status helpers ────────────────────────────────────────────────

function proClinicLabel(score: number): string {
  if (score >= 85) return "Mild / no limitation";
  if (score >= 70) return "Mild-to-moderate limitation";
  if (score >= 50) return "Moderate limitation";
  return "Severe limitation";
}

function proScoreColor(score: number): string {
  if (score >= 70) return "text-emerald-600";
  if (score >= 50) return "text-amber-600";
  return "text-rose-600";
}

function trendArrow(trend: ComputedScore["trend_direction"]): string {
  if (trend === "improving") return "↑";
  if (trend === "worsening") return "↓";
  return "→";
}

function trendColor(trend: ComputedScore["trend_direction"]): string {
  if (trend === "improving") return "text-emerald-600";
  if (trend === "worsening") return "text-rose-600";
  return "text-gray-500";
}

function trendLabel(trend: ComputedScore["trend_direction"]): string {
  if (trend === "improving") return "Trending up";
  if (trend === "worsening") return "Trending down";
  return "Stable";
}

function fmtSubscaleName(key: string): string {
  return key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function ReportDisplay({
  data,
  chartData,
  entryCount,
  dateRangeLabel,
  proScore,
}: {
  data: ReportData;
  chartData: ReportChartData;
  entryCount: number;
  dateRangeLabel: string;
  proScore?: ComputedScore | null;
}) {
  const [showSupportingCharts, setShowSupportingCharts] = useState(false);

  // Derived flags
  const hasWearableAverages =
    data.wearable_averages.resting_hr != null ||
    data.wearable_averages.hrv_ms != null ||
    data.wearable_averages.spo2_pct != null ||
    data.wearable_averages.avg_daily_steps != null;

  const hasRHR = chartData.wearableData.some((w) => w.resting_heart_rate != null);
  const hasHRV = chartData.wearableData.some((w) => w.hrv_ms != null);
  const hasBP  = chartData.vitalPoints.some((v) => v.bp_systolic != null);

  const maxSymptomCount =
    data.symptom_frequency.length > 0
      ? Math.max(...data.symptom_frequency.map((s) => s.count))
      : 1;

  // Larger dots when data is sparse so isolated points remain visible
  const dotRadius = chartData.vitalPoints.length < 10 ? 8 : 6;

  // Time ranges for tick formatters
  const vitalRangeMs =
    chartData.vitalPoints.length >= 2
      ? chartData.vitalPoints[chartData.vitalPoints.length - 1].timestamp -
        chartData.vitalPoints[0].timestamp
      : 30 * 24 * 60 * 60 * 1000;

  const wearableRangeMs =
    chartData.wearableData.length >= 2
      ? chartData.wearableData[chartData.wearableData.length - 1].timestamp -
        chartData.wearableData[0].timestamp
      : 30 * 24 * 60 * 60 * 1000;

  const fmtVital    = makeTickFormatter(vitalRangeMs);
  const fmtWearable = makeTickFormatter(wearableRangeMs);

  // Gap-broken vital points for supporting charts
  const gappedVitals = withGaps(chartData.vitalPoints);

  // Merge vital + wearable by timestamp for the combined timeline.
  // symptomDot at fixed Y 0.5 so triangles appear near the bottom of the 0–10 axis.
  // For the wearable RHR we match by date string (both share display labels from the same
  // date range window). If the date label doesn't match we still build the timeline from
  // vitalPoints with null for resting_hr — that produces the natural gap.
  const wearableByDate: Record<string, WearableDataPoint> = {};
  for (const w of chartData.wearableData) wearableByDate[w.date] = w;

  const timelineData = chartData.vitalPoints.map((v) => ({
    ...v,
    resting_hr: wearableByDate[v.date]?.resting_heart_rate ?? null,
    symptomDot: 0.5,
  }));

  // For gap-breaking on the timeline check-in lines, use withGaps
  const gappedTimeline = withGaps(
    timelineData.map((t) => ({
      timestamp: t.timestamp,
      date: t.date,
      energy: t.energy,
      stress: t.stress,
      sleep: t.sleep,
      bp_systolic: t.bp_systolic,
      bp_diastolic: t.bp_diastolic,
      hasSymptoms: t.hasSymptoms,
      resting_hr: t.resting_hr,
      symptomDot: t.symptomDot,
    })) as ReportVitalPoint[]
  ) as typeof timelineData;

  return (
    <div className="space-y-4">
      {/* ── Section A: Compact report header ─────────────────────────────── */}
      <div className="report-print-card rounded-2xl border border-gray-100 bg-white px-5 py-4 shadow-sm">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <Image
            src="/horizontal-logo.png"
            alt="Know by Heart"
            height={36}
            width={180}
            style={{ height: "36px", width: "auto" }}
            className="mix-blend-multiply"
          />
          <div className="text-center flex-1 min-w-0">
            <p className="text-base font-semibold text-gray-800">
              {data.patient_summary.condition}
            </p>
            {data.patient_summary.has_pacemaker && (
              <p className="text-sm text-gray-400">Pacemaker / ICD</p>
            )}
          </div>
          <div className="text-right text-sm text-gray-500">
            <p>{dateRangeLabel}</p>
            <p>
              {entryCount} check-in{entryCount !== 1 ? "s" : ""} ·{" "}
              {data.patient_summary.days_covered} days
            </p>
          </div>
        </div>
        <hr className="mt-3 border-gray-200" />
        <p className="mt-2 text-base text-gray-600 italic">{data.one_line_summary}</p>
      </div>

      {/* ── Section A½: Health Status — only shown when PRO score exists ─── */}
      {proScore?.composite_score != null && (
        <div
          className="report-print-card rounded-2xl border border-gray-100 bg-white p-5 shadow-sm"
          style={{ breakInside: "avoid", pageBreakInside: "avoid" }}
        >
          <p className="text-sm font-semibold text-gray-400 uppercase tracking-wide mb-3">
            Health Status
          </p>

          {/* Score + label + delta row */}
          <div className="flex items-start gap-5 flex-wrap">
            <div className="flex items-baseline gap-1.5 shrink-0">
              <span className={`text-xl font-bold tabular-nums ${proScoreColor(proScore.composite_score)}`}>
                {Math.round(proScore.composite_score)}
              </span>
              <span className="text-xl text-gray-300 font-light">/ 100</span>
            </div>
            <div className="min-w-0 space-y-0.5">
              <p className="text-base font-semibold text-gray-700">
                {proClinicLabel(proScore.composite_score)}
              </p>
              {proScore.baseline_30d != null && (
                <p className={`text-sm ${trendColor(proScore.trend_direction)}`}>
                  {trendArrow(proScore.trend_direction)}{" "}
                  {Math.abs(Math.round(proScore.composite_score - proScore.baseline_30d))} pts from
                  baseline of {Math.round(proScore.baseline_30d)} ·{" "}
                  {trendLabel(proScore.trend_direction)}
                </p>
              )}
            </div>
          </div>

          {/* Subscale indicators */}
          {Object.keys(proScore.subscale_scores).length > 0 && (
            <div className="mt-3 flex flex-wrap gap-5 border-t border-gray-100 pt-3">
              {Object.entries(proScore.subscale_scores).map(([key, val]) =>
                val != null ? (
                  <div key={key} className="text-center">
                    <p className={`text-lg font-semibold tabular-nums ${proScoreColor(val)}`}>
                      {Math.round(val)}
                    </p>
                    <p className="text-sm text-gray-400 mt-0.5">{fmtSubscaleName(key)}</p>
                  </div>
                ) : null,
              )}
            </div>
          )}

          <p className="mt-2 text-sm text-gray-400">
            Based on {proScore.items_answered} of {proScore.items_total} items answered in the last 14
            days
          </p>
        </div>
      )}

      {/* ── Section B: Three-column stats row ─────────────────────────────── */}
      <div className="flex gap-3 flex-wrap">
        {/* Col 1 — Self-Reported Averages */}
        <div className="flex-1 min-w-[180px] rounded-xl bg-gray-50 border border-gray-100 p-4">
          <p className="text-sm font-semibold text-gray-400 uppercase tracking-wide mb-3">
            Self-Reported Averages
          </p>
          <div className="space-y-2">
            <StatRow
              label="Energy"
              value={
                data.key_averages.energy != null
                  ? `${data.key_averages.energy.toFixed(1)}/10`
                  : "—"
              }
              dotColor="bg-rose-400"
            />
            <StatRow
              label="Stress"
              value={
                data.key_averages.stress != null
                  ? `${data.key_averages.stress.toFixed(1)}/10`
                  : "—"
              }
              dotColor="bg-orange-400"
            />
            <StatRow
              label="Mood"
              value={
                data.key_averages.mood != null
                  ? `${data.key_averages.mood.toFixed(1)}/10`
                  : "—"
              }
              dotColor="bg-purple-400"
            />
            <StatRow
              label="Sleep"
              value={
                data.key_averages.sleep_hours != null
                  ? `${data.key_averages.sleep_hours.toFixed(1)}h`
                  : "—"
              }
              dotColor="bg-blue-400"
            />
            {data.key_averages.bp_systolic != null && (
              <StatRow
                label="Blood pressure"
                value={`${data.key_averages.bp_systolic}/${data.key_averages.bp_diastolic} mmHg`}
                dotColor="bg-red-400"
              />
            )}
            <StatRow
              label="Med adherence"
              value={
                data.key_averages.medication_adherence_pct != null
                  ? `${data.key_averages.medication_adherence_pct.toFixed(0)}%`
                  : "No data"
              }
              dotColor="bg-emerald-400"
            />
          </div>
        </div>

        {/* Col 2 — Wearable Data */}
        <div className="flex-1 min-w-[180px] rounded-xl bg-gray-50 border border-gray-100 p-4">
          <p className="text-sm font-semibold text-gray-400 uppercase tracking-wide mb-3">
            Wearable Data
          </p>
          {!hasWearableAverages ? (
            <p className="text-base text-gray-400 italic">No wearable data imported</p>
          ) : (
            <div className="space-y-2">
              {data.wearable_averages.resting_hr != null && (
                <StatRow
                  label="Resting HR"
                  value={`${Math.round(data.wearable_averages.resting_hr)} bpm`}
                  dotColor="bg-rose-400"
                />
              )}
              {data.wearable_averages.hrv_ms != null && (
                <StatRow
                  label="HRV"
                  value={`${data.wearable_averages.hrv_ms.toFixed(1)} ms`}
                  dotColor="bg-purple-400"
                />
              )}
              {data.wearable_averages.spo2_pct != null && (
                <StatRow
                  label="SpO₂"
                  value={`${data.wearable_averages.spo2_pct.toFixed(1)}%`}
                  dotColor="bg-sky-400"
                />
              )}
              {data.wearable_averages.avg_daily_steps != null && (
                <StatRow
                  label="Avg steps"
                  value={`${Math.round(data.wearable_averages.avg_daily_steps).toLocaleString()}/day`}
                  dotColor="bg-emerald-400"
                />
              )}
            </div>
          )}
        </div>

        {/* Col 3 — Symptoms Logged */}
        <div className="flex-1 min-w-[180px] rounded-xl bg-gray-50 border border-gray-100 p-4">
          <p className="text-sm font-semibold text-gray-400 uppercase tracking-wide mb-3">
            Symptoms Logged
          </p>
          {data.symptom_frequency.length === 0 ? (
            <p className="text-base text-gray-400 italic">No symptoms reported this period</p>
          ) : (
            <div className="space-y-2">
              {data.symptom_frequency.map((s) => (
                <div key={s.symptom} className="flex items-center gap-2">
                  <span className="w-28 truncate text-sm text-gray-600">{s.symptom}</span>
                  <div className="flex-1 bg-gray-200 rounded-full h-1.5">
                    <div
                      className="bg-rose-400 h-1.5 rounded-full"
                      style={{ width: `${(s.count / maxSymptomCount) * 100}%` }}
                    />
                  </div>
                  <span className="text-sm text-gray-500 w-4 text-right">{s.count}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ── Section C: Health Timeline ────────────────────────────────────── */}
      <div className="report-chart-card rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
        <p className="text-base font-semibold text-gray-700 mb-1">Health Timeline</p>
        {chartData.vitalPoints.length === 0 ? (
          <p className="text-base text-gray-400 py-6 text-center">No data in this date range</p>
        ) : (
          <>
            <ResponsiveContainer width="100%" height={200}>
              <ComposedChart
                data={gappedTimeline}
                margin={{ top: 4, right: hasRHR ? 52 : 8, bottom: 0, left: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis
                  dataKey="timestamp"
                  type="number"
                  scale="time"
                  domain={["dataMin", "dataMax"]}
                  tickFormatter={fmtVital}
                  tick={{ fontSize: 10 }}
                  tickLine={false}
                  minTickGap={50}
                />
                <YAxis
                  yAxisId="left"
                  domain={[0, 10]}
                  tick={{ fontSize: 10 }}
                  tickLine={false}
                  width={24}
                />
                {hasRHR && (
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    domain={["auto", "auto"]}
                    tick={{ fontSize: 10 }}
                    tickLine={false}
                    unit=" bpm"
                    width={52}
                  />
                )}
                <Tooltip
                  contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid #e5e7eb" }}
                  labelFormatter={(ts) => fullDateLabel(ts as number)}
                />
                <Legend
                  iconType="plainline"
                  iconSize={12}
                  wrapperStyle={{ fontSize: 11 }}
                />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="energy"
                  stroke="#f43f5e"
                  dot={checkInDot("#f43f5e", dotRadius)}
                  activeDot={{ r: 6 }}
                  name="Energy"
                  connectNulls={false}
                  strokeWidth={1.5}
                />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="stress"
                  stroke="#f97316"
                  dot={checkInDot("#f97316", dotRadius)}
                  activeDot={{ r: 6 }}
                  name="Stress"
                  connectNulls={false}
                  strokeWidth={1.5}
                />
                {hasRHR && (
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="resting_hr"
                    stroke="#3b82f6"
                    dot={false}
                    activeDot={{ r: 5 }}
                    name="Resting HR"
                    connectNulls={false}
                    strokeWidth={1.5}
                  />
                )}
                {/* Invisible line used only to render triangle markers on symptom days */}
                <Line
                  yAxisId="left"
                  dataKey="symptomDot"
                  dot={<TriangleDot />}
                  activeDot={false}
                  stroke="none"
                  strokeWidth={0}
                  isAnimationActive={false}
                  legendType="circle"
                  name="Symptom day"
                  connectNulls={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
            {hasRHR ? <MixedNote /> : <CheckInNote />}
          </>
        )}
      </div>

      {/* ── Section D: Concerns + Positive Findings ──────────────────────── */}
      <div className="report-print-card rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div className="border-l-4 border-rose-400 pl-4">
            <p className="text-base font-semibold text-gray-700 mb-2">Concerns</p>
            {data.notable_concerns.length === 0 ? (
              <p className="text-base text-gray-400">No notable concerns flagged</p>
            ) : (
              <ul className="space-y-1">
                {data.notable_concerns.map((c, i) => (
                  <li key={i} className="text-base text-gray-700">• {c}</li>
                ))}
              </ul>
            )}
          </div>
          <div className="border-l-4 border-emerald-400 pl-4">
            <p className="text-base font-semibold text-gray-700 mb-2">Positive Findings</p>
            {data.positive_findings.length === 0 ? (
              <p className="text-base text-gray-400">None flagged</p>
            ) : (
              <ul className="space-y-1">
                {data.positive_findings.map((f, i) => (
                  <li key={i} className="text-base text-gray-700">• {f}</li>
                ))}
              </ul>
            )}
          </div>
        </div>
        <p className="mt-5 text-sm text-gray-400 italic">
          Generated by Know by Heart · AI-assisted summary · Not a medical diagnosis · Review with
          your cardiologist
        </p>
      </div>

      {/* ── Supporting charts toggle ──────────────────────────────────────── */}
      <div className="print-hide">
        <button
          onClick={() => setShowSupportingCharts((v) => !v)}
          className="text-base text-gray-500 hover:text-gray-700 underline underline-offset-2 transition-colors"
        >
          {showSupportingCharts ? "Hide supporting charts ▴" : "Show supporting charts ▾"}
        </button>
      </div>

      {/* ── Section E: Supporting Charts ─────────────────────────────────── */}
      <div className={`print-hide space-y-4 ${showSupportingCharts ? "" : "hidden"}`}>
        <p className="text-base font-semibold text-gray-500 uppercase tracking-wide print:pt-6">
          Supporting Charts
        </p>

        {/* Sleep hours */}
        <SupportingChartCard title="Sleep Hours">
          {chartData.vitalPoints.length === 0 ? (
            <p className="text-base text-gray-400 py-4 text-center">No data in this date range</p>
          ) : (
            <>
              <ResponsiveContainer width="100%" height={160}>
                <LineChart
                  data={gappedVitals}
                  margin={{ top: 4, right: 8, bottom: 0, left: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis
                    dataKey="timestamp"
                    type="number"
                    scale="time"
                    domain={["dataMin", "dataMax"]}
                    tickFormatter={fmtVital}
                    tick={{ fontSize: 10 }}
                    tickLine={false}
                    minTickGap={50}
                  />
                  <YAxis
                    domain={[0, 12]}
                    tick={{ fontSize: 10 }}
                    tickLine={false}
                    width={24}
                    unit="h"
                  />
                  <Tooltip
                    contentStyle={{ fontSize: 12, borderRadius: 8 }}
                    labelFormatter={(ts) => fullDateLabel(ts as number)}
                  />
                  <Line
                    type="monotone"
                    dataKey="sleep"
                    stroke="#06b6d4"
                    dot={checkInDot("#06b6d4", dotRadius)}
                    activeDot={{ r: 6 }}
                    name="Sleep"
                    strokeWidth={1.5}
                    connectNulls={false}
                  />
                </LineChart>
              </ResponsiveContainer>
              <CheckInNote />
            </>
          )}
        </SupportingChartCard>

        {/* Blood Pressure */}
        {hasBP && (
          <SupportingChartCard title="Blood Pressure">
            <ResponsiveContainer width="100%" height={160}>
              <LineChart
                data={gappedVitals}
                margin={{ top: 4, right: 8, bottom: 0, left: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis
                  dataKey="timestamp"
                  type="number"
                  scale="time"
                  domain={["dataMin", "dataMax"]}
                  tickFormatter={fmtVital}
                  tick={{ fontSize: 10 }}
                  tickLine={false}
                  minTickGap={50}
                />
                <YAxis
                  domain={["auto", "auto"]}
                  tick={{ fontSize: 10 }}
                  tickLine={false}
                  width={36}
                  unit=" mmHg"
                />
                <Tooltip
                  contentStyle={{ fontSize: 12, borderRadius: 8 }}
                  labelFormatter={(ts) => fullDateLabel(ts as number)}
                />
                <Legend
                  iconType="plainline"
                  iconSize={12}
                  wrapperStyle={{ fontSize: 11 }}
                />
                <Line
                  type="monotone"
                  dataKey="bp_systolic"
                  stroke="#ef4444"
                  dot={checkInDot("#ef4444", dotRadius)}
                  activeDot={{ r: 6 }}
                  name="Systolic"
                  strokeWidth={1.5}
                  connectNulls={false}
                />
                <Line
                  type="monotone"
                  dataKey="bp_diastolic"
                  stroke="#fca5a5"
                  dot={checkInDot("#fca5a5", dotRadius)}
                  activeDot={{ r: 6 }}
                  name="Diastolic"
                  strokeWidth={1.5}
                  connectNulls={false}
                />
              </LineChart>
            </ResponsiveContainer>
            <CheckInNote />
          </SupportingChartCard>
        )}

        {/* HRV */}
        {hasHRV && (
          <SupportingChartCard title="Heart Rate Variability (HRV)">
            <ResponsiveContainer width="100%" height={160}>
              <LineChart
                data={chartData.wearableData}
                margin={{ top: 4, right: 8, bottom: 0, left: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis
                  dataKey="timestamp"
                  type="number"
                  scale="time"
                  domain={["dataMin", "dataMax"]}
                  tickFormatter={fmtWearable}
                  tick={{ fontSize: 10 }}
                  tickLine={false}
                  minTickGap={50}
                />
                <YAxis
                  domain={["auto", "auto"]}
                  tick={{ fontSize: 10 }}
                  tickLine={false}
                  width={32}
                  unit=" ms"
                />
                <Tooltip
                  contentStyle={{ fontSize: 12, borderRadius: 8 }}
                  labelFormatter={(ts) => fullDateLabel(ts as number)}
                />
                <Line
                  type="monotone"
                  dataKey="hrv_ms"
                  stroke="#a855f7"
                  dot={false}
                  activeDot={{ r: 5 }}
                  name="HRV"
                  strokeWidth={1.5}
                  connectNulls={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </SupportingChartCard>
        )}

        {/* Medication adherence summary — not a time-series, no chart changes */}
        <SupportingChartCard title="Medication Adherence">
          {data.key_averages.medication_adherence_pct != null ? (
            <div className="flex items-center gap-4 py-3">
              <div className="text-lg font-bold text-emerald-600">
                {data.key_averages.medication_adherence_pct.toFixed(0)}%
              </div>
              <div className="flex-1 bg-gray-200 rounded-full h-3">
                <div
                  className="bg-emerald-500 h-3 rounded-full transition-all"
                  style={{
                    width: `${Math.min(data.key_averages.medication_adherence_pct, 100)}%`,
                  }}
                />
              </div>
              <span className="text-base text-gray-500">of days</span>
            </div>
          ) : (
            <p className="text-base text-gray-400 italic py-3">No adherence data recorded</p>
          )}
        </SupportingChartCard>
      </div>
    </div>
  );
}
