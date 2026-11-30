import Link from "next/link";
import { requireThrive } from "@/lib/auth";
import { listCases } from "@/lib/data";
import { isOffWork, monthStartPerth, TZ } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Dashboard" };

function greeting() {
  const h = Number(new Intl.DateTimeFormat("en-AU", { hour: "numeric", hourCycle: "h23", timeZone: TZ }).format(new Date()));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export default async function Dashboard() {
  const me = await requireThrive();
  const supabase = await createClient();
  const [cases, employers, time, pendingMeetings, pendingDocs] = await Promise.all([
    listCases(),
    supabase.from("employers").select("id", { count: "exact", head: true }),
    supabase.from("time_entries").select("case_id, hours").gte("worked_on", monthStartPerth()),
    supabase.from("meetings").select("id", { count: "exact", head: true }).eq("state", "pending"),
    supabase.from("documents").select("id", { count: "exact", head: true }).eq("shared_with_employer", true).not("employer_action", "is", null).is("action_done_at", null),
  ]);
  const active = cases.filter((k) => k.stage < 6);
  const hrsBy = new Map<string, number>();
  for (const t of time.data ?? []) hrsBy.set(t.case_id, (hrsBy.get(t.case_id) ?? 0) + Number(t.hours));
  const totalHrs = [...hrsBy.values()].reduce((a, b) => a + b, 0);
  const waiting = (pendingMeetings.count ?? 0) + (pendingDocs.count ?? 0);

  const atRisk = active.filter((k) => k.days_lost >= 28 && isOffWork(k));
  const fresh = active.filter((k) => k.stage <= 1);
  const lowHours = active.filter((k) => k.stage > 1 && (hrsBy.get(k.id) ?? 0) < 5);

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
        {atRisk.length + fresh.length + lowHours.length ? (
          <div className="list">
            {atRisk.map((k) => (
              <Link key={"r" + k.id} className="row" href={`/admin/cases/${k.ref}`} style={{ textDecoration: "none" }}>
                <span className="pill p-warn">At risk</span>
                <div className="grow"><b>{k.workers.full_name}: {k.days_lost} days off work</b><small>{k.employers?.name} · {k.next_step ?? ""}</small></div>
              </Link>
            ))}
            {fresh.map((k) => (
              <Link key={"n" + k.id} className="row" href={`/admin/cases/${k.ref}`} style={{ textDecoration: "none" }}>
                <span className="pill p-info">New</span>
                <div className="grow"><b>{k.workers.full_name}: claim not yet accepted</b><small>{k.employers?.name} · {k.next_step ?? ""}</small></div>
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
    </>
  );
}
