"use client";

// ProviderReportClient — report generation UI for the provider analytics view.
// Mirrors ReportClient.tsx but:
//   - Calls /api/provider/generate-report (passes patientId)
//   - Button label names the patient
//   - No "Share with care team" button (provider doesn't share back to patient)
//   - "Add to patient record" callback for the parent to handle
//   - PDF download button (same PDFDownloadButton used on patient side)

import { useState } from "react";
import dynamic from "next/dynamic";
import ReportDisplay from "@/app/dashboard/report/ReportDisplay";
import type { ReportData, ReportChartData, ComputedScore } from "@/lib/types";

// PDFDownloadButton uses @react-pdf/renderer which requires browser APIs — no SSR.
const PDFDownloadButton = dynamic(
  () => import("@/app/dashboard/report/PDFDownloadButton"),
  { ssr: false }
);

type Props = {
  patientId: string;
  patientName: string;
  defaultFrom: string;
  defaultTo: string;
  onAddNote: (note: string) => void;
};

export default function ProviderReportClient({
  patientId,
  patientName,
  defaultFrom,
  defaultTo,
  onAddNote,
}: Props) {
  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo]     = useState(defaultTo);
  const [report, setReport]       = useState<ReportData | null>(null);
  const [chartData, setChartData] = useState<ReportChartData | null>(null);
  const [proScore, setProScore]   = useState<ComputedScore | null>(null);
  const [entryCount, setEntryCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState<string | null>(null);

  async function handleGenerate() {
    setLoading(true);
    setError(null);
    setReport(null);
    setChartData(null);
    setProScore(null);
    try {
      const res = await fetch("/api/provider/generate-report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ patientId, from, to: to + "T23:59:59Z" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Something went wrong. Please try again.");
      } else {
        setReport(data.report as ReportData);
        setChartData(data.chartData as ReportChartData);
        setProScore((data.proScore as ComputedScore) ?? null);
        setEntryCount(data.entryCount);
      }
    } catch {
      setError("Network error. Please check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  const dateRangeLabel = `${new Date(from).toLocaleDateString("en-US", {
    month: "long", day: "numeric", year: "numeric",
  })} – ${new Date(to).toLocaleDateString("en-US", {
    month: "long", day: "numeric", year: "numeric",
  })}`;

  function handleAddNote() {
    const summary = report?.one_line_summary ?? "Report generated";
    onAddNote(`Report (${dateRangeLabel}): ${summary}`);
  }

  return (
    <div className="space-y-4">
      {/* Date range + generate */}
      <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-end gap-4">
          <div className="space-y-1">
            <label htmlFor="prov-report-from" className="block text-sm text-gray-500">
              From
            </label>
            <input
              id="prov-report-from"
              type="date"
              value={from}
              max={to}
              onChange={(e) => setFrom(e.target.value)}
              className="rounded-lg border border-gray-200 px-4 py-3 text-base focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="prov-report-to" className="block text-sm text-gray-500">
              To
            </label>
            <input
              id="prov-report-to"
              type="date"
              value={to}
              min={from}
              onChange={(e) => setTo(e.target.value)}
              className="rounded-lg border border-gray-200 px-4 py-3 text-base focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100"
            />
          </div>
          <button
            onClick={handleGenerate}
            disabled={loading}
            className="rounded-xl bg-rose-500 px-6 py-3 text-base font-medium text-white hover:bg-rose-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? "Generating…" : `Generate Clinical Report for ${patientName}`}
          </button>
        </div>
        <p className="mt-3 text-sm text-gray-400">
          Report is generated from the patient&apos;s logged check-ins and saved to their record.
        </p>
      </div>

      {/* Loading */}
      {loading && (
        <div className="rounded-2xl border border-gray-100 bg-white p-10 shadow-sm text-center">
          <div className="inline-block w-8 h-8 border-2 border-rose-200 border-t-rose-500 rounded-full animate-spin mb-4" />
          <p className="text-base text-gray-500">Analyzing check-ins and generating report…</p>
          <p className="text-sm text-gray-400 mt-1">This usually takes 10–20 seconds.</p>
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="rounded-xl bg-red-50 border border-red-100 px-4 py-3 text-base text-red-600">
          {error}
        </div>
      )}

      {/* Report output */}
      {report && chartData && (
        <div className="space-y-4">
          {/* Controls bar */}
          <div className="rounded-2xl border border-gray-100 bg-white px-5 py-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-base font-semibold text-gray-800">Clinical Summary — {patientName}</p>
              <p className="text-sm text-gray-400 mt-0.5">
                {dateRangeLabel} · {entryCount} check-in{entryCount !== 1 ? "s" : ""}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={handleAddNote}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700 hover:bg-emerald-100 transition-colors"
              >
                + Add to patient record
              </button>
              <PDFDownloadButton
                data={report}
                chartData={chartData}
                proScore={proScore}
                dateRangeLabel={dateRangeLabel}
                entryCount={entryCount}
              />
              <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-4 py-3 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
              >
                <svg width="13" height="13" viewBox="0 0 16 16" fill="none">
                  <path d="M4 6V1h8v5M4 12H2a1 1 0 01-1-1V7a1 1 0 011-1h12a1 1 0 011 1v4a1 1 0 01-1 1h-2M4 9h8v6H4V9z" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Print
              </button>
            </div>
          </div>

          <ReportDisplay
            data={report}
            chartData={chartData}
            entryCount={entryCount}
            dateRangeLabel={dateRangeLabel}
            proScore={proScore}
          />
        </div>
      )}
    </div>
  );
}
