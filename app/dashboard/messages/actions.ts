"use server";

// Messaging server actions for patients.

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { makeThreadId } from "@/lib/utils";

export async function sendMessage(
  recipientId: string,
  content: string
): Promise<{ error?: string }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated." };

  const thread_id = makeThreadId(user.id, recipientId);
  const { error } = await supabase.from("messages").insert({
    sender_user_id: user.id,
    recipient_user_id: recipientId,
    content,
    thread_id,
  });

  if (error) return { error: error.message };

  revalidatePath(`/dashboard/messages/${recipientId}`);
  revalidatePath("/dashboard/messages");
  return {};
}

export async function markThreadRead(threadId: string): Promise<void> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;

  await supabase
    .from("messages")
    .update({ read_at: new Date().toISOString() })
    .eq("thread_id", threadId)
    .eq("recipient_user_id", user.id)
    .is("read_at", null);
}
