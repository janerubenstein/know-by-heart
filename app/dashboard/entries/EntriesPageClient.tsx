"use client";

// EntriesPageClient — wraps the List and Calendar views with a toggle.
// Receives all entries (for the list) and the userId (for the calendar's
// client-side month fetching) from the server-rendered page.

import { useState } from "react";
import type { CheckIn } from "@/lib/types";
import EntriesList from "./EntriesList";
import CalendarView from "@/components/CalendarView";

type View = "list" | "calendar";

export default function EntriesPageClient({
  entries,
  userId,
}: {
  entries: CheckIn[];
  userId: string;
}) {
  const [view, setView] = useState<View>("calendar");

  return (
    <div className="space-y-4">
      {/* List / Calendar toggle */}
      <div className="inline-flex rounded-lg bg-gray-100 p-1 gap-0.5">
        {(["list", "calendar"] as const).map((v) => (
          <button
            key={v}
            onClick={() => setView(v)}
            className={[
              "px-4 py-1.5 text-base font-medium rounded-md transition-all",
              view === v
                ? "bg-white shadow-sm text-gray-900"
                : "text-gray-500 hover:text-gray-700",
            ].join(" ")}
          >
            {v === "list" ? "List" : "Calendar"}
          </button>
        ))}
      </div>

      {/* List view */}
      {view === "list" && (
        entries.length > 0 ? (
          <EntriesList entries={entries} />
        ) : (
          <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-10 text-center">
            <p className="text-gray-400">No entries yet.</p>
            <p className="mt-1 text-base text-gray-400">
              Complete your first{" "}
              <a href="/dashboard/checkin" className="text-rose-600 hover:underline">
                daily check-in
              </a>{" "}
              to see it here.
            </p>
          </div>
        )
      )}

      {/* Calendar view */}
      {view === "calendar" && (
        <CalendarView userId={userId} readonly={false} />
      )}
    </div>
  );
}
