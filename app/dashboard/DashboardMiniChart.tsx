"use client";

// DashboardMiniChart — compact energy + stress line chart for the dashboard home.
// Receives pre-processed data from the server component so no client fetch needed.

import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

export type MiniChartPoint = {
  date: string;
  energy: number | null;
  stress: number | null;
};

export default function DashboardMiniChart({ data }: { data: MiniChartPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height={140}>
      <LineChart data={data} margin={{ top: 4, right: 4, left: -28, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
        <XAxis
          dataKey="date"
          tick={{ fontSize: 10, fill: "#9ca3af" }}
          interval={Math.max(0, Math.floor(data.length / 5) - 1)}
        />
        <YAxis domain={[1, 10]} tick={{ fontSize: 10, fill: "#9ca3af" }} />
        <Tooltip
          contentStyle={{ fontSize: 12, borderRadius: 12, border: "1px solid #f3f4f6" }}
        />
        <Line
          type="monotone"
          dataKey="energy"
          name="Energy"
          stroke="#f43f5e"
          strokeWidth={2}
          dot={false}
          activeDot={{ r: 3 }}
          connectNulls
        />
        <Line
          type="monotone"
          dataKey="stress"
          name="Stress"
          stroke="#f59e0b"
          strokeWidth={2}
          dot={false}
          activeDot={{ r: 3 }}
          connectNulls
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
