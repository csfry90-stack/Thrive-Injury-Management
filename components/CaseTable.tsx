import Link from "next/link";
import { STAGES, hoursADay, stagePill } from "@/lib/format";
import { CASE_TYPES } from "@/lib/membership";
import type { CaseWithWorker } from "@/lib/types";

export function CaseTable({
  cases,
  hrefBase,
  next,
  showEmployer = false,
  hoursThisMonth,
}: {
  cases: CaseWithWorker[];
  hrefBase: string;
  next: Map<string, { title: string }>;
  showEmployer?: boolean;
  hoursThisMonth?: Map<string, number>;
}) {
  if (!cases.length) return <p className="empty">No cases yet.</p>;
  return (
    <div className="tablewrap">
      <table>
        <thead>
          <tr>
            <th>Worker</th>
            <th>{showEmployer ? "Employer" : "Injury"}</th>
            <th>Status</th>
            <th>Hours a day</th>
            <th>Days lost</th>
            {hoursThisMonth ? <th>Thrive hours this month</th> : null}
            <th>Next</th>
          </tr>
        </thead>
        <tbody>
          {cases.map((k) => (
            <tr key={k.id}>
              <td>
                <Link className="rowlink" href={`${hrefBase}/${k.ref}`}>
                  <b>{k.workers.full_name}</b>
                  <div className="muted" style={{ fontSize: ".8rem" }}>
                    {showEmployer ? k.injury : k.workers.job_title} · {k.ref}
                  </div>
                </Link>
              </td>
              <td>{showEmployer ? k.employers?.name : k.injury}</td>
              <td>
                <span className={`pill ${stagePill(k.stage)}`}>{STAGES[k.stage]}</span>
                {k.case_type !== "claim" ? <div className="muted" style={{ fontSize: ".75rem", marginTop: 2 }}>{CASE_TYPES[k.case_type].short}</div> : null}
              </td>
              <td className="num">{hoursADay(k)}</td>
              <td className="num">{k.days_lost}</td>
              {hoursThisMonth ? <td className="num">{hoursThisMonth.get(k.id) ?? 0} h</td> : null}
              <td>{k.next_step || next.get(k.id)?.title || "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
