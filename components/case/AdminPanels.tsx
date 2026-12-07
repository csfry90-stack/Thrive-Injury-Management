import { ActionForm, SubmitButton } from "@/components/ActionForm";
import { STAGES, fmtDate, monthStartPerth, todayPerth } from "@/lib/format";
import type { LoadedCase } from "@/lib/data";
import { CASE_TYPES, CASE_TYPE_ORDER, feeNote, fmtHours, isMember } from "@/lib/membership";
import type { MembershipPlan } from "@/lib/types";
import * as A from "@/app/(portal)/admin/actions";
import { UploadForm } from "./UploadForm";

export function DeleteButton({ table, id, label = "Remove" }: { table: string; id: string; label?: string }) {
  return (
    <ActionForm action={A.deleteRow}>
      <input type="hidden" name="table" value={table} />
      <input type="hidden" name="id" value={id} />
      <SubmitButton className="btn link">{label}</SubmitButton>
    </ActionForm>
  );
}

const CaseId = ({ id }: { id: string }) => <input type="hidden" name="case_id" value={id} />;

export function OverviewPanels({ data }: { data: LoadedCase }) {
  const { c } = data;
  return (
    <>
      <details className="panel" open>
        <summary>Update case (the employer sees these details)</summary>
        <ActionForm action={A.updateCase} className="stack" resetOnSuccess={false}>
          <CaseId id={c.id} />
          <div key={c.updated_at} className="stack">
          <div className="form-grid">
            <div className="field">
              <label htmlFor="ctype">Type of case</label>
              <select id="ctype" name="case_type" defaultValue={c.case_type}>
                {CASE_TYPE_ORDER.map((t) => (
                  <option key={t} value={t}>
                    {CASE_TYPES[t].label}
                  </option>
                ))}
              </select>
              <span className="hint">Change to a claim if one is lodged.</span>
            </div>
            <div className="field">
              <label htmlFor="stage">Stage</label>
              <select id="stage" name="stage" defaultValue={c.stage}>
                {STAGES.map((s, i) => (
                  <option key={s} value={i}>
                    {s}
                    {i === 1 || i === 2 ? " (claims only)" : ""}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="hnow">Hours a day now</label>
              <input id="hnow" name="hours_per_day_now" type="number" step="0.1" min="0" max="24" defaultValue={c.hours_per_day_now ?? ""} />
            </div>
            <div className="field">
              <label htmlFor="hfull">Full-time hours a day</label>
              <input id="hfull" name="hours_per_day_full" type="number" step="0.1" min="0.1" max="24" defaultValue={c.hours_per_day_full} />
            </div>
            <div className="field">
              <label htmlFor="dl">Days lost</label>
              <input id="dl" name="days_lost" type="number" min="0" defaultValue={c.days_lost} />
            </div>
          </div>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="inj">Injury</label>
              <input id="inj" name="injury" defaultValue={c.injury} required />
            </div>
            <div className="field">
              <label htmlFor="injd">Date of injury</label>
              <input id="injd" name="injury_date" type="date" defaultValue={c.injury_date ?? ""} />
            </div>
            <div className="field">
              <label htmlFor="claim">Claim number</label>
              <input id="claim" name="claim_number" defaultValue={c.claim_number ?? ""} />
            </div>
            <div className="field">
              <label htmlFor="ins">Insurer</label>
              <input id="ins" name="insurer" defaultValue={c.insurer ?? ""} />
            </div>
          </div>
          <label className="check">
            <input type="checkbox" name="complex" defaultChecked={c.complex} /> Complex claim (fee by agreement)
          </label>
          <p className="fine muted" style={{ margin: 0 }}>
            Claim number, insurer, claim form and incapacity dates only matter for lodged claims. Leave them blank otherwise.
          </p>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="isd">First day of incapacity</label>
              <input id="isd" name="incapacity_start_date" type="date" defaultValue={c.incapacity_start_date ?? ""} />
              <span className="hint">Starts the 12-month employment obligation period.</span>
            </div>
            <div className="field">
              <label htmlFor="crd">Claim form received</label>
              <input id="crd" name="claim_received_date" type="date" defaultValue={c.claim_received_date ?? ""} />
            </div>
            <div className="field">
              <label htmlFor="tdr">Treating doctor</label>
              <input id="tdr" name="treating_doctor" defaultValue={c.treating_doctor ?? ""} />
            </div>
            <div className="field">
              <label htmlFor="dng">Dismissal notice given</label>
              <input id="dng" name="dismissal_notice_given_on" type="date" defaultValue={c.dismissal_notice_given_on ?? ""} />
              <span className="hint">Only if the employer has given the 28-day notice.</span>
            </div>
          </div>
          <div className="field">
            <label htmlFor="next">Next step</label>
            <input id="next" name="next_step" defaultValue={c.next_step ?? ""} placeholder="e.g. Case conference 11 Dec" />
          </div>
          </div>
          <div className="form-actions">
            <SubmitButton>Save case</SubmitButton>
          </div>
        </ActionForm>
      </details>
      <details className="panel">
        <summary>Add a certificate of capacity</summary>
        <p className="fine muted" style={{ marginTop: 0 }}>
          Record work capacity and restrictions only. Diagnosis and treatment go in private notes.
        </p>
        <ActionForm action={A.addCertificate} className="stack">
          <CaseId id={c.id} />
          <div className="form-grid">
            <div className="field">
              <label htmlFor="capk">Kind of capacity</label>
              <select id="capk" name="capacity_kind" defaultValue="partial">
                <option value="unfit">No capacity (unfit for work)</option>
                <option value="partial">Partial capacity (modified duties or hours)</option>
                <option value="fit">Fit for pre-injury duties</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="cap">Capacity, as written</label>
              <input id="cap" name="capacity" list="caps" required placeholder="Modified duties" />
              <datalist id="caps">
                <option value="Unfit for work" />
                <option value="Modified duties" />
                <option value="Fit for pre-injury duties" />
              </datalist>
            </div>
            <div className="field">
              <label htmlFor="vf">Valid from</label>
              <input id="vf" name="valid_from" type="date" />
            </div>
            <div className="field">
              <label htmlFor="vt">Valid to</label>
              <input id="vt" name="valid_to" type="date" />
            </div>
          </div>
          <div className="field">
            <label htmlFor="res">Restrictions</label>
            <input id="res" name="restrictions" placeholder="e.g. No lifting over 10 kg" />
          </div>
          <div className="form-actions">
            <SubmitButton>Add certificate</SubmitButton>
          </div>
        </ActionForm>
        {data.certs.length ? (
          <div className="list" style={{ marginTop: 12 }}>
            {data.certs.map((ct) => (
              <div className="row" key={ct.id}>
                <div className="grow">
                  <b>{ct.capacity}</b>
                  <small>
                    {fmtDate(ct.valid_from)} to {ct.valid_to ? fmtDate(ct.valid_to) : "ongoing"}
                    {ct.restrictions ? ` · ${ct.restrictions}` : ""}
                  </small>
                </div>
                <DeleteButton table="capacity_certificates" id={ct.id} />
              </div>
            ))}
          </div>
        ) : null}
      </details>
    </>
  );
}

export function RtwPanels({ data }: { data: LoadedCase }) {
  const { c } = data;
  const nextWeek = (data.weeks.at(-1)?.week_no ?? 0) + 1;
  return (
    <div className="grid2">
      <section className="panel">
        <h2>Plan weeks</h2>
        <ActionForm action={A.saveWeek} className="form-grid">
          <CaseId id={c.id} />
          <div className="field">
            <label htmlFor="wk">Week</label>
            <input id="wk" name="week_no" type="number" min="1" max="104" defaultValue={nextWeek} required />
          </div>
          <div className="field">
            <label htmlFor="pl">Planned h/day</label>
            <input id="pl" name="planned" type="number" step="0.1" min="0" max="24" required />
          </div>
          <div className="field">
            <label htmlFor="ac">Worked h/day</label>
            <input id="ac" name="actual" type="number" step="0.1" min="0" max="24" placeholder="Blank if not yet" />
          </div>
          <SubmitButton>Save week</SubmitButton>
        </ActionForm>
        <p className="fine muted">Saving an existing week number updates it.</p>
        {data.weeks.length ? (
          <div className="list">
            {data.weeks.map((w) => (
              <div className="row" key={w.id}>
                <div className="grow">
                  <b>Week {w.week_no}</b>
                  <small>
                    Planned {Number(w.planned_hours_per_day)} h · {w.actual_hours_per_day == null ? "not yet worked" : `worked ${Number(w.actual_hours_per_day)} h`}
                  </small>
                </div>
                <DeleteButton table="rtw_weeks" id={w.id} />
              </div>
            ))}
          </div>
        ) : null}
      </section>
      <div className="stack">
        <section className="panel">
          <h2>Add a duty</h2>
          <ActionForm action={A.addDuty} className="stack">
            <CaseId id={c.id} />
            <div className="field">
              <label htmlFor="duty">Duty</label>
              <input id="duty" name="description" required />
            </div>
            <div className="form-actions">
              <select name="allowed" aria-label="Allowed or not" defaultValue="yes" className="sel">
                <option value="yes">Suitable</option>
                <option value="no">Not suitable</option>
              </select>
              <SubmitButton>Add duty</SubmitButton>
            </div>
          </ActionForm>
        </section>
        <section className="panel">
          <h2>Goal</h2>
          <ActionForm action={A.setGoal} className="stack" resetOnSuccess={false}>
            <CaseId id={c.id} />
            <div className="field" key={c.updated_at}>
              <label htmlFor="goal">Return to work goal</label>
              <textarea id="goal" name="rtw_goal" defaultValue={c.rtw_goal ?? ""} />
            </div>
            <div className="form-actions">
              <SubmitButton>Save goal</SubmitButton>
            </div>
          </ActionForm>
        </section>
      </div>
    </div>
  );
}

export function MeetingPanel({ caseId }: { caseId: string }) {
  return (
    <section className="panel">
      <h2>Add a meeting or key date</h2>
      <ActionForm action={A.addMeeting} className="stack">
        <CaseId id={caseId} />
        <div className="form-grid">
          <div className="field">
            <label htmlFor="md">Date</label>
            <input id="md" name="date" type="date" required />
          </div>
          <div className="field">
            <label htmlFor="mt">Time (Perth)</label>
            <input id="mt" name="time" type="time" required />
          </div>
          <div className="field">
            <label htmlFor="ml">Where</label>
            <input id="ml" name="location" placeholder="Video call, Phone, site name" />
          </div>
        </div>
        <div className="field">
          <label htmlFor="mtitle">What</label>
          <input id="mtitle" name="title" required placeholder="Case conference with the worker and Thrive" />
        </div>
        <div className="form-actions">
          <label className="check">
            <input type="checkbox" name="confirmed" /> Already confirmed (no need for the employer to confirm)
          </label>
          <SubmitButton>Add</SubmitButton>
        </div>
      </ActionForm>
    </section>
  );
}

export function DocumentControls({ id, shared }: { id: string; shared: boolean }) {
  return (
    <>
      <ActionForm action={A.setDocumentShared}>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="shared" value={String(!shared)} />
        <SubmitButton className="btn">{shared ? "Stop sharing" : "Share with employer"}</SubmitButton>
      </ActionForm>
      <ActionForm action={A.deleteDocument}>
        <input type="hidden" name="id" value={id} />
        <SubmitButton className="btn link">Delete</SubmitButton>
      </ActionForm>
    </>
  );
}

export function UploadPanel({ caseId, employerId }: { caseId: string; employerId: string }) {
  return (
    <section className="panel">
      <h2>Upload a document</h2>
      <UploadForm caseId={caseId} employerId={employerId} />
    </section>
  );
}

export function EventPanel({ caseId }: { caseId: string }) {
  return (
    <section className="panel">
      <h2>Add to the history</h2>
      <ActionForm action={A.addEvent} className="stack">
        <CaseId id={caseId} />
        <div className="form-grid">
          <div className="field">
            <label htmlFor="ed">Date</label>
            <input id="ed" name="occurred_on" type="date" defaultValue={todayPerth()} />
          </div>
        </div>
        <div className="field">
          <label htmlFor="eb">What happened</label>
          <input id="eb" name="body" required />
        </div>
        <div className="form-actions">
          <label className="check">
            <input type="checkbox" name="visible" defaultChecked /> Employer can see this
          </label>
          <label className="check">
            <input type="checkbox" name="is_key" /> Key milestone
          </label>
          <SubmitButton>Add</SubmitButton>
        </div>
      </ActionForm>
    </section>
  );
}

export function ThrivePanels({ data }: { data: LoadedCase }) {
  const { c } = data;
  const month = monthStartPerth();
  const mine = data.time.filter((t) => t.worked_on >= month);
  const thisMonth = mine.reduce((a, t) => a + Number(t.hours), 0);
  const fromMembership = mine.filter((t) => t.basis === "membership").reduce((a, t) => a + Number(t.hours), 0);
  const member = isMember((c.employers?.membership ?? "none") as MembershipPlan);
  return (
    <div className="grid2">
      <section className="panel">
        <h2>Hours this month</h2>
        <p style={{ margin: "0 0 6px" }}>
          <b style={{ fontFamily: "var(--display)", fontSize: "1.6rem" }}>{fmtHours(thisMonth)}</b>{" "}
          <span className="muted">
            {fromMembership ? `${fmtHours(fromMembership)} from membership hours` : "none from membership hours"}
          </span>
        </p>
        <p className="fine muted" style={{ margin: 0 }}>
          {feeNote(c.case_type, member, c.complex)}
        </p>
        <ActionForm action={A.logHours} className="form-grid" style={{ marginTop: 16 }}>
          <CaseId id={c.id} />
          <div className="field">
            <label htmlFor="tb">Counts against</label>
            <select id="tb" name="basis" defaultValue={c.case_type === "claim" ? "claim" : "membership"}>
              <option value="membership">Membership hours</option>
              <option value="claim">Claim fee</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="th">Hours</label>
            <input id="th" name="hours" type="number" step="0.25" min="0.25" max="24" required />
          </div>
          <div className="field">
            <label htmlFor="td">Date</label>
            <input id="td" name="worked_on" type="date" defaultValue={todayPerth()} />
          </div>
          <div className="field" style={{ gridColumn: "1 / -1" }}>
            <label htmlFor="ta">What you did</label>
            <input id="ta" name="activity" required />
          </div>
          <SubmitButton>Log hours</SubmitButton>
        </ActionForm>
        <div className="list" style={{ marginTop: 8 }}>
          {data.time.length ? (
            data.time.map((t) => (
              <div className="row" key={t.id}>
                <span className="mono" style={{ minWidth: 52 }}>
                  {fmtHours(Number(t.hours))}
                </span>
                <div className="grow">
                  <b style={{ fontWeight: 500 }}>{t.activity}</b>
                  <small>{fmtDate(t.worked_on)} · {t.basis === "claim" ? "Claim fee" : "Membership hours"}</small>
                </div>
                <DeleteButton table="time_entries" id={t.id} />
              </div>
            ))
          ) : (
            <p className="empty">No hours logged yet.</p>
          )}
        </div>
      </section>
      <section className="panel">
        <h2>Private notes</h2>
        <ActionForm action={A.addNote} className="compose" style={{ margin: "0 0 8px", flexDirection: "column" }}>
          <CaseId id={c.id} />
          <textarea name="body" aria-label="Note" placeholder="Only Thrive can see notes. Medical details go here." required />
          <SubmitButton>Save note</SubmitButton>
        </ActionForm>
        <div className="list">
          {data.notes.length ? (
            data.notes.map((n) => (
              <div className="row" key={n.id}>
                <div className="grow">
                  <div style={{ whiteSpace: "pre-wrap" }}>{n.body}</div>
                  <small>
                    {n.profiles?.full_name ?? "Thrive"} · {fmtDate(n.created_at)}
                  </small>
                </div>
              </div>
            ))
          ) : (
            <p className="empty">No notes yet.</p>
          )}
        </div>
      </section>
    </div>
  );
}

export function LettersPanel({ data, isAdmin, templates }: { data: LoadedCase; isAdmin: boolean; templates: { id: string; name: string }[] }) {
  return (
    <section className="panel">
      <h2>Letters</h2>
      {data.letters.length ? (
        <div className="list">
          {data.letters.map((l) => (
            <div className="row" key={l.id}>
              <div className="ficon">LTR</div>
              <div className="grow">
                <b>{l.title}</b>
                <small>{fmtDate(l.created_at)}</small>
              </div>
              {isAdmin ? <span className="badge-mini">{l.shared_with_employer ? "Shared" : "Thrive only"}</span> : null}
              <a className="btn" href={`/letters/${l.id}`}>Open</a>
            </div>
          ))}
        </div>
      ) : (
        <p className="empty">No letters yet.</p>
      )}
      {isAdmin ? (
        <ActionForm action={A.createLetter} className="form-actions" style={{ marginTop: 12 }}>
          <input type="hidden" name="ref" value={data.c.ref} />
          <select name="template_id" className="sel" aria-label="Letter template" required defaultValue="">
            <option value="" disabled>Choose a template</option>
            {templates.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
          <SubmitButton>Write letter</SubmitButton>
          <a className="btn link" href="/admin/templates">Edit templates</a>
        </ActionForm>
      ) : null}
    </section>
  );
}
