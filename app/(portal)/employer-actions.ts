"use server";
import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/components/ActionForm";
import { createClient } from "@/lib/supabase/server";
import { notifyCase, notifyThrive } from "@/lib/alerts";
import { getProfile } from "@/lib/auth";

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

export async function postMessage(_: ActionResult, f: FormData): Promise<ActionResult> {
  const body = String(f.get("body") ?? "").trim();
  if (!body) return { error: "Write your message first." };
  const caseId = String(f.get("case_id"));
  const supabase = await createClient();
  const { error } = await supabase.rpc("post_case_message", { p_case: caseId, p_body: body });
  if (error) return { error: "That didn't send. Try again." };
  await notifyCase(caseId, "thrive", (who) => `New message from the employer about ${who}.`, "messages");
  revalidatePath("/", "layout");
  return { ok: "Sent to Thrive." };
}

export async function signProgram(_: ActionResult, f: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("employer_sign_program", { p_program: String(f.get("id")) });
  if (error) return { error: "That didn't save. Try again." };
  revalidatePath("/", "layout");
  return { ok: "Signed. Thrive has been told." };
}

export async function setEmailAlerts(_: ActionResult, f: FormData): Promise<ActionResult> {
  const on = f.get("on") === "true";
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_my_email_alerts", { p_on: on });
  if (error) return { error: "That didn't save. Try again." };
  revalidatePath("/", "layout");
  return { ok: on ? "Email alerts are on." : "Email alerts are off." };
}

// Employers update the status of their prevention actions and comment on them.
// Thrive uses the same function to comment.
export async function updatePreventionAction(_: ActionResult, f: FormData): Promise<ActionResult> {
  const raw = String(f.get("status") ?? "");
  const status = ["open", "in_progress", "done"].includes(raw) ? raw : null;
  const comment = String(f.get("comment") ?? "").trim();
  if (!status && !comment) return { error: "Choose a status or write a comment." };
  if (comment.length > 5000) return { error: "Keep comments under 5,000 characters." };
  const id = String(f.get("id"));
  const supabase = await createClient();
  const { data: before } = await supabase.from("prevention_actions").select("status, action, employer_id, employers(name)").eq("id", id).maybeSingle();
  const { error } = await supabase.rpc("update_prevention_action", { p_action: id, p_status: status, p_comment: comment || null });
  if (error) return { error: error.code === "42501" ? "Thrive looks after this action. Add a comment instead." : "That didn't save. Try again." };
  const me = await getProfile();
  if (before && me?.role !== "thrive_admin") {
    const emp = (before.employers as unknown as { name: string } | null)?.name ?? "An employer";
    const changed = status && status !== before.status;
    const what = changed ? (status === "done" ? "marked a prevention action done" : "updated a prevention action") : "commented on a prevention action";
    await notifyThrive(`${emp} ${what}: ${before.action}.`, `/admin/prevention/${before.employer_id}?tab=actions`);
  }
  revalidatePath("/", "layout");
  if (me?.role === "thrive_admin") return { ok: "Saved. The employer can see it." };
  return { ok: status === "done" ? "Marked done. Thrive has been told." : "Saved. Thrive has been told." };
}
