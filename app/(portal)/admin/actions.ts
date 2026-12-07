"use server";
// Thrive admin changes. Each query runs as the signed-in person, so the
// database's row-level security rejects anyone who isn't a Thrive admin.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionResult } from "@/components/ActionForm";
import { getProfile } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyCase, runDailyAlerts } from "@/lib/alerts";
import { latestCert } from "@/lib/compliance";
import { fillTemplate, letterContext } from "@/lib/letters";
import { loadCase } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { CASE_TYPE_ORDER, PLANS, PLAN_ORDER } from "@/lib/membership";
import type { CaseType, HoursBasis, MembershipPlan } from "@/lib/types";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const optStr = (f: FormData, k: string) => str(f, k) || null;
const num = (f: FormData, k: string) => (str(f, k) === "" ? null : Number(str(f, k)));
const bool = (f: FormData, k: string) => f.get(k) === "on" || f.get(k) === "true";

function caseTypeFrom(f: FormData): CaseType {
  const t = str(f, "case_type");
  return (CASE_TYPE_ORDER as string[]).includes(t) ? (t as CaseType) : "early_intervention";
}

function membershipFrom(f: FormData) {
  const raw = str(f, "membership");
  const plan: MembershipPlan = (PLAN_ORDER as string[]).includes(raw) ? (raw as MembershipPlan) : "none";
  const typed = optStr(f, "included_hours");
  const hours = typed != null && !Number.isNaN(Number(typed)) ? Math.min(200, Math.max(0, Number(typed))) : PLANS[plan].hours;
  return {
    membership: plan,
    included_hours: plan === "none" ? 0 : hours,
    membership_since: plan === "none" ? null : optStr(f, "membership_since"),
  };
}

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
    p_case_type: caseTypeFrom(f),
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
      case_type: caseTypeFrom(f),
      complex: bool(f, "complex"),
      injury: str(f, "injury"),
      injury_date: optStr(f, "injury_date"),
      claim_number: optStr(f, "claim_number"),
      insurer: optStr(f, "insurer"),
      hours_per_day_now: num(f, "hours_per_day_now"),
      hours_per_day_full: num(f, "hours_per_day_full") ?? 7.6,
      days_lost: num(f, "days_lost") ?? 0,
      next_step: optStr(f, "next_step"),
      incapacity_start_date: optStr(f, "incapacity_start_date"),
      claim_received_date: optStr(f, "claim_received_date"),
      treating_doctor: optStr(f, "treating_doctor"),
      dismissal_notice_given_on: optStr(f, "dismissal_notice_given_on"),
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
    capacity_kind: ["unfit", "partial", "fit"].includes(str(f, "capacity_kind")) ? str(f, "capacity_kind") : "partial",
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
  if (!error && !bool(f, "confirmed"))
    await notifyCase(keys.case_id, "employer", (who) => `Thrive has booked a meeting for ${who} and needs you to confirm it.`, "meetings");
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
  // Hours logged against a case, or employer-level membership time (prevention, advice).
  const keys = str(f, "case_id")
    ? await caseKeys(supabase, str(f, "case_id"))
    : { case_id: null, employer_id: str(f, "employer_id") };
  if (!keys.employer_id) return { error: "Choose the employer." };
  const basis: HoursBasis = keys.case_id && str(f, "basis") === "claim" ? "claim" : "membership";
  const me = await getProfile();
  const { error } = await supabase.from("time_entries").insert({
    ...keys,
    basis,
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
  if (!error && input.shared && input.employer_action)
    await notifyCase(keys.case_id, "employer", (who) => `Thrive has shared a document for ${who} that needs you to ${input.employer_action} it.`, "documents");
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
      ...membershipFrom(f),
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
      ...membershipFrom(f),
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

// Sends a fresh invite to someone who hasn't set up their account yet.
export async function resendInvite(_: ActionResult, f: FormData): Promise<ActionResult> {
  if (!(await assertThrive())) return { error: "Only Thrive can send invites." };
  const supabase = await createClient();
  const { data: p } = await supabase.from("profiles").select("id, email, role").eq("id", str(f, "id")).single();
  if (!p || p.role === "thrive_admin") return { error: "Person not found." };
  const admin = createAdminClient();
  const { data: u } = await admin.auth.admin.getUserById(p.id);
  if (u.user?.last_sign_in_at) return { error: "They've already set up their account. They can use \"Forgot password\" on the sign-in page." };
  const { error } = await admin.auth.admin.inviteUserByEmail(p.email, {
    redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/auth/confirm?next=/set-password`,
  });
  if (error) {
    console.error(error);
    return { error: "The invite didn't send. Try again in a minute." };
  }
  return { ok: `New invite sent to ${p.email}. The link expires in 24 hours.` };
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

// ---- Return to work programs ---------------------------------------------------

export async function createProgram(_: ActionResult, f: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const caseId = str(f, "case_id");
  const data = await loadCase(str(f, "ref"), true);
  if (!data || data.c.id !== caseId) return { error: "Case not found." };
  const cert = latestCert(data.certs);
  if (!cert) return { error: "Add the certificate of capacity first. The program has to match it." };
  const version = (data.programs[0]?.version ?? 0) + 1;
  const prev = data.programs[0];
  const planned = data.weeks.filter((w) => w.actual_hours_per_day == null);
  const { error } = await supabase.from("rtw_programs").insert({
    case_id: caseId,
    employer_id: data.c.employer_id,
    version,
    certificate_id: cert.id,
    cert_capacity: cert.capacity,
    cert_restrictions: cert.restrictions,
    cert_valid_from: cert.valid_from,
    cert_valid_to: cert.valid_to,
    treating_doctor: data.c.treating_doctor,
    goal: data.c.rtw_goal ?? prev?.goal,
    start_date: cert.valid_from,
    review_date: cert.valid_to,
    schedule: (planned.length ? planned : data.weeks.slice(-1)).slice(0, 8).map((w) => ({ week_no: w.week_no, hours_per_day: Number(w.planned_hours_per_day), days_per_week: 5 })),
    duties: data.duties.map((d) => ({ description: d.description, allowed: d.allowed })),
    supervisor_name: prev?.supervisor_name,
    supervisor_contact: prev?.supervisor_contact,
    created_by: (await getProfile())?.id,
  });
  return done(`Draft program version ${version} created from the certificate dated ${cert.valid_from ?? "(no date)"}. Check it, then issue it.`, error);
}

const lines = (v: string) => v.split("\n").map((l) => l.trim().replace(/^[-•]\s*/, "")).filter(Boolean);

export async function saveProgram(_: ActionResult, f: FormData): Promise<ActionResult> {
  const schedule = [];
  for (let i = 0; i < 8; i++) {
    const wk = num(f, `wk_${i}`), h = num(f, `h_${i}`), d = num(f, `d_${i}`);
    if (wk && h != null) schedule.push({ week_no: wk, hours_per_day: h, days_per_week: d ?? 5 });
  }
  const duties = [
    ...lines(str(f, "duties_ok")).map((description) => ({ description, allowed: true })),
    ...lines(str(f, "duties_no")).map((description) => ({ description, allowed: false })),
  ];
  const supabase = await createClient();
  const { error } = await supabase
    .from("rtw_programs")
    .update({
      goal: optStr(f, "goal"),
      start_date: optStr(f, "start_date"),
      review_date: optStr(f, "review_date"),
      treating_doctor: optStr(f, "treating_doctor"),
      supervisor_name: optStr(f, "supervisor_name"),
      supervisor_contact: optStr(f, "supervisor_contact"),
      schedule,
      duties,
    })
    .eq("id", str(f, "id"))
    .eq("status", "draft");
  return done("Draft saved.", error);
}

export async function issueProgram(_: ActionResult, f: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const id = str(f, "id");
  const { data: p } = await supabase.from("rtw_programs").select("id, case_id, employer_id, version, status").eq("id", id).single();
  if (!p || p.status !== "draft") return { error: "Only a draft can be issued." };
  await supabase.from("rtw_programs").update({ status: "superseded" }).eq("case_id", p.case_id).in("status", ["issued", "agreed"]);
  const { error } = await supabase.from("rtw_programs").update({ status: "issued", issued_at: new Date().toISOString() }).eq("id", id);
  if (!error) {
    await supabase.from("case_events").insert({ case_id: p.case_id, employer_id: p.employer_id, body: `Return to work program version ${p.version} issued.`, is_key: true });
    await notifyCase(p.case_id, "employer", (who) => `The return to work program for ${who} is ready for you to review and sign.`, "program");
  }
  return done("Program issued. The employer can now see and sign it.", error);
}

export async function recordProgramAgreement(_: ActionResult, f: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const agreed = optStr(f, "worker_agreed_on");
  const { error } = await supabase
    .from("rtw_programs")
    .update({
      worker_consulted_on: optStr(f, "worker_consulted_on"),
      worker_agreed_on: agreed,
      worker_concerns: optStr(f, "worker_concerns"),
      copy_to_worker_on: optStr(f, "copy_to_worker_on"),
      copy_to_doctor_on: optStr(f, "copy_to_doctor_on"),
      ...(agreed ? { status: "agreed" } : {}),
    })
    .eq("id", str(f, "id"))
    .in("status", ["issued", "agreed"]);
  return done("Program record updated.", error);
}

export async function deleteDraftProgram(_: ActionResult, f: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("rtw_programs").delete().eq("id", str(f, "id")).eq("status", "draft");
  return done("Draft deleted.", error);
}

// ---- Messages and logged emails -------------------------------------------------

export async function sendThriveMessage(_: ActionResult, f: FormData): Promise<ActionResult> {
  const body = str(f, "body");
  if (!body) return { error: "Write the message first." };
  const supabase = await createClient();
  const caseId = str(f, "case_id");
  const { error } = await supabase.rpc("post_case_message", { p_case: caseId, p_body: body });
  if (!error) await notifyCase(caseId, "employer", (who) => `You have a new message from Thrive about ${who}.`, "messages");
  return done("Message sent. The employer has been emailed.", error);
}

export async function logContact(_: ActionResult, f: FormData): Promise<ActionResult> {
  const body = str(f, "body");
  const kind = str(f, "kind") === "phone" ? "phone" : "email";
  if (!body) return { error: "Add the email text or call notes." };
  const supabase = await createClient();
  const keys = await caseKeys(supabase, str(f, "case_id"));
  const date = str(f, "date"), time = str(f, "time") || "12:00";
  const { error } = await supabase.from("case_messages").insert({
    ...keys,
    kind,
    sender_name: str(f, "email_from") || (str(f, "direction") === "out" ? "Thrive" : "Unknown"),
    from_thrive: str(f, "direction") === "out",
    body,
    direction: str(f, "direction") === "out" ? "out" : "in",
    email_from: optStr(f, "email_from"),
    email_to: optStr(f, "email_to"),
    subject: optStr(f, "subject"),
    occurred_at: date ? `${date}T${time}:00+08:00` : new Date().toISOString(),
    visible_to_employer: bool(f, "visible"),
  });
  return done(kind === "phone" ? "Call logged." : "Email logged.", error);
}

export async function setMessageVisible(_: ActionResult, f: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const visible = str(f, "visible") === "true";
  const { error } = await supabase.from("case_messages").update({ visible_to_employer: visible }).eq("id", str(f, "id")).neq("kind", "message");
  return done(visible ? "Now visible to the employer." : "Now Thrive only.", error);
}

export async function deleteLoggedContact(_: ActionResult, f: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("case_messages").delete().eq("id", str(f, "id")).neq("kind", "message");
  return done("Removed.", error);
}

// ---- Letters and templates ---------------------------------------------------------

export async function createLetter(_: ActionResult, f: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const [{ data: t }, data] = await Promise.all([
    supabase.from("letter_templates").select("*").eq("id", str(f, "template_id")).single(),
    loadCase(str(f, "ref"), true),
  ]);
  if (!t || !data) return { error: "Choose a template." };
  const { data: contact } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("employer_id", data.c.employer_id)
    .eq("role", "employer_admin")
    .order("created_at")
    .limit(1)
    .maybeSingle();
  const { data: letter, error } = await supabase
    .from("letters")
    .insert({
      case_id: data.c.id,
      employer_id: data.c.employer_id,
      template_id: t.id,
      title: `${t.name}: ${data.c.workers.full_name}`,
      body: fillTemplate(t.body, letterContext(data, contact?.full_name)),
      created_by: (await getProfile())?.id,
    })
    .select("id")
    .single();
  if (error) return done("", error);
  redirect(`/letters/${letter.id}?edit=1`);
}

export async function saveLetter(_: ActionResult, f: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const id = str(f, "id");
  const shared = bool(f, "shared");
  const { data: before } = await supabase.from("letters").select("case_id, shared_with_employer").eq("id", id).single();
  const { error } = await supabase.from("letters").update({ title: str(f, "title"), body: String(f.get("body") ?? ""), shared_with_employer: shared }).eq("id", id);
  if (!error && before && shared && !before.shared_with_employer)
    await notifyCase(before.case_id, "employer", (who) => `Thrive has shared a letter about ${who} with you.`, "documents");
  return done(shared ? "Letter saved and shared with the employer." : "Letter saved. Only Thrive can see it.", error);
}

export async function deleteLetter(_: ActionResult, f: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { data: l } = await supabase.from("letters").select("cases(ref)").eq("id", str(f, "id")).single();
  const { error } = await supabase.from("letters").delete().eq("id", str(f, "id"));
  if (error || !l) return done("", error ?? { message: "letter not found" });
  revalidatePath("/", "layout");
  redirect(`/admin/cases/${(l.cases as unknown as { ref: string }).ref}?tab=documents`);
}

export async function saveTemplate(_: ActionResult, f: FormData): Promise<ActionResult> {
  if (!str(f, "name") || !str(f, "body")) return { error: "Add a name and the letter text." };
  const supabase = await createClient();
  const row = { name: str(f, "name"), description: optStr(f, "description"), body: String(f.get("body")) };
  const id = str(f, "id");
  const { error } = id ? await supabase.from("letter_templates").update(row).eq("id", id) : await supabase.from("letter_templates").insert(row);
  return done("Template saved.", error);
}

export async function deleteTemplate(_: ActionResult, f: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("letter_templates").delete().eq("id", str(f, "id"));
  return done("Template deleted.", error);
}

// ---- Alerts ------------------------------------------------------------------------

export async function sendAlertsNow(): Promise<ActionResult> {
  if (!(await assertThrive())) return { error: "Only Thrive can do this." };
  const r = await runDailyAlerts();
  return { ok: r.emails ? `Sent ${r.emails} email${r.emails === 1 ? "" : "s"}.` : "Nothing new to send. Each alert is only sent once." };
}
