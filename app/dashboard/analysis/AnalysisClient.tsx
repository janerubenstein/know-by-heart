"use client";

// AnalysisClient — period-based correlation explorer.
// Each check-in "covers" the days since the previous check-in.
// Wearable metrics are averaged over that same period for alignment.

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { CheckIn, WearableRow } from "@/lib/types";
import {
  ComposedChart,
  Line,
  Scatter,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";

// ─── Metric definitions ───────────────────────────────────────────────────────

type MetricSource = "check_in" | "wearable";

type MetricDef = {
  id: string;
  label: string;
  source: MetricSource;
  unit: string;
};

const CHECK_IN_METRICS: MetricDef[] = [
  { id: "energy_level",             label: "Energy level",             source: "check_in", unit: "/10"   },
  { id: "stress_level",             label: "Stress level",             source: "check_in", unit: "/10"   },
  { id: "mood",                      label: "Mood",                     source: "check_in", unit: "/10"   },
  { id: "sleep_hours",              label: "Sleep hours",              source: "check_in", unit: "h"     },
  { id: "blood_pressure_systolic",  label: "Systolic blood pressure",  source: "check_in", unit: " mmHg" },
  { id: "blood_pressure_diastolic", label: "Diastolic blood pressure", source: "check_in", unit: " mmHg" },
  { id: "weight_lbs",               label: "Weight",                   source: "check_in", unit: " lbs"  },
  { id: "sodium_intake",            label: "Sodium intake",            source: "check_in", unit: ""      },
];

const WEARABLE_METRICS: MetricDef[] = [
  { id: "resting_heart_rate", label: "Resting heart rate",  source: "wearable", unit: " bpm" },
  { id: "hrv_ms",             label: "HRV",                 source: "wearable", unit: " ms"  },
  { id: "oxygen_saturation",  label: "Blood oxygen (SpO2)", source: "wearable", unit: "%"    },
  { id: "step_count",         label: "Daily steps",         source: "wearable", unit: ""     },
  { id: "flights_climbed",    label: "Flights climbed",     source: "wearable", unit: ""     },
];

const SODIUM_MAP: Record<string, number> = { low: 1, moderate: 2, high: 3 };

// ─── Preset quick questions ───────────────────────────────────────────────────

const PRESETS = [
  {
    label: "Sleep vs Mood",
    subtitle: "Do you feel better after periods of more sleep?",
    x: "sleep_hours",
    y: "mood",
  },
  {
    label: "Stress vs Heart Rate",
    subtitle: "Does your resting HR rise during stressful periods?",
    x: "stress_level",
    y: "resting_heart_rate",
  },
  {
    label: "Sleep vs Energy",
    subtitle: "How does sleep affect your energy over time?",
    x: "sleep_hours",
    y: "energy_level",
  },
  {
    label: "HRV vs Mood",
    subtitle: "Does your HRV reflect how you're feeling?",
    x: "hrv_ms",
    y: "mood",
  },
];

// ─── Date helpers ─────────────────────────────────────────────────────────────

function isoToDateKey(iso: string): string {
  return iso.substring(0, 10);
}

function addDays(dateKey: string, n: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().substring(0, 10);
}

// Inclusive day count between two YYYY-MM-DD strings
function daysBetween(start: string, end: string): number {
  const a = new Date(start + "T12:00:00Z").getTime();
  const b = new Date(end + "T12:00:00Z").getTime();
  return Math.max(1, Math.round((b - a) / 86_400_000) + 1);
}

function formatDateKey(dateKey: string | null | undefined): string {
  if (!dateKey || typeof dateKey !== "string" || !dateKey.includes("-")) return "—";
  const [y, m, d] = dateKey.split("-").map(Number);
  if (!y || !m || !d) return "—";
  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

// ─── Value extractors ─────────────────────────────────────────────────────────

function getCheckInValue(row: CheckIn, def: MetricDef): number | null {
  if (def.id === "sodium_intake") {
    return row.sodium_intake ? (SODIUM_MAP[row.sodium_intake] ?? null) : null;
  }
  return (row as unknown as Record<string, number | null>)[def.id] ?? null;
}

// Average all wearable readings of a given metric within [start, end] (YYYY-MM-DD)
function getWearableAvgInRange(
  byDate: Record<string, WearableRow>,
  def: MetricDef,
  start: string,
  end: string
): number | null {
  const vals: number[] = [];
  let cur = start;
  while (cur <= end) {
    const row = byDate[cur];
    if (row) {
      const v = (row as unknown as Record<string, number | null>)[def.id];
      if (v != null) vals.push(v);
    }
    cur = addDays(cur, 1);
  }
  if (vals.length === 0) return null;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

// ─── Statistics ───────────────────────────────────────────────────────────────

// Pearson r weighted by period length
function weightedPearson(xs: number[], ys: number[], ws: number[]): number | null {
  const n = xs.length;
  if (n < 2) return null;
  const wSum = ws.reduce((a, b) => a + b, 0);
  if (wSum === 0) return null;
  const mx = xs.reduce((s, x, i) => s + x * ws[i], 0) / wSum;
  const my = ys.reduce((s, y, i) => s + y * ws[i], 0) / wSum;
  let cov = 0, varX = 0, varY = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx;
    const dy = ys[i] - my;
    cov  += ws[i] * dx * dy;
    varX += ws[i] * dx * dx;
    varY += ws[i] * dy * dy;
  }
  const denom = Math.sqrt(varX * varY);
  return denom === 0 ? null : cov / denom;
}

// Ordinary-least-squares regression for trend line
function linearRegression(xs: number[], ys: number[]): { slope: number; intercept: number } {
  const n = xs.length;
  const sumX = xs.reduce((a, b) => a + b, 0);
  const sumY = ys.reduce((a, b) => a + b, 0);
  const sumXY = xs.reduce((acc, x, i) => acc + x * ys[i], 0);
  const sumX2 = xs.reduce((acc, x) => acc + x * x, 0);
  const denom = n * sumX2 - sumX * sumX;
  const slope = denom === 0 ? 0 : (n * sumXY - sumX * sumY) / denom;
  const intercept = (sumY - slope * sumX) / n;
  return { slope, intercept };
}

function interpretR(r: number, xLabel: string, yLabel: string): string {
  const x = xLabel.toLowerCase();
  const y = yLabel.toLowerCase();
  if (r > 0.6)  return `Strong positive relationship — during periods when ${x} is higher, ${y} tends to be higher too.`;
  if (r > 0.3)  return `Moderate positive relationship — ${x} and ${y} tend to rise and fall together.`;
  if (r < -0.6) return `Strong negative relationship — during periods when ${x} is higher, ${y} tends to be lower.`;
  if (r < -0.3) return `Moderate negative relationship — ${x} and ${y} tend to move in opposite directions.`;
  return "Weak or no clear relationship between these metrics in this time period.";
}

// ─── Types ────────────────────────────────────────────────────────────────────

// One data point per check-in period for scatter + correlation
type PeriodPoint = {
  periodStart: string;
  periodEnd: string;
  midpointDate: string;
  midpointDisplay: string;
  daysInPeriod: number;
  x: number;
  y: number;
  maxDays: number;
  index: number;
  total: number;
};

// One entry per calendar day for the time-series chart
type TimeSeriesPoint = {
  date: string;
  displayDate: string;
  timestamp: number;          // Unix ms — used for time-scaled x-axis
  xStep: number | null;       // check-in value held for ≤ 3 days after CI; null breaks the line
  yStep: number | null;
  xDaily: number | null;      // raw daily wearable reading
  yDaily: number | null;
  xPeriodDot: number | null;  // wearable period-avg, placed only at midpoint dates
  yPeriodDot: number | null;
  isCheckIn: boolean;
};

type AnalysisResult = {
  periods: PeriodPoint[];
  timeSeries: TimeSeriesPoint[];
  xSource: MetricSource;
  ySource: MetricSource;
  totalDaysCovered: number;
};

type ErrorCode = "checkin_empty" | "wearable_empty" | "insufficient_overlap" | string;

// ─── Custom tooltip: time-series chart ───────────────────────────────────────

function TimeTooltip({
  active, payload, xDef, yDef,
}: {
  active?: boolean;
  payload?: Array<{ dataKey: string; value: number | null; payload: TimeSeriesPoint; color: string }>;
  label?: number; // now a timestamp — use tp.displayDate instead
  xDef: MetricDef;
  yDef: MetricDef;
}) {
  if (!active || !payload?.length) return null;
  const tp = payload[0]?.payload;
  if (!tp) return null;

  type Item = { label: string; value: number; unit: string; color: string; note?: string };
  const items: Item[] = [];

  const xVal = tp.xStep ?? tp.xPeriodDot ?? tp.xDaily;
  if (xVal != null) {
    items.push({
      label: xDef.label, value: xVal, unit: xDef.unit, color: "#f43f5e",
      note: tp.xPeriodDot != null ? "period avg" : tp.isCheckIn && xDef.source === "check_in" ? "check-in" : undefined,
    });
  }

  const yVal = tp.yStep ?? tp.yPeriodDot ?? tp.yDaily;
  if (yVal != null) {
    items.push({
      label: yDef.label, value: yVal, unit: yDef.unit, color: "#8b5cf6",
      note: tp.yPeriodDot != null ? "period avg" : tp.isCheckIn && yDef.source === "check_in" ? "check-in" : undefined,
    });
  }

  if (items.length === 0) return null;
  return (
    <div className="rounded-xl border border-gray-100 bg-white px-4 py-3 shadow-md text-sm">
      <p className="font-medium text-gray-700 mb-1.5">{tp.displayDate}</p>
      {items.map((item) => (
        <div key={item.label} className="flex items-center gap-2 mb-0.5">
          <span className="w-2 h-2 rounded-full shrink-0" style={{ background: item.color }} />
          <span className="text-gray-500">{item.label}{item.note ? ` (${item.note})` : ""}</span>
          <span className="font-semibold text-gray-800 ml-auto pl-3">
            {item.value.toFixed(1)}{item.unit}
          </span>
        </div>
      ))}
    </div>
  );
}

// ─── Custom tooltip: scatter chart ───────────────────────────────────────────

function ScatterTooltip({
  active, payload, xDef, yDef,
}: {
  active?: boolean;
  payload?: Array<{ payload: PeriodPoint }>;
  xDef: MetricDef;
  yDef: MetricDef;
}) {
  if (!active || !payload?.length) return null;
  const d = payload[0]?.payload;
  // Trend-line points only have x/y; skip them
  if (!d || !d.periodStart || !d.periodEnd) return null;
  return (
    <div className="rounded-xl border border-gray-100 bg-white px-4 py-3 shadow-md text-sm space-y-1">
      <p className="font-medium text-gray-700">
        {formatDateKey(d.periodStart)} – {formatDateKey(d.periodEnd)}
      </p>
      <p className="text-gray-400">
        {d.daysInPeriod} day{d.daysInPeriod !== 1 ? "s" : ""} · midpoint {d.midpointDisplay}
      </p>
      <div className="border-t border-gray-100 pt-1 space-y-0.5">
        <p className="text-gray-600">
          {xDef.label}:{" "}
          <span className="font-semibold text-gray-800">
            {d.x.toFixed(1)}{xDef.unit}
          </span>
        </p>
        <p className="text-gray-600">
          {yDef.label}:{" "}
          <span className="font-semibold text-gray-800">
            {d.y.toFixed(1)}{yDef.unit}
          </span>
        </p>
      </div>
    </div>
  );
}

// ─── Custom scatter dot: size ∝ period length, opacity = recency ──────────────

function PeriodDot(props: {
  cx?: number;
  cy?: number;
  payload?: PeriodPoint;
}) {
  const { cx = 0, cy = 0, payload } = props;
  if (!payload) return <g />;
  const { daysInPeriod, maxDays, index, total } = payload;
  const minR = 5, maxR = 14;
  const r = minR + (maxR - minR) * Math.min(daysInPeriod / Math.max(maxDays, 1), 1);
  const opacity = total <= 1 ? 0.85 : 0.25 + 0.75 * (index / (total - 1));
  return (
    <circle
      cx={cx} cy={cy} r={r}
      fill={`rgba(244, 63, 94, ${opacity.toFixed(2)})`}
      stroke="rgba(255,255,255,0.85)"
      strokeWidth={1.5}
    />
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function AnalysisClient({
  userId,
  hasWearables,
}: {
  userId: string;
  hasWearables: boolean;
}) {
  const allMetrics = hasWearables
    ? [...CHECK_IN_METRICS, ...WEARABLE_METRICS]
    : CHECK_IN_METRICS;

  const [xMetricId, setXMetricId] = useState("sleep_hours");
  const [yMetricId, setYMetricId] = useState("energy_level");
  const [daysBack, setDaysBack]   = useState(90);
  const [loading, setLoading]     = useState(false);
  const [result, setResult]       = useState<AnalysisResult | null>(null);
  const [errorCode, setErrorCode] = useState<ErrorCode | null>(null);

  const xDef = allMetrics.find((m) => m.id === xMetricId) ?? CHECK_IN_METRICS[3];
  const yDef = allMetrics.find((m) => m.id === yMetricId) ?? CHECK_IN_METRICS[0];
  const sameMetric = xMetricId === yMetricId;

  const activePreset = PRESETS.find((p) => p.x === xMetricId && p.y === yMetricId);

  function applyPreset(preset: (typeof PRESETS)[number]) {
    const ids = allMetrics.map((m) => m.id);
    if (!ids.includes(preset.x) || !ids.includes(preset.y)) return;
    setXMetricId(preset.x);
    setYMetricId(preset.y);
    setResult(null);
    setErrorCode(null);
  }

  // ── Data fetch + period alignment ──────────────────────────────────────────
  async function generate() {
    if (sameMetric) return;
    setLoading(true);
    setErrorCode(null);
    setResult(null);

    try {
      const supabase = createClient();

      const since = new Date();
      since.setDate(since.getDate() - daysBack);
      const sinceDate = isoToDateKey(since.toISOString());
      const sinceISO  = since.toISOString();
      const todayDate = isoToDateKey(new Date().toISOString());

      const needsCheckIn  = xDef.source === "check_in" || yDef.source === "check_in";
      const needsWearable = xDef.source === "wearable"  || yDef.source === "wearable";

      // ── Fetch check-ins ──────────────────────────────────────────────────
      const { data: ciData, error: ciError } = await supabase
        .from("check_ins")
        .select("*")
        .eq("user_id", userId)
        .gte("created_at", sinceISO)
        .order("created_at", { ascending: true });
      if (ciError) throw new Error(ciError.message);

      const checkIns = (ciData ?? []) as unknown as CheckIn[];
      console.log("[analysis] user:", userId, "daysBack:", daysBack, "check-ins found:", checkIns.length);
      if (needsCheckIn && checkIns.length === 0) {
        setErrorCode("checkin_empty");
        return;
      }

      // ── Fetch wearable data ──────────────────────────────────────────────
      const wearableByDate: Record<string, WearableRow> = {};
      if (needsWearable) {
        const { data: wData, error: wError } = await supabase
          .from("wearable_data_resolved")
          .select("*")
          .eq("user_id", userId)
          .gte("date", sinceDate)
          .order("date", { ascending: true });
        if (wError) throw new Error(wError.message);
        for (const row of wData ?? []) wearableByDate[row.date] = row as WearableRow;

        console.log("[analysis] wearable rows found:", Object.keys(wearableByDate).length, "since:", sinceDate);

        if (Object.keys(wearableByDate).length === 0) {
          setErrorCode("wearable_empty");
          return;
        }
      }

      // ── Both wearable: fall back to daily matching ───────────────────────
      if (!needsCheckIn) {
        const dates = Object.keys(wearableByDate).sort();
        const periods: PeriodPoint[] = [];
        for (let i = 0; i < dates.length; i++) {
          const d = dates[i];
          const row = wearableByDate[d];
          const xVal = (row as unknown as Record<string, number | null>)[xDef.id] ?? null;
          const yVal = (row as unknown as Record<string, number | null>)[yDef.id] ?? null;
          if (xVal == null || yVal == null) continue;
          periods.push({
            periodStart: d, periodEnd: d,
            midpointDate: d, midpointDisplay: formatDateKey(d),
            daysInPeriod: 1, x: xVal, y: yVal,
            maxDays: 1, index: i, total: dates.length,
          });
        }
        if (periods.length < 4) { setErrorCode("insufficient_overlap"); return; }

        const timeSeries: TimeSeriesPoint[] = dates.map((d) => {
          const row = wearableByDate[d];
          const [dy, dm, dd] = d.split("-").map(Number);
          return {
            date: d,
            displayDate: formatDateKey(d),
            timestamp: new Date(dy, dm - 1, dd).getTime(),
            xStep: null, yStep: null,
            xDaily: row ? ((row as unknown as Record<string, number | null>)[xDef.id] ?? null) : null,
            yDaily: row ? ((row as unknown as Record<string, number | null>)[yDef.id] ?? null) : null,
            xPeriodDot: null, yPeriodDot: null,
            isCheckIn: false,
          };
        });

        const total = periods.length;
        setResult({
          periods: periods.map((p, i) => ({ ...p, index: i, total })),
          timeSeries,
          xSource: "wearable", ySource: "wearable",
          totalDaysCovered: dates.length,
        });
        return;
      }

      // ── Period-based approach (at least one check-in metric) ─────────────

      // One check-in just before the window to anchor the first period
      const { data: prevCIData } = await supabase
        .from("check_ins")
        .select("created_at")
        .eq("user_id", userId)
        .lt("created_at", sinceISO)
        .order("created_at", { ascending: false })
        .limit(1)
        .single();

      const prevCIDateKey = prevCIData ? isoToDateKey(prevCIData.created_at) : null;

      // Deduplicate: one check-in per calendar day (keep first)
      const checkInByDate: Record<string, CheckIn> = {};
      for (const ci of checkIns) {
        const d = isoToDateKey(ci.created_at);
        if (!checkInByDate[d]) checkInByDate[d] = ci;
      }
      const checkInDates = Object.keys(checkInByDate).sort();

      // Build periods
      const rawPeriods: PeriodPoint[] = [];
      for (let i = 0; i < checkInDates.length; i++) {
        const ciDate = checkInDates[i];

        // Period start: day after previous check-in, clipped to window start
        const rawStart = i === 0
          ? (prevCIDateKey ? addDays(prevCIDateKey, 1) : sinceDate)
          : addDays(checkInDates[i - 1], 1);
        const periodStart = rawStart < sinceDate ? sinceDate : rawStart;
        const periodEnd   = ciDate;
        if (periodStart > periodEnd) continue;

        const daysInPeriod = daysBetween(periodStart, periodEnd);
        const midpointDate = addDays(periodStart, Math.floor((daysInPeriod - 1) / 2));

        const ci = checkInByDate[ciDate];
        const xVal = xDef.source === "check_in"
          ? getCheckInValue(ci, xDef)
          : getWearableAvgInRange(wearableByDate, xDef, periodStart, periodEnd);
        const yVal = yDef.source === "check_in"
          ? getCheckInValue(ci, yDef)
          : getWearableAvgInRange(wearableByDate, yDef, periodStart, periodEnd);

        if (xVal == null || yVal == null) continue;

        rawPeriods.push({
          periodStart, periodEnd,
          midpointDate, midpointDisplay: formatDateKey(midpointDate),
          daysInPeriod, x: xVal, y: yVal,
          maxDays: 0, index: 0, total: 0,
        });
      }

      console.log("[analysis] valid paired periods:", rawPeriods.length, "x:", xDef.id, "y:", yDef.id);
      if (rawPeriods.length < 4) { setErrorCode("insufficient_overlap"); return; }

      const maxDays = Math.max(...rawPeriods.map((p) => p.daysInPeriod));
      const total   = rawPeriods.length;
      const periods = rawPeriods.map((p, i) => ({ ...p, maxDays, index: i, total }));

      // Build daily time-series spanning [sinceDate, today].
      //
      // Gap-breaking rule for check-in metrics: forward-fill the CI value for
      // at most 2 days after each CI (so the line visually covers Days 0–2 = 3
      // total, which is the "≤ 3 day gap" threshold). On day 3+ after a CI the
      // value becomes null, breaking the line until the next CI.
      // Wearable daily lines use the raw reading and naturally break when data
      // is missing — no special fill logic needed.
      const timeSeries: TimeSeriesPoint[] = [];
      let lastCIDate: string | null = null;
      let lastCIXVal: number | null = null;
      let lastCIYVal: number | null = null;
      let cur = sinceDate;
      while (cur <= todayDate) {
        const ci    = checkInByDate[cur];
        const wRow  = wearableByDate[cur];
        const isCI  = !!ci;

        // Update CI fill state on check-in days
        if (isCI) {
          lastCIDate = cur;
          if (xDef.source === "check_in") lastCIXVal = getCheckInValue(ci, xDef);
          if (yDef.source === "check_in") lastCIYVal = getCheckInValue(ci, yDef);
        }

        // Days since last CI — determines whether we still show a filled value
        const daysAfterLastCI = lastCIDate
          ? Math.round(
              (new Date(cur + "T12:00:00Z").getTime() -
                new Date(lastCIDate + "T12:00:00Z").getTime()) /
                86400000
            )
          : 999;

        // Fill check-in value for up to 2 post-CI days (3-day window total)
        const xStep =
          xDef.source === "check_in"
            ? daysAfterLastCI <= 2
              ? lastCIXVal
              : null
            : null;
        const yStep =
          yDef.source === "check_in"
            ? daysAfterLastCI <= 2
              ? lastCIYVal
              : null
            : null;

        const xDaily = xDef.source === "wearable" && wRow
          ? ((wRow as unknown as Record<string, number | null>)[xDef.id] ?? null)
          : null;
        const yDaily = yDef.source === "wearable" && wRow
          ? ((wRow as unknown as Record<string, number | null>)[yDef.id] ?? null)
          : null;

        // Period-avg dots placed at each period's midpoint date
        const matchingPeriod = periods.find((p) => p.midpointDate === cur);
        const xPeriodDot = xDef.source === "wearable" && matchingPeriod ? matchingPeriod.x : null;
        const yPeriodDot = yDef.source === "wearable" && matchingPeriod ? matchingPeriod.y : null;

        timeSeries.push({
          date: cur,
          displayDate: formatDateKey(cur),
          timestamp: new Date(cur + "T12:00:00Z").getTime(),
          xStep, yStep,
          xDaily, yDaily,
          xPeriodDot, yPeriodDot,
          isCheckIn: isCI,
        });
        cur = addDays(cur, 1);
      }

      setResult({
        periods,
        timeSeries,
        xSource: xDef.source,
        ySource: yDef.source,
        totalDaysCovered: periods.reduce((s, p) => s + p.daysInPeriod, 0),
      });

    } catch (e) {
      setErrorCode(e instanceof Error ? e.message : "An unexpected error occurred.");
    } finally {
      setLoading(false);
    }
  }

  // ── Derived chart values ───────────────────────────────────────────────────

  const periods = result?.periods ?? [];
  const xs = periods.map((p) => p.x);
  const ys = periods.map((p) => p.y);
  const ws = periods.map((p) => p.daysInPeriod);

  const r = xs.length >= 4 ? weightedPearson(xs, ys, ws) : null;

  // Trend line for scatter (two-point OLS)
  const trendLineData: { x: number; y: number }[] = [];
  if (xs.length >= 2) {
    const { slope, intercept } = linearRegression(xs, ys);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    trendLineData.push(
      { x: minX, y: slope * minX + intercept },
      { x: maxX, y: slope * maxX + intercept }
    );
  }

  const timeSeries = result?.timeSeries ?? [];

  // Compute time range from the series for the tick formatter
  const tsRangeMs =
    timeSeries.length >= 2
      ? timeSeries[timeSeries.length - 1].timestamp - timeSeries[0].timestamp
      : 30 * 24 * 60 * 60 * 1000;

  const fmtTick =
    tsRangeMs > 90 * 24 * 60 * 60 * 1000
      ? (ts: number) =>
          new Date(ts).toLocaleDateString("en-US", { month: "short", year: "numeric" })
      : (ts: number) =>
          new Date(ts).toLocaleDateString("en-US", { month: "short", day: "numeric" });

  // Subtitle: describe the chart layout to the user
  const timeSeriesSubtitle = (() => {
    if (!result) return "";
    const { xSource, ySource } = result;
    if (xSource === "check_in" && ySource === "check_in")
      return "Stepped lines — each step starts at your check-in date and holds until the next";
    if (xSource === "wearable" && ySource === "wearable")
      return "Daily wearable readings for both metrics";
    return "Stepped line = check-in value · light line = daily wearable · bold dots = period average";
  })();

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6">

      {/* ── Preset quick questions ──────────────────────────────────────── */}
      <div>
        <p className="text-base font-semibold uppercase tracking-wider text-gray-400 mb-3">
          Quick questions
        </p>
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((preset) => {
            const ids       = allMetrics.map((m) => m.id);
            const available = ids.includes(preset.x) && ids.includes(preset.y);
            const isActive  = xMetricId === preset.x && yMetricId === preset.y;
            return (
              <button
                key={preset.label}
                onClick={() => applyPreset(preset)}
                disabled={!available}
                className={[
                  "rounded-full px-4 py-3 text-lg font-medium border transition-all",
                  !available
                    ? "bg-gray-100 text-gray-300 border-transparent cursor-not-allowed"
                    : isActive
                    ? "bg-rose-500 text-white border-rose-500"
                    : "bg-rose-50 text-rose-600 border-rose-200 hover:bg-rose-100",
                ].join(" ")}
              >
                {preset.label}
              </button>
            );
          })}
          {!hasWearables && (
            <span className="self-center text-sm text-gray-400 ml-1">
              ·{" "}
              <a href="/dashboard/wearables" className="underline hover:text-gray-600">
                Import wearables
              </a>{" "}
              to unlock more presets
            </span>
          )}
        </div>

        {/* Active preset subtitle */}
        {activePreset && (
          <p className="text-base text-gray-500 italic mt-2">{activePreset.subtitle}</p>
        )}
      </div>

      {/* ── Metric selectors + date range + generate ──────────────────── */}
      <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm space-y-5">

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-base font-semibold uppercase tracking-wide text-gray-500 mb-1.5">
              X-axis metric
            </label>
            <select
              value={xMetricId}
              onChange={(e) => { setXMetricId(e.target.value); setResult(null); setErrorCode(null); }}
              className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-lg text-gray-800 focus:border-rose-300 focus:outline-none focus:ring-2 focus:ring-rose-100"
            >
              <optgroup label="Check-in data">
                {CHECK_IN_METRICS.map((m) => (
                  <option key={m.id} value={m.id}>{m.label}</option>
                ))}
              </optgroup>
              {hasWearables && (
                <optgroup label="Wearable data">
                  {WEARABLE_METRICS.map((m) => (
                    <option key={m.id} value={m.id}>{m.label}</option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>

          <div>
            <label className="block text-base font-semibold uppercase tracking-wide text-gray-500 mb-1.5">
              Y-axis metric
            </label>
            <select
              value={yMetricId}
              onChange={(e) => { setYMetricId(e.target.value); setResult(null); setErrorCode(null); }}
              className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-lg text-gray-800 focus:border-rose-300 focus:outline-none focus:ring-2 focus:ring-rose-100"
            >
              <optgroup label="Check-in data">
                {CHECK_IN_METRICS.map((m) => (
                  <option key={m.id} value={m.id}>{m.label}</option>
                ))}
              </optgroup>
              {hasWearables && (
                <optgroup label="Wearable data">
                  {WEARABLE_METRICS.map((m) => (
                    <option key={m.id} value={m.id}>{m.label}</option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-base font-semibold uppercase tracking-wide text-gray-500 mb-1.5">
            Date range
          </label>
          <div className="inline-flex rounded-lg bg-gray-100 p-1 gap-0.5">
            {[30, 60, 90].map((days) => (
              <button
                key={days}
                onClick={() => { setDaysBack(days); setResult(null); setErrorCode(null); }}
                className={[
                  "px-4 py-3 text-lg font-medium rounded-md transition-all",
                  daysBack === days
                    ? "bg-white shadow-sm text-gray-900"
                    : "text-gray-500 hover:text-gray-700",
                ].join(" ")}
              >
                {days} days
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <button
            onClick={generate}
            disabled={loading || sameMetric}
            className="rounded-xl bg-rose-500 px-6 py-3 text-lg font-semibold text-white hover:bg-rose-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {loading ? "Loading…" : "Generate Chart"}
          </button>
          {sameMetric && (
            <p className="text-base text-amber-600">
              Select two different metrics to compare.
            </p>
          )}
        </div>
      </div>

      {/* ── Empty / error states ─────────────────────────────────────────── */}
      {errorCode && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-base text-amber-700">
          {errorCode === "checkin_empty" && (
            "Log some check-ins to start analyzing your health patterns."
          )}
          {errorCode === "wearable_empty" && (
            <>
              Import wearable data from the{" "}
              <a href="/dashboard/wearables" className="underline font-medium">Wearables page</a>{" "}
              to use this metric.
            </>
          )}
          {errorCode === "insufficient_overlap" && (
            "Not enough matched data — you need at least 4 check-in periods with data for both metrics. Try a longer date range or log more check-ins."
          )}
          {errorCode !== "checkin_empty" &&
            errorCode !== "wearable_empty" &&
            errorCode !== "insufficient_overlap" &&
            errorCode}
        </div>
      )}

      {/* ── Charts ──────────────────────────────────────────────────────── */}
      {result && result.periods.length > 0 && (
        <div className="space-y-5">

          {/* ── Time-series chart ─────────────────────────────────────── */}
          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <div className="mb-4">
              <h2 className="text-lg font-semibold text-gray-800">Over time</h2>
              <p className="text-sm text-gray-400 mt-0.5">{timeSeriesSubtitle}</p>
            </div>
            <ResponsiveContainer width="100%" height={240}>
              <ComposedChart
                data={timeSeries}
                margin={{ top: 4, right: 32, left: -8, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
                <XAxis
                  dataKey="timestamp"
                  type="number"
                  scale="time"
                  domain={["dataMin", "dataMax"]}
                  tickFormatter={fmtTick}
                  tick={{ fontSize: 11, fill: "#9ca3af" }}
                  minTickGap={50}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="left"
                  tick={{ fontSize: 11, fill: "#f43f5e" }}
                  domain={["auto", "auto"]}
                  width={38}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  tick={{ fontSize: 11, fill: "#8b5cf6" }}
                  domain={["auto", "auto"]}
                  width={38}
                />
                <Tooltip
                  content={
                    <TimeTooltip xDef={xDef} yDef={yDef} />
                  }
                />
                <Legend
                  iconType="circle"
                  iconSize={8}
                  wrapperStyle={{ fontSize: 12, paddingTop: 8 }}
                />

                {/* ── X metric (left axis, rose) ── */}
                {xDef.source === "check_in" ? (
                  // Stepped line — value held for ≤ 3 days after CI, then null breaks line
                  <Line
                    yAxisId="left"
                    dataKey="xStep"
                    type="stepAfter"
                    connectNulls={false}
                    stroke="#f43f5e"
                    strokeWidth={2}
                    name={xDef.label}
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    dot={(props: any) => {
                      if (!props.payload.isCheckIn || props.value == null)
                        return <g key={props.key} />;
                      return (
                        <circle
                          key={props.key}
                          cx={props.cx} cy={props.cy}
                          r={3.5} fill="#f43f5e" stroke="white" strokeWidth={1}
                        />
                      );
                    }}
                    activeDot={{ r: 5 }}
                  />
                ) : (
                  <>
                    {/* Light daily wearable line */}
                    <Line
                      yAxisId="left"
                      dataKey="xDaily"
                      type="linear"
                      stroke="#fda4af"
                      strokeWidth={1.5}
                      dot={false}
                      connectNulls={false}
                      name={xDef.label}
                      legendType="none"
                    />
                    {/* Bold period-avg dots at midpoints */}
                    <Line
                      yAxisId="left"
                      dataKey="xPeriodDot"
                      type="linear"
                      stroke="transparent"
                      name={xDef.label}
                      connectNulls={false}
                      legendType="circle"
                      activeDot={{ r: 7, fill: "#f43f5e" }}
                      // eslint-disable-next-line @typescript-eslint/no-explicit-any
                      dot={(props: any) => {
                        if (props.value == null) return <g key={props.key} />;
                        return (
                          <circle
                            key={props.key}
                            cx={props.cx} cy={props.cy}
                            r={5.5} fill="#f43f5e" stroke="white" strokeWidth={1.5}
                          />
                        );
                      }}
                    />
                  </>
                )}

                {/* ── Y metric (right axis, purple) ── */}
                {yDef.source === "check_in" ? (
                  <Line
                    yAxisId="right"
                    dataKey="yStep"
                    type="stepAfter"
                    connectNulls={false}
                    stroke="#8b5cf6"
                    strokeWidth={2}
                    name={yDef.label}
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    dot={(props: any) => {
                      if (!props.payload.isCheckIn || props.value == null)
                        return <g key={props.key} />;
                      return (
                        <circle
                          key={props.key}
                          cx={props.cx} cy={props.cy}
                          r={3.5} fill="#8b5cf6" stroke="white" strokeWidth={1}
                        />
                      );
                    }}
                    activeDot={{ r: 5 }}
                  />
                ) : (
                  <>
                    <Line
                      yAxisId="right"
                      dataKey="yDaily"
                      type="linear"
                      stroke="#c4b5fd"
                      strokeWidth={1.5}
                      dot={false}
                      connectNulls={false}
                      name={yDef.label}
                      legendType="none"
                    />
                    <Line
                      yAxisId="right"
                      dataKey="yPeriodDot"
                      type="linear"
                      stroke="transparent"
                      name={yDef.label}
                      connectNulls={false}
                      legendType="circle"
                      activeDot={{ r: 7, fill: "#8b5cf6" }}
                      // eslint-disable-next-line @typescript-eslint/no-explicit-any
                      dot={(props: any) => {
                        if (props.value == null) return <g key={props.key} />;
                        return (
                          <circle
                            key={props.key}
                            cx={props.cx} cy={props.cy}
                            r={5.5} fill="#8b5cf6" stroke="white" strokeWidth={1.5}
                          />
                        );
                      }}
                    />
                  </>
                )}
              </ComposedChart>
            </ResponsiveContainer>
            {/* Legend note — adapts to which metrics are shown */}
            {result && (
              <p className="mt-2 text-sm text-gray-400">
                {result.xSource === "check_in" && result.ySource === "check_in"
                  ? "● = check-in entry · line connects entries within 3 days"
                  : result.xSource === "wearable" && result.ySource === "wearable"
                  ? null
                  : "● = check-in entry · ─ wearable daily reading"}
              </p>
            )}
          </div>

          {/* ── Scatter: one dot per check-in period ──────────────────── */}
          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <div className="mb-4">
              <h2 className="text-lg font-semibold text-gray-800">Relationship view</h2>
              <p className="text-sm text-gray-400 mt-0.5">
                Each dot = one check-in period · larger dot = more days covered ·
                lighter = earlier, darker = more recent · dashed = trend
              </p>
            </div>
            <ResponsiveContainer width="100%" height={300}>
              <ComposedChart margin={{ top: 8, right: 28, left: -8, bottom: 32 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
                <XAxis
                  dataKey="x"
                  type="number"
                  name={xDef.label}
                  domain={["auto", "auto"]}
                  tick={{ fontSize: 11, fill: "#9ca3af" }}
                  label={{
                    value: xDef.label + (xDef.unit.trim() ? ` (${xDef.unit.trim()})` : ""),
                    position: "insideBottom",
                    offset: -18,
                    fontSize: 11,
                    fill: "#9ca3af",
                  }}
                />
                <YAxis
                  dataKey="y"
                  type="number"
                  name={yDef.label}
                  domain={["auto", "auto"]}
                  tick={{ fontSize: 11, fill: "#9ca3af" }}
                  width={44}
                  label={{
                    value: yDef.label + (yDef.unit.trim() ? ` (${yDef.unit.trim()})` : ""),
                    angle: -90,
                    position: "insideLeft",
                    offset: 16,
                    fontSize: 11,
                    fill: "#9ca3af",
                  }}
                />
                <Tooltip
                  cursor={{ strokeDasharray: "3 3", stroke: "#e5e7eb" }}
                  content={<ScatterTooltip xDef={xDef} yDef={yDef} />}
                />

                {/* Period dots — filter out any incomplete entries before they reach chart */}
                <Scatter
                  data={periods.filter((p) => p.periodStart && p.periodEnd && p.x != null && p.y != null)}
                  isAnimationActive={false}
                  shape={<PeriodDot />}
                />

                {/* Trend line */}
                {trendLineData.length === 2 && (
                  <Line
                    data={trendLineData}
                    dataKey="y"
                    stroke="#9ca3af"
                    strokeWidth={1.5}
                    strokeDasharray="6 4"
                    dot={false}
                    activeDot={false}
                    isAnimationActive={false}
                    legendType="none"
                  />
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          {/* ── Correlation summary ──────────────────────────────────── */}
          <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm space-y-3">
            <h2 className="text-lg font-semibold text-gray-800">Correlation summary</h2>

            {r !== null ? (
              <>
                <div className="flex items-start gap-5">
                  <div className={[
                    "shrink-0 text-lg font-bold tabular-nums",
                    Math.abs(r) > 0.3
                      ? r > 0 ? "text-rose-500" : "text-purple-500"
                      : "text-gray-400",
                  ].join(" ")}>
                    r = {r.toFixed(2)}
                  </div>
                  <p className="text-base text-gray-700 pt-1">
                    {interpretR(r, xDef.label, yDef.label)}
                  </p>
                </div>

                <p className="text-sm text-gray-400">
                  Based on {periods.length} check-in period{periods.length !== 1 ? "s" : ""}{" "}
                  covering {result.totalDaysCovered} total days.
                  {result.xSource !== result.ySource &&
                    " Wearable values are averaged over each check-in period."}
                </p>

                {periods.length < 6 && (
                  <p className="text-sm text-amber-600">
                    Fewer than 6 periods — results may not be stable.
                    Try a longer date range or log check-ins more regularly.
                  </p>
                )}
              </>
            ) : (
              <p className="text-base text-gray-400">
                Need at least 4 matched check-in periods to calculate correlation.
              </p>
            )}
          </div>

        </div>
      )}

      {/* ── Clinical methodology note ────────────────────────────────── */}
      {result && (
        <p className="text-sm text-gray-400 italic leading-relaxed">
          Analysis is based on check-in periods, not individual days. Each data
          point represents your reported experience over the days since your previous
          check-in, matched with wearable readings from the same period. Longer
          periods are weighted more heavily in correlation calculations.
        </p>
      )}

    </div>
  );
}
