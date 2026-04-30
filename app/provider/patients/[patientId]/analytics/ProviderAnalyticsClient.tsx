"use client";

// ProviderAnalyticsClient — stacked analytics view for the Analytics tab.
//
// Sections (top to bottom, no internal tabs):
//   1. Report generator + past reports list
//   2. Patient's health trends (last 30 days)
//   3. Custom correlation analysis

import { useState } from "react";
import ProviderReportClient from "./ProviderReportClient";
import TrendsCharts from "@/app/dashboard/trends/TrendsCharts";
import AnalysisClient from "@/app/dashboard/analysis/AnalysisClient";
import ProviderHealthStatusCard from "@/components/pro/ProviderHealthStatusCard";
import type {
  VitalDataPoint,
  SymptomFrequency,
  AdherenceSummary,
  WearableDataPoint,
  Report,
  ReportData,
  ComputedScore,
  ProResponseDetail,
} from "@/lib/types";

// ─── Past report row ──────────────────────────────────────────────────────────

// Renders a compact text preview of a stored report (JSON or legacy prose).
function renderStoredReport(content: string) {
  try {
    const data = JSON.parse(content) as ReportData;
    return (
      <div className="space-y-3 text-base text-gray-700">
        <p className="font-medium text-gray-800">{data.one_line_summary}</p>
        {data.notable_concerns.length > 0 && (
          <div>
            <p className="text-sm font-semibold text-gray-400 uppercase tracking-wide mb-1">Concerns</p>
            <ul className="list-disc pl-4 space-y-0.5">
              {data.notable_concerns.map((c, i) => <li key={i}>{c}</li>)}
            </ul>
          </div>
        )}
        {data.positive_findings.length > 0 && (
          <div>
            <p className="text-sm font-semibold text-gray-400 uppercase tracking-wide mb-1">Positive</p>
            <ul className="list-disc pl-4 space-y-0.5">
              {data.positive_findings.map((f, i) => <li key={i}>{f}</li>)}
            </ul>
          </div>
        )}
        <div className="flex gap-4 text-sm text-gray-400 pt-1">
          {data.key_averages.energy != null && <span>Avg energy {data.key_averages.energy.toFixed(1)}/10</span>}
          {data.key_averages.stress != null && <span>Stress {data.key_averages.stress.toFixed(1)}/10</span>}
          {data.key_averages.medication_adherence_pct != null && (
            <span>Med adherence {data.key_averages.medication_adherence_pct.toFixed(0)}%</span>
          )}
        </div>
      </div>
    );
  } catch {
    return <div className="whitespace-pre-wrap text-base text-gray-700 leading-relaxed">{content}</div>;
  }
}

function ReportRow({
  report,
  currentProviderId,
  patientName,
}: {
  report: Report;
  currentProviderId: string;
  patientName: string;
}) {
  const [expanded, setExpanded] = useState(false);

  let generator: string;
  if (report.provider_user_id === currentProviderId) generator = "You";
  else if (report.provider_user_id) generator = "Another provider";
  else generator = patientName;

  const dateGenerated = new Date(report.generated_at).toLocaleDateString("en-US", {
    month: "short", day: "numeric", year: "numeric",
  });
  // date_range_from / date_range_to are stored as "YYYY-MM-DD"
  const rangeFrom = new Date(report.date_range_from + "T12:00:00").toLocaleDateString("en-US", {
    month: "short", day: "numeric",
  });
  const rangeTo = new Date(report.date_range_to + "T12:00:00").toLocaleDateString("en-US", {
    month: "short", day: "numeric", year: "numeric",
  });

  return (
    <div className="border-t border-gray-100 first:border-0 pt-3 first:pt-0">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-base font-medium text-gray-800">
            {rangeFrom} – {rangeTo}
          </p>
          <p className="text-sm text-gray-400 mt-0.5">
            Generated {dateGenerated} · By {generator}
          </p>
        </div>
        <button
          onClick={() => setExpanded((v) => !v)}
          className="shrink-0 text-sm font-medium text-rose-600 hover:text-rose-700 transition-colors"
        >
          {expanded ? "Hide ▲" : "View ▼"}
        </button>
      </div>
      {expanded && (
        <div className="mt-3 rounded-xl bg-gray-50 border border-gray-100 px-4 py-3">
          {renderStoredReport(report.content)}
        </div>
      )}
    </div>
  );
}

// ─── Section wrapper ──────────────────────────────────────────────────────────

function SectionCard({
  heading,
  subheading,
  children,
}: {
  heading: string;
  subheading?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-gray-100 bg-white shadow-sm">
      <div className="px-6 pt-5 pb-3">
        <p className="text-sm font-semibold uppercase tracking-widest text-gray-400">{heading}</p>
        {subheading && <p className="mt-0.5 text-base text-gray-500">{subheading}</p>}
      </div>
      <div className="px-6 pb-6">{children}</div>
    </div>
  );
}

// ─── Props ────────────────────────────────────────────────────────────────────

type Props = {
  patientId: string;
  patientName: string;
  currentProviderId: string;
  hasWearables: boolean;
  hasCheckIns: boolean;
  defaultFrom: string;
  defaultTo: string;
  vitalData: VitalDataPoint[];
  symptomFrequency: SymptomFrequency[];
  adherence: AdherenceSummary;
  wearableData: WearableDataPoint[];
  reports: Report[];
  proScore: ComputedScore | null;
  allResponses: ProResponseDetail[];
  lastAssessmentDate: string | null;
};

// ─── Main component ───────────────────────────────────────────────────────────

export default function ProviderAnalyticsClient({
  patientId,
  patientName,
  currentProviderId,
  hasWearables,
  hasCheckIns,
  defaultFrom,
  defaultTo,
  vitalData,
  symptomFrequency,
  adherence,
  wearableData,
  reports,
  proScore,
  allResponses,
  lastAssessmentDate,
}: Props) {
  return (
    <div className="space-y-6">

      {/* ── 1. Health Status (PRO score) ── */}
      <ProviderHealthStatusCard
        score={proScore}
        allResponses={allResponses}
        lastAssessmentDate={lastAssessmentDate}
      />

      {/* ── 2. Report generation + past reports ── */}
      <SectionCard
        heading="Clinical report"
        subheading={`Generate or review AI-assisted clinical summaries for ${patientName}`}
      >
        {/* Generator */}
        <div className="mb-6">
          <ProviderReportClient
            patientId={patientId}
            patientName={patientName}
            defaultFrom={defaultFrom}
            defaultTo={defaultTo}
            onAddNote={() => {}} // note panel removed in this layout
          />
        </div>

        {/* Past reports list */}
        {reports.length > 0 ? (
          <div>
            <p className="text-sm font-semibold text-gray-400 uppercase tracking-wide mb-3">
              Previously generated reports
            </p>
            <div className="space-y-3">
              {reports.map((r) => (
                <ReportRow
                  key={r.id}
                  report={r}
                  currentProviderId={currentProviderId}
                  patientName={patientName}
                />
              ))}
            </div>
          </div>
        ) : (
          <p className="text-base text-gray-400">
            No reports yet. Generate the first one above.
          </p>
        )}
      </SectionCard>

      {/* ── 2. Health Trends ── */}
      <div className="rounded-2xl border border-gray-100 bg-white shadow-sm overflow-hidden">
        <div className="px-6 pt-5 pb-3">
          <p className="text-sm font-semibold uppercase tracking-widest text-gray-400">
            Patient's health trends
          </p>
          <p className="mt-0.5 text-base text-gray-500">Last 30 days of patient-reported data</p>
        </div>
        {hasCheckIns || hasWearables ? (
          <TrendsCharts
            vitalData={vitalData}
            symptomFrequency={symptomFrequency}
            adherence={adherence}
            wearableData={wearableData}
          />
        ) : (
          <div className="px-6 pb-6">
            <p className="text-base text-gray-400">
              No check-ins or wearable data in the last 30 days.
            </p>
          </div>
        )}
      </div>

      {/* ── 3. Custom Analysis ── */}
      <SectionCard
        heading="Custom analysis"
        subheading="Explore correlations in the patient's data"
      >
        <AnalysisClient userId={patientId} hasWearables={hasWearables} />
      </SectionCard>

    </div>
  );
}
