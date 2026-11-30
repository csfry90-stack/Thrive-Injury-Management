export type Role = "thrive_admin" | "employer_admin" | "employer_user";
export type Tier = "Essential" | "Professional" | "Complete";
export type MeetingState = "pending" | "confirmed" | "change_requested";

export type Profile = {
  id: string;
  full_name: string;
  email: string;
  job_title: string | null;
  role: Role;
  employer_id: string | null;
  can_update_rtw: boolean;
};

export type Employer = {
  id: string;
  name: string;
  abn: string | null;
  industry: string | null;
  tier: Tier;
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
};

export type CaseWithWorker = Case & { workers: Worker; employers?: Pick<Employer, "id" | "name" | "coordinator_name"> };

export type Certificate = {
  id: string;
  capacity: string;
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
export type TimeEntry = { id: string; worked_on: string; hours: number; activity: string };
export type Note = { id: string; body: string; created_at: string; profiles: { full_name: string } | null };
