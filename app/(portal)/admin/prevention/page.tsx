import Link from "next/link";
import { requireThrive } from "@/lib/auth";
import { addDays } from "@/lib/compliance";
import { fmtDate, todayPerth } from "@/lib/format";
import { PLANS } from "@/lib/membership";
import { ACTIVITY_TYPES, RISK, currentPlan, isOverdue, planProgress } from "@/lib/prevention";
import { createClient } from "@/lib/supabase/server";
import type { Employer, PreventionAction, PreventionActivity, PreventionPlanWithItems } from "@/lib/types";

export const metadata = { title: "Prevention" };

export default async function AdminPreventionOverview() {
  await requireThrive();
  const today = todayPerth();
  const supabase = await createClient();
  const [employers, plans, activities, actions] = await Promise.all([
    supabase.from("employers").select("*").order("name"),
    supabase.from("prevention_plans").select("*, prevention_plan_items(id, activity_type, target)").order("starts_on", { ascending: false }),
    supabase.from("prevention_activities").select("*").order("held_on"),
    supabase.from("prevention_actions").select("*").neq("status", "done").order("due_on", { nullsFirst: false }),
  ]);
  const emps = (employers.data ?? []) as Employer[];
  const name = new Map(emps.map((e) => [e.id, e.name]));
  const allPlans = (plans.data ?? []) as PreventionPlanWithItems[];
  const allActivities = (activities.data ?? []) as PreventionActivity[];
  const open = (actions.data ?? []) as PreventionAction[];
  const overdue = open.filter((a) => isOverdue(a, today));
  const soon = allActivities.filter((a) => a.status === "planned" && a.held_on >= today && a.held_on <= addDays(today, 30));
  const unbooked = allActivities.filter((a) => a.status === "planned" && a.held_on < today);

  const rows = emps.map((e) => {
    const plan = currentPlan(allPlans.filter((p) => p.employer_id === e.id), today);
    const mine = allActivities.filter((a) => a.employer_id === e.id);
    const prog = planProgress(plan, mine);
    const target = prog.reduce((n, p) => n + p.target, 0);
    const done = prog.reduce((n, p) => n + Math.min(p.done, p.target || p.done), 0);
    const next = mine.find((a) => a.status === "planned" && a.held_on >= today);
    return { e, plan, target, done, next, open: open.filter((a) => a.employer_id === e.id).length, overdue: overdue.filter((a) => a.employer_id === e.id).length };
  });

  return (
    <>
      <div className="head">
        <div>
          <div className="label">Thrive admin</div>
          <h1>Prevention</h1>
        </div>
      </div>
      <div className="stats">
        <div className="stat"><span className="label">Booked, next 30 days</span><b>{soon.length}</b></div>
        <div className="stat"><span className="label">Open actions</span><b>{open.length}</b></div>
        <div className="stat"><span className="label">Overdue actions</span><b className={overdue.length ? "warn-ink" : undefined}>{overdue.length}</b></div>
        <div className="stat"><span className="label">Employers with a plan</span><b>{rows.filter((r) => r.plan).length} of {emps.length}</b></div>
      </div>

      {overdue.length || unbooked.length ? (
        <section className="panel">
          <h2>Needs your attention</h2>
          <div className="list">
            {overdue.map((a) => (
              <Link key={a.id} className="row" href={`/admin/prevention/${a.employer_id}?tab=actions#a-${a.id}`} style={{ textDecoration: "none" }}>
                <span className="pill p-warn">Overdue</span>
                <div className="grow">
                  <b>{name.get(a.employer_id)}: {a.action}</b>
                  <small>
                    {RISK[a.risk].label} risk · {a.owner === "thrive" ? "Thrive" : "Employer"} · was due {fmtDate(a.due_on)}
                  </small>
                </div>
              </Link>
            ))}
            {unbooked.map((a) => (
              <Link key={a.id} className="row" href={`/admin/prevention/${a.employer_id}?tab=activities`} style={{ textDecoration: "none" }}>
                <span className="pill p-mute">Update</span>
                <div className="grow">
                  <b>{name.get(a.employer_id)}: {a.title}</b>
                  <small>Booked for {fmtDate(a.held_on)}. Mark it done or cancelled.</small>
                </div>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <section className="panel">
        <h2>Employers</h2>
        <div className="tablewrap">
          <table>
            <thead>
              <tr><th>Employer</th><th>Membership</th><th>Plan this year</th><th>Next booked</th><th>Open actions</th></tr>
            </thead>
            <tbody>
              {rows.map(({ e, plan, target, done, next, open: o, overdue: od }) => (
                <tr key={e.id}>
                  <td><Link className="rowlink" href={`/admin/prevention/${e.id}`}><b>{e.name}</b></Link></td>
                  <td>{PLANS[e.membership].staff || PLANS[e.membership].label}</td>
                  <td className="num">{plan ? (target ? `${done} of ${target} done` : "Set up, no targets") : <span className="muted">No plan</span>}</td>
                  <td>{next ? `${fmtDate(next.held_on)}, ${ACTIVITY_TYPES[next.activity_type].label.toLowerCase()}` : <span className="muted">Nothing booked</span>}</td>
                  <td className="num">{o}{od ? <span className="warn-ink"> ({od} overdue)</span> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel">
        <h2>Coming up in the next 30 days</h2>
        {soon.length ? (
          <div className="list">
            {soon.map((a) => (
              <Link key={a.id} className="row" href={`/admin/prevention/${a.employer_id}?tab=activities`} style={{ textDecoration: "none" }}>
                <span className="pill p-info">{fmtDate(a.held_on)}</span>
                <div className="grow">
                  <b>{a.title}</b>
                  <small>{[name.get(a.employer_id), a.site].filter(Boolean).join(" · ")}</small>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <p className="empty">Nothing booked.</p>
        )}
      </section>
    </>
  );
}
