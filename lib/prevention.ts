import type {
  MembershipPlan,
  PreventionActivity,
  PreventionActivityType,
  PreventionActionOwner,
  PreventionActionStatus,
  PreventionDocCategory,
  PreventionPlanWithItems,
  RiskRating,
} from "./types";

export const ACTIVITY_TYPES: Record<PreventionActivityType, { label: string; plural: string }> = {
  site_risk_review: { label: "Site risk review", plural: "Site risk reviews" },
  training: { label: "Training session", plural: "Training sessions" },
  toolbox_talk: { label: "Toolbox talk", plural: "Toolbox talks" },
  check_in: { label: "Check-in", plural: "Check-ins" },
  pdd: { label: "Physical demands description", plural: "Physical demands descriptions" },
  procedure: { label: "Injury reporting procedure and suitable duties register", plural: "Injury reporting procedure and suitable duties register" },
  leadership_report: { label: "Leadership report", plural: "Leadership reports" },
  assessment: { label: "Task or ergonomic assessment", plural: "Task and ergonomic assessments" },
  other: { label: "Other prevention work", plural: "Other prevention work" },
};
export const ACTIVITY_TYPE_ORDER = Object.keys(ACTIVITY_TYPES) as PreventionActivityType[];

// What each membership includes in a year, as published on the website
// (December 2026). Thrive can change the numbers for each employer.
export const PLAN_DEFAULTS: Record<MembershipPlan, Partial<Record<PreventionActivityType, number>>> = {
  none: {},
  on_call: {},
  up_to_30: { site_risk_review: 1, training: 1, toolbox_talk: 2, check_in: 4, procedure: 1 },
  staff_31_75: { site_risk_review: 2, training: 2, toolbox_talk: 4, check_in: 4, pdd: 3, procedure: 1 },
  staff_76_150: { site_risk_review: 2, training: 3, toolbox_talk: 6, check_in: 4, pdd: 6, procedure: 1, leadership_report: 4 },
  custom: {},
};

export const RISK: Record<RiskRating, { label: string; pill: string }> = {
  high: { label: "High", pill: "p-warn" },
  medium: { label: "Medium", pill: "p-info" },
  low: { label: "Low", pill: "p-mute" },
};
export const RISK_ORDER: RiskRating[] = ["high", "medium", "low"];

export const ACTION_STATUS: Record<PreventionActionStatus, { label: string; pill: string }> = {
  open: { label: "Open", pill: "p-mute" },
  in_progress: { label: "In progress", pill: "p-info" },
  done: { label: "Done", pill: "p-good" },
};
export const ACTION_STATUS_ORDER: PreventionActionStatus[] = ["open", "in_progress", "done"];

export const OWNER: Record<PreventionActionOwner, string> = { employer: "You", thrive: "Thrive" };

export const DOC_CATEGORIES: Record<PreventionDocCategory, string> = {
  procedure: "Procedures",
  register: "Registers",
  pdd: "Physical demands descriptions",
  training_record: "Training records",
  report: "Reports",
  other: "Other",
};
export const DOC_CATEGORY_ORDER = Object.keys(DOC_CATEGORIES) as PreventionDocCategory[];

export const isOverdue = (a: { status: PreventionActionStatus; due_on: string | null }, today: string) =>
  a.status !== "done" && !!a.due_on && a.due_on < today;

// A plan year is 12 months from the start date.
export function planEnd(start: string) {
  const d = new Date(start + "T00:00:00Z");
  d.setUTCFullYear(d.getUTCFullYear() + 1);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

// The plan year running today, or else the most recent one.
export function currentPlan(plans: PreventionPlanWithItems[], today: string) {
  return plans.find((p) => p.starts_on <= today && p.ends_on >= today) ?? plans[0] ?? null;
}

export type PlanProgress = { type: PreventionActivityType; target: number; done: number; planned: number };

export function planProgress(plan: PreventionPlanWithItems | null, activities: PreventionActivity[]): PlanProgress[] {
  if (!plan) return [];
  const inYear = activities.filter((a) => a.held_on >= plan.starts_on && a.held_on <= plan.ends_on);
  return ACTIVITY_TYPE_ORDER.flatMap((type) => {
    const item = plan.prevention_plan_items.find((i) => i.activity_type === type);
    const done = inYear.filter((a) => a.activity_type === type && a.status === "done").length;
    const planned = inYear.filter((a) => a.activity_type === type && a.status === "planned").length;
    if (!item?.target && !done && !planned) return [];
    return [{ type, target: item?.target ?? 0, done, planned }];
  });
}
