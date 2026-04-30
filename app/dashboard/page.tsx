// Dashboard home — the first page a patient sees after logging in.
// Fetches the last 14 days of check-ins and the most recent wearable
// row server-side, then assembles an at-a-glance health overview.

import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import type { CheckIn, WearableRow } from "@/lib/types";
import DashboardMiniChart, { type MiniChartPoint } from "./DashboardMiniChart";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function avg(vals: (number | null | undefined)[]): number | null {
  const valid = vals.filter((v): v is number => v != null);
  return valid.length > 0 ? valid.reduce((a, b) => a + b, 0) / valid.length : null;
}

function fmtAvg(n: number | null, decimals = 1): string {
  return n != null ? n.toFixed(decimals) : "—";
}


// ─── Sub-components (server-renderable) ───────────────────────────────────────

// Card that prompts the user to check in — or confirms they already did.
function CheckInPrompt({ checkedInToday }: { checkedInToday: boolean }) {
  if (checkedInToday) {
    return (
      <div className="flex items-center gap-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-4">
        <div className="flex-shrink-0 w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center">
          <svg className="w-5 h-5 text-emerald-600" viewBox="0 0 20 20" fill="currentColor">
            <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
          </svg>
        </div>
        <div>
          <p className="text-base font-semibold text-emerald-800">Check-in complete for today</p>
          <p className="text-sm text-emerald-600 mt-0.5">Great job staying on top of your health.</p>
        </div>
      </div>
    );
  }

  return (
    <Link
      href="/dashboard/checkin"
      className="group flex items-center justify-between gap-4 rounded-2xl border-2 border-rose-200 bg-rose-50 px-5 py-4 hover:border-rose-400 hover:bg-rose-100 transition-all"
    >
      <div className="flex items-center gap-4">
        <div className="flex-shrink-0 w-10 h-10 rounded-full bg-rose-100 flex items-center justify-center group-hover:bg-rose-200 transition-colors">
          <svg className="w-5 h-5 text-rose-500" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
            <line x1="12" y1="11" x2="12" y2="17" />
            <line x1="9" y1="14" x2="15" y2="14" />
          </svg>
        </div>
        <div>
          <p className="text-base font-semibold text-rose-700">Log today&apos;s check-in</p>
          <p className="text-sm text-rose-500 mt-0.5">Takes about 2 minutes — your data stays private.</p>
        </div>
      </div>
      <svg className="w-4 h-4 text-rose-400 flex-shrink-0" viewBox="0 0 20 20" fill="currentColor">
        <path fillRule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clipRule="evenodd" />
      </svg>
    </Link>
  );
}

// Three quick-stat metric cards: avg energy, stress, sleep over last 7 days.
function StatsStrip({
  avgEnergy,
  avgStress,
  avgSleep,
  count,
}: {
  avgEnergy: number | null;
  avgStress: number | null;
  avgSleep: number | null;
  count: number;
}) {
  if (count === 0) return null;

  const stats = [
    {
      label: "Avg energy",
      value: fmtAvg(avgEnergy),
      suffix: "/10",
      color: "text-rose-600",
      bg: "bg-rose-50",
    },
    {
      label: "Avg stress",
      value: fmtAvg(avgStress),
      suffix: "/10",
      color: "text-amber-600",
      bg: "bg-amber-50",
    },
    {
      label: "Avg sleep",
      value: fmtAvg(avgSleep),
      suffix: "h",
      color: "text-sky-600",
      bg: "bg-sky-50",
    },
  ];

  return (
    <div>
      <p className="text-sm font-semibold uppercase tracking-wider text-gray-400 mb-3">
        Last 7 days · {count} check-in{count !== 1 ? "s" : ""}
      </p>
      <div className="grid grid-cols-3 gap-3">
        {stats.map(({ label, value, suffix, color, bg }) => (
          <div key={label} className={`rounded-2xl ${bg} px-4 py-3`}>
            <p className={`text-xl font-bold ${color}`}>
              {value}
              <span className="text-base font-normal ml-0.5">{suffix}</span>
            </p>
            <p className="text-sm text-gray-500 mt-0.5">{label}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

// Sparkline for resting HR over the last 7 days.
function WearableSparkline({ values }: { values: (number | null)[] }) {
  const vals = [...values].reverse().filter((v): v is number => v != null);
  if (vals.length < 2) return null;
  const W = 96, H = 48;
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const range = max - min || 1;
  const coords = vals.map((v, i) => {
    const x = (i / (vals.length - 1)) * W;
    const y = H - ((v - min) / range) * (H - 6) - 3;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  return (
    <div className="flex flex-col items-end">
      <svg width={W} height={H} className="overflow-visible">
        <polyline
          points={coords.join(" ")}
          fill="none"
          stroke="#f43f5e"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={0.7}
        />
        {(() => {
          const last = coords[coords.length - 1].split(",");
          return <circle cx={last[0]} cy={last[1]} r="3" fill="#f43f5e" />;
        })()}
      </svg>
      <p className="text-sm text-gray-400 mt-1">7-day resting HR</p>
    </div>
  );
}

// Most-recent wearable data summary card.
function WearableSummaryCard({ data }: { data: WearableRow[] }) {
  if (!data || data.length === 0) return null;
  const latest = data[0];
  const hasAny =
    latest.resting_heart_rate != null ||
    latest.hrv_ms != null ||
    latest.oxygen_saturation != null;
  if (!hasAny) return null;

  const [y, m, d] = latest.date.split("-").map(Number);
  const dateLabel = new Date(y, m - 1, d).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });

  const rhrValues = data.map((r) => r.resting_heart_rate);
  const hasSparkline = rhrValues.filter((v) => v != null).length >= 2;

  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between mb-4">
        <p className="text-base font-semibold text-gray-800">Wearable Data</p>
        <span className="text-sm text-gray-400">{dateLabel}</span>
      </div>
      <div className="flex items-start gap-4">
        {/* Metrics — left */}
        <div className="flex flex-wrap gap-3 flex-1">
          {latest.resting_heart_rate != null && (
            <div className="rounded-xl bg-rose-50 px-4 py-3 text-center min-w-[80px]">
              <p className="text-xl font-bold text-rose-600">{latest.resting_heart_rate}</p>
              <p className="text-sm text-gray-400 mt-0.5">Resting HR</p>
            </div>
          )}
          {latest.hrv_ms != null && (
            <div className="rounded-xl bg-purple-50 px-4 py-3 text-center min-w-[80px]">
              <p className="text-xl font-bold text-purple-600">{latest.hrv_ms}</p>
              <p className="text-sm text-gray-400 mt-0.5">HRV (ms)</p>
            </div>
          )}
          {latest.oxygen_saturation != null && (
            <div className="rounded-xl bg-sky-50 px-4 py-3 text-center min-w-[80px]">
              <p className="text-xl font-bold text-sky-600">{latest.oxygen_saturation}%</p>
              <p className="text-sm text-gray-400 mt-0.5">SpO₂</p>
            </div>
          )}
        </div>
        {/* Sparkline — right */}
        {hasSparkline && <WearableSparkline values={rhrValues} />}
      </div>
      <Link
        href="/dashboard/wearables"
        className="mt-3 inline-block text-sm text-rose-500 hover:underline"
      >
        View all wearable data →
      </Link>
    </div>
  );
}

// Last 3 check-in cards — compact, no expand needed.
function RecentEntries({ entries }: { entries: CheckIn[] }) {
  if (entries.length === 0) return null;

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <p className="text-base font-semibold text-gray-800">Recent entries</p>
        <Link href="/dashboard/entries" className="text-sm text-rose-500 hover:underline">
          View all →
        </Link>
      </div>
      <div className="space-y-2">
        {entries.map((entry) => {
          const date = new Date(entry.created_at);
          const dateLabel = date.toLocaleDateString("en-US", {
            weekday: "short",
            month: "short",
            day: "numeric",
          });
          const symptoms = entry.symptoms
            ? entry.symptoms.split(",").map((s) => s.trim()).filter(Boolean)
            : [];

          return (
            <div
              key={entry.id}
              className="rounded-xl border border-gray-100 bg-white px-5 py-4"
            >
              <p className="text-base font-semibold text-gray-700 mb-2">{dateLabel}</p>
              <div className="flex flex-wrap gap-1.5">
                {entry.energy_level != null && (
                  <span className="rounded-full bg-rose-50 px-2 py-0.5 text-sm text-rose-600">
                    Energy: {entry.energy_level}
                  </span>
                )}
                {entry.stress_level != null && (
                  <span className="rounded-full bg-amber-50 px-2 py-0.5 text-sm text-amber-700">
                    Stress: {entry.stress_level}
                  </span>
                )}
                {entry.sleep_hours != null && (
                  <span className="rounded-full bg-sky-50 px-2 py-0.5 text-sm text-sky-700">
                    Sleep: {entry.sleep_hours}h
                  </span>
                )}
                {symptoms.slice(0, 2).map((s) => (
                  <span key={s} className="rounded-full bg-gray-100 px-2 py-0.5 text-sm text-gray-600">
                    {s}
                  </span>
                ))}
                {symptoms.length > 2 && (
                  <span className="rounded-full bg-gray-100 px-2 py-0.5 text-sm text-gray-400">
                    +{symptoms.length - 2} more
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ success?: string }>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const params = await searchParams;
  const showSuccess = params.success === "1";

  // Fetch first_name for the greeting — fall back to email prefix if not set
  const { data: profileForGreeting } = await supabase
    .from("user_profiles")
    .select("first_name")
    .eq("user_id", user?.id ?? "")
    .maybeSingle();

  const name = profileForGreeting?.first_name?.trim()
    || user?.email?.split("@")[0]
    || "there";

  // Fetch last 14 days of check-ins + most recent wearable row in parallel.
  const since14 = new Date();
  since14.setDate(since14.getDate() - 14);
  const since7 = new Date();
  since7.setDate(since7.getDate() - 7);
  const todayKey = new Date().toLocaleDateString("en-CA"); // "YYYY-MM-DD"

  const [{ data: rawEntries }, { data: latestWearable }] = await Promise.all([
    supabase
      .from("check_ins")
      .select("*")
      .eq("user_id", user?.id ?? "")
      .gte("created_at", since14.toISOString())
      .order("created_at", { ascending: true }),
    supabase
      .from("wearable_data_resolved")
      .select("*")
      .eq("user_id", user?.id ?? "")
      .order("date", { ascending: false })
      .limit(7),
  ]);

  const entries = (rawEntries ?? []) as CheckIn[];

  // Has the user logged a check-in today?
  const checkedInToday = entries.some(
    (e) => new Date(e.created_at).toLocaleDateString("en-CA") === todayKey
  );

  // 7-day averages (entries from the last 7 days)
  const last7 = entries.filter((e) => new Date(e.created_at) >= since7);
  const avgEnergy = avg(last7.map((e) => e.energy_level));
  const avgStress = avg(last7.map((e) => e.stress_level));
  const avgSleep  = avg(last7.map((e) => e.sleep_hours));

  // Chart data — all 14 days, ascending for left→right display
  const chartData: MiniChartPoint[] = entries.map((e) => ({
    date: new Date(e.created_at).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    }),
    energy: e.energy_level,
    stress: e.stress_level,
  }));

  // Last 3 entries for the recent entries strip (most recent first)
  const last3 = [...entries].reverse().slice(0, 3);

  return (
    <div className="space-y-6">

      {/* ── Success banner ──────────────────────────────────────────────── */}
      {showSuccess && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-base text-emerald-700">
          Check-in saved. Great job staying on top of your health.
        </div>
      )}

      {/* ── Greeting ────────────────────────────────────────────────────── */}
      <div>
        <h1 className="text-base font-semibold text-gray-900">
          Hello, {name}.
        </h1>
        <p className="mt-1 text-gray-500">
          Here&apos;s your health overview at a glance.
        </p>
      </div>

      {/* ── Check-in prompt / complete card ─────────────────────────────── */}
      <CheckInPrompt checkedInToday={checkedInToday} />

      {/* ── 7-day stats strip ───────────────────────────────────────────── */}
      <StatsStrip
        avgEnergy={avgEnergy}
        avgStress={avgStress}
        avgSleep={avgSleep}
        count={last7.length}
      />

      {/* ── Mini trends chart ────────────────────────────────────────────── */}
      {chartData.length >= 3 && (
        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <p className="text-base font-semibold text-gray-800">Last 14 days</p>
            <div className="flex items-center gap-3 text-sm text-gray-400">
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-rose-400 inline-block" />
                Energy
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-amber-400 inline-block" />
                Stress
              </span>
            </div>
          </div>
          <DashboardMiniChart data={chartData} />
          <p className="mt-2 text-right">
            <Link href="/dashboard/trends" className="text-sm text-rose-500 hover:underline">
              Full trends →
            </Link>
          </p>
        </div>
      )}

      {/* ── Wearable summary ─────────────────────────────────────────────── */}
      {latestWearable && latestWearable.length > 0 && (
        <WearableSummaryCard data={latestWearable as WearableRow[]} />
      )}

      {/* ── Recent entries ───────────────────────────────────────────────── */}
      <RecentEntries entries={last3} />

    </div>
  );
}
