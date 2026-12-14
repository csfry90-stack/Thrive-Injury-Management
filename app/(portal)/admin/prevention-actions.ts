"use server";
// Thrive admin changes to the prevention section. Each query runs as the
// signed-in person, so row-level security rejects anyone who isn't Thrive.
import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/components/ActionForm";
import { getProfile } from "@/lib/auth";
import { notifyEmployer } from "@/lib/alerts";
import { ACTIVITY_TYPES, ACTIVITY_TYPE_ORDER, ACTION_STATUS_ORDER, DOC_CATEGORY_ORDER, PLAN_DEFAULTS, RISK_ORDER, planEnd } from "@/lib/prevention";
import { fmtDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type {
  Employer,
  PreventionActionStatus,
  PreventionActivityStatus,
  PreventionActivityType,
  PreventionDocCategory,
  RiskRating,
} from "@/lib/types";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const optStr = (f: FormData, k: string) => str(f, k) || null;
const isDate = (v: string | null) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);
const pick = <T extends string>(v: string, allowed: readonly T[], fallback: T): T => ((allowed as readonly string[]).includes(v) ? (v as T) : fallback);

function done(ok: string, error?: { message: string } | null): ActionResult {
  if (error) {
    console.error(error);
    return { error: "That didn't save. Check the details and try again." };
  }
  revalidatePath("/", "layout");
  return { ok };
}

// ---- Plan ----------------------------------------------------------------------

export async function createPlan(_: ActionResult, f: FormData): Promise<ActionResult> {
  const employerId = str(f, "employer_id");
  const start = optStr(f, "starts_on");
  if (!isDate(start)) return { error: "Choose the date the plan year starts." };
  const supabase = await createClient();
  const { data: e } = await supabase.from("employers").select("membership").eq("id", employerId).single();
  if (!e) return { error: "Employer not found." };
  const { data: plan, error } = await supabase
    .from("prevention_plans")
    .insert({ employer_id: employerId, starts_on: start, ends_on: planEnd(start!) })
    .select("id")
    .single();
  if (error || !plan) {
    if (error?.code === "23505") return { error: "There's already a plan starting on that date." };
    return done("", error);
  }
  const defaults = PLAN_DEFAULTS[(e as Pick<Employer, "membership">).membership];
  const rows = Object.entries(defaults).map(([activity_type, target]) => ({ plan_id: plan.id, employer_id: employerId, activity_type, target }));
  if (rows.length) {
    const { error: e2 } = await supabase.from("prevention_plan_items").insert(rows);
    if (e2) return done("", e2);
  }
  return done(rows.length ? "Plan year started from the membership inclusions. Adjust the numbers if you've agreed something different." : "Plan year started. Add what's included below.");
}

export async function savePlan(_: ActionResult, f: FormData): Promise<ActionResult> {
  const planId = str(f, "plan_id");
  const supabase = await createClient();
  const { data: plan } = await supabase.from("prevention_plans").select("id, employer_id").eq("id", planId).single();
  if (!plan) return { error: "Plan not found." };
  const start = optStr(f, "starts_on");
  if (!isDate(start)) return { error: "Choose the date the plan year starts." };
  const { error } = await supabase
    .from("prevention_plans")
    .update({ starts_on: start, ends_on: planEnd(start!), notes: optStr(f, "notes") })
    .eq("id", planId);
  if (error) return done("", error);
  const keep = [];
  const drop: PreventionActivityType[] = [];
  for (const t of ACTIVITY_TYPE_ORDER) {
    const n = Math.round(Number(str(f, `target_${t}`) || 0));
    if (Number.isNaN(n) || n < 0 || n > 52) return { error: `${ACTIVITY_TYPES[t].plural}: enter a number from 0 to 52.` };
    if (n > 0) keep.push({ plan_id: planId, employer_id: plan.employer_id, activity_type: t, target: n });
    else drop.push(t);
  }
  if (keep.length) {
    const { error: e2 } = await supabase.from("prevention_plan_items").upsert(keep, { onConflict: "plan_id,activity_type" });
    if (e2) return done("", e2);
  }
  if (drop.length) {
    const { error: e3 } = await supabase.from("prevention_plan_items").delete().eq("plan_id", planId).in("activity_type", drop);
    if (e3) return done("", e3);
  }
  return done("Plan saved.");
}

export async function deletePlan(_: ActionResult, f: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("prevention_plans").delete().eq("id", str(f, "id"));
  return done("Plan year removed. Activities are kept.", error);
}

// ---- Activities ------------------------------------------------------------------

export async function saveActivity(_: ActionResult, f: FormData): Promise<ActionResult> {
  const id = optStr(f, "id");
  const employerId = str(f, "employer_id");
  const type = pick<PreventionActivityType>(str(f, "activity_type"), ACTIVITY_TYPE_ORDER, "other");
  const status = pick<PreventionActivityStatus>(str(f, "status"), ["planned", "done", "cancelled"], "planned");
  const heldOn = optStr(f, "held_on");
  if (!employerId || !isDate(heldOn)) return { error: "Add the date." };
  const title = str(f, "title") || ACTIVITY_TYPES[type].label;
  const attendees = str(f, "attendees") === "" ? null : Math.round(Number(str(f, "attendees")));
  if (attendees != null && (Number.isNaN(attendees) || attendees < 0 || attendees > 5000)) return { error: "Attendees must be a number." };
  const hoursRaw = str(f, "hours");
  const hours = hoursRaw === "" ? 0 : Number(hoursRaw);
  if (Number.isNaN(hours) || hours < 0 || hours > 24) return { error: "Hours must be between 0 and 24." };

  const supabase = await createClient();
  const me = await getProfile();
  const row = { employer_id: employerId, activity_type: type, title, status, held_on: heldOn, site: optStr(f, "site"), attendees, summary: optStr(f, "summary") };
  const res = id
    ? await supabase.from("prevention_activities").update(row).eq("id", id).select("id").single()
    : await supabase.from("prevention_activities").insert({ ...row, created_by: me?.id }).select("id").single();
  if (res.error || !res.data) return done("", res.error);
  const activityId = res.data.id as string;

  // Hours go into the employer's membership time, linked to the activity.
  const { data: existing } = await supabase.from("time_entries").select("id").eq("prevention_activity_id", activityId).maybeSingle();
  const entry = { hours, worked_on: heldOn, activity: `${ACTIVITY_TYPES[type].label}: ${title}`.slice(0, 300) };
  let hoursError = null;
  if (hours > 0 && existing) hoursError = (await supabase.from("time_entries").update(entry).eq("id", existing.id)).error;
  else if (hours > 0)
    hoursError = (
      await supabase.from("time_entries").insert({ ...entry, employer_id: employerId, case_id: null, basis: "membership", prevention_activity_id: activityId, created_by: me?.id })
    ).error;
  else if (existing) hoursError = (await supabase.from("time_entries").delete().eq("id", existing.id)).error;
  if (hoursError) return done("", hoursError);

  const what = status === "planned" ? "Booked" : status === "done" ? "Recorded" : "Saved";
  return done(`${what}.${hours > 0 ? ` ${hours} h logged to membership time.` : ""}`);
}

export async function deleteActivity(_: ActionResult, f: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const id = str(f, "id");
  // Hours logged for it are removed too, so membership totals stay right.
  await supabase.from("time_entries").delete().eq("prevention_activity_id", id);
  const { error } = await supabase.from("prevention_activities").delete().eq("id", id);
  return done("Activity removed.", error);
}

// ---- Hazard and action register ----------------------------------------------------

export async function saveAction(_: ActionResult, f: FormData): Promise<ActionResult> {
  const id = optStr(f, "id");
  const employerId = str(f, "employer_id");
  if (!employerId || !str(f, "hazard") || !str(f, "action")) return { error: "Describe the hazard and what needs to be done." };
  const due = optStr(f, "due_on");
  if (due && !isDate(due)) return { error: "Check the due date." };
  const owner = str(f, "owner") === "thrive" ? "thrive" : "employer";
  const row = {
    employer_id: employerId,
    hazard: str(f, "hazard"),
    action: str(f, "action"),
    site: optStr(f, "site"),
    risk: pick<RiskRating>(str(f, "risk"), RISK_ORDER, "medium"),
    owner,
    due_on: due,
    status: pick<PreventionActionStatus>(str(f, "status"), ACTION_STATUS_ORDER, "open"),
    activity_id: optStr(f, "activity_id"),
  };
  const supabase = await createClient();
  const me = await getProfile();
  const { error } = id
    ? await supabase.from("prevention_actions").update(row).eq("id", id)
    : await supabase.from("prevention_actions").insert({ ...row, created_by: me?.id });
  if (!error && !id && owner === "employer")
    await notifyEmployer(employerId, `Thrive has added a prevention action for you: ${row.action}${due ? ` (due ${fmtDate(due)})` : ""}.`, "/prevention?tab=actions");
  return done(id ? "Action saved." : "Action added to the register.", error);
}

export async function deleteAction(_: ActionResult, f: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("prevention_actions").delete().eq("id", str(f, "id"));
  return done("Action removed.", error);
}

// ---- Documents ---------------------------------------------------------------------

export async function recordPreventionDocument(input: {
  employer_id: string;
  activity_id: string;
  category: string;
  name: string;
  description: string;
  storage_path: string;
  mime_type: string;
  size_bytes: number;
  shared: boolean;
}): Promise<ActionResult> {
  if (!input.storage_path.startsWith(`${input.employer_id}/prevention/`)) return { error: "Upload path doesn't match the employer." };
  const supabase = await createClient();
  const me = await getProfile();
  const { error } = await supabase.from("prevention_documents").insert({
    employer_id: input.employer_id,
    activity_id: input.activity_id || null,
    category: pick<PreventionDocCategory>(input.category, DOC_CATEGORY_ORDER, "other"),
    name: input.name,
    description: input.description || null,
    storage_path: input.storage_path,
    mime_type: input.mime_type || null,
    size_bytes: input.size_bytes,
    shared_with_employer: input.shared,
    uploaded_by: me?.id,
  });
  if (error) await supabase.storage.from("case-documents").remove([input.storage_path]);
  return done(input.shared ? "Uploaded and shared with the employer." : "Uploaded. Only Thrive can see it.", error);
}

export async function setPreventionDocShared(_: ActionResult, f: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const shared = str(f, "shared") === "true";
  const { error } = await supabase.from("prevention_documents").update({ shared_with_employer: shared }).eq("id", str(f, "id"));
  return done(shared ? "Now shared with the employer." : "No longer shared with the employer.", error);
}

export async function deletePreventionDocument(_: ActionResult, f: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { data: doc } = await supabase.from("prevention_documents").select("storage_path").eq("id", str(f, "id")).single();
  if (!doc) return { error: "Document not found." };
  await supabase.storage.from("case-documents").remove([doc.storage_path]);
  const { error } = await supabase.from("prevention_documents").delete().eq("id", str(f, "id"));
  return done("Document deleted.", error);
}
