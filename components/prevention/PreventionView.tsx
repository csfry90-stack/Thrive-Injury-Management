import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/ActionForm";
import { dayParts, fmtDate, todayPerth } from "@/lib/format";
import { fmtHours } from "@/lib/membership";
import {
  ACTION_STATUS,
  ACTIVITY_TYPES,
  DOC_CATEGORIES,
  DOC_CATEGORY_ORDER,
  RISK,
  currentPlan,
  isOverdue,
  planProgress,
} from "@/lib/prevention";
import type { LoadedPrevention } from "@/lib/data";
import type { Employer, PreventionAction, PreventionActivity, PreventionActionUpdate } from "@/lib/types";
import { updatePreventionAction } from "@/app/(portal)/employer-actions";
import * as Admin from "./AdminForms";

export const PREVENTION_TABS = [
  ["overview", "Overview"],
  ["activities", "Activities"],
  ["actions", "Hazards and actions"],
  ["documents", "Documents"],
] as const;
export type PreventionTab = (typeof PREVENTION_TABS)[number][0];

const statusPill = { planned: "p-info", done: "p-good", cancelled: "p-mute" } as const;
const statusLabel = { planned: "Booked", done: "Done", cancelled: "Cancelled" } as const;

function DateBlock({ date }: { date: string }) {
  const p = dayParts(date + "T12:00:00+08:00");
  return (
    <div className="next">
      <div className="when">
        <small>{p.day}</small>
        <b>{p.date}</b>
        <small>{p.month}</small>
      </div>
    </div>
  );
}

function sortActions(list: PreventionAction[], today: string) {
  const risk = { high: 0, medium: 1, low: 2 };
  return [...list].sort(
    (a, b) =>
      Number(isOverdue(b, today)) - Number(isOverdue(a, today)) ||
      risk[a.risk] - risk[b.risk] ||
      (a.due_on ?? "9999").localeCompare(b.due_on ?? "9999"),
  );
}

export function PreventionView({
  employer,
  data,
  tab,
  isAdmin,
}: {
  employer: Employer;
  data: LoadedPrevention;
  tab: PreventionTab;
  isAdmin: boolean;
}) {
  const today = todayPerth();
  const base = isAdmin ? `/admin/prevention/${employer.id}` : "/prevention";
  const plan = currentPlan(data.plans, today);
  const progress = planProgress(plan, data.activities);
  const open = data.actions.filter((a) => a.status !== "done");
  const overdue = open.filter((a) => isOverdue(a, today));
  const upcoming = data.activities.filter((a) => a.status === "planned" && a.held_on >= today).sort((a, b) => a.held_on.localeCompare(b.held_on));
  const recent = data.activities.filter((a) => a.status === "done").slice(0, 3);
  const docsFor = (activityId: string) => data.docs.filter((d) => d.activity_id === activityId);
  const ownerLabel = (o: PreventionAction["owner"]) => (o === "thrive" ? "Thrive" : isAdmin ? "Employer" : "You");

  return (
    <>
      <div className="head">
        <div>
          {isAdmin ? (
            <Link className="back" href="/admin/prevention">
              ← Prevention
            </Link>
          ) : null}
          <div className="label">{employer.name}</div>
          <h1>Prevention</h1>
        </div>
        {isAdmin ? (
          <div className="form-actions">
            <Link className="btn" href={`/admin/employers/${employer.id}`}>
              Employer and hours
            </Link>
          </div>
        ) : null}
      </div>

      <div className="subtabs" role="tablist">
        {PREVENTION_TABS.map(([k, l]) => (
          <Link key={k} role="tab" aria-selected={tab === k} href={k === "overview" ? base : `${base}?tab=${k}`} scroll={false}>
            {l}
            {k === "actions" && open.length ? <span className="count">{open.length}</span> : null}
          </Link>
        ))}
      </div>

      {tab === "overview" ? (
        <>
          <div className="stats">
            <div className="stat"><span className="label">Done this plan year</span><b>{progress.reduce((n, p) => n + p.done, 0)}</b></div>
            <div className="stat"><span className="label">Booked</span><b>{upcoming.length}</b></div>
            <div className="stat"><span className="label">Open actions</span><b>{open.length}</b></div>
            <div className="stat"><span className="label">Overdue actions</span><b className={overdue.length ? "warn-ink" : undefined}>{overdue.length}</b></div>
          </div>
          <section className="panel">
            <div className="head" style={{ marginBottom: 6 }}>
              <h2>{isAdmin ? "Prevention plan" : "Your prevention plan"}</h2>
              {plan ? <span className="pill p-mute">{fmtDate(plan.starts_on)} to {fmtDate(plan.ends_on)}</span> : null}
            </div>
            {plan ? (
              <>
                {progress.length ? (
                  <div className="progress-list">
                    {progress.map((p) => {
                      const pct = p.target ? Math.min(100, Math.round((p.done / p.target) * 100)) : 100;
                      const bookedPct = p.target ? Math.min(100 - pct, Math.round((p.planned / p.target) * 100)) : 0;
                      return (
                        <div className="progress" key={p.type}>
                          <div className="progress-label">
                            <b>{ACTIVITY_TYPES[p.type].plural}</b>
                            <span>
                              {p.target ? `${p.done} of ${p.target} done` : `${p.done} done`}
                              {p.planned ? ` · ${p.planned} booked` : ""}
                              {p.target && p.done > p.target ? " · more than included" : ""}
                            </span>
                          </div>
                          <div
                            className="track"
                            role="progressbar"
                            aria-label={ACTIVITY_TYPES[p.type].plural}
                            aria-valuemin={0}
                            aria-valuemax={p.target || p.done}
                            aria-valuenow={p.done}
                          >
                            <i className="fill" style={{ width: `${pct}%` }} />
                            <i className="booked" style={{ width: `${bookedPct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="empty">Nothing is set for this plan year yet.</p>
                )}
                {plan.notes ? <p className="fine muted" style={{ margin: "12px 0 0" }}>{plan.notes}</p> : null}
                {!isAdmin ? (
                  <p className="fine muted" style={{ margin: "12px 0 0" }}>
                    Your prevention plan is booked from your membership hours. See your hours on <Link href="/account">Your account</Link>.
                  </p>
                ) : null}
              </>
            ) : (
              <p className="empty">
                {isAdmin
                  ? "No plan year yet. Start one below and it fills in from the membership inclusions."
                  : "Thrive hasn't set up a prevention plan for you yet. Members get site risk reviews, training, toolbox talks and check-ins each year. Ask Thrive about a membership or a one-off review."}
              </p>
            )}
          </section>
          {isAdmin ? <Admin.PlanForms employer={employer} plans={data.plans} current={plan} /> : null}
          <div className="grid2">
            <section className="panel">
              <h2>Coming up</h2>
              {upcoming.length ? (
                <div className="list">
                  {upcoming.slice(0, 4).map((a) => (
                    <div className="row" key={a.id}>
                      <DateBlock date={a.held_on} />
                      <div className="grow">
                        <b>{a.title}</b>
                        <small>
                          {[a.title.toLowerCase().startsWith(ACTIVITY_TYPES[a.activity_type].label.toLowerCase()) ? null : ACTIVITY_TYPES[a.activity_type].label, a.site]
                            .filter(Boolean)
                            .join(" · ") || "Booked"}
                        </small>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="empty">Nothing booked.</p>
              )}
            </section>
            <section className="panel">
              <h2>Actions to watch</h2>
              {open.length ? (
                <div className="list">
                  {sortActions(open, today).slice(0, 4).map((a) => (
                    <Link className="row" key={a.id} href={`${base}?tab=actions#a-${a.id}`} style={{ textDecoration: "none" }}>
                      <span className={`pill ${RISK[a.risk].pill}`}>{RISK[a.risk].label}</span>
                      <div className="grow">
                        <b>{a.action}</b>
                        <small>
                          {ownerLabel(a.owner)} · {a.due_on ? (isOverdue(a, today) ? `Overdue, was due ${fmtDate(a.due_on)}` : `Due ${fmtDate(a.due_on)}`) : "No due date"}
                        </small>
                      </div>
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="empty">No open actions.</p>
              )}
            </section>
          </div>
          <section className="panel">
            <h2>Recent work</h2>
            {recent.length ? (
              <div className="list">
                {recent.map((a) => (
                  <ActivityRow key={a.id} a={a} docs={docsFor(a.id)} />
                ))}
              </div>
            ) : (
              <p className="empty">No prevention work recorded yet.</p>
            )}
          </section>
        </>
      ) : null}

      {tab === "activities" ? (
        <>
          {isAdmin ? <Admin.ActivityForm employerId={employer.id} /> : null}
          <section className="panel">
            <h2>Prevention work</h2>
            {data.activities.length ? (
              <div className="list">
                {data.activities.map((a) => (
                  <ActivityRow
                    key={a.id}
                    a={a}
                    docs={docsFor(a.id)}
                    actionsRaised={data.actions.filter((x) => x.activity_id === a.id).length}
                    hours={isAdmin ? data.hoursBy.get(a.id)?.hours : undefined}
                    admin={isAdmin ? <Admin.ActivityEdit employerId={employer.id} a={a} hours={data.hoursBy.get(a.id)?.hours} /> : null}
                  />
                ))}
              </div>
            ) : (
              <p className="empty">No prevention work recorded yet.</p>
            )}
            {isAdmin ? (
              <p className="fine muted" style={{ margin: "12px 0 0" }}>
                Hours you log here go into the employer's membership time. The employer sees monthly totals, not the hours for each activity.
              </p>
            ) : null}
          </section>
        </>
      ) : null}

      {tab === "actions" ? (
        <>
          {isAdmin ? <Admin.NewAction employerId={employer.id} activities={data.activities} /> : null}
          <section className="panel">
            <h2>Hazard and action register</h2>
            <p className="fine muted" style={{ marginTop: 0 }}>
              {isAdmin
                ? "Hazards found during prevention work, what needs to be done and who owns it. The employer can update the status of their own actions and comment on any action."
                : "Hazards Thrive has found, what needs to be done and who owns it. Update your actions as you go and Thrive will be told."}
            </p>
            {open.length ? (
              <div className="list">
                {sortActions(open, today).map((a) => (
                  <ActionRow
                    key={a.id}
                    a={a}
                    today={today}
                    owner={ownerLabel(a.owner)}
                    updates={data.updates.filter((u) => u.action_id === a.id)}
                    from={data.activities.find((x) => x.id === a.activity_id)}
                    canSetStatus={isAdmin || a.owner === "employer"}
                    admin={isAdmin ? <Admin.ActionEdit employerId={employer.id} a={a} activities={data.activities} /> : null}
                  />
                ))}
              </div>
            ) : (
              <p className="empty">No open actions.</p>
            )}
          </section>
          {data.actions.some((a) => a.status === "done") ? (
            <details className="panel">
              <summary>Done ({data.actions.filter((a) => a.status === "done").length})</summary>
              <div className="list">
                {data.actions
                  .filter((a) => a.status === "done")
                  .sort((a, b) => (b.completed_on ?? "").localeCompare(a.completed_on ?? ""))
                  .map((a) => (
                    <ActionRow
                      key={a.id}
                      a={a}
                      today={today}
                      owner={ownerLabel(a.owner)}
                      updates={data.updates.filter((u) => u.action_id === a.id)}
                      from={data.activities.find((x) => x.id === a.activity_id)}
                      canSetStatus={isAdmin || a.owner === "employer"}
                      admin={isAdmin ? <Admin.ActionEdit employerId={employer.id} a={a} activities={data.activities} /> : null}
                    />
                  ))}
              </div>
            </details>
          ) : null}
        </>
      ) : null}

      {tab === "documents" ? (
        <>
          <section className="panel">
            <h2>Prevention documents</h2>
            {data.docs.length ? (
              DOC_CATEGORY_ORDER.filter((c) => data.docs.some((d) => d.category === c)).map((c) => (
                <div key={c} className="doc-group">
                  <h3>{DOC_CATEGORIES[c]}</h3>
                  <div className="list">
                    {data.docs
                      .filter((d) => d.category === c)
                      .map((d) => (
                        <div className="row" key={d.id}>
                          <div className="ficon">{fileTag(d.mime_type)}</div>
                          <div className="grow">
                            <b>{d.name}</b>
                            <small>
                              {[d.description, `Added ${fmtDate(d.uploaded_at)}`, d.activity_id ? data.activities.find((x) => x.id === d.activity_id)?.title : null]
                                .filter(Boolean)
                                .join(" · ")}
                            </small>
                          </div>
                          {isAdmin ? (
                            <span className={`pill ${d.shared_with_employer ? "p-good" : "p-mute"}`}>{d.shared_with_employer ? "Shared" : "Thrive only"}</span>
                          ) : null}
                          <a className="btn" href={`/prevention-documents/${d.id}`} target="_blank" rel="noopener">
                            View
                          </a>
                          {isAdmin ? <Admin.DocumentControls d={d} /> : null}
                        </div>
                      ))}
                  </div>
                </div>
              ))
            ) : (
              <p className="empty">{isAdmin ? "No prevention documents yet." : "Thrive hasn't shared any prevention documents yet."}</p>
            )}
          </section>
          {isAdmin ? <Admin.DocumentUpload employerId={employer.id} activities={data.activities} /> : null}
        </>
      ) : null}
    </>
  );
}

function ActivityRow({
  a,
  docs,
  actionsRaised,
  hours,
  admin,
}: {
  a: PreventionActivity;
  docs: LoadedPrevention["docs"];
  actionsRaised?: number;
  hours?: number;
  admin?: React.ReactNode;
}) {
  return (
    <div className="row activity" id={`v-${a.id}`}>
      <DateBlock date={a.held_on} />
      <div className="grow">
        <b>{a.title}</b>
        <small>
          {[
            a.title.toLowerCase().startsWith(ACTIVITY_TYPES[a.activity_type].label.toLowerCase()) ? null : ACTIVITY_TYPES[a.activity_type].label,
            a.site,
            a.attendees != null ? `${a.attendees} attended` : null,
            actionsRaised ? `${actionsRaised} action${actionsRaised === 1 ? "" : "s"} raised` : null,
            hours != null ? `${fmtHours(hours)} logged` : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </small>
        {a.summary ? <p className="summary">{a.summary}</p> : null}
        {docs.length ? (
          <div className="form-actions" style={{ marginTop: 6 }}>
            {docs.map((d) => (
              <a key={d.id} className="badge-mini" href={`/prevention-documents/${d.id}`} target="_blank" rel="noopener">
                {d.name}
              </a>
            ))}
          </div>
        ) : null}
        {admin}
      </div>
      <span className={`pill ${statusPill[a.status]}`}>{statusLabel[a.status]}</span>
    </div>
  );
}

function ActionRow({
  a,
  today,
  owner,
  updates,
  from,
  canSetStatus,
  admin,
}: {
  a: PreventionAction;
  today: string;
  owner: string;
  updates: PreventionActionUpdate[];
  from?: PreventionActivity;
  canSetStatus: boolean;
  admin?: React.ReactNode;
}) {
  const late = isOverdue(a, today);
  return (
    <div className="row action-row" id={`a-${a.id}`}>
      <div className="grow">
        <div className="form-actions" style={{ marginBottom: 4 }}>
          <span className={`pill ${RISK[a.risk].pill}`}>{RISK[a.risk].label} risk</span>
          <span className={`pill ${late ? "p-warn" : ACTION_STATUS[a.status].pill}`}>{late ? "Overdue" : ACTION_STATUS[a.status].label}</span>
        </div>
        <b>{a.action}</b>
        <small>
          Hazard: {a.hazard}
          {a.site ? ` · ${a.site}` : ""}
        </small>
        <dl className="kv action-kv">
          <dt>Owner</dt>
          <dd>{owner}</dd>
          <dt>{a.status === "done" ? "Done" : "Due"}</dt>
          <dd>{a.status === "done" ? fmtDate(a.completed_on) : a.due_on ? fmtDate(a.due_on) : "No due date"}</dd>
          {from ? (
            <>
              <dt>Found in</dt>
              <dd>
                {from.title}, {fmtDate(from.held_on)}
              </dd>
            </>
          ) : null}
        </dl>
        {updates.length ? (
          <ul className="updates">
            {updates.map((u) => (
              <li key={u.id}>
                <small>
                  {u.author_name}
                  {u.from_thrive ? " (Thrive)" : ""} · {fmtDate(u.created_at)}
                  {u.new_status ? ` · set to ${ACTION_STATUS[u.new_status].label.toLowerCase()}` : ""}
                </small>
                {u.body ? <p>{u.body}</p> : null}
              </li>
            ))}
          </ul>
        ) : null}
        <details className="mini">
          <summary>{canSetStatus ? "Update or comment" : "Comment"}</summary>
          <ActionForm action={updatePreventionAction} className="stack">
            <input type="hidden" name="id" value={a.id} />
            <div className="form-grid">
              {canSetStatus ? (
                <div className="field">
                  <label htmlFor={`s-${a.id}`}>Status</label>
                  <select id={`s-${a.id}`} name="status" defaultValue={a.status}>
                    <option value="open">Open</option>
                    <option value="in_progress">In progress</option>
                    <option value="done">Done</option>
                  </select>
                </div>
              ) : null}
              <div className="field wide">
                <label htmlFor={`c-${a.id}`}>Comment</label>
                <input id={`c-${a.id}`} name="comment" maxLength={5000} placeholder={canSetStatus ? "What's been done, or what's in the way" : "Add a note for Thrive"} />
              </div>
            </div>
            <div className="form-actions">
              <SubmitButton>Save</SubmitButton>
            </div>
          </ActionForm>
        </details>
        {admin}
      </div>
    </div>
  );
}

function fileTag(mime: string | null) {
  if (!mime) return "FILE";
  if (mime.includes("pdf")) return "PDF";
  if (mime.includes("sheet") || mime.includes("excel") || mime.includes("csv")) return "XLS";
  if (mime.includes("word")) return "DOC";
  if (mime.startsWith("image/")) return "IMG";
  return "FILE";
}
