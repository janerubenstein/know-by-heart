// My Entries page at /dashboard/entries.
// Fetches all of the user's check-ins server-side (for the list view),
// then passes them — along with the userId for calendar month fetching —
// to the client EntriesPageClient which manages the List/Calendar toggle.

import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import type { CheckIn } from "@/lib/types";
import EntriesPageClient from "./EntriesPageClient";

export type { CheckIn };

export default async function EntriesPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: entries, error } = await supabase
    .from("check_ins")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (error) {
    return (
      <div className="rounded-lg bg-red-50 px-4 py-3 text-base text-red-600">
        Could not load entries: {error.message}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-base font-semibold text-gray-900">My Entries</h1>
        <p className="mt-1 text-gray-500">
          Your check-in history, most recent first.
        </p>
      </div>

      <EntriesPageClient
        entries={(entries ?? []) as CheckIn[]}
        userId={user.id}
      />
    </div>
  );
}
