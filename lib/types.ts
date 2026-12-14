export type Role = "thrive_admin" | "employer_admin" | "employer_user";
export type MembershipPlan = "none" | "on_call" | "up_to_30" | "staff_31_75" | "staff_76_150" | "custom";
export type CaseType = "early_intervention" | "non_work" | "claim";
export type HoursBasis = "membership" | "claim";
export type MeetingState = "pending" | "confirmed" | "change_requested";

export type Profile = {
  id: string;
  full_name: string;
  email: string;
  job_title: string | null;
  role: Role;
  employer_id: string | null;
  can_update_rtw: boolean;
  email_alerts: boolean;
};

export type Employer = {
  id: string;
  name: string;
  abn: string | null;
  industry: string | null;
  membership: MembershipPlan;
  included_hours: number;
  membership_since: string | null;
  start_date: string | null;
  coordinator_name: string;
};

export type Worker = { id: string; full_name: string; job_title: string | null; site: string | null };

export type Case = {
  id: string;
  ref: string;
  employer_id: string;
  worker_id: string;
  injury: string;
  injury_date: string | null;
  claim_number: string | null;
  insurer: string | null;
  stage: number;
  hours_per_day_now: number | null;
  hours_per_day_full: number;
  days_lost: number;
  next_step: string | null;
  rtw_goal: string | null;
  opened_at: string;
  closed_at: string | null;
  updated_at: string;
  incapacity_start_date: string | null;
  claim_received_date: string | null;
  treating_doctor: string | null;
  dismissal_notice_given_on: string | null;
  case_type: CaseType;
  complex: boolean;
};

export type CaseWithWorker = Case & { workers: Worker; employers?: Pick<Employer, "id" | "name" | "coordinator_name" | "membership"> };

export type Certificate = {
  id: string;
  capacity: string;
  capacity_kind: "unfit" | "partial" | "fit";
  restrictions: string | null;
  valid_from: string | null;
  valid_to: string | null;
  created_at: string;
};
export type RtwWeek = { id: string; week_no: number; planned_hours_per_day: number; actual_hours_per_day: number | null };
export type Duty = { id: string; description: string; allowed: boolean };
export type Meeting = { id: string; case_id: string; starts_at: string; title: string; location: string | null; state: MeetingState };
export type DocumentRow = {
  id: string;
  case_id: string;
  name: string;
  description: string | null;
  mime_type: string | null;
  shared_with_employer: boolean;
  employer_action: "sign" | "complete" | null;
  action_done_at: string | null;
  uploaded_at: string;
};
export type CaseEvent = { id: string; occurred_on: string; body: string; is_key: boolean; visible_to_employer: boolean };
export type TimeEntry = { id: string; worked_on: string; hours: number; activity: string; basis: HoursBasis; case_id: string | null };
export type Note = { id: string; body: string; created_at: string; profiles: { full_name: string } | null };

export type ProgramWeek = { week_no: number; hours_per_day: number; days_per_week: number };
export type Program = {
  id: string;
  case_id: string;
  version: number;
  status: "draft" | "issued" | "agreed" | "superseded";
  certificate_id: string | null;
  cert_capacity: string | null;
  cert_restrictions: string | null;
  cert_valid_from: string | null;
  cert_valid_to: string | null;
  treating_doctor: string | null;
  goal: string | null;
  start_date: string | null;
  review_date: string | null;
  schedule: ProgramWeek[];
  duties: { description: string; allowed: boolean }[];
  supervisor_name: string | null;
  supervisor_contact: string | null;
  worker_consulted_on: string | null;
  worker_agreed_on: string | null;
  worker_concerns: string | null;
  copy_to_worker_on: string | null;
  copy_to_doctor_on: string | null;
  employer_signed_by: string | null;
  employer_signed_on: string | null;
  issued_at: string | null;
  updated_at: string;
};
export type CaseMessage = {
  id: string;
  kind: "message" | "email" | "phone";
  sender_name: string;
  from_thrive: boolean;
  body: string;
  direction: "in" | "out" | null;
  email_from: string | null;
  email_to: string | null;
  subject: string | null;
  occurred_at: string;
  visible_to_employer: boolean;
};
export type Letter = { id: string; title: string; body: string; shared_with_employer: boolean; created_at: string; updated_at: string };
export type LetterTemplate = { id: string; name: string; description: string | null; body: string };

// Prevention
export type PreventionActivityType =
  | "site_risk_review"
  | "training"
  | "toolbox_talk"
  | "check_in"
  | "pdd"
  | "procedure"
  | "leadership_report"
  | "assessment"
  | "other";
export type PreventionActivityStatus = "planned" | "done" | "cancelled";
export type RiskRating = "low" | "medium" | "high";
export type PreventionActionOwner = "employer" | "thrive";
export type PreventionActionStatus = "open" | "in_progress" | "done";
export type PreventionDocCategory = "procedure" | "register" | "pdd" | "training_record" | "report" | "other";

export type PreventionPlanItem = { id: string; activity_type: PreventionActivityType; target: number };
export type PreventionPlanWithItems = {
  id: string;
  employer_id: string;
  starts_on: string;
  ends_on: string;
  notes: string | null;
  prevention_plan_items: PreventionPlanItem[];
};
export type PreventionActivity = {
  id: string;
  employer_id: string;
  activity_type: PreventionActivityType;
  title: string;
  status: PreventionActivityStatus;
  held_on: string;
  site: string | null;
  attendees: number | null;
  summary: string | null;
};
export type PreventionActionUpdate = {
  id: string;
  action_id: string;
  author_name: string;
  from_thrive: boolean;
  body: string | null;
  new_status: PreventionActionStatus | null;
  created_at: string;
};
export type PreventionAction = {
  id: string;
  employer_id: string;
  activity_id: string | null;
  hazard: string;
  site: string | null;
  risk: RiskRating;
  action: string;
  owner: PreventionActionOwner;
  due_on: string | null;
  status: PreventionActionStatus;
  completed_on: string | null;
  created_at: string;
};
export type PreventionDocument = {
  id: string;
  employer_id: string;
  activity_id: string | null;
  category: PreventionDocCategory;
  name: string;
  description: string | null;
  mime_type: string | null;
  shared_with_employer: boolean;
  uploaded_at: string;
};
