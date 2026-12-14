import Link from "next/link";
import { requireThrive } from "@/lib/auth";
import { listCases } from "@/lib/data";
import { isOffWork, monthStartPerth, todayPerth, TZ } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { ActionForm, SubmitButton } from "@/components/ActionForm";
import { complianceFor } from "@/lib/compliance";
import { sendAlertsNow } from "./actions";
import { setEmailAlerts } from "../employer-actions";

export const metadata = { title: "Dashboard" };

function greeting() {
  const h = Number(new Intl.DateTimeFormat("en-AU", { hour: "numeric", hourCycle: "h23", timeZone: TZ }).format(new Date()));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export default async function Dashboard() {
  const me = await requireThrive();
  const supabase = await createClient();
  const [cases, employers, time, pendingMeetings, pendingDocs, certs, programs, sentLog, preventionOverdue] = await Promise.all([
    listCases(),
    supabase.from("employers").select("id", { count: "exact", head: true }),
    supabase.from("time_entries").select("case_id, hours").gte("worked_on", monthStartPerth()),
    supabase.from("meetings").select("id", { count: "exact", head: true }).eq("state", "pending"),
    supabase.from("documents").select("id", { count: "exact", head: true }).eq("shared_with_employer", true).not("employer_action", "is", null).is("action_done_at", null),
    supabase.from("capacity_certificates").select("id, case_id, capacity_kind, valid_from, valid_to, created_at"),
    supabase.from("rtw_programs").select("id, case_id, version, status, certificate_id, cert_valid_from, review_date, worker_agreed_on, copy_to_worker_on, copy_to_doctor_on"),
    supabase.from("alert_log").select("id", { count: "exact", head: true }).gte("sent_at", new Date(Date.now() - 7 * 86_400_000).toISOString()),
    supabase.from("prevention_actions").select("id", { count: "exact", head: true }).neq("status", "done").lt("due_on", todayPerth()),
  ]);
  const prevOverdue = preventionOverdue.count ?? 0;
  const compliance = cases
    .filter((k) => k.stage < 6)
    .flatMap((k) =>
      complianceFor(k, (certs.data ?? []).filter((x) => x.case_id === k.id), (programs.data ?? []).filter((x) => x.case_id === k.id))
        .filter((i) => i.status === "overdue" || (i.status === "due" && i.key !== "obligation"))
        .map((i) => ({ k, i })),
    );
  const active = cases.filter((k) => k.stage < 6);
  const hrsBy = new Map<string, number>();
  for (const t of time.data ?? []) if (t.case_id) hrsBy.set(t.case_id, (hrsBy.get(t.case_id) ?? 0) + Number(t.hours));
  const employerLevelHrs = (time.data ?? []).filter((t) => !t.case_id).reduce((a, t) => a + Number(t.hours), 0);
  const totalHrs = [...hrsBy.values()].reduce((a, b) => a + b, 0) + employerLevelHrs;
  const waiting = (pendingMeetings.count ?? 0) + (pendingDocs.count ?? 0);

  const atRisk = active.filter((k) => k.days_lost >= 28 && isOffWork(k));
  const fresh = active.filter((k) => k.stage === 0 || (k.case_type === "claim" && k.stage === 1));
  const lowHours = active.filter((k) => k.case_type === "claim" && k.stage > 1 && (hrsBy.get(k.id) ?? 0) < 5);

  return (
    <>
      <div className="head">
        <div>
          <div className="label">Thrive admin</div>
          <h1>
            {greeting()}, {me.full_name.split(" ")[0]}
          </h1>
        </div>
        <Link className="btn primary" href="/admin/cases/new">
          New case
        </Link>
      </div>
      <div className="stats">
        <div className="stat"><span className="label">Active claims</span><b>{active.length}</b></div>
        <div className="stat"><span className="label">Employers</span><b>{employers.count ?? 0}</b></div>
        <div className="stat">
          <span className="label">Hours this month</span>
          <b>{totalHrs}</b>
          <span className="muted" style={{ fontSize: ".78rem" }}>Estimate {active.length * 15}–{active.length * 20} h</span>
        </div>
        <div className="stat"><span className="label">Waiting on employers</span><b>{waiting}</b></div>
      </div>
      <section className="panel">
        <h2>Needs your attention</h2>
        {atRisk.length + fresh.length + lowHours.length + compliance.length + prevOverdue ? (
          <div className="list">
            {prevOverdue ? (
              <Link className="row" href="/admin/prevention" style={{ textDecoration: "none" }}>
                <span className="pill p-warn">Prevention</span>
                <div className="grow"><b>{prevOverdue} prevention action{prevOverdue === 1 ? " is" : "s are"} overdue</b><small>Hazard and action register</small></div>
              </Link>
            ) : null}
            {compliance.map(({ k, i }) => (
              <Link key={"c" + k.id + i.key} className="row" href={`/admin/cases/${k.ref}${i.key.startsWith("program") || i.key === "copies" || i.key === "review" ? "?tab=program" : ""}`} style={{ textDecoration: "none" }}>
                <span className="pill p-warn">{i.status === "overdue" ? "Overdue" : "Due"}</span>
                <div className="grow"><b>{k.workers.full_name}: {i.label}</b><small>{k.employers?.name} · {i.detail}</small></div>
              </Link>
            ))}
            {atRisk.map((k) => (
              <Link key={"r" + k.id} className="row" href={`/admin/cases/${k.ref}`} style={{ textDecoration: "none" }}>
                <span className="pill p-warn">At risk</span>
                <div className="grow"><b>{k.workers.full_name}: {k.days_lost} days off work</b><small>{k.employers?.name} · {k.next_step ?? ""}</small></div>
              </Link>
            ))}
            {fresh.map((k) => (
              <Link key={"n" + k.id} className="row" href={`/admin/cases/${k.ref}`} style={{ textDecoration: "none" }}>
                <span className="pill p-info">New</span>
                <div className="grow"><b>{k.workers.full_name}: {k.case_type === "claim" ? "claim not yet accepted" : "new case"}</b><small>{k.employers?.name} · {k.next_step ?? ""}</small></div>
              </Link>
            ))}
            {lowHours.map((k) => (
              <Link key={"l" + k.id} className="row" href={`/admin/cases/${k.ref}?tab=thrive`} style={{ textDecoration: "none" }}>
                <span className="pill p-mute">Low hours</span>
                <div className="grow"><b>{k.workers.full_name}: {hrsBy.get(k.id) ?? 0} h logged this month</b><small>{k.employers?.name}</small></div>
              </Link>
            ))}
          </div>
        ) : (
          <p className="empty">Nothing needs attention right now.</p>
        )}
      </section>
      <section className="panel">
        <h2>Email alerts</h2>
        <p style={{ marginTop: 0 }}>
          Every morning at 6 am Perth time the portal emails you, and the employers, about certificates ending, meetings tomorrow, actions waiting three days or more,
          program reviews, the 12-month obligation period ending, overdue prevention actions and prevention work booked for tomorrow. You get program and expired certificate alerts too. Each alert goes once. {sentLog.count ?? 0} sent in the last 7 days.
        </p>
        <div className="form-actions">
          <ActionForm action={sendAlertsNow}>
            <SubmitButton className="btn">Send today's alerts now</SubmitButton>
          </ActionForm>
          <ActionForm action={setEmailAlerts}>
            <input type="hidden" name="on" value={String(!me.email_alerts)} />
            <SubmitButton className="btn link">{me.email_alerts ? "Turn my alerts off" : "Turn my alerts on"}</SubmitButton>
          </ActionForm>
        </div>
      </section>
    </>
  );
}
