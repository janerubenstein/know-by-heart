// Provider messages at /provider/messages.
// Lists one thread per connected patient, with last message preview and unread badge.

import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { makeThreadId } from "@/lib/utils";

function patientName(displayName: string | null | undefined, firstName: string | null | undefined, email: string | null | undefined): string {
  if (displayName) return displayName;
  if (firstName) return firstName;
  if (email) return email.split("@")[0];
  return "Unknown patient";
}

export default async function ProviderMessagesPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // Get connected patients
  const { data: connections } = await supabase
    .from("patient_provider_connections")
    .select("patient_user_id")
    .eq("provider_user_id", user.id)
    .eq("status", "active");

  const patientIds = (connections ?? []).map((c) => c.patient_user_id);

  // Build a name map: display_name from profiles, email from auth as fallback
  const nameMap: Record<string, string> = {};
  if (patientIds.length > 0) {
    const { data: profiles } = await supabase
      .from("user_profiles")
      .select("user_id, display_name, first_name")
      .in("user_id", patientIds);

    const profileMap: Record<string, { displayName: string | null; firstName: string | null }> = {};
    for (const p of profiles ?? []) {
      profileMap[p.user_id] = { displayName: p.display_name ?? null, firstName: p.first_name ?? null };
    }

    // Fetch emails for patients missing both display_name and first_name
    const needsEmail = patientIds.filter((id) => !profileMap[id]?.displayName && !profileMap[id]?.firstName);
    const emailMap: Record<string, string | null> = {};
    if (needsEmail.length > 0) {
      try {
        const serviceClient = createServiceClient();
        const results = await Promise.all(needsEmail.map((id) => serviceClient.auth.admin.getUserById(id)));
        for (let i = 0; i < needsEmail.length; i++) {
          emailMap[needsEmail[i]] = results[i].data.user?.email ?? null;
        }
      } catch {
        // best-effort
      }
    }

    for (const id of patientIds) {
      nameMap[id] = patientName(profileMap[id]?.displayName, profileMap[id]?.firstName, emailMap[id]);
    }
  }

  type ThreadSummary = {
    patientId: string;
    lastMessage: string | null;
    lastSentAt: string | null;
    unread: number;
  };

  const threads: ThreadSummary[] = await Promise.all(
    patientIds.map(async (pid) => {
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

      return {
        patientId: pid,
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-base font-semibold text-gray-900">Messages</h1>
        <p className="mt-1 text-gray-500">Conversations with your patients.</p>
      </div>

      {patientIds.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-gray-200 bg-white p-10 text-center">
          <p className="text-base text-gray-400">No connected patients yet.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {threads.map((thread) => (
            <Link
              key={thread.patientId}
              href={`/provider/messages/${thread.patientId}`}
              className="flex items-center justify-between rounded-2xl border border-gray-100 bg-white px-5 py-4 hover:bg-gray-50 transition-colors shadow-sm"
            >
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-2">
                  <p className="font-medium text-gray-900">{nameMap[thread.patientId] ?? "Unknown patient"}</p>
                  {thread.unread > 0 && (
                    <span className="rounded-full bg-rose-500 px-2 py-0.5 text-sm font-medium text-white">
                      {thread.unread}
                    </span>
                  )}
                </div>
                {thread.lastMessage && (
                  <p className="text-base text-gray-500 truncate max-w-sm">
                    {thread.lastMessage}
                  </p>
                )}
                {thread.lastSentAt && (
                  <p className="text-sm text-gray-400">
                    {new Date(thread.lastSentAt).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                    })}
                  </p>
                )}
              </div>
              <span className="text-gray-300 shrink-0 ml-3">›</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
