// WA compliance dates for a case, from WorkCover WA's employer guidance
// (Information sheets 31 and 34, and the employer obligations fact sheet).
// These are reminders for the employer's own obligations, not legal advice.
import { fmtDate, todayPerth } from "./format";

export type ComplianceItem = {
  key: string;
  label: string;
  detail: string;
  date?: string;
  status: "ok" | "due" | "overdue" | "info";
};

type Cert = { id: string; capacity_kind: string; valid_from: string | null; valid_to: string | null; created_at: string };
type Program = { id: string; version: number; status: string; certificate_id: string | null; cert_valid_from: string | null; review_date: string | null; worker_agreed_on: string | null; copy_to_worker_on: string | null; copy_to_doctor_on: string | null };

export function addDays(date: string, n: number) {
  const d = new Date(date + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function addMonths(date: string, n: number) {
  const d = new Date(date + "T12:00:00Z");
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 10);
}
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

// The latest certificate is the one valid from the latest date.
export const latestCert = <T extends Cert>(certs: T[]) =>
  [...certs].sort((a, b) => (b.valid_from ?? b.created_at).localeCompare(a.valid_from ?? a.created_at))[0];

export const currentProgram = <T extends Program>(programs: T[]) =>
  [...programs].filter((p) => p.status === "issued" || p.status === "agreed").sort((a, b) => b.version - a.version)[0];

export function complianceFor(
  c: { stage: number; case_type?: string; injury_date: string | null; incapacity_start_date: string | null; dismissal_notice_given_on: string | null },
  certs: Cert[],
  programs: Program[],
  today = todayPerth(),
): ComplianceItem[] {
  const items: ComplianceItem[] = [];
  // WA workers compensation dates only apply to lodged claims.
  if (c.stage === 6 || (c.case_type && c.case_type !== "claim")) return items;

  // 12-month employment obligation period.
  const start = c.incapacity_start_date ?? c.injury_date;
  if (start) {
    const end = addDays(addMonths(start, 12), -1);
    const left = daysBetween(today, end);
    items.push({
      key: "obligation",
      label: "Keep the worker's position available",
      detail: `The 12-month employment obligation period runs from ${fmtDate(start)}${c.incapacity_start_date ? "" : " (date of injury, until the first day of incapacity is recorded)"} to ${fmtDate(end)}. Provide the pre-injury position if reasonably practicable, or a suitable comparable one.`,
      date: end,
      status: left < 0 ? "info" : left <= 30 ? "due" : "ok",
    });
    if (left >= 0) {
      items.push({
        key: "dismissal",
        label: "Dismissal needs 28 days' notice",
        detail: c.dismissal_notice_given_on
          ? `Notice given ${fmtDate(c.dismissal_notice_given_on)}. A dismissal can't take effect before ${fmtDate(addDays(c.dismissal_notice_given_on, 28))}.`
          : `Until ${fmtDate(end)}, a worker can't be dismissed solely or mainly because of their incapacity, and any dismissal needs notice in the approved form at least 28 days before it takes effect.`,
        date: c.dismissal_notice_given_on ? addDays(c.dismissal_notice_given_on, 28) : undefined,
        status: "info",
      });
    }
  }

  // Return to work program.
  const cert = latestCert(certs);
  const prog = currentProgram(programs);
  if (cert?.capacity_kind === "partial") {
    if (!prog) {
      const since = cert.valid_from ?? cert.created_at.slice(0, 10);
      items.push({
        key: "program",
        label: "Return to work program required",
        detail: `The certificate dated ${fmtDate(since)} shows partial capacity, so a return to work program must be set up as soon as practicable, in consultation with the worker.`,
        date: since,
        status: daysBetween(since, today) > 5 ? "overdue" : "due",
      });
    } else if (prog.certificate_id !== cert.id && (cert.valid_from ?? "") > (prog.cert_valid_from ?? "")) {
      items.push({
        key: "program-amend",
        label: "Program needs amending",
        detail: `A new certificate dated ${fmtDate(cert.valid_from)} has arrived since program version ${prog.version}. Amend the program to match it.`,
        date: cert.valid_from ?? undefined,
        status: "due",
      });
    } else {
      items.push({
        key: "program",
        label: `Return to work program version ${prog.version} in place`,
        detail: prog.worker_agreed_on ? `Agreed with the worker ${fmtDate(prog.worker_agreed_on)}.` : "Not yet agreed with the worker.",
        status: prog.worker_agreed_on ? "ok" : "due",
      });
    }
    if (prog && (!prog.copy_to_worker_on || !prog.copy_to_doctor_on)) {
      const missing = [!prog.copy_to_worker_on && "the worker", !prog.copy_to_doctor_on && "the treating doctor"].filter(Boolean).join(" and ");
      items.push({ key: "copies", label: "Give copies of the program", detail: `A copy still needs to go to ${missing}.`, status: "due" });
    }
    if (prog?.review_date) {
      const d = daysBetween(today, prog.review_date);
      items.push({
        key: "review",
        label: "Program review",
        detail: `Review the program by ${fmtDate(prog.review_date)}.`,
        date: prog.review_date,
        status: d < 0 ? "overdue" : d <= 3 ? "due" : "ok",
      });
    }
  }

  // Certificate expiry.
  if (cert?.valid_to && cert.capacity_kind !== "fit") {
    const d = daysBetween(today, cert.valid_to);
    items.push({
      key: "certificate",
      label: d < 0 ? "Certificate of capacity has expired" : "Certificate of capacity ends",
      detail: d < 0 ? `The latest certificate ended ${fmtDate(cert.valid_to)}. A new one is needed.` : `The current certificate runs to ${fmtDate(cert.valid_to)}.`,
      date: cert.valid_to,
      status: d < 0 ? "overdue" : d <= 3 ? "due" : "ok",
    });
  }
  return items;
}
