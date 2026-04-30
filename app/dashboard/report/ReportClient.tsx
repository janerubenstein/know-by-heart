"use client";

// ReportClient — date range selector, report generation, print, and share.
// After generation, delegates all display to ReportDisplay.

import { useState, useTransition } from "react";
import dynamic from "next/dynamic";
import { shareReportWithCareTeam } from "./actions";
import ReportDisplay from "./ReportDisplay";
import type { ReportData, ReportChartData, ComputedScore } from "@/lib/types";

// PDFDownloadButton uses @react-pdf/renderer which requires browser APIs — no SSR.
const PDFDownloadButton = dynamic(() => import("./PDFDownloadButton"), { ssr: false });

export default function ReportClient({
  defaultFrom,
  defaultTo,
}: {
  defaultFrom: string;
  defaultTo: string;
}) {
  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(defaultTo);
  const [report, setReport] = useState<ReportData | null>(null);
  const [chartData, setChartData] = useState<ReportChartData | null>(null);
  const [proScore, setProScore] = useState<ComputedScore | null>(null);
  const [entryCount, setEntryCount] = useState<number>(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shareIsPending, startShareTransition] = useTransition();
  const [shareMessage, setShareMessage] = useState<string | null>(null);

  async function handleGenerate() {
    setLoading(true);
    setError(null);
    setReport(null);
    setChartData(null);
    setProScore(null);
    try {
      const res = await fetch("/api/generate-report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ from, to: to + "T23:59:59Z" }),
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

  function handlePrint() {
    window.print();
  }

  function handleShare() {
    setShareMessage(null);
    startShareTransition(async () => {
      const result = await shareReportWithCareTeam();
      if (result.error) {
        setShareMessage(`Error: ${result.error}`);
      } else if (result.count === 0) {
        setShareMessage(
          "No connected providers to share with. Add providers on your Care Team page."
        );
      } else {
        setShareMessage(
          `Report shared with ${result.count} provider${result.count !== 1 ? "s" : ""} on your care team.`
        );
      }
    });
  }

  const dateRangeLabel = `${new Date(from).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  })} – ${new Date(to).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  })}`;

  return (
    <div>
      {/* ── Date range + generate — hidden when printing ── */}
      <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm print:hidden">
        <h2 className="text-lg font-semibold text-gray-700 mb-4">
          Select date range
        </h2>
        <div className="flex flex-wrap items-end gap-4">
          <div className="space-y-1">
            <label htmlFor="from" className="block text-sm text-gray-500">
              From
            </label>
            <input
              id="from"
              type="date"
              value={from}
              max={to}
              onChange={(e) => setFrom(e.target.value)}
              className="rounded-lg border border-gray-200 px-4 py-3 text-base text-gray-900 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="to" className="block text-sm text-gray-500">
              To
            </label>
            <input
              id="to"
              type="date"
              value={to}
              min={from}
              onChange={(e) => setTo(e.target.value)}
              className="rounded-lg border border-gray-200 px-4 py-3 text-base text-gray-900 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100"
            />
          </div>
          <button
            onClick={handleGenerate}
            disabled={loading}
            className="rounded-xl bg-rose-500 px-6 py-3 text-lg font-medium text-white hover:bg-rose-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? "Generating…" : "Generate Report"}
          </button>
        </div>
        <p className="mt-3 text-sm text-gray-500">
          Reports are generated fresh each time from your selected date range
          and saved so you and connected providers can review them.
        </p>
      </div>

      {/* ── Loading ── */}
      {loading && (
        <div className="mt-6 rounded-2xl border border-gray-100 bg-white p-10 shadow-sm text-center print:hidden">
          <div className="inline-block w-8 h-8 border-2 border-rose-200 border-t-rose-500 rounded-full animate-spin mb-4" />
          <p className="text-base text-gray-500">
            Analyzing your check-ins and writing your report…
          </p>
          <p className="text-sm text-gray-400 mt-1">
            This usually takes 10–20 seconds.
          </p>
        </div>
      )}

      {/* ── Error ── */}
      {error && (
        <div className="mt-6 rounded-xl bg-red-50 border border-red-100 px-4 py-3 text-base text-red-600 print:hidden">
          {error}
        </div>
      )}

      {/* ── Report output ── */}
      {report && chartData && (
        <div className="mt-6 space-y-4" id="report-output">
          {/* Print / Share controls — screen only */}
          <div className="rounded-2xl border border-gray-100 bg-white px-5 py-4 shadow-sm print:hidden">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-base font-semibold text-gray-800">
                  Clinical Summary
                </p>
                <p className="text-sm text-gray-400 mt-0.5">
                  {dateRangeLabel} · {entryCount} check-in
                  {entryCount !== 1 ? "s" : ""}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={handleShare}
                  disabled={shareIsPending}
                  className="inline-flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-lg font-medium text-rose-700 hover:bg-rose-100 transition-colors disabled:opacity-50"
                >
                  {shareIsPending ? "Sharing…" : "Share with Care Team"}
                </button>
                <PDFDownloadButton
                  data={report}
                  chartData={chartData}
                  proScore={proScore}
                  dateRangeLabel={dateRangeLabel}
                  entryCount={entryCount}
                />
                <button
                  onClick={handlePrint}
                  className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-4 py-3 text-lg font-medium text-gray-700 hover:bg-gray-50 transition-colors"
                >
                  <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                    <path
                      d="M4 6V1h8v5M4 12H2a1 1 0 01-1-1V7a1 1 0 011-1h12a1 1 0 011 1v4a1 1 0 01-1 1h-2M4 9h8v6H4V9z"
                      stroke="currentColor"
                      strokeWidth="1.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  Print
                </button>
              </div>
            </div>
            {shareMessage && (
              <p
                className={`mt-3 text-base ${
                  shareMessage.startsWith("Error")
                    ? "text-red-600"
                    : "text-emerald-700"
                }`}
              >
                {shareMessage}
              </p>
            )}
          </div>

          {/* Disclaimer notices */}
          <div className="rounded-xl bg-amber-50 border border-amber-100 px-4 py-3 text-sm text-amber-700 print:hidden">
            <strong>Note:</strong> This report is generated by AI to help you
            communicate with your care team. It is not a medical diagnosis or
            clinical opinion. Always discuss your health with your doctor.
          </div>
          <div className="rounded-xl bg-blue-50 border border-blue-100 px-4 py-3 text-sm text-blue-700 print:hidden">
            <strong>Data policy:</strong> Generated reports are saved to your
            account and can be viewed by providers connected on your care team.
          </div>

          {/* Main report layout */}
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
