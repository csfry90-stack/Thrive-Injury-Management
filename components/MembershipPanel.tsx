import { createClient } from "@/lib/supabase/server";
import { todayPerth } from "@/lib/format";
import { PLANS, fmtHours, hoursByMonth, isMember, lastMonths, money, type MonthHours } from "@/lib/membership";
import type { Employer } from "@/lib/types";

const monthName = (m: string) => new Date(m + "T00:00:00Z").toLocaleDateString("en-AU", { month: "long", year: "numeric", timeZone: "UTC" });

// Membership hours for the last few months, worked out from the monthly totals.
export async function loadMembershipHours(employer: Employer, show = 3): Promise<MonthHours[]> {
  const months = lastMonths(todayPerth(), show + 1); // one extra month so carry-over is right
  const supabase = await createClient();
  const { data } = await supabase.rpc("membership_hours", { p_employer: employer.id, p_from: months[0] });
  const used = new Map<string, number>(((data ?? []) as { month: string; hours: number }[]).map((r) => [r.month, Number(r.hours)]));
  return hoursByMonth(Number(employer.included_hours), used, months, employer.membership_since).slice(1);
}

export function MembershipPanel({ employer, months, audience }: { employer: Employer; months: MonthHours[]; audience: "employer" | "thrive" }) {
  const plan = PLANS[employer.membership];
  const member = isMember(employer.membership);
  const now = months[months.length - 1];
  const rate = member ? 195 : 210;
  return (
    <section className="panel">
      <div className="head" style={{ marginBottom: 6 }}>
        <h2>{audience === "employer" ? "Your membership" : "Membership"}</h2>
        <span className={`pill ${member ? "p-good" : "p-mute"}`}>{plan.label}</span>
      </div>
      {member ? (
        <>
          <p style={{ marginTop: 0 }}>
            {employer.included_hours > 0 ? `${fmtHours(Number(employer.included_hours))} of flexible time a month` : "Hours as agreed"}
            {plan.monthly ? `, ${money(plan.monthly)} a month` : ""}. Hours cover prevention work, advice and early intervention on injuries that aren't a
            claim. Unused hours carry over for one month. Beyond that, work is agreed with you first and charged at {money(rate)}/hr. Lodged workers
            compensation claims are charged separately at the member rate.
          </p>
          {now ? (
            <div className="tiles" style={{ marginBottom: 12 }}>
              <div className="tile"><span>Available this month</span><b>{fmtHours(now.included + now.carriedIn)}</b></div>
              <div className="tile"><span>Used so far</span><b>{fmtHours(now.used)}</b></div>
              <div className="tile"><span>{now.extra > 0 ? "Extra hours" : "Remaining"}</span><b>{fmtHours(now.extra > 0 ? now.extra : now.remaining)}</b></div>
            </div>
          ) : null}
          <table className="tbl compact">
            <thead>
              <tr><th>Month</th><th>Included</th><th>Carried over</th><th>Used</th><th>Extra</th></tr>
            </thead>
            <tbody>
              {[...months].reverse().map((m) => (
                <tr key={m.month}>
                  <td>{monthName(m.month)}</td>
                  <td>{fmtHours(m.included)}</td>
                  <td>{fmtHours(m.carriedIn)}</td>
                  <td>{fmtHours(m.used)}</td>
                  <td>{m.extra ? fmtHours(m.extra) : "None"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="fine muted" style={{ margin: "10px 0 0" }}>
            Time on lodged claims is covered by the claim fee and isn't counted here.
            {employer.membership_since ? ` Member since ${new Date(employer.membership_since + "T00:00:00Z").toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}.` : ""}
          </p>
        </>
      ) : (
        <p style={{ margin: 0 }}>
          {audience === "employer"
            ? "You're not on a Thrive Membership. Each injury is charged per case: early intervention $395, an injury from outside work $795, and lodged claims from $1,950 to set up. Ask Thrive about a membership for monthly prevention hours and lower claim rates."
            : "Charged per case: early intervention $395, non-work injury $795, claim set-up $1,950 then $950 a month, extra hours $210/hr."}
        </p>
      )}
    </section>
  );
}
