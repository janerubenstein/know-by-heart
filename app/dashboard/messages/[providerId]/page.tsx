// Patient message thread at /dashboard/messages/[providerId].
// Shows full conversation with one provider; marks messages as read on load.

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Message } from "@/lib/types";
import { markThreadRead, sendMessage } from "../actions";
import { makeThreadId } from "@/lib/utils";
import MessageThread from "@/components/MessageThread";
import ProviderInfoPanel from "./ProviderInfoPanel";

export default async function PatientThreadPage({
  params,
}: {
  params: Promise<{ providerId: string }>;
}) {
  const { providerId } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const threadId = makeThreadId(user.id, providerId);

  // Mark unread messages as read before rendering
  await markThreadRead(threadId);

  // Fetch messages in thread, oldest first
  const { data: messages } = await supabase
    .from("messages")
    .select("*")
    .eq("thread_id", threadId)
    .order("sent_at", { ascending: true });

  // Fetch provider info for header
  const { data: provider } = await supabase
    .from("provider_profiles")
    .select("full_name, specialty, practice_name")
    .eq("user_id", providerId)
    .single();

  async function handleSend(content: string) {
    "use server";
    return sendMessage(providerId, content);
  }

  // ── Desktop layout: flex column filling the right pane height.
  // ── Mobile: stacked blocks; back link navigates to thread list.
  return (
    <div className="flex flex-col lg:h-full">

      {/* ── Conversation header — sits at the top of the right pane only ── */}
      <div className="flex items-start gap-3 pb-4 border-b border-gray-100 shrink-0">
        <a
          href="/dashboard/messages"
          className="lg:hidden text-gray-400 hover:text-gray-600 text-base shrink-0 mt-0.5"
        >
          ← Messages
        </a>
        <div className="flex-1 min-w-0">
          <div className="flex items-start gap-2">
            <h2 className="text-xl font-semibold text-gray-900 leading-snug">
              {provider?.full_name ?? "Provider"}
              {provider?.specialty ? (
                <span className="font-normal text-gray-500"> — {provider.specialty}</span>
              ) : null}
            </h2>
            {provider && (
              <div className="shrink-0 mt-0.5">
                <ProviderInfoPanel
                  providerId={providerId}
                  fullName={provider.full_name ?? "Provider"}
                  specialty={provider.specialty ?? ""}
                  practiceName={provider.practice_name ?? null}
                />
              </div>
            )}
          </div>
          {provider?.practice_name && (
            <p className="text-base text-gray-400 mt-0.5">{provider.practice_name}</p>
          )}
        </div>
      </div>

      {/* ── Message thread — fills all remaining height in the right pane ──
          min-h-[400px] ensures a reasonable height on mobile where h-full
          isn't constrained by a fixed parent. On desktop flex-1 takes over. */}
      <div className="mt-4 min-h-[400px] lg:flex-1 lg:min-h-0 pt-4 rounded-2xl border border-gray-100 bg-white shadow-sm p-5 flex flex-col overflow-hidden">
        <MessageThread
          messages={(messages ?? []) as Message[]}
          currentUserId={user.id}
          recipientId={providerId}
          onSend={handleSend}
        />
      </div>

    </div>
  );
}
