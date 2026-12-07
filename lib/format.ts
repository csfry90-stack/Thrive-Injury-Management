export const STAGES = [
  "Injury reported",
  "Claim lodged",
  "Claim accepted",
  "Treatment",
  "Graduated return to work",
  "Full duties",
  "Case closed",
] as const;

const STAGE_PILL = ["p-mute", "p-mute", "p-info", "p-warn", "p-info", "p-good", "p-mute"];
export const stagePill = (stage: number) => STAGE_PILL[stage] ?? "p-mute";

export const TZ = "Australia/Perth";

const dateFmt = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", year: "numeric", timeZone: TZ });
const timeFmt = new Intl.DateTimeFormat("en-AU", { hour: "numeric", minute: "2-digit", timeZone: TZ });

// Dates stored as plain dates (yyyy-mm-dd) are formatted without a time zone shift.
export function fmtDate(value: string | null | undefined) {
  if (!value) return "Not set";
  const d = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(value + "T12:00:00+08:00") : new Date(value);
  return dateFmt.format(d);
}
export const fmtTime = (value: string) => timeFmt.format(new Date(value)).replace(" ", " ");

export function dayParts(value: string) {
  const d = new Date(value);
  const part = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-AU", { ...o, timeZone: TZ }).format(d);
  return { day: part({ weekday: "short" }), date: part({ day: "numeric" }), month: part({ month: "short" }) };
}

export const hours = (n: number | null | undefined) => (n == null ? "0" : String(Number(n)));
export const hoursADay = (c: { hours_per_day_now: number | null; hours_per_day_full: number }) =>
  c.hours_per_day_now == null ? "Not recorded" : `${hours(c.hours_per_day_now)} of ${hours(c.hours_per_day_full)}`;
export const isOffWork = (c: { hours_per_day_now: number | null; stage: number }) =>
  c.stage < 6 && c.hours_per_day_now != null && !Number(c.hours_per_day_now);

// Today's date in Perth as yyyy-mm-dd.
export const todayPerth = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
export const monthStartPerth = () => todayPerth().slice(0, 8) + "01";

// Lodged and accepted only apply to workers compensation claims.
export const stagesFor = (caseType: string | null | undefined) =>
  STAGES.map((label, i) => ({ i, label })).filter(({ i }) => caseType === "claim" || (i !== 1 && i !== 2));
