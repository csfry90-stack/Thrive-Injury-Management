import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/ActionForm";
import { requireEmployer } from "@/lib/auth";
import { listCases, pendingActions } from "@/lib/data";
import { fmtDate, fmtTime, todayPerth } from "@/lib/format";
import { respondToMeeting } from "../employer-actions";

export const metadata = { title: "Actions" };

export default async function ActionsPage() {
  const { employer } = await requireEmployer();
  const [pending, cases] = await Promise.all([pendingActions(), listCases()]);
  const byId = new Map(cases.map((k) => [k.id, k]));
  const today = todayPerth();
  return (
    <>
      <div className="head">
        <div>
          <div className="label">{employer.name}</div>
          <h1>Things Thrive needs from you</h1>
        </div>
      </div>
      <section className="panel">
        {pending.length ? (
          <div className="list">
            {pending.map((x) => {
              if (x.kind === "prevention") {
                const late = !!x.due && x.due < today;
                return (
                  <div className="row" key={x.id}>
                    <span className={`pill ${late ? "p-warn" : "p-info"}`}>{late ? "Overdue" : "Prevention"}</span>
                    <div className="grow">
                      <b>{x.label}</b>
                      <small>
                        {[x.site, x.due ? `Due ${fmtDate(x.due)}` : "No due date", x.risk === "high" ? "High risk" : null].filter(Boolean).join(" · ")}
                      </small>
                    </div>
                    <Link className="btn" href={`/prevention?tab=actions#a-${x.id}`}>
                      Open
                    </Link>
                  </div>
                );
              }
              const k = byId.get(x.case_id);
              if (!k) return null;
              return (
                <div className="row" key={x.id}>
                  <span className="pill p-warn">To do</span>
                  <div className="grow">
                    <b>{x.kind === "meeting" ? `${x.label}, ${fmtDate(x.when)} at ${fmtTime(x.when)}` : x.label}</b>
                    <small>
                      {k.workers.full_name} · {k.ref}
                    </small>
                  </div>
                  {x.kind === "meeting" ? (
                    <ActionForm action={respondToMeeting}>
                      <input type="hidden" name="id" value={x.id} />
                      <input type="hidden" name="state" value="confirmed" />
                      <SubmitButton>Confirm</SubmitButton>
                    </ActionForm>
                  ) : null}
                  <Link className="btn" href={`/cases/${k.ref}?tab=${x.kind === "meeting" ? "meetings" : x.kind === "program" ? "program" : "documents"}`}>
                    Open
                  </Link>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="empty">You are all caught up.</p>
        )}
      </section>
    </>
  );
}
