// Messages section layout.
// Desktop (lg+): page header spans full width above a 2-column split.
//   Left column  (~30%, 280–360px): thread list + AddProviderButton.
//   Right column (flex-1):          selected conversation or empty state.
// Mobile: single column; the thread list is rendered by page.tsx directly.

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { tryCreateServiceClient } from "@/lib/supabase/service";
import { makeThreadId } from "@/lib/utils";
import ThreadListClient from "./ThreadListClient";
import AddProviderButton from "./AddProviderButton";

type ThreadSummary = {
  providerId: string;
  providerName: string;
  specialty: string;
  lastMessage: string | null;
  lastSentAt: string | null;
  unread: number;
};

export default async function MessagesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // Fetch active connections
  const { data: connections } = await supabase
    .from("patient_provider_connections")
    .select("provider_user_id")
    .eq("patient_user_id", user.id)
    .eq("status", "active");

  const providerIds = (connections ?? []).map((c) => c.provider_user_id);

  // Fetch provider profiles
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

  // Fetch last message + unread count per thread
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
    // lg+: flex column — header row, then 2-column split.
    // height: calc(100vh - 10rem) gives the whole panel a definite height so the
    // right pane's flex-1 / h-full chain resolves correctly, keeping the send bar
    // pinned to the bottom of the conversation area without page scroll.
    <div className="lg:flex lg:flex-col lg:h-[calc(100vh-10rem)]">

      {/* ── Desktop page header — full width, above the 2-column split ── */}
      <div className="hidden lg:flex items-start justify-between gap-4 pb-5 shrink-0">
        <div>
          <h1 className="text-base font-semibold text-gray-900">Messages</h1>
          <p className="mt-0.5 text-base text-gray-500">Your care team</p>
        </div>
        <div className="shrink-0">
          <AddProviderButton defaultOpen={false} />
        </div>
      </div>

      {/* ── 2-column split ── */}
      <div className="lg:flex lg:flex-1 lg:min-h-0">

        {/* Left: thread list — desktop only */}
        <div className="hidden lg:flex lg:flex-col w-[30%] min-w-[280px] max-w-[360px] shrink-0 border-r border-gray-100 pr-6">
          <div className="flex-1 overflow-y-auto -mx-1">
            <ThreadListClient threads={threads} hasProviders={hasProviders} />
          </div>
        </div>

        {/* Right: page content — fills remaining width and full column height */}
        <div className="flex-1 min-w-0 min-h-0 lg:pl-6 lg:h-full">
          {children}
        </div>

      </div>
    </div>
  );
}
