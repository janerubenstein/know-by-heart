// Provider message thread at /provider/messages/[patientId].
// Shows full conversation with one patient; marks messages as read on load.

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import type { Message } from "@/lib/types";
import { markThreadRead, sendMessage } from "../actions";
import { makeThreadId } from "@/lib/utils";
import MessageThread from "@/components/MessageThread";

function patientName(displayName: string | null | undefined, firstName: string | null | undefined, email: string | null | undefined): string {
  if (displayName) return displayName;
  if (firstName) return firstName;
  if (email) return email.split("@")[0];
  return "Unknown patient";
}

export default async function ProviderThreadPage({
  params,
}: {
  params: Promise<{ patientId: string }>;
}) {
  const { patientId } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const threadId = makeThreadId(user.id, patientId);

  await markThreadRead(threadId);

  const { data: messages } = await supabase
    .from("messages")
    .select("*")
    .eq("thread_id", threadId)
    .order("sent_at", { ascending: true });

  // Fetch patient profile for name and condition
  const { data: patientProfile } = await supabase
    .from("user_profiles")
    .select("condition, display_name, first_name")
    .eq("user_id", patientId)
    .single();

  // Resolve patient name: display_name → first_name → email prefix → fallback
  let patientEmail: string | null = null;
  if (!patientProfile?.display_name && !patientProfile?.first_name) {
    try {
      const serviceClient = createServiceClient();
      const { data: authUser } = await serviceClient.auth.admin.getUserById(patientId);
      patientEmail = authUser.user?.email ?? null;
    } catch {
      // best-effort
    }
  }
  const resolvedName = patientName(patientProfile?.display_name, patientProfile?.first_name, patientEmail);

  async function handleSend(content: string) {
    "use server";
    return sendMessage(patientId, content);
  }

  return (
    <div className="space-y-6 max-w-2xl">
      {/* Header */}
      <div className="flex items-center gap-3">
        <a href="/provider/messages" className="text-gray-400 hover:text-gray-600 text-base">
          ← Messages
        </a>
        <div>
          <h1 className="text-xl font-semibold text-gray-900">{resolvedName}</h1>
          {patientProfile?.condition && (
            <p className="text-base text-gray-500">{patientProfile.condition}</p>
          )}
        </div>
      </div>

      {/* Thread */}
      <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
        <MessageThread
          messages={(messages ?? []) as Message[]}
          currentUserId={user.id}
          recipientId={patientId}
          onSend={handleSend}
        />
      </div>
    </div>
  );
}
