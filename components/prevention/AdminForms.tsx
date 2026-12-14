import { ActionForm, SubmitButton } from "@/components/ActionForm";
import { fmtDate, todayPerth } from "@/lib/format";
import { PLANS } from "@/lib/membership";
import { ACTIVITY_TYPES, ACTIVITY_TYPE_ORDER, PLAN_DEFAULTS, RISK, RISK_ORDER } from "@/lib/prevention";
import type { Employer, PreventionAction, PreventionActivity, PreventionDocument, PreventionPlanWithItems } from "@/lib/types";
import {
  createPlan,
  deleteAction,
  deleteActivity,
  deletePlan,
  deletePreventionDocument,
  saveAction,
  saveActivity,
  savePlan,
  setPreventionDocShared,
} from "@/app/(portal)/admin/prevention-actions";
import { PreventionUpload } from "./PreventionUpload";

// ---- Plan ------------------------------------------------------------------------

export function PlanForms({ employer, plans, current }: { employer: Employer; plans: PreventionPlanWithItems[]; current: PreventionPlanWithItems | null }) {
  const defaults = PLAN_DEFAULTS[employer.membership];
  const suggestedStart = current ? nextYear(current.starts_on) : (employer.membership_since ?? todayPerth().slice(0, 8) + "01");
  return (
    <>
      {current ? (
        <details className="panel">
          <summary>Edit this plan year</summary>
          <ActionForm action={savePlan} className="stack" resetOnSuccess={false}>
            <input type="hidden" name="plan_id" value={current.id} />
            <div className="form-grid">
              <div className="field">
                <label htmlFor="ps">Plan year starts</label>
                <input id="ps" name="starts_on" type="date" defaultValue={current.starts_on} required />
              </div>
              {ACTIVITY_TYPE_ORDER.filter((t) => t !== "other").map((t) => (
                <div className="field" key={t}>
                  <label htmlFor={`pt-${t}`}>{ACTIVITY_TYPES[t].plural}</label>
                  <input
                    id={`pt-${t}`}
                    name={`target_${t}`}
                    type="number"
                    min="0"
                    max="52"
                    defaultValue={current.prevention_plan_items.find((i) => i.activity_type === t)?.target ?? 0}
                  />
                </div>
              ))}
              <div className="field wide">
                <label htmlFor="pn">Note for the employer</label>
                <input id="pn" name="notes" defaultValue={current.notes ?? ""} placeholder="e.g. Second site risk review to be done at Welshpool" />
              </div>
            </div>
            <p className="fine muted" style={{ margin: 0 }}>
              Numbers are a year's worth. {PLANS[employer.membership].label} includes{" "}
              {Object.keys(defaults).length
                ? Object.entries(defaults)
                    .map(([t, n]) => `${n} × ${ACTIVITY_TYPES[t as keyof typeof ACTIVITY_TYPES].label.toLowerCase()}`)
                    .join(", ")
                : "no set prevention work"}
              .
            </p>
            <div className="form-actions">
              <SubmitButton>Save plan</SubmitButton>
            </div>
          </ActionForm>
          <ActionForm action={deletePlan} style={{ marginTop: 12 }}>
            <input type="hidden" name="id" value={current.id} />
            <SubmitButton className="btn link">Remove this plan year</SubmitButton>
          </ActionForm>
        </details>
      ) : null}
      <details className="panel" open={!current}>
        <summary>{current ? "Start the next plan year" : "Start a plan year"}</summary>
        <ActionForm action={createPlan} className="stack">
          <input type="hidden" name="employer_id" value={employer.id} />
          <div className="form-grid">
            <div className="field">
              <label htmlFor="np">Plan year starts</label>
              <input id="np" name="starts_on" type="date" defaultValue={suggestedStart} required />
            </div>
          </div>
          <p className="fine muted" style={{ margin: 0 }}>
            Fills in from {PLANS[employer.membership].label.toLowerCase().startsWith("no") ? "nothing, because there's no membership" : `the ${PLANS[employer.membership].label} inclusions`}. You can change the numbers after.
          </p>
          <div className="form-actions">
            <SubmitButton>Start plan year</SubmitButton>
          </div>
        </ActionForm>
        {plans.length > 1 ? (
          <p className="fine muted" style={{ margin: "12px 0 0" }}>
            Earlier plan years: {plans.filter((p) => p.id !== current?.id).map((p) => `${fmtDate(p.starts_on)} to ${fmtDate(p.ends_on)}`).join("; ")}.
          </p>
        ) : null}
      </details>
    </>
  );
}

function nextYear(start: string) {
  const d = new Date(start + "T00:00:00Z");
  d.setUTCFullYear(d.getUTCFullYear() + 1);
  return d.toISOString().slice(0, 10);
}

// ---- Activities -------------------------------------------------------------------

function ActivityFields({ a, hours, idp }: { a?: PreventionActivity; hours?: number; idp: string }) {
  return (
    <div className="form-grid">
      <div className="field">
        <label htmlFor={`${idp}t`}>Type</label>
        <select id={`${idp}t`} name="activity_type" defaultValue={a?.activity_type ?? "toolbox_talk"}>
          {ACTIVITY_TYPE_ORDER.map((t) => (
            <option key={t} value={t}>
              {ACTIVITY_TYPES[t].label}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor={`${idp}d`}>Date</label>
        <input id={`${idp}d`} name="held_on" type="date" defaultValue={a?.held_on ?? todayPerth()} required />
      </div>
      <div className="field">
        <label htmlFor={`${idp}s`}>Status</label>
        <select id={`${idp}s`} name="status" defaultValue={a?.status ?? "done"}>
          <option value="planned">Booked</option>
          <option value="done">Done</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>
      <div className="field wide">
        <label htmlFor={`${idp}n`}>Title</label>
        <input id={`${idp}n`} name="title" defaultValue={a?.title ?? ""} placeholder="e.g. Toolbox talk: manual handling" />
      </div>
      <div className="field">
        <label htmlFor={`${idp}l`}>Site</label>
        <input id={`${idp}l`} name="site" defaultValue={a?.site ?? ""} />
      </div>
      <div className="field">
        <label htmlFor={`${idp}a`}>Attendees</label>
        <input id={`${idp}a`} name="attendees" type="number" min="0" max="5000" defaultValue={a?.attendees ?? ""} />
      </div>
      <div className="field">
        <label htmlFor={`${idp}h`}>Hours to log</label>
        <input id={`${idp}h`} name="hours" type="number" min="0" max="24" step="0.1" defaultValue={hours ?? ""} />
      </div>
      <div className="field full">
        <label htmlFor={`${idp}m`}>Summary for the employer</label>
        <textarea id={`${idp}m`} name="summary" defaultValue={a?.summary ?? ""} placeholder="What was covered or found, in plain English" />
      </div>
    </div>
  );
}

export function ActivityForm({ employerId }: { employerId: string }) {
  return (
    <details className="panel">
      <summary>Record or book prevention work</summary>
      <ActionForm action={saveActivity} className="stack">
        <input type="hidden" name="employer_id" value={employerId} />
        <ActivityFields idp="na" />
        <div className="form-actions">
          <SubmitButton>Save activity</SubmitButton>
        </div>
      </ActionForm>
    </details>
  );
}

export function ActivityEdit({ employerId, a, hours }: { employerId: string; a: PreventionActivity; hours?: number }) {
  return (
    <details className="mini">
      <summary>Edit</summary>
      <ActionForm action={saveActivity} className="stack" resetOnSuccess={false}>
        <input type="hidden" name="id" value={a.id} />
        <input type="hidden" name="employer_id" value={employerId} />
        <ActivityFields a={a} hours={hours} idp={`e${a.id.slice(0, 8)}`} />
        <div className="form-actions">
          <SubmitButton>Save activity</SubmitButton>
        </div>
      </ActionForm>
      <ActionForm action={deleteActivity} style={{ marginTop: 8 }}>
        <input type="hidden" name="id" value={a.id} />
        <SubmitButton className="btn link">Remove activity and its hours</SubmitButton>
      </ActionForm>
    </details>
  );
}

// ---- Hazard and action register ----------------------------------------------------

function ActionFields({ a, activities, idp }: { a?: PreventionAction; activities: PreventionActivity[]; idp: string }) {
  return (
    <div className="form-grid">
      <div className="field wide">
        <label htmlFor={`${idp}z`}>Hazard</label>
        <input id={`${idp}z`} name="hazard" defaultValue={a?.hazard ?? ""} required placeholder="e.g. Heavy cartons stored at floor level" />
      </div>
      <div className="field wide">
        <label htmlFor={`${idp}x`}>What needs to be done</label>
        <input id={`${idp}x`} name="action" defaultValue={a?.action ?? ""} required placeholder="e.g. Move heavy lines to waist-height shelving" />
      </div>
      <div className="field">
        <label htmlFor={`${idp}r`}>Risk</label>
        <select id={`${idp}r`} name="risk" defaultValue={a?.risk ?? "medium"}>
          {RISK_ORDER.map((r) => (
            <option key={r} value={r}>
              {RISK[r].label}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor={`${idp}o`}>Owner</label>
        <select id={`${idp}o`} name="owner" defaultValue={a?.owner ?? "employer"}>
          <option value="employer">Employer</option>
          <option value="thrive">Thrive</option>
        </select>
      </div>
      <div className="field">
        <label htmlFor={`${idp}d`}>Due</label>
        <input id={`${idp}d`} name="due_on" type="date" defaultValue={a?.due_on ?? ""} />
      </div>
      <div className="field">
        <label htmlFor={`${idp}s`}>Status</label>
        <select id={`${idp}s`} name="status" defaultValue={a?.status ?? "open"}>
          <option value="open">Open</option>
          <option value="in_progress">In progress</option>
          <option value="done">Done</option>
        </select>
      </div>
      <div className="field">
        <label htmlFor={`${idp}l`}>Site</label>
        <input id={`${idp}l`} name="site" defaultValue={a?.site ?? ""} />
      </div>
      <div className="field">
        <label htmlFor={`${idp}v`}>Found in</label>
        <select id={`${idp}v`} name="activity_id" defaultValue={a?.activity_id ?? ""}>
          <option value="">Not linked</option>
          {activities.map((v) => (
            <option key={v.id} value={v.id}>
              {v.title}, {fmtDate(v.held_on)}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

export function NewAction({ employerId, activities }: { employerId: string; activities: PreventionActivity[] }) {
  return (
    <details className="panel">
      <summary>Add a hazard and action</summary>
      <ActionForm action={saveAction} className="stack">
        <input type="hidden" name="employer_id" value={employerId} />
        <ActionFields activities={activities} idp="nx" />
        <p className="fine muted" style={{ margin: 0 }}>When the employer owns the action, they get an email about it.</p>
        <div className="form-actions">
          <SubmitButton>Add to register</SubmitButton>
        </div>
      </ActionForm>
    </details>
  );
}

export function ActionEdit({ employerId, a, activities }: { employerId: string; a: PreventionAction; activities: PreventionActivity[] }) {
  return (
    <details className="mini">
      <summary>Edit details</summary>
      <ActionForm action={saveAction} className="stack" resetOnSuccess={false}>
        <input type="hidden" name="id" value={a.id} />
        <input type="hidden" name="employer_id" value={employerId} />
        <ActionFields a={a} activities={activities} idp={`e${a.id.slice(0, 8)}`} />
        <div className="form-actions">
          <SubmitButton>Save action</SubmitButton>
        </div>
      </ActionForm>
      <ActionForm action={deleteAction} style={{ marginTop: 8 }}>
        <input type="hidden" name="id" value={a.id} />
        <SubmitButton className="btn link">Remove from register</SubmitButton>
      </ActionForm>
    </details>
  );
}

// ---- Documents ---------------------------------------------------------------------

export function DocumentControls({ d }: { d: PreventionDocument }) {
  return (
    <>
      <ActionForm action={setPreventionDocShared}>
        <input type="hidden" name="id" value={d.id} />
        <input type="hidden" name="shared" value={String(!d.shared_with_employer)} />
        <SubmitButton className="btn link">{d.shared_with_employer ? "Stop sharing" : "Share"}</SubmitButton>
      </ActionForm>
      <ActionForm action={deletePreventionDocument}>
        <input type="hidden" name="id" value={d.id} />
        <SubmitButton className="btn link">Delete</SubmitButton>
      </ActionForm>
    </>
  );
}

export function DocumentUpload({ employerId, activities }: { employerId: string; activities: PreventionActivity[] }) {
  return (
    <section className="panel">
      <h2>Add a document</h2>
      <PreventionUpload employerId={employerId} activities={activities.map((a) => ({ id: a.id, label: `${a.title}, ${fmtDate(a.held_on)}` }))} />
    </section>
  );
}
