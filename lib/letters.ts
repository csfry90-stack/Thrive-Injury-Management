import { STAGES, fmtDate, fmtTime, hours } from "./format";
import { latestCert } from "./compliance";
import type { LoadedCase } from "./data";

export const PLACEHOLDERS: [string, string][] = [
  ["today", "Today's date"],
  ["worker_name", "Worker's full name"],
  ["worker_first_name", "Worker's first name"],
  ["employer_name", "Employer"],
  ["employer_contact", "Employer admin's name"],
  ["employer_contact_first_name", "Employer admin's first name"],
  ["case_ref", "Case number"],
  ["claim_number", "Claim number"],
  ["injury_date", "Date of injury"],
  ["stage", "Claim stage"],
  ["capacity", "Work capacity on the latest certificate"],
  ["capacity_lower", "Same, lower case"],
  ["restrictions", "Restrictions on the latest certificate"],
  ["certificate_from", "Latest certificate start date"],
  ["certificate_to_text", "Latest certificate end date, as ', valid to …'"],
  ["duties", "Suitable duties, one per line"],
  ["hours_now", "Hours a day now"],
  ["next_step", "Next step"],
  ["next_meeting", "Next meeting date, time and place"],
  ["treating_doctor", "Treating doctor"],
  ["coordinator", "Thrive case coordinator"],
];

export function letterContext(data: LoadedCase, employerContact?: string | null) {
  const { c } = data;
  const cert = latestCert(data.certs);
  const next = data.meetings.find((m) => new Date(m.starts_at) >= new Date());
  const ctx: Record<string, string> = {
    today: fmtDate(new Date().toISOString()),
    worker_name: c.workers.full_name,
    worker_first_name: c.workers.full_name.split(" ")[0],
    employer_name: c.employers?.name ?? "",
    employer_contact: employerContact ?? "[Employer contact]",
    employer_contact_first_name: employerContact?.split(" ")[0] ?? "[Name]",
    case_ref: c.ref,
    claim_number: c.claim_number ?? "[not yet lodged]",
    injury_date: fmtDate(c.injury_date),
    stage: STAGES[c.stage],
    capacity: cert?.capacity ?? "[no certificate yet]",
    capacity_lower: (cert?.capacity ?? "[no certificate yet]").toLowerCase(),
    restrictions: cert?.restrictions || "none listed",
    certificate_from: cert ? fmtDate(cert.valid_from) : "[no certificate yet]",
    certificate_to_text: cert?.valid_to ? `, valid to ${fmtDate(cert.valid_to)}` : "",
    duties: data.duties.filter((d) => d.allowed).map((d) => `- ${d.description}`).join("\n") || "[duties to be agreed]",
    hours_now: hours(c.hours_per_day_now),
    next_step: c.next_step ?? "[none set]",
    next_meeting: next ? `${fmtDate(next.starts_at)} at ${fmtTime(next.starts_at)}${next.location ? `, ${next.location}` : ""}` : "[none booked]",
    treating_doctor: c.treating_doctor ?? "[treating doctor]",
    coordinator: c.employers?.coordinator_name ?? "Cam Fry",
  };
  return ctx;
}

export const fillTemplate = (body: string, ctx: Record<string, string>) =>
  body.replace(/\{\{\s*(\w+)\s*\}\}/g, (m, k) => (k in ctx ? ctx[k] : m));
