import type { CaseType, MembershipPlan } from "./types";

// Thrive's published pricing (website, December 2026), in AUD as published.
// Kept in one place so the portal and the website stay in step.
export const PLANS: Record<MembershipPlan, { label: string; staff: string; monthly: number | null; hours: number }> = {
  none: { label: "No membership", staff: "", monthly: null, hours: 0 },
  on_call: { label: "Thrive On Call", staff: "Under 10 staff", monthly: 295, hours: 1.5 },
  up_to_30: { label: "Thrive Membership, up to 30 staff", staff: "Up to 30 staff", monthly: 450, hours: 2 },
  staff_31_75: { label: "Thrive Membership, 31 to 75 staff", staff: "31 to 75 staff", monthly: 800, hours: 4 },
  staff_76_150: { label: "Thrive Membership, 76 to 150 staff", staff: "76 to 150 staff", monthly: 1350, hours: 6 },
  custom: { label: "Thrive Membership, quoted", staff: "More than 150 staff", monthly: null, hours: 0 },
};
export const PLAN_ORDER: MembershipPlan[] = ["none", "on_call", "up_to_30", "staff_31_75", "staff_76_150", "custom"];
export const isMember = (p: MembershipPlan) => p !== "none";

export const CASE_TYPES: Record<CaseType, { label: string; short: string; help: string }> = {
  early_intervention: {
    label: "Early intervention, no claim",
    short: "Early intervention",
    help: "Discomfort or a minor work injury, managed early so it doesn't need to become a claim.",
  },
  non_work: {
    label: "Injury from outside work",
    short: "Non-work injury",
    help: "Fitness for work and suitable duties for an injury that happened outside work.",
  },
  claim: {
    label: "Workers compensation claim",
    short: "Workers comp claim",
    help: "A lodged claim with the insurer. Claim details and WA compliance dates apply.",
  },
};
export const CASE_TYPE_ORDER: CaseType[] = ["early_intervention", "non_work", "claim"];

// How a case is charged, shown to Thrive only.
export function feeNote(type: CaseType, member: boolean, complex: boolean): string {
  if (type === "claim") {
    if (complex) return member ? "Complex claim: fee by agreement." : "Complex claim: $1,650 a month.";
    return member ? "Claim fee: $1,650 set-up (first 30 days), then $850 a month." : "Claim fee: $1,950 set-up (first 30 days), then $950 a month.";
  }
  if (member) return "Comes out of the employer's membership hours. Extra hours $195/hr, agreed first.";
  return type === "early_intervention"
    ? "Per case fee $395 (up to 2 hours). If it becomes a claim, this comes off the claim set-up."
    : "Per case fee $795 (first month, up to 4 hours), then $210/hr.";
}

export const RESPONSE_STANDARD = [
  ["2 hrs", "Referral acknowledged, in business hours"],
  ["4 hrs", "Worker contacted personally: a conversation, not a text"],
  ["Same day", "Employer briefed on what we found and what happens next"],
  ["1 business day", "On site where warranted, assessing the task itself"],
  ["48 hrs", "Suitable duties on the table, matched to real demands"],
  ["5 days", "Written plan issued to every party"],
] as const;

export type MonthHours = {
  month: string; // YYYY-MM-01
  included: number;
  carriedIn: number;
  used: number;
  remaining: number;
  extra: number; // beyond the allowance, charged at the member hourly rate
};

// Unused included hours carry over for one month, then lapse. Hours used come
// out of the carried-over hours first, then that month's included hours.
export function hoursByMonth(planHours: number, usedByMonth: Map<string, number>, months: string[], since?: string | null): MonthHours[] {
  const out: MonthHours[] = [];
  let carry = 0;
  for (const month of months) {
    // No hours before the membership started.
    const included = since && month < since.slice(0, 8) + "01" ? 0 : planHours;
    const used = usedByMonth.get(month) ?? 0;
    const fromCarry = Math.min(used, carry);
    const fromIncluded = Math.min(used - fromCarry, included);
    const extra = Math.max(0, used - fromCarry - fromIncluded);
    out.push({ month, included, carriedIn: carry, used, remaining: Math.max(0, included + carry - used), extra });
    carry = included - fromIncluded;
  }
  return out;
}

// The last n months up to and including the month of `today` (YYYY-MM-DD), as YYYY-MM-01.
export function lastMonths(today: string, n: number): string[] {
  const [y, m] = today.split("-").map(Number);
  return Array.from({ length: n }, (_, i) => new Date(Date.UTC(y, m - 1 - (n - 1 - i), 1)).toISOString().slice(0, 10));
}

export const fmtHours = (h: number) => `${Number.isInteger(h) ? h : h.toFixed(1)} h`;
export const money = (n: number) => `$${n.toLocaleString("en-AU")}`;
