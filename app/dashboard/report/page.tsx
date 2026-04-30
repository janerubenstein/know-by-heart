// AI Report page at /dashboard/report.
// Server component — provides the shell and initial date range defaults,
// then renders the interactive ReportClient component.

import ReportClient from "./ReportClient";

export default function ReportPage() {
  // Default range: today back 30 days
  const to = new Date();
  const from = new Date();
  from.setDate(from.getDate() - 30);

  const fmt = (d: Date) => d.toISOString().split("T")[0]; // YYYY-MM-DD

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-base font-semibold text-gray-900">My Report</h1>
        <p className="mt-1 text-gray-500 max-w-xl">
          Generate a clinical summary from your check-in history. Bring it to your
          next cardiology appointment to share a complete picture of your recent health.
        </p>
      </div>

      <ReportClient defaultFrom={fmt(from)} defaultTo={fmt(to)} />
    </div>
  );
}
