"use client";

// TrendsCharts — client component that renders recharts charts.
// Receives processed data from the server component in page.tsx.
//
// X-axes are time-scaled (type="number" scale="time" dataKey="timestamp")
// so that sparse check-in data is never shown as evenly spaced.
//
// Check-in charts: dot={false}, activeDot={{ r: 6 }} on hover; line broken if gap > 3 days.
// Wearable charts: same pattern — dot={false}, activeDot only on hover.

import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  Cell,
} from "recharts";
import type { VitalDataPoint, SymptomFrequency, AdherenceSummary, WearableDataPoint } from "@/lib/types";

// ─── Constants ─────────────────────────────────────────────────────────────────

const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;

// ─── Gap-breaking utility ──────────────────────────────────────────────────────
//
// Inserts a null-value spacer point between consecutive check-ins that are
// more than 3 days apart. Recharts does not draw a line segment to/from a
// null value, so this creates a visible gap in the line.

function withCheckInGaps(points: VitalDataPoint[]): VitalDataPoint[] {
  if (points.length < 2) return points;
  const out: VitalDataPoint[] = [];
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
          mood: null,
          sleep: null,
        });
      }
    }
  }
  return out;
}

// ─── Tick formatter ────────────────────────────────────────────────────────────

function makeTickFormatter(rangeMs: number) {
  if (rangeMs > 90 * 24 * 60 * 60 * 1000) {
    return (ts: number) =>
      new Date(ts).toLocaleDateString("en-US", { month: "short", year: "numeric" });
  }
  return (ts: number) =>
    new Date(ts).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

// ─── Shared chart card wrapper ──────────────────────────────────────────────────

function ChartCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
      <div className="mb-4">
        <h2 className="text-lg font-semibold text-gray-800">{title}</h2>
        {subtitle && <p className="text-sm text-gray-400 mt-0.5">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

// ─── Legend note ───────────────────────────────────────────────────────────────

function CheckInLegendNote() {
  return (
    <p className="mt-2 text-sm text-gray-400">
      Hover over the line to see individual check-in entries · gaps indicate no check-ins for more than 3 days
    </p>
  );
}

// ─── Custom tooltip ────────────────────────────────────────────────────────────

function VitalTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: { color: string; name: string; value: number }[];
  label?: number; // Unix ms timestamp
}) {
  if (!active || !payload?.length) return null;
  const dateStr =
    label != null
      ? new Date(label).toLocaleDateString("en-US", {
          weekday: "short",
          month: "short",
          day: "numeric",
        })
      : "";
  return (
    <div className="rounded-xl border border-gray-100 bg-white px-4 py-3 shadow-md text-sm">
      <p className="font-medium text-gray-700 mb-1">{dateStr}</p>
      {payload.map((p) => (
        <div key={p.name} className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full" style={{ background: p.color }} />
          <span className="text-gray-500 capitalize">{p.name}</span>
          <span className="font-semibold text-gray-800 ml-auto pl-4">{p.value}</span>
        </div>
      ))}
    </div>
  );
}

// ─── Medication adherence summary card ─────────────────────────────────────────

function AdherenceCard({ adherence }: { adherence: AdherenceSummary }) {
  const { yes, partial, no, total } = adherence;

  if (total === 0) {
    return (
      <ChartCard
        title="Medication Adherence"
        subtitle="How consistently you've taken your medications"
      >
        <p className="text-base text-gray-400 py-4 text-center">
          No medication data recorded yet.
        </p>
      </ChartCard>
    );
  }

  const yesPct = Math.round((yes / total) * 100);
  const partialPct = Math.round((partial / total) * 100);
  const noPct = Math.round((no / total) * 100);

  const rateColor =
    yesPct >= 80
      ? "text-emerald-600"
      : yesPct >= 60
      ? "text-amber-600"
      : "text-rose-600";

  return (
    <ChartCard
      title="Medication Adherence"
      subtitle="How consistently you've taken your medications"
    >
      <div className="flex items-center gap-6 mb-4">
        <div>
          <p className={`text-lg font-bold ${rateColor}`}>{yesPct}%</p>
          <p className="text-sm text-gray-400">full adherence rate</p>
        </div>
        <div className="flex-1 space-y-1.5">
          <div className="flex h-4 rounded-full overflow-hidden gap-0.5">
            {yes > 0 && (
              <div
                className="bg-emerald-400 transition-all"
                style={{ width: `${yesPct}%` }}
                title={`Yes: ${yes}`}
              />
            )}
            {partial > 0 && (
              <div
                className="bg-amber-400 transition-all"
                style={{ width: `${partialPct}%` }}
                title={`Partial: ${partial}`}
              />
            )}
            {no > 0 && (
              <div
                className="bg-rose-400 transition-all"
                style={{ width: `${noPct}%` }}
                title={`No: ${no}`}
              />
            )}
          </div>
          <div className="flex gap-3 text-sm text-gray-500">
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" />
              Yes ({yes})
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-amber-400 inline-block" />
              Partial ({partial})
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-rose-400 inline-block" />
              No ({no})
            </span>
          </div>
        </div>
      </div>
      <p className="text-sm text-gray-400">Based on {total} recorded responses.</p>
    </ChartCard>
  );
}

// ─── Shared XAxis config builders ──────────────────────────────────────────────

function timeXAxis(rangeMs: number) {
  const tickFormatter = makeTickFormatter(rangeMs);
  return (
    <XAxis
      dataKey="timestamp"
      type="number"
      scale="time"
      domain={["dataMin", "dataMax"]}
      tickFormatter={tickFormatter}
      tick={{ fontSize: 11, fill: "#9ca3af" }}
      minTickGap={50}
      tickLine={false}
    />
  );
}

// ─── Main component ────────────────────────────────────────────────────────────

export default function TrendsCharts({
  vitalData,
  symptomFrequency,
  adherence,
  wearableData = [],
}: {
  vitalData: VitalDataPoint[];
  symptomFrequency: SymptomFrequency[];
  adherence: AdherenceSummary;
  wearableData?: WearableDataPoint[];
}) {
  // Compute time ranges for tick formatter selection
  const vitalRangeMs =
    vitalData.length >= 2
      ? vitalData[vitalData.length - 1].timestamp - vitalData[0].timestamp
      : 30 * 24 * 60 * 60 * 1000;
  const wearableRangeMs =
    wearableData.length >= 2
      ? wearableData[wearableData.length - 1].timestamp - wearableData[0].timestamp
      : 30 * 24 * 60 * 60 * 1000;

  // Gap-broken arrays for check-in line charts
  const gappedVitals = withCheckInGaps(vitalData);

  // Wearable bar chart barSize: ~6 px keeps bars visible but not overlapping
  // across typical 30-day windows at ~300px chart width
  const wearableBarSize = 6;

  return (
    <div className="grid grid-cols-12 gap-5">

      {/* ── Energy, Stress & Mood — half-width ── */}
      <div className="col-span-12 lg:col-span-6">
        <ChartCard
          title="Energy, Stress & Mood"
          subtitle="Scores out of 10 — energy and mood higher is better, stress lower is better"
        >
          {vitalData.length === 0 ? (
            <p className="text-base text-gray-400 py-6 text-center">
              No data in this date range
            </p>
          ) : (
            <>
              <ResponsiveContainer width="100%" height={220}>
                <LineChart data={gappedVitals} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
                  {timeXAxis(vitalRangeMs)}
                  <YAxis domain={[1, 10]} tick={{ fontSize: 11, fill: "#9ca3af" }} />
                  <Tooltip content={<VitalTooltip />} />
                  <Legend
                    iconType="circle"
                    iconSize={8}
                    wrapperStyle={{ fontSize: 12, paddingTop: 8 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="energy"
                    stroke="#f43f5e"
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 6 }}
                    connectNulls={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="stress"
                    stroke="#f59e0b"
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 6 }}
                    connectNulls={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="mood"
                    stroke="#8b5cf6"
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 6 }}
                    connectNulls={false}
                  />
                </LineChart>
              </ResponsiveContainer>
              <CheckInLegendNote />
            </>
          )}
        </ChartCard>
      </div>

      {/* ── Sleep — half-width ── */}
      <div className="col-span-12 lg:col-span-6">
        <ChartCard title="Sleep" subtitle="Average hours of sleep per night since your last check-in">
          {vitalData.length === 0 ? (
            <p className="text-base text-gray-400 py-6 text-center">
              No data in this date range
            </p>
          ) : (
            <>
              <ResponsiveContainer width="100%" height={220}>
                <LineChart data={gappedVitals} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
                  {timeXAxis(vitalRangeMs)}
                  <YAxis domain={[0, 12]} tick={{ fontSize: 11, fill: "#9ca3af" }} />
                  <Tooltip content={<VitalTooltip />} />
                  <Line
                    type="monotone"
                    dataKey="sleep"
                    name="Sleep"
                    stroke="#38bdf8"
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 6 }}
                    connectNulls={false}
                  />
                </LineChart>
              </ResponsiveContainer>
              <CheckInLegendNote />
            </>
          )}
        </ChartCard>
      </div>

      {/* ── Symptom frequency — full-width ── */}
      <div className="col-span-12">
        {symptomFrequency.length > 0 ? (
          <ChartCard
            title="Symptom Frequency"
            subtitle="How many times each symptom appeared in the last 30 days"
          >
            <ResponsiveContainer width="100%" height={symptomFrequency.length * 36 + 20}>
              <BarChart
                data={symptomFrequency}
                layout="vertical"
                margin={{ top: 0, right: 20, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f3f4f6" />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: "#9ca3af" }}
                />
                <YAxis
                  type="category"
                  dataKey="symptom"
                  width={160}
                  tick={{ fontSize: 12, fill: "#374151" }}
                />
                <Tooltip
                  formatter={(v) => [`${v} time${v !== 1 ? "s" : ""}`, "Occurrences"]}
                  contentStyle={{
                    fontSize: 12,
                    borderRadius: 12,
                    border: "1px solid #f3f4f6",
                  }}
                />
                <Bar dataKey="count" radius={[0, 6, 6, 0]}>
                  {symptomFrequency.map((_, i) => (
                    <Cell
                      key={i}
                      fill={i === 0 ? "#f43f5e" : i === 1 ? "#fb923c" : "#fbbf24"}
                      fillOpacity={1 - i * 0.08}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        ) : (
          <ChartCard title="Symptom Frequency" subtitle="How often each symptom appeared">
            <p className="text-base text-gray-400 py-6 text-center">
              No symptoms recorded in the last 30 days.
            </p>
          </ChartCard>
        )}
      </div>

      {/* ── Medication adherence summary — full-width ── */}
      <div className="col-span-12">
        <AdherenceCard adherence={adherence} />
      </div>

      {/* ── Wearable data section ── */}
      {wearableData.length > 0 && (
        <>
          {/* Section header — full-width */}
          <div className="col-span-12 flex items-center gap-3 pt-2">
            <div className="flex-1 h-px bg-gray-100" />
            <span className="text-sm font-semibold text-gray-400 uppercase tracking-wider whitespace-nowrap">
              Wearable Data
            </span>
            <div className="flex-1 h-px bg-gray-100" />
          </div>

          {/* Resting Heart Rate — half-width */}
          <div className="col-span-12 lg:col-span-6">
            <ChartCard
              title="Resting Heart Rate"
              subtitle="Beats per minute — daily reading from wearable"
            >
              <ResponsiveContainer width="100%" height={220}>
                <LineChart data={wearableData} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
                  {timeXAxis(wearableRangeMs)}
                  <YAxis tick={{ fontSize: 11, fill: "#9ca3af" }} domain={["auto", "auto"]} />
                  <Tooltip
                    formatter={(v) => [`${v} bpm`, "Resting HR"]}
                    contentStyle={{ fontSize: 12, borderRadius: 12, border: "1px solid #f3f4f6" }}
                    labelFormatter={(ts) =>
                      new Date(ts as number).toLocaleDateString("en-US", {
                        weekday: "short", month: "short", day: "numeric",
                      })
                    }
                  />
                  <Line
                    type="monotone"
                    dataKey="resting_heart_rate"
                    name="Resting HR"
                    stroke="#f43f5e"
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 5 }}
                    connectNulls={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>

          {/* Heart Rate Variability — half-width */}
          <div className="col-span-12 lg:col-span-6">
            <ChartCard
              title="Heart Rate Variability (HRV)"
              subtitle="SDNN in milliseconds — daily average from wearable"
            >
              <ResponsiveContainer width="100%" height={220}>
                <LineChart data={wearableData} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
                  {timeXAxis(wearableRangeMs)}
                  <YAxis tick={{ fontSize: 11, fill: "#9ca3af" }} domain={["auto", "auto"]} />
                  <Tooltip
                    formatter={(v) => [`${v} ms`, "HRV"]}
                    contentStyle={{ fontSize: 12, borderRadius: 12, border: "1px solid #f3f4f6" }}
                    labelFormatter={(ts) =>
                      new Date(ts as number).toLocaleDateString("en-US", {
                        weekday: "short", month: "short", day: "numeric",
                      })
                    }
                  />
                  <Line
                    type="monotone"
                    dataKey="hrv_ms"
                    name="HRV"
                    stroke="#8b5cf6"
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 5 }}
                    connectNulls={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>

          {/* Blood Oxygen — half-width */}
          <div className="col-span-12 lg:col-span-6">
            <ChartCard
              title="Blood Oxygen (SpO2)"
              subtitle="Percentage — daily average from wearable"
            >
              <ResponsiveContainer width="100%" height={220}>
                <LineChart data={wearableData} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
                  {timeXAxis(wearableRangeMs)}
                  <YAxis
                    tick={{ fontSize: 11, fill: "#9ca3af" }}
                    domain={([min, max]) => [
                      Math.max(90, Math.floor(min as number) - 1),
                      Math.min(100, Math.ceil(max as number) + 1),
                    ]}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <Tooltip
                    formatter={(v) => [`${v}%`, "SpO2"]}
                    contentStyle={{ fontSize: 12, borderRadius: 12, border: "1px solid #f3f4f6" }}
                    labelFormatter={(ts) =>
                      new Date(ts as number).toLocaleDateString("en-US", {
                        weekday: "short", month: "short", day: "numeric",
                      })
                    }
                  />
                  <Line
                    type="monotone"
                    dataKey="oxygen_saturation"
                    name="SpO2"
                    stroke="#0ea5e9"
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 5 }}
                    connectNulls={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>

          {/* Daily Steps — half-width */}
          <div className="col-span-12 lg:col-span-6">
            <ChartCard
              title="Daily Steps"
              subtitle="Total steps per day from wearable"
            >
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={wearableData} margin={{ top: 4, right: 4, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" vertical={false} />
                  {timeXAxis(wearableRangeMs)}
                  <YAxis
                    tick={{ fontSize: 11, fill: "#9ca3af" }}
                    tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v)}
                  />
                  <Tooltip
                    formatter={(v) => [(v as number).toLocaleString(), "Steps"]}
                    contentStyle={{ fontSize: 12, borderRadius: 12, border: "1px solid #f3f4f6" }}
                    labelFormatter={(ts) =>
                      new Date(ts as number).toLocaleDateString("en-US", {
                        weekday: "short", month: "short", day: "numeric",
                      })
                    }
                  />
                  <Bar
                    dataKey="step_count"
                    name="Steps"
                    fill="#22c55e"
                    radius={[4, 4, 0, 0]}
                    barSize={wearableBarSize}
                  />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>

          {/* Flights Climbed — half-width, conditional */}
          {wearableData.some((d) => d.flights_climbed != null) && (
            <div className="col-span-12 lg:col-span-6">
              <ChartCard
                title="Flights Climbed"
                subtitle="Floors climbed per day from wearable"
              >
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={wearableData} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" vertical={false} />
                    {timeXAxis(wearableRangeMs)}
                    <YAxis tick={{ fontSize: 11, fill: "#9ca3af" }} allowDecimals={false} />
                    <Tooltip
                      formatter={(v) => [`${v} flights`, "Flights Climbed"]}
                      contentStyle={{ fontSize: 12, borderRadius: 12, border: "1px solid #f3f4f6" }}
                      labelFormatter={(ts) =>
                        new Date(ts as number).toLocaleDateString("en-US", {
                          weekday: "short", month: "short", day: "numeric",
                        })
                      }
                    />
                    <Bar
                      dataKey="flights_climbed"
                      name="Flights"
                      fill="#f97316"
                      radius={[4, 4, 0, 0]}
                      barSize={wearableBarSize}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </ChartCard>
            </div>
          )}

          {/* Recovery Score (Whoop) — half-width, conditional */}
          {wearableData.some((d) => d.recovery_score != null) && (
            <div className="col-span-12 lg:col-span-6">
              <ChartCard
                title="Recovery Score"
                subtitle="Daily Whoop recovery score — higher is better (0–100%)"
              >
                <ResponsiveContainer width="100%" height={220}>
                  <LineChart data={wearableData} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
                    {timeXAxis(wearableRangeMs)}
                    <YAxis
                      domain={[0, 100]}
                      tick={{ fontSize: 11, fill: "#9ca3af" }}
                      tickFormatter={(v) => `${v}%`}
                    />
                    <Tooltip
                      formatter={(v) => [`${v}%`, "Recovery"]}
                      contentStyle={{ fontSize: 12, borderRadius: 12, border: "1px solid #f3f4f6" }}
                      labelFormatter={(ts) =>
                        new Date(ts as number).toLocaleDateString("en-US", {
                          weekday: "short", month: "short", day: "numeric",
                        })
                      }
                    />
                    <Line
                      type="monotone"
                      dataKey="recovery_score"
                      name="Recovery"
                      stroke="#22c55e"
                      strokeWidth={2}
                      dot={false}
                      activeDot={{ r: 5 }}
                      connectNulls={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </ChartCard>
            </div>
          )}

          {/* Day Strain (Whoop) — half-width, conditional */}
          {wearableData.some((d) => d.strain_score != null) && (
            <div className="col-span-12 lg:col-span-6">
              <ChartCard
                title="Day Strain"
                subtitle="Whoop daily strain score — cardiovascular load (0–21)"
              >
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={wearableData} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" vertical={false} />
                    {timeXAxis(wearableRangeMs)}
                    <YAxis domain={[0, 21]} tick={{ fontSize: 11, fill: "#9ca3af" }} />
                    <Tooltip
                      formatter={(v) => [v, "Strain"]}
                      contentStyle={{ fontSize: 12, borderRadius: 12, border: "1px solid #f3f4f6" }}
                      labelFormatter={(ts) =>
                        new Date(ts as number).toLocaleDateString("en-US", {
                          weekday: "short", month: "short", day: "numeric",
                        })
                      }
                    />
                    <Bar
                      dataKey="strain_score"
                      name="Strain"
                      fill="#f97316"
                      radius={[4, 4, 0, 0]}
                      barSize={wearableBarSize}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </ChartCard>
            </div>
          )}
        </>
      )}
    </div>
  );
}
