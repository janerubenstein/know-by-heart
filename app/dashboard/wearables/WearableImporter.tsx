"use client";

// WearableImporter — handles file upload, parsing, aggregation, and upsert.
// Supports three sources:
//   • Apple Health (via SimpleHealthExport iOS app) — one CSV per metric
//   • Whoop — single CSV export with all metrics in one file
//   • Garmin Connect — multiple JSON files from the DI_CONNECT export folder

import { useRef, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { WearableRow } from "@/lib/types";

// ─── Apple Health metric types ─────────────────────────────────────────────

type MetricField =
  | "resting_heart_rate"
  | "hrv_ms"
  | "oxygen_saturation"
  | "step_count"
  | "sleep_hours"
  | "flights_climbed";

const METRIC_TYPE_MAP: Record<string, MetricField> = {
  HKQuantityTypeIdentifierRestingHeartRate:         "resting_heart_rate",
  HKQuantityTypeIdentifierHeartRateVariabilitySDNN: "hrv_ms",
  HKQuantityTypeIdentifierOxygenSaturation:         "oxygen_saturation",
  HKQuantityTypeIdentifierStepCount:                "step_count",
  HKCategoryTypeIdentifierSleepAnalysis:            "sleep_hours",
  HKQuantityTypeIdentifierFlightsClimbed:           "flights_climbed",
};

const METRIC_LABELS: Record<MetricField, string> = {
  resting_heart_rate: "Resting Heart Rate",
  hrv_ms:             "Heart Rate Variability (HRV)",
  oxygen_saturation:  "Blood Oxygen (SpO2)",
  step_count:         "Step Count",
  sleep_hours:        "Sleep",
  flights_climbed:    "Flights Climbed",
};

// ─── CSV parsing ───────────────────────────────────────────────────────────

function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (const char of line) {
    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result;
}

function parseCSV(text: string): Record<string, string>[] {
  let lines = text.replace(/\r/g, "").split("\n").filter((l) => l.trim());
  if (lines[0]?.toLowerCase().startsWith("sep=")) {
    lines = lines.slice(1);
  }
  if (lines.length < 2) return [];
  const headers = parseCSVLine(lines[0]).map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const values = parseCSVLine(line);
    const row: Record<string, string> = {};
    headers.forEach((h, i) => { row[h] = (values[i] ?? "").trim(); });
    return row;
  });
}

// ─── Apple Health detection + aggregation ─────────────────────────────────

function detectAppleHealthMetric(rows: Record<string, string>[]): MetricField | null {
  const firstRow = rows[0];
  if (!firstRow) return null;
  return METRIC_TYPE_MAP[firstRow.type?.trim()] ?? null;
}

function getDateStr(appleDate: string): string {
  return appleDate.split(" ")[0];
}

function parseDateStr(appleDate: string): Date {
  const normalized = appleDate
    .replace(" ", "T")
    .replace(/ ([+-])(\d{2})(\d{2})$/, "$1$2:$3");
  return new Date(normalized);
}

function aggregateAppleHealthRows(
  rows: Record<string, string>[],
  metric: MetricField
): Record<string, number> {
  if (metric === "sleep_hours") {
    const sleepMap: Record<string, number> = {};
    for (const row of rows) {
      if (!row.value?.includes("Asleep")) continue;
      const date = getDateStr(row.startDate ?? "");
      if (!date || !row.endDate) continue;
      const start = parseDateStr(row.startDate);
      const end   = parseDateStr(row.endDate);
      const hours = (end.getTime() - start.getTime()) / 3_600_000;
      if (hours > 0 && hours < 24) {
        sleepMap[date] = (sleepMap[date] ?? 0) + hours;
      }
    }
    return sleepMap;
  }

  const dayMap: Record<string, number[]> = {};
  for (const row of rows) {
    const date = getDateStr(row.startDate ?? "");
    if (!date || !row.value) continue;
    const value = parseFloat(row.value);
    if (isNaN(value)) continue;
    const adjusted = metric === "oxygen_saturation" ? value * 100 : value;
    if (!dayMap[date]) dayMap[date] = [];
    dayMap[date].push(adjusted);
  }

  const result: Record<string, number> = {};
  for (const [date, values] of Object.entries(dayMap)) {
    if (metric === "step_count" || metric === "flights_climbed") {
      result[date] = Math.round(values.reduce((a, b) => a + b, 0));
    } else {
      const avg = values.reduce((a, b) => a + b, 0) / values.length;
      result[date] = Math.round(avg * 10) / 10;
    }
  }
  return result;
}

// ─── Whoop detection + parsing ─────────────────────────────────────────────

function isWhoopFile(rows: Record<string, string>[]): boolean {
  const firstRow = rows[0];
  if (!firstRow) return false;
  return "Recovery score %" in firstRow || "Day Strain" in firstRow;
}

function parseWhoopDate(dateStr: string): string {
  if (!dateStr) return "";
  const datePart = dateStr.split(" ")[0];
  const parts = datePart.split("/");
  if (parts.length !== 3) return "";
  const [month, day, year] = parts.map(Number);
  if (!year || !month || !day) return "";
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

type WhoopRowData = {
  date: string;
  resting_heart_rate: number | null;
  hrv_ms: number | null;
  oxygen_saturation: number | null;
  sleep_hours: number | null;
  recovery_score: number | null;
  strain_score: number | null;
  respiratory_rate: number | null;
  skin_temp_celsius: number | null;
  sleep_performance_pct: number | null;
};

function parseWhoopRows(rows: Record<string, string>[]): WhoopRowData[] {
  function num(row: Record<string, string>, key: string): number | null {
    const v = row[key]?.trim();
    if (!v) return null;
    const n = parseFloat(v);
    return isNaN(n) ? null : n;
  }

  return rows
    .map((row): WhoopRowData | null => {
      const date = parseWhoopDate(row["Cycle start time"] ?? "");
      if (!date) return null;

      const sleepMin = num(row, "Asleep duration (min)");
      const sleep_hours = sleepMin !== null
        ? Math.round((sleepMin / 60) * 10) / 10
        : null;

      return {
        date,
        resting_heart_rate:    num(row, "Resting heart rate (bpm)"),
        hrv_ms:                num(row, "Heart rate variability (ms)"),
        oxygen_saturation:     num(row, "Blood oxygen %"),
        sleep_hours,
        recovery_score:        num(row, "Recovery score %"),
        strain_score:          num(row, "Day Strain"),
        respiratory_rate:      num(row, "Respiratory rate (rpm)"),
        skin_temp_celsius:     num(row, "Skin temp (celsius)"),
        sleep_performance_pct: num(row, "Sleep performance %"),
      };
    })
    .filter((r): r is WhoopRowData => r !== null);
}

// ─── Garmin Connect parsing ────────────────────────────────────────────────
//
// Garmin exports JSON arrays. Three file patterns are recognized:
//   UDSFile_*.json          → daily activity summaries
//   *_sleepData.json        → sleep stage data
//   *_healthStatusData.json → HRV, HR, SpO2, skin temp, respiration

type GarminSubtype = "uds" | "sleep" | "health" | "ignored";

type GarminRowData = {
  date: string;               // YYYY-MM-DD
  resting_heart_rate: number | null;
  hrv_ms: number | null;
  oxygen_saturation: number | null;
  step_count: number | null;
  sleep_hours: number | null;
  flights_climbed: number | null;
  respiratory_rate: number | null;
  skin_temp_celsius: number | null;
};

function detectGarminSubtype(fileName: string): GarminSubtype {
  // Use only the base filename (handles webkitRelativePath paths)
  const base = fileName.split("/").pop()?.split("\\").pop() ?? fileName;
  const lower = base.toLowerCase();
  if (lower.startsWith("udsfile_")) return "uds";
  if (lower.endsWith("_sleepdata.json")) return "sleep";
  if (lower.endsWith("_healthstatusdata.json")) return "health";
  return "ignored";
}

// Extract a YYYY-MM-DD date string from a Garmin entry object.
// Garmin uses calendarDate in most file types.
function extractGarminDate(entry: Record<string, unknown>): string {
  const v = entry.calendarDate ?? entry.startTimeLocal ?? entry.date;
  if (typeof v === "string") return v.split("T")[0];
  return "";
}

function numField(v: unknown): number | null {
  if (typeof v !== "number" || isNaN(v)) return null;
  return v;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

// Parse UDSFile_*.json — one entry per day.
// Skips entries where includesWellnessData === false.
function parseGarminUDS(entries: Record<string, unknown>[]): Record<string, Partial<GarminRowData>> {
  const result: Record<string, Partial<GarminRowData>> = {};
  for (const entry of entries) {
    if (entry.includesWellnessData === false) continue;

    const date = extractGarminDate(entry);
    if (!date) continue;

    const row: Partial<GarminRowData> = {};

    const steps = numField(entry.totalSteps);
    if (steps !== null) row.step_count = Math.round(steps);

    const floors = numField(entry.floorsAscendedInMeters);
    if (floors !== null) row.flights_climbed = Math.round(floors / 3);

    const hr = numField(entry.restingHeartRate);
    if (hr !== null && hr >= 30 && hr <= 130) row.resting_heart_rate = hr;

    // Respiration is nested under entry.respiration.avgWakingRespirationValue
    const respObj = entry.respiration;
    if (respObj && typeof respObj === "object" && !Array.isArray(respObj)) {
      const avgWaking = numField((respObj as Record<string, unknown>).avgWakingRespirationValue);
      if (avgWaking !== null && avgWaking > 0) row.respiratory_rate = round1(avgWaking);
    }

    result[date] = { ...result[date], ...row };
  }
  return result;
}

// Parse *_sleepData.json — one entry per sleep session.
// Skips retro entries and sessions with zero actual sleep.
function parseGarminSleep(entries: Record<string, unknown>[]): Record<string, Partial<GarminRowData>> {
  const result: Record<string, Partial<GarminRowData>> = {};

  function asleepSeconds(obj: Record<string, unknown>): number {
    const deep  = typeof obj.deepSleepSeconds  === "number" ? obj.deepSleepSeconds  : 0;
    const light = typeof obj.lightSleepSeconds === "number" ? obj.lightSleepSeconds : 0;
    const rem   = typeof obj.remSleepSeconds   === "number" ? obj.remSleepSeconds   : 0;
    return (deep as number) + (light as number) + (rem as number);
  }

  for (const entry of entries) {
    if (entry.retro === true) continue;

    const date = extractGarminDate(entry);
    if (!date) continue;

    let totalSeconds = asleepSeconds(entry as Record<string, unknown>);

    if (Array.isArray(entry.napList)) {
      for (const nap of entry.napList) {
        if (nap && typeof nap === "object") {
          totalSeconds += asleepSeconds(nap as Record<string, unknown>);
        }
      }
    }

    if (totalSeconds === 0) continue;

    result[date] = {
      ...result[date],
      sleep_hours: round1(totalSeconds / 3600),
    };
  }
  return result;
}

// Parse *_healthStatusData.json — one entry per day with a metrics array.
// Overrides HR/HRV/respiration/SpO2/skinTemp from UDS (this source is cleaner).
function parseGarminHealthStatus(entries: Record<string, unknown>[]): Record<string, Partial<GarminRowData>> {
  const result: Record<string, Partial<GarminRowData>> = {};

  for (const entry of entries) {
    const date = extractGarminDate(entry);
    if (!date) continue;

    if (!Array.isArray(entry.metrics)) continue;

    const row: Partial<GarminRowData> = {};

    for (const metric of entry.metrics) {
      if (!metric || typeof metric !== "object") continue;
      const m = metric as Record<string, unknown>;
      if (m.value == null) continue;
      const v = numField(m.value);
      if (v === null) continue;

      switch (m.type) {
        case "HRV":        row.hrv_ms              = round1(v); break;
        case "HR":         row.resting_heart_rate  = v;         break;
        case "SPO2":       row.oxygen_saturation   = round1(v); break;
        case "SKIN_TEMP_C": row.skin_temp_celsius  = round1(v); break;
        case "RESPIRATION": row.respiratory_rate   = round1(v); break;
      }
    }

    if (Object.keys(row).length > 0) {
      result[date] = { ...result[date], ...row };
    }
  }
  return result;
}

// ─── Oura Ring parsing ────────────────────────────────────────────────────
//
// Oura exports a single daily-summary CSV from cloud.ouraring.com → Trends → Download.
// All durations in the export are in seconds.

type OuraRowData = {
  date: string;
  resting_heart_rate: number | null;
  hrv_ms:             number | null;
  oxygen_saturation:  number | null;
  step_count:         number | null;
  sleep_hours:        number | null;
  respiratory_rate:   number | null;
  skin_temp_celsius:  number | null;
};

// Detect Oura by checking whether any column header contains one of these
// substrings (case-insensitive). This is deliberately broad to survive minor
// header-name variations between Oura export versions.
const OURA_DETECTION_SIGNALS = [
  "sleep score",
  "readiness score",
  "activity score",
  "lowest resting heart rate",
  "average hrv",
];

function isOuraFile(rows: Record<string, string>[]): boolean {
  const firstRow = rows[0];
  if (!firstRow) return false;
  const keys = Object.keys(firstRow).map((k) => k.toLowerCase());
  return OURA_DETECTION_SIGNALS.some((signal) =>
    keys.some((k) => k.includes(signal))
  );
}

// Return the first numeric value found for a set of case-insensitive column aliases.
function ouraField(lowerRow: Record<string, string>, ...aliases: string[]): number | null {
  for (const alias of aliases) {
    const v = lowerRow[alias.toLowerCase()]?.trim();
    if (!v || v === "") continue;
    const n = parseFloat(v);
    if (!isNaN(n)) return n;
  }
  return null;
}

function parseOuraDate(raw: string): string {
  const s = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  // Attempt generic parse and reformat
  const d = new Date(s);
  if (isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseOuraRows(rows: Record<string, string>[]): OuraRowData[] {
  const seenDates = new Set<string>();

  return rows
    .map((row): OuraRowData | null => {
      // Build case-insensitive lookup once per row
      const lr: Record<string, string> = {};
      for (const [k, v] of Object.entries(row)) lr[k.toLowerCase()] = v;

      // Date
      const rawDate = lr["date"] ?? lr["day"] ?? lr["summary_date"] ?? "";
      const date = parseOuraDate(rawDate);
      if (!date) return null;
      if (seenDates.has(date)) return null; // keep first occurrence of duplicates
      seenDates.add(date);

      // Resting HR (bpm, integer, 30–130)
      const rhrRaw = ouraField(lr,
        "lowest resting heart rate", "resting heart rate", "lowest_hr", "rhr"
      );
      const resting_heart_rate =
        rhrRaw !== null && rhrRaw >= 30 && rhrRaw <= 130
          ? Math.round(rhrRaw)
          : null;

      // HRV (ms, 0–300)
      const hrvRaw = ouraField(lr, "average hrv", "hrv average", "hrv", "hrv_balance");
      const hrv_ms =
        hrvRaw !== null && hrvRaw >= 0 && hrvRaw <= 300
          ? Math.round(hrvRaw * 10) / 10
          : null;

      // SpO2 (%). Oura may export as fraction (0–1) or percentage (70–100).
      const spo2Raw = ouraField(lr, "average spo2", "spo2", "average blood oxygen", "spo2_percentage");
      let oxygen_saturation: number | null = null;
      if (spo2Raw !== null) {
        const val = spo2Raw <= 1.0 ? spo2Raw * 100 : spo2Raw;
        if (val >= 70 && val <= 100) oxygen_saturation = Math.round(val * 10) / 10;
      }

      // Steps (integer)
      const stepsRaw = ouraField(lr, "steps", "activity steps", "total steps");
      const step_count = stepsRaw !== null ? Math.round(stepsRaw) : null;

      // Sleep (source: seconds → hours)
      const sleepRaw = ouraField(lr,
        "total sleep duration", "total sleep time", "sleep duration", "sleep_duration"
      );
      let sleep_hours: number | null = null;
      if (sleepRaw !== null) {
        const h = Math.round((sleepRaw / 3600) * 100) / 100;
        if (h >= 0 && h <= 24) sleep_hours = h;
      }

      // Respiratory rate (rpm, 5–40)
      const respRaw = ouraField(lr, "average respiration", "respiratory rate", "respiratory_rate");
      const respiratory_rate =
        respRaw !== null && respRaw >= 5 && respRaw <= 40
          ? Math.round(respRaw * 10) / 10
          : null;

      // Skin temp (°C, 30–40 absolute only).
      // "temperature_deviation" is a relative deviation — intentionally excluded
      // because we want absolute readings only.
      const skinRaw = ouraField(lr,
        "average skin temperature", "skin temp", "average_skin_temp"
        // "temperature_deviation" excluded
      );
      const skin_temp_celsius =
        skinRaw !== null && skinRaw >= 30 && skinRaw <= 40
          ? Math.round(skinRaw * 10) / 10
          : null;

      return {
        date,
        resting_heart_rate,
        hrv_ms,
        oxygen_saturation,
        step_count,
        sleep_hours,
        respiratory_rate,
        skin_temp_celsius,
      };
    })
    .filter((r): r is OuraRowData => r !== null);
}

// ─── Import summary type ───────────────────────────────────────────────────

type ImportSummary = {
  source: "apple_health" | "whoop" | "garmin" | "oura" | "mixed";
  days: number;
  from: string;
  to: string;
  metrics: string[];
  garminStats?: {
    uds: number;
    sleep: number;
    health: number;
    ignored: string[];
  };
  ouraStats?: {
    resting_hr:       number;
    hrv:              number;
    sleep:            number;
    steps:            number;
    respiratory_rate: number;
    spo2:             number;
  };
};

// ─── Parse result (discriminated union) ───────────────────────────────────

type ParseResult =
  | { ok: true;  type: "apple_health"; metric: MetricField; dayValues: Record<string, number>; fileName: string }
  | { ok: true;  type: "whoop";        rows: WhoopRowData[];                                    fileName: string }
  | { ok: true;  type: "garmin";       subtype: GarminSubtype; dayData: Record<string, Partial<GarminRowData>>; fileName: string }
  | { ok: true;  type: "oura";         rows: OuraRowData[];                                     fileName: string }
  | { ok: false; reason: "empty" | "unrecognized";                                              fileName: string };

// ─── Component ─────────────────────────────────────────────────────────────

type ActiveSource = "apple_health" | "whoop" | "garmin" | "oura";

export default function WearableImporter({
  recentData,
}: {
  recentData: WearableRow[];
}) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [isDragging, setIsDragging]       = useState(false);
  const [pendingFiles, setPendingFiles]   = useState<File[]>([]);
  const [importing, setImporting]         = useState(false);
  const [summary, setSummary]             = useState<ImportSummary | null>(null);
  const [importError, setImportError]     = useState<string | null>(null);
  const [fileWarnings, setFileWarnings]   = useState<string[]>([]);
  const [instructionsOpen, setInstructionsOpen] = useState(false);
  const [activeSource, setActiveSource]   = useState<ActiveSource>("apple_health");

  function addFiles(list: FileList | null) {
    if (!list) return;
    const validFiles = Array.from(list).filter((f) => {
      const n = f.name.toLowerCase();
      return n.endsWith(".csv") || n.endsWith(".json");
    });
    if (validFiles.length === 0) {
      setImportError("Please select CSV files (Apple Health / Whoop / Oura) or JSON files (Garmin Connect).");
      return;
    }
    setImportError(null);
    setSummary(null);
    setFileWarnings([]);
    setPendingFiles((prev) => {
      const existing = new Set(prev.map((f) => f.name));
      return [...prev, ...validFiles.filter((f) => !existing.has(f.name))];
    });
  }

  function removeFile(name: string) {
    setPendingFiles((prev) => prev.filter((f) => f.name !== name));
  }

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    addFiles(e.dataTransfer.files);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleImport() {
    if (pendingFiles.length === 0) return;
    setImporting(true);
    setImportError(null);
    setSummary(null);
    setFileWarnings([]);

    try {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated. Please refresh and try again.");

      const fileParseResults = await Promise.all(pendingFiles.map(parseFile));

      // Collect warnings for unrecognized / empty files
      const warnings: string[] = [];
      for (const result of fileParseResults) {
        if (result.ok) continue;
        if (result.reason === "empty") {
          warnings.push(`"${result.fileName}" — Empty file or no data rows found. Skipped.`);
        } else {
          warnings.push(`"${result.fileName}" — File format not recognized. Skipped.`);
        }
      }
      if (warnings.length > 0) setFileWarnings(warnings);

      // Split by source type
      const ahResults = fileParseResults.filter(
        (r): r is Extract<ParseResult, { type: "apple_health" }> => r.ok && r.type === "apple_health"
      );
      const whoopResults = fileParseResults.filter(
        (r): r is Extract<ParseResult, { type: "whoop" }> => r.ok && r.type === "whoop"
      );
      const garminResults = fileParseResults.filter(
        (r): r is Extract<ParseResult, { type: "garmin" }> => r.ok && r.type === "garmin"
      );
      const garminActive = garminResults.filter((r) => r.subtype !== "ignored");
      const ouraResults = fileParseResults.filter(
        (r): r is Extract<ParseResult, { type: "oura" }> => r.ok && r.type === "oura"
      );

      if (
        ahResults.length === 0 &&
        whoopResults.length === 0 &&
        garminActive.length === 0 &&
        ouraResults.length === 0
      ) {
        const allGarminIgnored = garminResults.length > 0 && garminActive.length === 0;
        if (allGarminIgnored) {
          throw new Error(
            "No Garmin files detected. Please upload the JSON files from the DI_CONNECT folder of your Garmin Connect export."
          );
        }
        throw new Error(
          "No recognized data found. Apple Health: use CSV files from SimpleHealthExport. Whoop: use the CSV export from your Whoop app. Garmin: use the JSON files from your DI_CONNECT export folder. Oura: use the CSV from cloud.ouraring.com → Trends → Download."
        );
      }

      const allUpsertDates: string[] = [];
      const detectedMetrics: Set<string> = new Set();

      const activeSources = new Set<string>();
      if (ahResults.length > 0) activeSources.add("apple_health");
      if (whoopResults.length > 0) activeSources.add("whoop");
      if (garminActive.length > 0) activeSources.add("garmin");
      if (ouraResults.length > 0) activeSources.add("oura");

      const summarySource: ImportSummary["source"] =
        activeSources.size > 1 ? "mixed" :
        activeSources.has("garmin") ? "garmin" :
        activeSources.has("whoop") ? "whoop" :
        activeSources.has("oura") ? "oura" : "apple_health";

      // ── Apple Health upsert ──────────────────────────────────────────────
      if (ahResults.length > 0) {
        const newDataMap: Record<string, Partial<Omit<WearableRow, "id" | "user_id" | "date" | "source" | "created_at">>> = {};
        for (const result of ahResults) {
          detectedMetrics.add(METRIC_LABELS[result.metric]);
          for (const [date, value] of Object.entries(result.dayValues)) {
            if (!newDataMap[date]) newDataMap[date] = {};
            newDataMap[date][result.metric] = value as never;
          }
        }
        const ahDates = Object.keys(newDataMap).sort();
        allUpsertDates.push(...ahDates);

        const { data: existingRows, error: fetchError } = await supabase
          .from("wearable_data")
          .select("*")
          .eq("user_id", user.id)
          .eq("source", "apple_health")
          .in("date", ahDates);
        if (fetchError) throw new Error(fetchError.message);

        const existingMap: Record<string, WearableRow> = {};
        for (const row of existingRows ?? []) existingMap[row.date] = row;

        const upsertRows = ahDates.map((date) => {
          const ex = existingMap[date];
          return {
            user_id:            user.id,
            date,
            source:             "apple_health",
            resting_heart_rate: newDataMap[date].resting_heart_rate ?? ex?.resting_heart_rate ?? null,
            hrv_ms:             newDataMap[date].hrv_ms             ?? ex?.hrv_ms             ?? null,
            oxygen_saturation:  newDataMap[date].oxygen_saturation  ?? ex?.oxygen_saturation  ?? null,
            step_count:         newDataMap[date].step_count         ?? ex?.step_count         ?? null,
            sleep_hours:        newDataMap[date].sleep_hours        ?? ex?.sleep_hours        ?? null,
            flights_climbed:    newDataMap[date].flights_climbed    ?? ex?.flights_climbed    ?? null,
          };
        });

        const { error: upsertError } = await supabase
          .from("wearable_data")
          .upsert(upsertRows, { onConflict: "user_id,date,source" });
        if (upsertError) throw new Error(upsertError.message);
      }

      // ── Whoop upsert ─────────────────────────────────────────────────────
      if (whoopResults.length > 0) {
        const allWhoopRows: WhoopRowData[] = whoopResults.flatMap((r) => r.rows);
        const whoopByDate: Record<string, WhoopRowData> = {};
        for (const row of allWhoopRows) whoopByDate[row.date] = row;
        const whoopDates = Object.keys(whoopByDate).sort();
        allUpsertDates.push(...whoopDates);

        detectedMetrics.add("Recovery Score");
        detectedMetrics.add("Day Strain");
        detectedMetrics.add("Resting HR");
        detectedMetrics.add("HRV");
        detectedMetrics.add("Sleep");

        const upsertRows = whoopDates.map((date) => {
          const row = whoopByDate[date];
          return {
            user_id:               user.id,
            date,
            source:                "whoop",
            resting_heart_rate:    row.resting_heart_rate,
            hrv_ms:                row.hrv_ms,
            oxygen_saturation:     row.oxygen_saturation,
            step_count:            null,
            sleep_hours:           row.sleep_hours,
            flights_climbed:       null,
            recovery_score:        row.recovery_score,
            strain_score:          row.strain_score,
            respiratory_rate:      row.respiratory_rate,
            skin_temp_celsius:     row.skin_temp_celsius,
            sleep_performance_pct: row.sleep_performance_pct,
          };
        });

        const { error: upsertError } = await supabase
          .from("wearable_data")
          .upsert(upsertRows, { onConflict: "user_id,date,source" });
        if (upsertError) throw new Error(upsertError.message);
      }

      // ── Garmin upsert ─────────────────────────────────────────────────────
      // Merge order: UDS → healthStatus (overrides HR/HRV/resp/SpO2) → sleep
      const garminStats = {
        uds:     garminResults.filter((r) => r.subtype === "uds").length,
        sleep:   garminResults.filter((r) => r.subtype === "sleep").length,
        health:  garminResults.filter((r) => r.subtype === "health").length,
        ignored: garminResults.filter((r) => r.subtype === "ignored").map((r) => r.fileName),
      };

      if (garminActive.length > 0) {
        // Accumulate per-date partial data in merge order
        const mergedDays: Record<string, Partial<GarminRowData>> = {};

        const applyLayer = (results: typeof garminActive, subtype: GarminSubtype) => {
          for (const r of results.filter((x) => x.subtype === subtype)) {
            for (const [date, data] of Object.entries(r.dayData)) {
              mergedDays[date] = { ...mergedDays[date], ...data };
            }
          }
        };

        applyLayer(garminActive, "uds");
        applyLayer(garminActive, "health");
        applyLayer(garminActive, "sleep");

        const garminDates = Object.keys(mergedDays).sort();
        allUpsertDates.push(...garminDates);

        if (garminStats.uds > 0) {
          detectedMetrics.add("Steps");
          detectedMetrics.add("Flights climbed");
          detectedMetrics.add("Resting HR");
        }
        if (garminStats.health > 0) {
          detectedMetrics.add("HRV");
          detectedMetrics.add("SpO₂");
          detectedMetrics.add("Skin temp");
          detectedMetrics.add("Resp. rate");
        }
        if (garminStats.sleep > 0) {
          detectedMetrics.add("Sleep");
        }

        const upsertRows = garminDates.map((date) => {
          const d = mergedDays[date];
          return {
            user_id:               user.id,
            date,
            source:                "garmin",
            resting_heart_rate:    d.resting_heart_rate    ?? null,
            hrv_ms:                d.hrv_ms                ?? null,
            oxygen_saturation:     d.oxygen_saturation     ?? null,
            step_count:            d.step_count            ?? null,
            sleep_hours:           d.sleep_hours           ?? null,
            flights_climbed:       d.flights_climbed       ?? null,
            respiratory_rate:      d.respiratory_rate      ?? null,
            skin_temp_celsius:     d.skin_temp_celsius     ?? null,
            sleep_performance_pct: null,  // Whoop-only
            recovery_score:        null,  // Whoop-only
            strain_score:          null,  // Whoop-only
          };
        });

        const { error: upsertError } = await supabase
          .from("wearable_data")
          .upsert(upsertRows, { onConflict: "user_id,date,source" });
        if (upsertError) throw new Error(upsertError.message);
      }

      // ── Oura upsert ──────────────────────────────────────────────────────
      const ouraStats = {
        resting_hr: 0, hrv: 0, sleep: 0, steps: 0, respiratory_rate: 0, spo2: 0,
      };

      if (ouraResults.length > 0) {
        const allOuraRows: OuraRowData[] = ouraResults.flatMap((r) => r.rows);
        // Merge by date — keep first occurrence (already de-duped per file; merge across files)
        const ouraByDate: Record<string, OuraRowData> = {};
        for (const row of allOuraRows) {
          if (!ouraByDate[row.date]) ouraByDate[row.date] = row;
        }
        const ouraDates = Object.keys(ouraByDate).sort();
        allUpsertDates.push(...ouraDates);

        const upsertRows = ouraDates.map((date) => {
          const row = ouraByDate[date];
          if (row.resting_heart_rate !== null) ouraStats.resting_hr++;
          if (row.hrv_ms             !== null) ouraStats.hrv++;
          if (row.sleep_hours        !== null) ouraStats.sleep++;
          if (row.step_count         !== null) ouraStats.steps++;
          if (row.respiratory_rate   !== null) ouraStats.respiratory_rate++;
          if (row.oxygen_saturation  !== null) ouraStats.spo2++;
          return {
            user_id:               user.id,
            date,
            source:                "oura",
            resting_heart_rate:    row.resting_heart_rate,
            hrv_ms:                row.hrv_ms,
            oxygen_saturation:     row.oxygen_saturation,
            step_count:            row.step_count,
            sleep_hours:           row.sleep_hours,
            flights_climbed:       null,  // Oura doesn't provide this
            respiratory_rate:      row.respiratory_rate,
            skin_temp_celsius:     row.skin_temp_celsius,
            recovery_score:        null,  // Whoop-only
            strain_score:          null,  // Whoop-only
            sleep_performance_pct: null,  // Whoop-only
          };
        });

        const { error: upsertError } = await supabase
          .from("wearable_data")
          .upsert(upsertRows, { onConflict: "user_id,date,source" });
        if (upsertError) throw new Error(upsertError.message);
      }

      const sortedDates = allUpsertDates.sort();
      setSummary({
        source: summarySource,
        days:   sortedDates.length,
        from:   sortedDates[0],
        to:     sortedDates[sortedDates.length - 1],
        metrics: Array.from(detectedMetrics).sort(),
        ...(garminActive.length > 0 ? { garminStats } : {}),
        ...(ouraResults.length > 0 ? { ouraStats } : {}),
      });
      setPendingFiles([]);
      router.refresh();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "An unexpected error occurred.");
    } finally {
      setImporting(false);
    }
  }

  // ── File parsing dispatcher ───────────────────────────────────────────────

  async function parseFile(file: File): Promise<ParseResult> {
    const isJson = file.name.toLowerCase().endsWith(".json");
    if (isJson) return parseGarminFile(file);
    return parseCsvFile(file);
  }

  async function parseCsvFile(file: File): Promise<ParseResult> {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const text = e.target?.result as string;
        if (!text) {
          resolve({ ok: false, reason: "empty", fileName: file.name });
          return;
        }
        const rows = parseCSV(text);
        if (rows.length === 0) {
          resolve({ ok: false, reason: "empty", fileName: file.name });
          return;
        }

        if (isWhoopFile(rows)) {
          const whoopRows = parseWhoopRows(rows);
          if (whoopRows.length === 0) {
            resolve({ ok: false, reason: "empty", fileName: file.name });
            return;
          }
          resolve({ ok: true, type: "whoop", rows: whoopRows, fileName: file.name });
          return;
        }

        if (isOuraFile(rows)) {
          const ouraRows = parseOuraRows(rows);
          if (ouraRows.length === 0) {
            resolve({ ok: false, reason: "empty", fileName: file.name });
            return;
          }
          resolve({ ok: true, type: "oura", rows: ouraRows, fileName: file.name });
          return;
        }

        const metric = detectAppleHealthMetric(rows);
        if (!metric) {
          resolve({ ok: false, reason: "unrecognized", fileName: file.name });
          return;
        }
        const dayValues = aggregateAppleHealthRows(rows, metric);
        resolve({ ok: true, type: "apple_health", metric, dayValues, fileName: file.name });
      };
      reader.onerror = () =>
        resolve({ ok: false, reason: "unrecognized", fileName: file.name });
      reader.readAsText(file);
    });
  }

  async function parseGarminFile(file: File): Promise<ParseResult> {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const text = e.target?.result as string;
        if (!text) {
          resolve({ ok: false, reason: "empty", fileName: file.name });
          return;
        }

        const subtype = detectGarminSubtype(file.name);

        // Files that don't match any Garmin pattern — record as ignored
        if (subtype === "ignored") {
          resolve({ ok: true, type: "garmin", subtype: "ignored", dayData: {}, fileName: file.name });
          return;
        }

        let parsed: unknown;
        try {
          parsed = JSON.parse(text);
        } catch {
          resolve({ ok: false, reason: "unrecognized", fileName: file.name });
          return;
        }

        if (!Array.isArray(parsed) || parsed.length === 0) {
          resolve({ ok: false, reason: "empty", fileName: file.name });
          return;
        }

        const entries = parsed as Record<string, unknown>[];
        let dayData: Record<string, Partial<GarminRowData>>;

        switch (subtype) {
          case "uds":    dayData = parseGarminUDS(entries);          break;
          case "sleep":  dayData = parseGarminSleep(entries);        break;
          case "health": dayData = parseGarminHealthStatus(entries); break;
          default:       dayData = {};
        }

        resolve({ ok: true, type: "garmin", subtype, dayData, fileName: file.name });
      };
      reader.onerror = () =>
        resolve({ ok: false, reason: "unrecognized", fileName: file.name });
      reader.readAsText(file);
    });
  }

  // Derived flags for table rendering
  const hasWhoopRows  = recentData.some((r) => r.source === "whoop");
  const hasGarminRows = recentData.some((r) => r.source === "garmin");
  const hasOuraRows   = recentData.some((r) => r.source === "oura");
  const showRespRate  = hasWhoopRows || hasGarminRows || hasOuraRows;

  // ─── Render ───────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6">

      {/* ── Instructions (collapsible, with source tabs) ──────────────────── */}
      <div className="rounded-2xl border border-gray-100 bg-white shadow-sm overflow-hidden">
        <button
          onClick={() => setInstructionsOpen((o) => !o)}
          className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-gray-50 transition-colors"
        >
          <span className="text-base font-semibold text-gray-800">
            How to export from Apple Health, Whoop, Garmin Connect, or Oura Ring
          </span>
          <svg
            className={`w-4 h-4 text-gray-400 transition-transform ${instructionsOpen ? "rotate-180" : ""}`}
            viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}
            strokeLinecap="round" strokeLinejoin="round"
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>

        {instructionsOpen && (
          <div className="border-t border-gray-100">
            {/* Source tab switcher */}
            <div className="flex flex-wrap gap-2 px-5 pt-4">
              {(["apple_health", "whoop", "garmin", "oura"] as const).map((src) => (
                <button
                  key={src}
                  onClick={() => setActiveSource(src)}
                  className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
                    activeSource === src
                      ? "bg-rose-500 text-white"
                      : "border border-gray-200 text-gray-500 hover:border-gray-300"
                  }`}
                >
                  {src === "apple_health" ? "Apple Health"
                   : src === "whoop" ? "Whoop"
                   : src === "garmin" ? "Garmin Connect"
                   : "Oura Ring"}
                </button>
              ))}
            </div>

            {activeSource === "apple_health" && (
              <ol className="px-5 pb-5 mt-4 space-y-3 text-base text-gray-600">
                <li className="flex gap-3">
                  <span className="flex-shrink-0 w-6 h-6 rounded-full bg-rose-100 text-rose-600 text-sm font-semibold flex items-center justify-center">1</span>
                  <span>Download <strong>SimpleHealthExport</strong> from the App Store on your iPhone.</span>
                </li>
                <li className="flex gap-3">
                  <span className="flex-shrink-0 w-6 h-6 rounded-full bg-rose-100 text-rose-600 text-sm font-semibold flex items-center justify-center">2</span>
                  <span>Open the app, tap <strong>Export</strong>, and choose <strong>CSV</strong> as the format.</span>
                </li>
                <li className="flex gap-3">
                  <span className="flex-shrink-0 w-6 h-6 rounded-full bg-rose-100 text-rose-600 text-sm font-semibold flex items-center justify-center">3</span>
                  <span>
                    Select the metrics: <strong>Resting Heart Rate</strong>, <strong>HRV</strong>,{" "}
                    <strong>Oxygen Saturation</strong>, <strong>Step Count</strong>, and <strong>Sleep Analysis</strong>.
                  </span>
                </li>
                <li className="flex gap-3">
                  <span className="flex-shrink-0 w-6 h-6 rounded-full bg-rose-100 text-rose-600 text-sm font-semibold flex items-center justify-center">4</span>
                  <span>Tap <strong>Share</strong> and save the CSV files, then upload all files below at once.</span>
                </li>
              </ol>
            )}

            {activeSource === "whoop" && (
              <ol className="px-5 pb-5 mt-4 space-y-3 text-base text-gray-600">
                <li className="flex gap-3">
                  <span className="flex-shrink-0 w-6 h-6 rounded-full bg-rose-100 text-rose-600 text-sm font-semibold flex items-center justify-center">1</span>
                  <span>Open the <strong>Whoop app</strong> on your phone.</span>
                </li>
                <li className="flex gap-3">
                  <span className="flex-shrink-0 w-6 h-6 rounded-full bg-rose-100 text-rose-600 text-sm font-semibold flex items-center justify-center">2</span>
                  <span>Go to <strong>Profile → Privacy &amp; Security → Export Data</strong>.</span>
                </li>
                <li className="flex gap-3">
                  <span className="flex-shrink-0 w-6 h-6 rounded-full bg-rose-100 text-rose-600 text-sm font-semibold flex items-center justify-center">3</span>
                  <span>Tap <strong>Request Data Export</strong>. Whoop will email you a download link.</span>
                </li>
                <li className="flex gap-3">
                  <span className="flex-shrink-0 w-6 h-6 rounded-full bg-rose-100 text-rose-600 text-sm font-semibold flex items-center justify-center">4</span>
                  <span>
                    Download the export, open the ZIP, and find <strong>physiological_cycles.csv</strong>. Upload that file below.
                  </span>
                </li>
              </ol>
            )}

            {activeSource === "garmin" && (
              <ol className="px-5 pb-5 mt-4 space-y-3 text-base text-gray-600">
                <li className="flex gap-3">
                  <span className="flex-shrink-0 w-6 h-6 rounded-full bg-rose-100 text-rose-600 text-sm font-semibold flex items-center justify-center">1</span>
                  <span>Go to <strong>Garmin Connect</strong> on the web and sign in.</span>
                </li>
                <li className="flex gap-3">
                  <span className="flex-shrink-0 w-6 h-6 rounded-full bg-rose-100 text-rose-600 text-sm font-semibold flex items-center justify-center">2</span>
                  <span>
                    Click your profile picture → <strong>Account Settings → Data Management → Export Your Data</strong>.
                  </span>
                </li>
                <li className="flex gap-3">
                  <span className="flex-shrink-0 w-6 h-6 rounded-full bg-rose-100 text-rose-600 text-sm font-semibold flex items-center justify-center">3</span>
                  <span>
                    Click <strong>Request Data Export</strong>. Garmin will email you a download link within 24 hours.
                  </span>
                </li>
                <li className="flex gap-3">
                  <span className="flex-shrink-0 w-6 h-6 rounded-full bg-rose-100 text-rose-600 text-sm font-semibold flex items-center justify-center">4</span>
                  <span>
                    Download the ZIP and open the <strong>DI_CONNECT</strong> folder. Upload the JSON files below —
                    look for files named <strong>UDSFile_*.json</strong>, <strong>*_sleepData.json</strong>,
                    and <strong>*_healthStatusData.json</strong>.
                  </span>
                </li>
              </ol>
            )}

            {activeSource === "oura" && (
              <div className="px-5 pb-5 mt-4 space-y-3">
                <div className="flex items-center gap-2">
                  <span className="text-sm rounded-full px-2 py-0.5 font-semibold bg-amber-100 text-amber-700 border border-amber-200">
                    Beta
                  </span>
                  <p className="text-sm text-gray-500">
                    Oura import is in beta. Column names vary between ring generations — check the summary after import to see what came through.
                  </p>
                </div>
                <ol className="space-y-3 text-base text-gray-600">
                  <li className="flex gap-3">
                    <span className="flex-shrink-0 w-6 h-6 rounded-full bg-rose-100 text-rose-600 text-sm font-semibold flex items-center justify-center">1</span>
                    <span>
                      Log in to your Oura account at <strong>cloud.ouraring.com</strong>.
                    </span>
                  </li>
                  <li className="flex gap-3">
                    <span className="flex-shrink-0 w-6 h-6 rounded-full bg-rose-100 text-rose-600 text-sm font-semibold flex items-center justify-center">2</span>
                    <span>
                      Click <strong>Trends</strong> in the top navigation.
                    </span>
                  </li>
                  <li className="flex gap-3">
                    <span className="flex-shrink-0 w-6 h-6 rounded-full bg-rose-100 text-rose-600 text-sm font-semibold flex items-center justify-center">3</span>
                    <span>
                      Scroll to the bottom of the page and click <strong>Download</strong>. This downloads a single CSV file with daily summaries.
                    </span>
                  </li>
                  <li className="flex gap-3">
                    <span className="flex-shrink-0 w-6 h-6 rounded-full bg-rose-100 text-rose-600 text-sm font-semibold flex items-center justify-center">4</span>
                    <span>Upload the downloaded CSV file below.</span>
                  </li>
                </ol>
                <p className="text-sm text-gray-400">
                  Note: Oura proprietary scores (Sleep Score, Readiness Score, Activity Score) are not currently imported — only the underlying metrics like HRV, resting HR, and sleep duration.
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Upload area ──────────────────────────────────────────────────────── */}
      <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-semibold text-gray-800 mb-4">Upload files</h2>

        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-6 py-10 cursor-pointer transition-colors ${
            isDragging
              ? "border-rose-400 bg-rose-50"
              : "border-gray-200 hover:border-rose-300 hover:bg-gray-50"
          }`}
        >
          <svg
            className={`w-10 h-10 ${isDragging ? "text-rose-400" : "text-gray-300"} transition-colors`}
            viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5}
            strokeLinecap="round" strokeLinejoin="round"
          >
            <rect x="5" y="2" width="14" height="20" rx="2" ry="2" />
            <line x1="5" y1="8" x2="19" y2="8" />
            <line x1="5" y1="16" x2="19" y2="16" />
            <polyline points="12 11 12 13 13 13" />
          </svg>
          <div className="text-center">
            <p className="text-base font-medium text-gray-700">
              {isDragging ? "Drop files here" : "Drop files here, or click to browse"}
            </p>
            <p className="text-sm text-gray-400 mt-1">
              Apple Health (CSV via SimpleHealthExport) · Whoop (CSV) · Garmin Connect (JSON) · Oura Ring (CSV) <span className="text-amber-500">Beta</span>
            </p>
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".csv,.json"
          className="hidden"
          onChange={(e) => addFiles(e.target.files)}
        />

        {pendingFiles.length > 0 && (
          <ul className="mt-4 space-y-2">
            {pendingFiles.map((file) => (
              <li
                key={file.name}
                className="flex items-center justify-between rounded-lg bg-gray-50 px-4 py-3 text-base"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <svg className="w-4 h-4 text-gray-400 shrink-0" viewBox="0 0 24 24" fill="none"
                    stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                    <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                  </svg>
                  <span className="truncate text-gray-700">{file.name}</span>
                </div>
                <button
                  onClick={() => removeFile(file.name)}
                  className="ml-3 text-gray-400 hover:text-red-500 transition-colors"
                  aria-label="Remove file"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none"
                    stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
              </li>
            ))}
          </ul>
        )}

        {pendingFiles.length > 0 && (
          <div className="mt-4">
            <button
              onClick={handleImport}
              disabled={importing}
              className="rounded-xl bg-rose-500 px-6 py-3 text-lg font-medium text-white hover:bg-rose-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {importing
                ? "Importing…"
                : `Import ${pendingFiles.length} file${pendingFiles.length !== 1 ? "s" : ""}`}
            </button>
          </div>
        )}

        {fileWarnings.length > 0 && (
          <div className="mt-4 rounded-xl bg-amber-50 border border-amber-100 px-4 py-3 space-y-1">
            {fileWarnings.map((w) => (
              <p key={w} className="text-base text-amber-700">{w}</p>
            ))}
          </div>
        )}

        {importError && (
          <div className="mt-4 rounded-xl bg-red-50 border border-red-100 px-4 py-3 text-base text-red-600">
            {importError}
          </div>
        )}

        {summary && (
          <div className="mt-4 rounded-xl bg-emerald-50 border border-emerald-100 px-4 py-3 space-y-1">
            <p className="text-base font-semibold text-emerald-700">Import complete</p>
            <p className="text-base text-emerald-700">
              Imported <strong>{summary.days} day{summary.days !== 1 ? "s" : ""}</strong> of{" "}
              {summary.source === "garmin" ? "Garmin"
               : summary.source === "whoop" ? "Whoop"
               : summary.source === "apple_health" ? "Apple Health"
               : summary.source === "oura" ? "Oura Ring"
               : "wearable"}{" "}
              data covering <strong>{formatDate(summary.from)}</strong> to{" "}
              <strong>{formatDate(summary.to)}</strong>.
            </p>
            {summary.source !== "oura" && summary.metrics.length > 0 && (
              <p className="text-sm text-emerald-600">Metrics: {summary.metrics.join(", ")}</p>
            )}
            {summary.ouraStats && (
              <div className="text-sm text-emerald-600 space-y-0.5">
                <p>Coverage per metric:</p>
                <p>
                  {[
                    summary.ouraStats.resting_hr       > 0 ? `Resting HR: ${summary.ouraStats.resting_hr}d`       : null,
                    summary.ouraStats.hrv              > 0 ? `HRV: ${summary.ouraStats.hrv}d`                     : null,
                    summary.ouraStats.sleep            > 0 ? `Sleep: ${summary.ouraStats.sleep}d`                 : null,
                    summary.ouraStats.steps            > 0 ? `Steps: ${summary.ouraStats.steps}d`                 : null,
                    summary.ouraStats.respiratory_rate > 0 ? `Respiration: ${summary.ouraStats.respiratory_rate}d` : null,
                    summary.ouraStats.spo2             > 0 ? `SpO2: ${summary.ouraStats.spo2}d`                   : null,
                  ].filter(Boolean).join(" · ")}
                </p>
                <p className="text-amber-600">
                  Oura proprietary scores (Sleep Score, Readiness Score, Activity Score) are not currently imported.
                </p>
              </div>
            )}
            {summary.garminStats && (
              <p className="text-sm text-emerald-600">
                Files processed:{" "}
                {[
                  summary.garminStats.uds    > 0 ? `${summary.garminStats.uds} activity`  : null,
                  summary.garminStats.sleep  > 0 ? `${summary.garminStats.sleep} sleep`   : null,
                  summary.garminStats.health > 0 ? `${summary.garminStats.health} health` : null,
                ].filter(Boolean).join(", ")}
                {summary.garminStats.ignored.length > 0 && (
                  <span className="text-amber-600">
                    {" "}· Skipped (not recognized): {summary.garminStats.ignored.join(", ")}
                  </span>
                )}
              </p>
            )}
          </div>
        )}
      </div>

      {/* ── Recent data table ─────────────────────────────────────────────────── */}
      <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-semibold text-gray-800 mb-4">Recent wearable data</h2>

        {recentData.length === 0 ? (
          <p className="text-base text-gray-400 py-4 text-center">
            No wearable data imported yet. Upload files above to get started.
          </p>
        ) : (
          <div className="overflow-x-auto -mx-1">
            <table className="w-full text-base">
              <thead>
                <tr className="text-left text-gray-400 border-b border-gray-100">
                  <th className="pb-2 pr-4 font-medium whitespace-nowrap">Date</th>
                  <th className="pb-2 pr-3 font-medium whitespace-nowrap">Source</th>
                  <th className="pb-2 pr-4 font-medium whitespace-nowrap">Resting HR</th>
                  <th className="pb-2 pr-4 font-medium whitespace-nowrap">HRV (ms)</th>
                  <th className="pb-2 pr-4 font-medium whitespace-nowrap">SpO2 (%)</th>
                  <th className="pb-2 pr-4 font-medium whitespace-nowrap">Sleep (hrs)</th>
                  <th className="pb-2 pr-4 font-medium whitespace-nowrap">Steps</th>
                  <th className="pb-2 pr-4 font-medium whitespace-nowrap">Flights</th>
                  {/* Whoop-only columns */}
                  {hasWhoopRows && (
                    <>
                      <th className="pb-2 pr-4 font-medium whitespace-nowrap">Recovery (%)</th>
                      <th className="pb-2 pr-4 font-medium whitespace-nowrap">Strain</th>
                    </>
                  )}
                  {/* Whoop + Garmin column */}
                  {showRespRate && (
                    <th className="pb-2 font-medium whitespace-nowrap">Resp. rate</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {recentData.map((row) => (
                  <tr key={row.id} className="text-gray-600">
                    <td className="py-3 pr-4 font-medium text-gray-800 whitespace-nowrap">
                      {formatDate(row.date)}
                    </td>
                    <td className="py-3 pr-3 whitespace-nowrap">
                      <SourceBadge source={row.source} />
                    </td>
                    <td className="py-3 pr-4 whitespace-nowrap">
                      {row.resting_heart_rate != null
                        ? <><span className="font-medium text-rose-600">{row.resting_heart_rate}</span> bpm</>
                        : <span className="text-gray-300">—</span>}
                    </td>
                    <td className="py-3 pr-4 whitespace-nowrap">
                      {row.hrv_ms != null
                        ? <><span className="font-medium text-purple-600">{row.hrv_ms}</span> ms</>
                        : <span className="text-gray-300">—</span>}
                    </td>
                    <td className="py-3 pr-4 whitespace-nowrap">
                      {row.oxygen_saturation != null
                        ? <><span className="font-medium text-sky-600">{row.oxygen_saturation}</span>%</>
                        : <span className="text-gray-300">—</span>}
                    </td>
                    <td className="py-3 pr-4 whitespace-nowrap">
                      {row.sleep_hours != null
                        ? <><span className="font-medium text-blue-600">{row.sleep_hours.toFixed(1)}</span>h</>
                        : <span className="text-gray-300">—</span>}
                    </td>
                    <td className="py-3 pr-4 whitespace-nowrap">
                      {row.step_count != null
                        ? <span className="font-medium text-emerald-600">{row.step_count.toLocaleString()}</span>
                        : <span className="text-gray-300">—</span>}
                    </td>
                    <td className="py-3 pr-4 whitespace-nowrap">
                      {row.flights_climbed != null
                        ? <span className="font-medium text-orange-500">{row.flights_climbed}</span>
                        : <span className="text-gray-300">—</span>}
                    </td>
                    {hasWhoopRows && (
                      <>
                        <td className="py-3 pr-4 whitespace-nowrap">
                          {row.recovery_score != null
                            ? <><span className="font-medium text-green-600">{row.recovery_score}</span>%</>
                            : <span className="text-gray-300">—</span>}
                        </td>
                        <td className="py-3 pr-4 whitespace-nowrap">
                          {row.strain_score != null
                            ? <span className="font-medium text-orange-500">{row.strain_score}</span>
                            : <span className="text-gray-300">—</span>}
                        </td>
                      </>
                    )}
                    {showRespRate && (
                      <td className="py-3 whitespace-nowrap">
                        {row.respiratory_rate != null
                          ? <><span className="font-medium text-teal-600">{row.respiratory_rate}</span> rpm</>
                          : <span className="text-gray-300">—</span>}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function formatDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    month: "short", day: "numeric", year: "numeric",
  });
}

function SourceBadge({ source }: { source: string }) {
  if (source === "whoop") {
    return <span className="text-[11px] rounded-full px-1.5 py-0.5 font-medium bg-teal-50 text-teal-700">Whoop</span>;
  }
  if (source === "garmin") {
    return <span className="text-[11px] rounded-full px-1.5 py-0.5 font-medium bg-blue-50 text-blue-700">Garmin</span>;
  }
  if (source === "oura") {
    return <span className="text-[11px] rounded-full px-1.5 py-0.5 font-medium bg-violet-50 text-violet-700">Oura</span>;
  }
  return <span className="text-[11px] rounded-full px-1.5 py-0.5 font-medium bg-gray-100 text-gray-500">Apple Health</span>;
}
