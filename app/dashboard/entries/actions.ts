"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function deleteCheckIn(checkInId: string) {
  if (!checkInId) {
    return { error: "Missing check-in id." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "You must be logged in to delete a check-in." };
  }

  const { error } = await supabase
    .from("check_ins")
    .delete()
    .eq("id", checkInId)
    .eq("user_id", user.id);

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/dashboard/entries");
  revalidatePath("/dashboard");
  return { success: true as const };
}
