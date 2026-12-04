"use server";
import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/components/ActionForm";
import { createClient } from "@/lib/supabase/server";
import { notifyCase } from "@/lib/alerts";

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
