// Patient messages list at /dashboard/messages.
//
// On lg+ screens: this page renders only the right-column content (empty state).
// The persistent thread list lives in layout.tsx's left column.
//
// On mobile: this page renders the full thread list (the layout's left column is hidden).

import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { tryCreateServiceClient } from "@/lib/supabase/service";
import { makeThreadId } from "@/lib/utils";
import AddProviderButton from "./AddProviderButton";

type ThreadSummary = {
  providerId: string;
  providerName: string;
  specialty: string;
  lastMessage: string | null;
  lastSentAt: string | null;
  unread: number;
};

export default async function PatientMessagesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // Fetch threads for mobile display (layout.tsx fetches independently for desktop sidebar)
  const { data: connections } = await supabase
    .from("patient_provider_connections")
    .select("provider_user_id")
    .eq("patient_user_id", user.id)
    .eq("status", "active");

  const providerIds = (connections ?? []).map((c) => c.provider_user_id);

  const profileMap: Record<string, { full_name: string | null; specialty: string | null }> = {};
  if (providerIds.length > 0) {
    const lookupClient = tryCreateServiceClient() ?? supabase;
    const { data: profiles } = await lookupClient
      .from("provider_profiles")
      .select("user_id, full_name, specialty")
      .in("user_id", providerIds);
    for (const p of profiles ?? []) {
      profileMap[p.user_id] = {
        full_name: p.full_name ?? null,
        specialty: p.specialty ?? null,
      };
    }
  }

  const threads: ThreadSummary[] = await Promise.all(
    providerIds.map(async (pid) => {
      const threadId = makeThreadId(user.id, pid);
      const [{ data: lastMsg }, { count: unread }] = await Promise.all([
        supabase
          .from("messages")
          .select("content, sent_at")
          .eq("thread_id", threadId)
          .order("sent_at", { ascending: false })
          .limit(1)
          .single(),
        supabase
          .from("messages")
          .select("id", { count: "exact", head: true })
          .eq("thread_id", threadId)
          .eq("recipient_user_id", user.id)
          .is("read_at", null),
      ]);
      const info = profileMap[pid];
      return {
        providerId: pid,
        providerName: info?.full_name ?? "Unknown provider",
        specialty: info?.specialty ?? "",
        lastMessage: lastMsg?.content ?? null,
        lastSentAt: lastMsg?.sent_at ?? null,
        unread: unread ?? 0,
      };
    })
  );

  threads.sort((a, b) => {
    if (!a.lastSentAt && !b.lastSentAt) return 0;
    if (!a.lastSentAt) return 1;
    if (!b.lastSentAt) return -1;
    return new Date(b.lastSentAt).getTime() - new Date(a.lastSentAt).getTime();
  });

  const hasProviders = providerIds.length > 0;

  return (
    <>
      {/* ── Mobile only: full thread list ── */}
      <div className="lg:hidden space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-base font-semibold text-gray-900">Messages</h1>
            <p className="mt-1 text-xl text-gray-500">Conversations with your care team.</p>
          </div>
          <div className="shrink-0 pt-1">
            <AddProviderButton defaultOpen={false} />
          </div>
        </div>

        {!hasProviders ? (
          <div className="rounded-2xl border border-dashed border-gray-200 bg-white p-8 text-center space-y-3">
            <p className="text-lg text-gray-500">You haven&apos;t connected to any providers yet.</p>
            <p className="text-base text-gray-400">
              Ask your cardiologist or care team for their 6-character invite code, then tap &quot;+
              Add Provider&quot; above.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {threads.map((thread) => (
              <Link
                key={thread.providerId}
                href={`/dashboard/messages/${thread.providerId}`}
                className="flex items-center justify-between rounded-2xl border border-gray-100 bg-white px-5 py-4 hover:bg-gray-50 transition-colors shadow-sm"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="font-semibold text-gray-900 truncate">{thread.providerName}</p>
                    {thread.unread > 0 && (
                      <span className="rounded-full bg-rose-500 px-2 py-0.5 text-sm font-medium text-white shrink-0">
                        {thread.unread}
                      </span>
                    )}
                  </div>
                  {thread.specialty && (
                    <p className="text-base text-gray-400">{thread.specialty}</p>
                  )}
                  {thread.lastMessage ? (
                    <p className="text-base text-gray-500 truncate max-w-xs">{thread.lastMessage}</p>
                  ) : (
                    <p className="text-base text-gray-400 italic">No messages yet</p>
                  )}
                </div>
                <span className="text-gray-300 shrink-0 ml-3">›</span>
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* ── Desktop only: empty state for right column ── */}
      <div className="hidden lg:flex flex-col items-center justify-center h-full min-h-[400px] text-center space-y-2">
        <div className="w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center mb-2">
          <svg className="w-6 h-6 text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M8.625 9.75a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H8.25m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H12m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0h-.375m-13.5 3.01c0 1.6 1.123 2.994 2.707 3.227 1.087.16 2.185.283 3.293.369V21l4.184-4.183a1.14 1.14 0 01.778-.332 48.294 48.294 0 005.83-.498c1.585-.233 2.708-1.626 2.708-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0012 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018z" />
          </svg>
        </div>
        <p className="text-lg text-gray-500">Select a conversation to view messages.</p>
        {!hasProviders && (
          <p className="text-base text-gray-400">
            No providers connected yet. Use &quot;+ Add Provider&quot; to connect with your care team.
          </p>
        )}
      </div>
    </>
  );
}
