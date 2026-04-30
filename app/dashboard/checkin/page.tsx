// Daily check-in page at /dashboard/checkin.
// Fetches the user's profile server-side so CheckInForm can show
// condition-specific symptoms and per-medication checkboxes.
//
// Also checks whether a check-in already exists for today (same UTC date)
// so the form can prefill and update in-place instead of inserting a duplicate.

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { CheckIn, UserProfile } from "@/lib/types";
import CheckInForm from "./CheckInForm";

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function normalizeCheckInDate(rawDate?: string): string {
  const today = new Date();
  const todayKey = toLocalDateKey(today);
  if (!rawDate) return todayKey;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) return todayKey;
  const parsed = new Date(`${rawDate}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return todayKey;

  // Prevent logging future check-ins.
  return rawDate > todayKey ? todayKey : rawDate;
}

export default async function CheckInPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const params = await searchParams;
  const checkInDate = normalizeCheckInDate(params.date);
  const todayKey    = toLocalDateKey(new Date());

  const [{ data: profile }, { data: todayRows }, { data: prevRows }] = await Promise.all([
    supabase
      .from("user_profiles")
      .select("*")
      .eq("user_id", user.id)
      .single(),
    // Look for an existing check-in stored on this UTC date (noon UTC pattern)
    supabase
      .from("check_ins")
      .select("*")
      .eq("user_id", user.id)
      .gte("created_at", `${checkInDate}T00:00:00.000Z`)
      .lte("created_at", `${checkInDate}T23:59:59.999Z`)
      .order("created_at", { ascending: false })
      .limit(1),
    // Most recent check-in before today — for "since your last check-in" framing
    supabase
      .from("check_ins")
      .select("created_at")
      .eq("user_id", user.id)
      .lt("created_at", `${checkInDate}T00:00:00.000Z`)
      .order("created_at", { ascending: false })
      .limit(1),
  ]);

  const existingEntry      = (todayRows?.[0] as CheckIn) ?? null;
  const previousCheckInAt  = (prevRows?.[0] as Pick<CheckIn, "created_at">)?.created_at ?? null;
  const isToday            = checkInDate === todayKey;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-base font-semibold text-gray-900">Check-in</h1>
        <p className="mt-1 text-gray-500">
          Take a few minutes to record how you&apos;ve been feeling.
        </p>
      </div>
      <CheckInForm
        profile={profile as UserProfile | null}
        checkInDate={checkInDate}
        existingEntry={existingEntry}
        previousCheckInAt={previousCheckInAt}
        isToday={isToday}
      />
    </div>
  );
}
