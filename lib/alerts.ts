import "server-only";
import { createAdminClient } from "./supabase/admin";
import { renderEmail, sendEmail } from "./email";
import { addDays, complianceFor, latestCert } from "./compliance";
import { fmtDate, fmtTime, todayPerth } from "./format";

// Who gets which email. These are the defaults until Cam decides otherwise:
// employers get what they need to act on; Cam gets everything.
const EMPLOYER_KINDS = new Set(["cert_expiring", "meeting_tomorrow", "action_overdue", "program_review", "obligation_ending"]);

type Item = { kind: string; key: string; text: string; ref: string; tab?: string; employerId: string; caseId: string };
type Recipient = { id: string; email: string; full_name: string; role: string; employer_id: string | null };

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0].toUpperCase() + ".")
    .join("");

const casePath = (role: string, ref: string, tab?: string) =>
  `${role === "thrive_admin" ? "/admin/cases" : "/cases"}/${ref}${tab ? `?tab=${tab}` : ""}`;

async function recipients(db: ReturnType<typeof createAdminClient>) {
  const { data } = await db.from("profiles").select("id, email, full_name, role, employer_id").eq("email_alerts", true);
  return (data ?? []) as Recipient[];
}

// Builds and sends one digest email per person. Each item is sent once only.
export async function runDailyAlerts(today = todayPerth()) {
  const db = createAdminClient();
  const [{ data: cases }, { data: certs }, { data: programs }, { data: meetings }, { data: docs }, people] = await Promise.all([
    db.from("cases").select("id, ref, employer_id, stage, case_type, injury_date, incapacity_start_date, dismissal_notice_given_on, workers(full_name)").lt("stage", 6),
    db.from("capacity_certificates").select("id, case_id, capacity_kind, valid_from, valid_to, created_at"),
    db.from("rtw_programs").select("id, case_id, version, status, certificate_id, cert_valid_from, review_date, worker_agreed_on, copy_to_worker_on, copy_to_doctor_on"),
    db.from("meetings").select("id, case_id, title, starts_at, state, created_at"),
    db.from("documents").select("id, case_id, name, employer_action, action_done_at, shared_with_employer, uploaded_at"),
    recipients(db),
  ]);

  const items: Item[] = [];
  const tomorrow = addDays(today, 1);
  const perthDate = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Perth" }).format(new Date(iso));

  for (const c of cases ?? []) {
    const who = `${c.ref} (${initials((c.workers as unknown as { full_name: string }).full_name)})`;
    const base = { ref: c.ref, employerId: c.employer_id, caseId: c.id };
    const cc = (certs ?? []).filter((x) => x.case_id === c.id);
    const pp = (programs ?? []).filter((x) => x.case_id === c.id);
    const cert = latestCert(cc);

    if (cert?.valid_to && cert.capacity_kind !== "fit") {
      if (cert.valid_to >= today && cert.valid_to <= addDays(today, 3))
        items.push({ ...base, kind: "cert_expiring", key: `cert_expiring:${cert.id}`, tab: undefined, text: `${who}: certificate of capacity ends ${fmtDate(cert.valid_to)}. A new certificate will be needed.` });
      else if (cert.valid_to < today)
        items.push({ ...base, kind: "cert_expired", key: `cert_expired:${cert.id}`, text: `${who}: certificate of capacity ended ${fmtDate(cert.valid_to)} and no new one is recorded.` });
    }

    for (const it of complianceFor(c, cc, pp, today)) {
      if ((it.key === "program" || it.key === "program-amend") && it.status !== "ok" && cert && !it.label.includes("in place"))
        items.push({ ...base, kind: "program_needed", key: `${it.key}:${cert.id}`, tab: "program", text: `${who}: ${it.label.toLowerCase()}.` });
      if (it.key === "review" && it.status === "due")
        items.push({ ...base, kind: "program_review", key: `review:${c.id}:${it.date}`, tab: "program", text: `${who}: return to work program review due ${fmtDate(it.date)}.` });
      if (it.key === "obligation" && it.status === "due")
        items.push({ ...base, kind: "obligation_ending", key: `obligation:${c.id}:${it.date}`, text: `${who}: the 12-month employment obligation period ends ${fmtDate(it.date)}.` });
    }

    for (const m of (meetings ?? []).filter((x) => x.case_id === c.id)) {
      if (perthDate(m.starts_at) === tomorrow && m.state !== "change_requested")
        items.push({ ...base, kind: "meeting_tomorrow", key: `meeting_tomorrow:${m.id}`, tab: "meetings", text: `${who}: ${m.title} tomorrow at ${fmtTime(m.starts_at)}.` });
      if (m.state === "pending" && perthDate(m.created_at) <= addDays(today, -3) && m.starts_at > new Date().toISOString())
        items.push({ ...base, kind: "action_overdue", key: `overdue:${m.id}`, tab: "meetings", text: `${who}: please confirm the meeting on ${fmtDate(m.starts_at)}. It's been waiting three days or more.` });
    }
    for (const d of (docs ?? []).filter((x) => x.case_id === c.id)) {
      if (d.shared_with_employer && d.employer_action && !d.action_done_at && perthDate(d.uploaded_at) <= addDays(today, -3))
        items.push({ ...base, kind: "action_overdue", key: `overdue:${d.id}`, tab: "documents", text: `${who}: a document is still waiting for you to ${d.employer_action}. It's been three days or more.` });
    }
  }

  // Skip anything each person has already been sent.
  const { data: sent } = await db.from("alert_log").select("recipient_id, dedupe_key");
  const already = new Set((sent ?? []).map((s) => `${s.recipient_id}|${s.dedupe_key}`));

  let emails = 0;
  for (const p of people) {
    const mine = items.filter(
      (i) =>
        !already.has(`${p.id}|${i.key}`) &&
        (p.role === "thrive_admin" || (p.employer_id === i.employerId && EMPLOYER_KINDS.has(i.kind))),
    );
    if (!mine.length) continue;
    const body = renderEmail(
      p.role === "thrive_admin" ? "Here's what needs attention across your cases today:" : "Here's what needs your attention today:",
      mine.map((i) => ({ text: i.text, path: casePath(p.role, i.ref, i.tab) })),
    );
    const ok = await sendEmail(p.email, `Thrive: ${mine.length} item${mine.length === 1 ? "" : "s"} for ${fmtDate(today)}`, body);
    if (ok) {
      emails++;
      await db.from("alert_log").upsert(
        mine.map((i) => ({ recipient_id: p.id, dedupe_key: i.key, kind: i.kind, case_id: i.caseId })),
        { onConflict: "recipient_id,dedupe_key", ignoreDuplicates: true },
      );
    }
  }
  return { items: items.length, emails };
}

// Sends an alert straight away, for example when a message or action arrives.
export async function notifyCase(caseId: string, audience: "employer" | "thrive", text: (who: string) => string, tab?: string) {
  try {
    const db = createAdminClient();
    const { data: c } = await db.from("cases").select("ref, employer_id, workers(full_name)").eq("id", caseId).single();
    if (!c) return;
    const who = `${c.ref} (${initials((c.workers as unknown as { full_name: string }).full_name)})`;
    const people = (await recipients(db)).filter((p) =>
      audience === "thrive" ? p.role === "thrive_admin" : p.role !== "thrive_admin" && p.employer_id === c.employer_id,
    );
    await Promise.all(
      people.map((p) =>
        sendEmail(p.email, `Thrive: update on ${c.ref}`, renderEmail(text(who), [{ text: "Open the case", path: casePath(p.role, c.ref, tab) }])),
      ),
    );
  } catch (e) {
    console.error("[notify failed]", e);
  }
}
