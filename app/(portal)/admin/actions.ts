"use server";
// Thrive admin changes. Each query runs as the signed-in person, so the
// database's row-level security rejects anyone who isn't a Thrive admin.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionResult } from "@/components/ActionForm";
import { getProfile } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const optStr = (f: FormData, k: string) => str(f, k) || null;
const num = (f: FormData, k: string) => (str(f, k) === "" ? null : Number(str(f, k)));
const bool = (f: FormData, k: string) => f.get(k) === "on" || f.get(k) === "true";

function done(ok: string, error?: { message: string } | null): ActionResult {
  if (error) {
    console.error(error);
    return { error: "That didn't save. Check the details and try again." };
  }
  revalidatePath("/", "layout");
  return { ok };
}

// Server actions can be called directly, so the two that use the secret key
// check the caller themselves rather than relying on the page.
async function assertThrive() {
  const me = await getProfile();
  const supabase = await createClient();
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  return me?.role === "thrive_admin" && aal?.currentLevel === "aal2";
}

async function caseKeys(supabase: Awaited<ReturnType<typeof createClient>>, caseId: string) {
  const { data } = await supabase.from("cases").select("id, employer_id").eq("id", caseId).single();
  if (!data) throw new Error("Case not found");
  return { case_id: data.id as string, employer_id: data.employer_id as string };
}

// ---- Cases -----------------------------------------------------------------

export async function openCase(_: ActionResult, f: FormData): Promise<ActionResult> {
  if (!str(f, "employer_id") || !str(f, "worker_name") || !str(f, "injury"))
    return { error: "Choose the employer and add the worker's name and injury." };
  const supabase = await createClient();
  const { data: ref, error } = await supabase.rpc("open_case", {
    p_employer: str(f, "employer_id"),
    p_worker_name: str(f, "worker_name"),
    p_job_title: str(f, "job_title"),
    p_site: str(f, "site"),
    p_injury: str(f, "injury"),
    p_injury_date: optStr(f, "injury_date"),
    p_claim_number: str(f, "claim_number"),
    p_insurer: str(f, "insurer"),
  });
  if (error) return done("", error);
  revalidatePath("/", "layout");
  redirect(`/admin/cases/${ref}`);
}

export async function updateCase(_: ActionResult, f: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const id = str(f, "case_id");
  const { data: before } = await supabase.from("cases").select("stage, employer_id").eq("id", id).single();
  const stage = Number(str(f, "stage"));
  const { error } = await supabase
    .from("cases")
    .update({
      stage,
      injury: str(f, "injury"),
      injury_date: optStr(f, "injury_date"),
      claim_number: optStr(f, "claim_number"),
      insurer: optStr(f, "insurer"),
      hours_per_day_now: num(f, "hours_per_day_now"),
      hours_per_day_full: num(f, "hours_per_day_full") ?? 7.6,
      days_lost: num(f, "days_lost") ?? 0,
      next_step: optStr(f, "next_step"),
      closed_at: stage === 6 ? new Date().toISOString() : null,
    })
    .eq("id", id);
  if (!error && before && before.stage !== stage) {
    const { STAGES } = await import("@/lib/format");
    await supabase.from("case_events").insert({
      case_id: id,
      employer_id: before.employer_id,
      body: `Stage changed to ${STAGES[stage].toLowerCase()}.`,
      is_key: true,
    });
  }
  return done("Case updated. The employer sees the change now.", error);
}

export async function setGoal(_: ActionResult, f: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("cases").update({ rtw_goal: optStr(f, "rtw_goal") }).eq("id", str(f, "case_id"));
  return done("Goal saved.", error);
}

export async function addCertificate(_: ActionResult, f: FormData): Promise<ActionResult> {
  if (!str(f, "capacity")) return { error: "Add the work capacity, for example Modified duties." };
  const supabase = await createClient();
  const keys = await caseKeys(supabase, str(f, "case_id"));
  const { error } = await supabase.from("capacity_certificates").insert({
    ...keys,
    capacity: str(f, "capacity"),
    restrictions: optStr(f, "restrictions"),
    valid_from: optStr(f, "valid_from"),
    valid_to: optStr(f, "valid_to"),
  });
  return done("Certificate added.", error);
}

// ---- Return to work ----------------------------------------------------------

export async function saveWeek(_: ActionResult, f: FormData): Promise<ActionResult> {
  const week = num(f, "week_no");
  const planned = num(f, "planned");
  if (!week || planned == null) return { error: "Add the week number and planned hours a day." };
  const supabase = await createClient();
  const keys = await caseKeys(supabase, str(f, "case_id"));
  const { error } = await supabase
    .from("rtw_weeks")
    .upsert({ ...keys, week_no: week, planned_hours_per_day: planned, actual_hours_per_day: num(f, "actual") }, { onConflict: "case_id,week_no" });
  return done(`Week ${week} saved.`, error);
}

export async function deleteRow(_: ActionResult, f: FormData): Promise<ActionResult> {
  const table = str(f, "table");
  const allowed = ["rtw_weeks", "duties", "meetings", "case_events", "time_entries", "capacity_certificates"];
  if (!allowed.includes(table)) return { error: "Not allowed." };
  const supabase = await createClient();
  const { error } = await supabase.from(table).delete().eq("id", str(f, "id"));
  return done("Removed.", error);
}

export async function addDuty(_: ActionResult, f: FormData): Promise<ActionResult> {
  if (!str(f, "description")) return { error: "Describe the duty." };
  const supabase = await createClient();
  const keys = await caseKeys(supabase, str(f, "case_id"));
  const { error } = await supabase.from("duties").insert({ ...keys, description: str(f, "description"), allowed: str(f, "allowed") !== "no" });
  return done("Duty added.", error);
}

// ---- Meetings, history, hours, notes -----------------------------------------

export async function addMeeting(_: ActionResult, f: FormData): Promise<ActionResult> {
  if (!str(f, "date") || !str(f, "time") || !str(f, "title")) return { error: "Add the date, time and what the meeting is." };
  const supabase = await createClient();
  const keys = await caseKeys(supabase, str(f, "case_id"));
  const { error } = await supabase.from("meetings").insert({
    ...keys,
    // Times are entered in Perth time.
    starts_at: `${str(f, "date")}T${str(f, "time")}:00+08:00`,
    title: str(f, "title"),
    location: optStr(f, "location"),
    state: bool(f, "confirmed") ? "confirmed" : "pending",
  });
  return done("Meeting added. The employer can confirm it from their Actions page.", error);
}

export async function addEvent(_: ActionResult, f: FormData): Promise<ActionResult> {
  if (!str(f, "body")) return { error: "Describe what happened." };
  const supabase = await createClient();
  const keys = await caseKeys(supabase, str(f, "case_id"));
  const { error } = await supabase.from("case_events").insert({
    ...keys,
    occurred_on: optStr(f, "occurred_on") ?? undefined,
    body: str(f, "body"),
    is_key: bool(f, "is_key"),
    visible_to_employer: bool(f, "visible"),
  });
  return done("Added to the case history.", error);
}

export async function logHours(_: ActionResult, f: FormData): Promise<ActionResult> {
  const h = num(f, "hours");
  if (!h || h <= 0 || !str(f, "activity")) return { error: "Add the hours and what you did." };
  const supabase = await createClient();
  const keys = await caseKeys(supabase, str(f, "case_id"));
  const me = await getProfile();
  const { error } = await supabase.from("time_entries").insert({
    ...keys,
    hours: h,
    activity: str(f, "activity"),
    worked_on: optStr(f, "worked_on") ?? undefined,
    created_by: me?.id,
  });
  return done("Hours logged.", error);
}

export async function addNote(_: ActionResult, f: FormData): Promise<ActionResult> {
  if (!str(f, "body")) return { error: "Write the note first." };
  const supabase = await createClient();
  const keys = await caseKeys(supabase, str(f, "case_id"));
  const me = await getProfile();
  const { error } = await supabase.from("case_notes").insert({ ...keys, body: str(f, "body"), author_id: me?.id });
  return done("Note saved. Only Thrive can see it.", error);
}

// ---- Documents -----------------------------------------------------------------

// Called after the browser has uploaded the file straight to storage.
export async function recordDocument(input: {
  case_id: string;
  name: string;
  description: string;
  storage_path: string;
  mime_type: string;
  size_bytes: number;
  shared: boolean;
  employer_action: "" | "sign" | "complete";
}): Promise<ActionResult> {
  const supabase = await createClient();
  const keys = await caseKeys(supabase, input.case_id);
  if (!input.storage_path.startsWith(`${keys.employer_id}/${keys.case_id}/`)) return { error: "Upload path doesn't match the case." };
  const me = await getProfile();
  const { error } = await supabase.from("documents").insert({
    ...keys,
    name: input.name,
    description: input.description || null,
    storage_path: input.storage_path,
    mime_type: input.mime_type || null,
    size_bytes: input.size_bytes,
    shared_with_employer: input.shared,
    employer_action: input.employer_action || null,
    uploaded_by: me?.id,
  });
  return done(input.shared ? "Uploaded and shared with the employer." : "Uploaded. Only Thrive can see it.", error);
}

export async function setDocumentShared(_: ActionResult, f: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const shared = str(f, "shared") === "true";
  const { error } = await supabase.from("documents").update({ shared_with_employer: shared }).eq("id", str(f, "id"));
  return done(shared ? "Now shared with the employer." : "No longer shared with the employer.", error);
}

export async function deleteDocument(_: ActionResult, f: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { data: doc } = await supabase.from("documents").select("storage_path").eq("id", str(f, "id")).single();
  if (!doc) return { error: "Document not found." };
  await supabase.storage.from("case-documents").remove([doc.storage_path]);
  const { error } = await supabase.from("documents").delete().eq("id", str(f, "id"));
  return done("Document deleted.", error);
}

// ---- Employers and people ------------------------------------------------------

export async function createEmployer(_: ActionResult, f: FormData): Promise<ActionResult> {
  if (!str(f, "name")) return { error: "Add the employer's name." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("employers")
    .insert({
      name: str(f, "name"),
      abn: optStr(f, "abn"),
      industry: optStr(f, "industry"),
      tier: str(f, "tier") || "Essential",
      start_date: optStr(f, "start_date"),
    })
    .select("id")
    .single();
  if (error) return done("", error);
  revalidatePath("/", "layout");
  redirect(`/admin/employers/${data.id}`);
}

export async function updateEmployer(_: ActionResult, f: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("employers")
    .update({
      name: str(f, "name"),
      abn: optStr(f, "abn"),
      industry: optStr(f, "industry"),
      tier: str(f, "tier"),
      start_date: optStr(f, "start_date"),
      coordinator_name: str(f, "coordinator_name") || "Cam Fry",
    })
    .eq("id", str(f, "id"));
  return done("Employer details saved.", error);
}

export async function invitePerson(_: ActionResult, f: FormData): Promise<ActionResult> {
  if (!(await assertThrive())) return { error: "Only Thrive can add people." };
  const email = str(f, "email").toLowerCase();
  const name = str(f, "full_name");
  const employerId = str(f, "employer_id");
  const role = str(f, "role") === "employer_admin" ? "employer_admin" : "employer_user";
  if (!email || !name) return { error: "Add their name and work email." };

  const supabase = await createClient();
  // Confirm the caller can write employers (Thrive with both factors) before using the secret key.
  const { data: emp } = await supabase.from("employers").select("id").eq("id", employerId).single();
  if (!emp) return { error: "Employer not found." };

  const admin = createAdminClient();
  const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, {
    redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/auth/confirm?next=/set-password`,
  });
  if (inviteError || !invited.user) {
    console.error(inviteError);
    return { error: inviteError?.message.includes("already") ? "That email already has an account." : "The invite didn't send. Try again." };
  }
  const { error } = await supabase.from("profiles").insert({
    id: invited.user.id,
    full_name: name,
    email,
    job_title: optStr(f, "job_title"),
    role,
    employer_id: employerId,
    can_update_rtw: bool(f, "can_update_rtw"),
  });
  if (error) {
    await admin.auth.admin.deleteUser(invited.user.id);
    return done("", error);
  }
  return done(`Invite sent to ${email}. The link expires in 24 hours.`, null);
}

export async function removePerson(_: ActionResult, f: FormData): Promise<ActionResult> {
  if (!(await assertThrive())) return { error: "Only Thrive can remove people." };
  const supabase = await createClient();
  const id = str(f, "id");
  const { data: p } = await supabase.from("profiles").select("id, role").eq("id", id).single();
  if (!p || p.role === "thrive_admin") return { error: "That person can't be removed here." };
  // Row-level security makes this delete nothing unless the caller is Thrive.
  const { data: deleted, error: delError } = await supabase.from("profiles").delete().eq("id", id).select("id");
  if (delError || !deleted?.length) return done("", delError ?? { message: "profile not deleted" });
  await createAdminClient().auth.admin.deleteUser(id);
  return done("Access removed.", null);
}
