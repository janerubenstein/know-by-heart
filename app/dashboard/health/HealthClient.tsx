"use client";

// HealthClient — tab switcher for the /dashboard/health page.
// Analytics tab: Clinical Report + Health Trends + Custom Analysis (all reused components).
// Calendar tab: monthly calendar with check-in and wearable indicators.

import { useState } from "react";
import ReportClient from "@/app/dashboard/report/ReportClient";
import TrendsCharts from "@/app/dashboard/trends/TrendsCharts";
import AnalysisClient from "@/app/dashboard/analysis/AnalysisClient";
import CalendarView from "@/components/CalendarView";
import HealthStatusCard from "@/components/pro/HealthStatusCard";
import type {
  VitalDataPoint,
  SymptomFrequency,
  AdherenceSummary,
  WearableDataPoint,
  ComputedScore,
  ProScorePoint,
  ProResponseDetail,
} from "@/lib/types";

type Tab = "analytics" | "calendar";

// ─── Section wrapper ──────────────────────────────────────────────────────────

function Section({
  heading,
  children,
  className,
  hideHeadingOnPrint,
}: {
  heading: string;
  children: React.ReactNode;
  className?: string;
  hideHeadingOnPrint?: boolean;
}) {
  return (
    <div className={`space-y-4 pt-6 border-t border-gray-100 first:border-0 first:pt-0 ${className ?? ""}`}>
      <p className={`text-sm font-semibold uppercase tracking-widest text-gray-400 ${hideHeadingOnPrint ? "print-hide" : ""}`}>
        {heading}
      </p>
      {children}
    </div>
  );
}

// ─── Props ────────────────────────────────────────────────────────────────────

type Props = {
  userId: string;
  hasWearables: boolean;
  hasCheckIns: boolean;
  defaultFrom: string;
  defaultTo: string;
  vitalData: VitalDataPoint[];
  symptomFrequency: SymptomFrequency[];
  adherence: AdherenceSummary;
  wearableData: WearableDataPoint[];
  proScore: ComputedScore | null;
  scoreHistory: ProScorePoint[];
  recentResponses: ProResponseDetail[];
};

// ─── Main component ───────────────────────────────────────────────────────────

export default function HealthClient({
  userId,
  hasWearables,
  hasCheckIns,
  defaultFrom,
  defaultTo,
  vitalData,
  symptomFrequency,
  adherence,
  wearableData,
  proScore,
  scoreHistory,
  recentResponses,
}: Props) {
  const [activeTab, setActiveTab] = useState<Tab>("analytics");

  return (
    <div className="space-y-6">

      {/* ── Page header — hidden on print ── */}
      <div className="print-hide">
        <h1 className="text-base font-semibold text-gray-900">My Health</h1>
        <p className="mt-1 text-gray-500">Clinical report, trends, analysis, and calendar.</p>
      </div>

      {/* ── Tab switcher — hidden on print ── */}
      <div className="flex gap-2 print-hide">
        <button
          onClick={() => setActiveTab("analytics")}
          className={`rounded-full px-5 py-3 text-base font-medium transition-colors ${
            activeTab === "analytics"
              ? "bg-rose-500 text-white"
              : "border border-gray-200 bg-white text-gray-500 hover:text-gray-800 hover:border-gray-300"
          }`}
        >
          Analytics
        </button>
        <button
          onClick={() => setActiveTab("calendar")}
          className={`rounded-full px-5 py-3 text-base font-medium transition-colors ${
            activeTab === "calendar"
              ? "bg-rose-500 text-white"
              : "border border-gray-200 bg-white text-gray-500 hover:text-gray-800 hover:border-gray-300"
          }`}
        >
          Calendar
        </button>
      </div>

      {/* ── Analytics tab ── */}
      {activeTab === "analytics" && (
        <div className="space-y-0">

          {/* Section A: Health Status (PRO score) */}
          <Section heading="Health Status" className="print-hide">
            <HealthStatusCard
              score={proScore}
              scoreHistory={scoreHistory}
              recentResponses={recentResponses}
            />
          </Section>

          {/* Section B: Clinical Report — heading hidden on print, content visible */}
          <Section heading="Clinical Report" hideHeadingOnPrint>
            <ReportClient defaultFrom={defaultFrom} defaultTo={defaultTo} />
          </Section>

          {/* Section B: Health Trends — hidden on print entirely */}
          <Section heading="Health Trends" className="print-hide">
            {hasCheckIns || hasWearables ? (
              <TrendsCharts
                vitalData={vitalData}
                symptomFrequency={symptomFrequency}
                adherence={adherence}
                wearableData={wearableData}
              />
            ) : (
              <div className="rounded-2xl border border-dashed border-gray-200 bg-white p-8 text-center">
                <p className="text-base text-gray-400">No data yet.</p>
                <p className="mt-1 text-sm text-gray-400">
                  Complete a few{" "}
                  <a href="/dashboard/checkin" className="text-rose-600 hover:underline">
                    daily check-ins
                  </a>{" "}
                  to see trends here.
                </p>
              </div>
            )}
          </Section>

          {/* Section C: Custom Analysis — hidden on print entirely */}
          <Section heading="Custom Analysis" className="print-hide">
            <AnalysisClient userId={userId} hasWearables={hasWearables} />
          </Section>

        </div>
      )}

      {/* ── Calendar tab ── */}
      {activeTab === "calendar" && (
        <CalendarView userId={userId} />
      )}

    </div>
  );
}
