import "server-only";
import { createClient } from "./supabase/server";
import type {
  CaseEvent,
  CaseWithWorker,
  Certificate,
  DocumentRow,
  Duty,
  Meeting,
  Note,
  Program,
  CaseMessage,
  Letter,
  RtwWeek,
  TimeEntry,
  PreventionAction,
  PreventionActionUpdate,
  PreventionActivity,
  PreventionDocument,
  PreventionPlanWithItems,
} from "./types";

export const CASE_SELECT = "*, workers(id, full_name, job_title, site), employers(id, name, coordinator_name, membership)";

export async function listCases(employerId?: string) {
  const supabase = await createClient();
  let q = supabase.from("cases").select(CASE_SELECT).order("stage").order("opened_at", { ascending: false });
  if (employerId) q = q.eq("employer_id", employerId);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as CaseWithWorker[];
}

export async function nextMeetings() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("meetings")
    .select("case_id, starts_at, title")
    .gte("starts_at", new Date().toISOString())
    .order("starts_at");
  const first = new Map<string, { starts_at: string; title: string }>();
  for (const m of data ?? []) if (!first.has(m.case_id)) first.set(m.case_id, m);
  return first;
}

export type PendingItem =
  | { kind: "program"; id: string; case_id: string; label: string }
  | { kind: "meeting"; id: string; case_id: string; label: string; when: string }
  | { kind: "document"; id: string; case_id: string; label: string; action: "sign" | "complete" }
  | { kind: "prevention"; id: string; case_id: null; label: string; site: string | null; due: string | null; risk: string };

// What Thrive is waiting on the employer for. RLS limits it to the reader's employer.
export async function pendingActions(): Promise<PendingItem[]> {
  const supabase = await createClient();
  const [meetings, docs, programs, prevention] = await Promise.all([
    supabase.from("meetings").select("id, case_id, title, starts_at").eq("state", "pending").order("starts_at"),
    supabase
      .from("documents")
      .select("id, case_id, name, employer_action")
      .eq("shared_with_employer", true)
      .not("employer_action", "is", null)
      .is("action_done_at", null)
      .order("uploaded_at"),
    supabase.from("rtw_programs").select("id, case_id, version").in("status", ["issued", "agreed"]).is("employer_signed_on", null),
    supabase
      .from("prevention_actions")
      .select("id, action, site, due_on, risk")
      .eq("owner", "employer")
      .neq("status", "done")
      .order("due_on", { nullsFirst: false }),
  ]);
  return [
    ...(programs.data ?? []).map((p) => ({
      kind: "program" as const,
      id: p.id,
      case_id: p.case_id,
      label: `Sign the return to work program (version ${p.version})`,
    })),
    ...(docs.data ?? []).map((d) => ({
      kind: "document" as const,
      id: d.id,
      case_id: d.case_id,
      label: `${d.employer_action === "sign" ? "Sign" : "Complete"} ${d.name.charAt(0).toLowerCase()}${d.name.slice(1)}`,
      action: d.employer_action as "sign" | "complete",
    })),
    ...(meetings.data ?? []).map((m) => ({
      kind: "meeting" as const,
      id: m.id,
      case_id: m.case_id,
      label: `Confirm ${m.title.charAt(0).toLowerCase()}${m.title.slice(1)}`,
      when: m.starts_at,
    })),
    ...(prevention.data ?? []).map((a) => ({
      kind: "prevention" as const,
      id: a.id,
      case_id: null,
      label: a.action,
      site: a.site,
      due: a.due_on,
      risk: a.risk,
    })),
  ];
}

export async function loadCase(ref: string, withThrive: boolean) {
  const supabase = await createClient();
  const { data: c } = await supabase.from("cases").select(CASE_SELECT).eq("ref", ref).maybeSingle();
  if (!c) return null;
  const id = c.id as string;
  const [certs, weeks, duties, meetings, docs, events, time, notes, programs, messages, letters] = await Promise.all([
    supabase.from("capacity_certificates").select("*").eq("case_id", id).order("valid_from", { ascending: false, nullsFirst: false }).order("created_at", { ascending: false }),
    supabase.from("rtw_weeks").select("*").eq("case_id", id).order("week_no"),
    supabase.from("duties").select("*").eq("case_id", id).order("allowed", { ascending: false }).order("created_at"),
    supabase.from("meetings").select("*").eq("case_id", id).order("starts_at"),
    supabase.from("documents").select("*").eq("case_id", id).order("uploaded_at", { ascending: false }),
    supabase.from("case_events").select("*").eq("case_id", id).order("occurred_on", { ascending: false }).order("created_at", { ascending: false }),
    withThrive ? supabase.from("time_entries").select("*").eq("case_id", id).order("worked_on", { ascending: false }) : null,
    withThrive ? supabase.from("case_notes").select("*, profiles(full_name)").eq("case_id", id).order("created_at", { ascending: false }) : null,
    supabase.from("rtw_programs").select("*").eq("case_id", id).order("version", { ascending: false }),
    supabase.from("case_messages").select("*").eq("case_id", id).order("occurred_at"),
    supabase.from("letters").select("*").eq("case_id", id).order("created_at", { ascending: false }),
  ]);
  // Record that this person opened the case.
  await supabase.rpc("log_access", { p_action: "view_case", p_case: id });
  return {
    c: c as CaseWithWorker,
    certs: (certs.data ?? []) as Certificate[],
    weeks: (weeks.data ?? []) as RtwWeek[],
    duties: (duties.data ?? []) as Duty[],
    meetings: (meetings.data ?? []) as Meeting[],
    docs: (docs.data ?? []) as DocumentRow[],
    events: (events.data ?? []) as CaseEvent[],
    time: (time?.data ?? []) as TimeEntry[],
    notes: (notes?.data ?? []) as Note[],
    programs: (programs.data ?? []) as Program[],
    messages: (messages.data ?? []) as CaseMessage[],
    letters: (letters.data ?? []) as Letter[],
  };
}
export type LoadedCase = NonNullable<Awaited<ReturnType<typeof loadCase>>>;

// Everything in one employer's prevention section. RLS limits employers to
// their own employer and to shared documents; hours are loaded for Thrive only.
export async function loadPrevention(employerId: string, withThrive: boolean) {
  const supabase = await createClient();
  const [plans, activities, actions, updates, docs, time] = await Promise.all([
    supabase.from("prevention_plans").select("*, prevention_plan_items(id, activity_type, target)").eq("employer_id", employerId).order("starts_on", { ascending: false }),
    supabase.from("prevention_activities").select("*").eq("employer_id", employerId).order("held_on", { ascending: false }),
    supabase.from("prevention_actions").select("*").eq("employer_id", employerId).order("due_on", { nullsFirst: false }).order("created_at"),
    supabase.from("prevention_action_updates").select("*").eq("employer_id", employerId).order("created_at"),
    supabase.from("prevention_documents").select("*").eq("employer_id", employerId).order("uploaded_at", { ascending: false }),
    withThrive
      ? supabase.from("time_entries").select("id, hours, prevention_activity_id").eq("employer_id", employerId).not("prevention_activity_id", "is", null)
      : null,
  ]);
  const hoursBy = new Map<string, { id: string; hours: number }>();
  for (const t of time?.data ?? []) hoursBy.set(t.prevention_activity_id as string, { id: t.id, hours: Number(t.hours) });
  return {
    plans: (plans.data ?? []) as PreventionPlanWithItems[],
    activities: (activities.data ?? []) as PreventionActivity[],
    actions: (actions.data ?? []) as PreventionAction[],
    updates: (updates.data ?? []) as PreventionActionUpdate[],
    docs: (docs.data ?? []) as PreventionDocument[],
    hoursBy,
  };
}
export type LoadedPrevention = Awaited<ReturnType<typeof loadPrevention>>;
