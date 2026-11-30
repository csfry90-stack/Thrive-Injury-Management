"use server";
import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/components/ActionForm";
import { createClient } from "@/lib/supabase/server";

export async function respondToMeeting(_: ActionResult, f: FormData): Promise<ActionResult> {
  const state = f.get("state") === "change_requested" ? "change_requested" : "confirmed";
  const supabase = await createClient();
  const { error } = await supabase.rpc("respond_to_meeting", { p_meeting: String(f.get("id")), p_state: state });
  if (error) return { error: "That didn't save. Try again." };
  revalidatePath("/", "layout");
  return { ok: state === "confirmed" ? "Confirmed. Thrive can see this now." : "Change requested. Thrive will be in touch." };
}

export async function completeDocument(_: ActionResult, f: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("complete_document_action", { p_document: String(f.get("id")) });
  if (error) return { error: "That didn't save. Try again." };
  revalidatePath("/", "layout");
  return { ok: "Done. Thrive has been told." };
}
