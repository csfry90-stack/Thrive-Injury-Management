import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/ActionForm";
import { latestCert } from "@/lib/compliance";
import { fmtDate } from "@/lib/format";
import type { LoadedCase } from "@/lib/data";
import type { Program } from "@/lib/types";
import * as A from "@/app/(portal)/admin/actions";
import { signProgram } from "@/app/(portal)/employer-actions";

const STATUS: Record<Program["status"], [string, string]> = {
  draft: ["p-mute", "Draft"],
  issued: ["p-warn", "Issued, awaiting agreement"],
  agreed: ["p-good", "Agreed with the worker"],
  superseded: ["p-mute", "Replaced by a newer version"],
};

function Summary({ p }: { p: Program }) {
  return (
    <dl className="kv">
      <dt>Based on</dt>
      <dd>
        Certificate of capacity dated {fmtDate(p.cert_valid_from)}
        {p.cert_valid_to ? ` to ${fmtDate(p.cert_valid_to)}` : ""}: {p.cert_capacity}
        {p.cert_restrictions ? <div className="muted">Restrictions: {p.cert_restrictions}</div> : null}
      </dd>
      <dt>Goal</dt>
      <dd>{p.goal || "Not set"}</dd>
      <dt>Runs</dt>
      <dd>
        {fmtDate(p.start_date)}, review by {fmtDate(p.review_date)}
      </dd>
      <dt>Hours</dt>
      <dd>
        {p.schedule.length
          ? p.schedule.map((w) => `Week ${w.week_no}: ${w.hours_per_day} h a day, ${w.days_per_week} days`).join("; ")
          : "Not set"}
      </dd>
      <dt>Duties</dt>
      <dd>
        {p.duties.filter((d) => d.allowed).map((d) => d.description).join("; ") || "Not set"}
        {p.duties.some((d) => !d.allowed) ? <div className="muted">Avoid: {p.duties.filter((d) => !d.allowed).map((d) => d.description).join("; ")}</div> : null}
      </dd>
      <dt>Supervisor</dt>
      <dd>{[p.supervisor_name, p.supervisor_contact].filter(Boolean).join(", ") || "Not set"}</dd>
      <dt>Worker agreed</dt>
      <dd>{p.worker_agreed_on ? fmtDate(p.worker_agreed_on) : "Not yet"}</dd>
      <dt>Employer signed</dt>
      <dd>{p.employer_signed_on ? `${p.employer_signed_by}, ${fmtDate(p.employer_signed_on)}` : "Not yet"}</dd>
      <dt>Copies given</dt>
      <dd>
        Worker {p.copy_to_worker_on ? fmtDate(p.copy_to_worker_on) : "not yet"} · Treating doctor {p.copy_to_doctor_on ? fmtDate(p.copy_to_doctor_on) : "not yet"}
      </dd>
    </dl>
  );
}

function DraftEditor({ p }: { p: Program }) {
  const rows = Array.from({ length: 8 }, (_, i) => p.schedule[i]);
  return (
    <ActionForm action={A.saveProgram} className="stack" resetOnSuccess={false}>
<div key={p.updated_at} className="stack">
      <input type="hidden" name="id" value={p.id} />
      <p className="fine muted" style={{ margin: 0 }}>
        Based on the certificate dated {fmtDate(p.cert_valid_from)}: {p.cert_capacity}
        {p.cert_restrictions ? `. Restrictions: ${p.cert_restrictions}` : ""}. Keep duties and hours inside these restrictions.
      </p>
      <div className="field">
        <label htmlFor="pg">Return to work goal</label>
        <textarea id="pg" name="goal" defaultValue={p.goal ?? ""} />
      </div>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="ps">Start date</label>
          <input id="ps" name="start_date" type="date" defaultValue={p.start_date ?? ""} />
        </div>
        <div className="field">
          <label htmlFor="pr">Review by</label>
          <input id="pr" name="review_date" type="date" defaultValue={p.review_date ?? ""} />
        </div>
        <div className="field">
          <label htmlFor="pd">Treating doctor</label>
          <input id="pd" name="treating_doctor" defaultValue={p.treating_doctor ?? ""} />
        </div>
        <div className="field">
          <label htmlFor="psn">Supervisor</label>
          <input id="psn" name="supervisor_name" defaultValue={p.supervisor_name ?? ""} />
        </div>
        <div className="field">
          <label htmlFor="psc">Supervisor phone or email</label>
          <input id="psc" name="supervisor_contact" defaultValue={p.supervisor_contact ?? ""} />
        </div>
      </div>
      <div>
        <div className="label" style={{ marginBottom: 4 }}>Hours, week by week</div>
        <table className="sched">
          <thead>
            <tr>
              <th>Week</th>
              <th>Hours a day</th>
              <th>Days a week</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((w, i) => (
              <tr key={i}>
                <td><input name={`wk_${i}`} type="number" min="1" max="104" defaultValue={w?.week_no ?? ""} aria-label={`Row ${i + 1} week`} /></td>
                <td><input name={`h_${i}`} type="number" step="0.1" min="0" max="24" defaultValue={w?.hours_per_day ?? ""} aria-label={`Row ${i + 1} hours a day`} /></td>
                <td><input name={`d_${i}`} type="number" min="1" max="7" defaultValue={w?.days_per_week ?? ""} aria-label={`Row ${i + 1} days a week`} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="dok">Suitable duties, one per line</label>
          <textarea id="dok" name="duties_ok" style={{ minHeight: 110 }} defaultValue={p.duties.filter((d) => d.allowed).map((d) => d.description).join("\n")} />
        </div>
        <div className="field">
          <label htmlFor="dno">Duties to avoid, one per line</label>
          <textarea id="dno" name="duties_no" style={{ minHeight: 110 }} defaultValue={p.duties.filter((d) => !d.allowed).map((d) => d.description).join("\n")} />
        </div>
      </div>
      <div className="form-actions">
        <SubmitButton className="btn">Save draft</SubmitButton>
      </div>
    </div>
</ActionForm>
  );
}

export function ProgramTab({ data, isAdmin }: { data: LoadedCase; isAdmin: boolean }) {
  const { c, programs } = data;
  const draft = programs.find((p) => p.status === "draft");
  const live = programs.find((p) => p.status === "issued" || p.status === "agreed");
  const older = programs.filter((p) => p.status === "superseded");
  const cert = latestCert(data.certs);

  return (
    <>
      {live ? (
        <section className="panel">
          <div className="head" style={{ marginBottom: 8 }}>
            <h2>Return to work program, version {live.version}</h2>
            <span className={`pill ${STATUS[live.status][0]}`}>{STATUS[live.status][1]}</span>
          </div>
          <Summary p={live} />
          <div className="form-actions" style={{ marginTop: 14 }}>
            <Link className="btn" href={`/programs/${live.id}`} target="_blank">
              Open the IM1 version to print
            </Link>
            {!isAdmin && !live.employer_signed_on ? (
              <ActionForm action={signProgram}>
                <input type="hidden" name="id" value={live.id} />
                <SubmitButton>Sign as the employer</SubmitButton>
              </ActionForm>
            ) : null}
          </div>
          {!isAdmin ? (
            <p className="fine muted" style={{ margin: "10px 0 0" }}>
              This is your program as the employer. Thrive coordinates it with you, the worker and the treating doctor. Duties and hours follow the doctor's certificate.
            </p>
          ) : null}
        </section>
      ) : !isAdmin ? (
        <section className="panel">
          <h2>Return to work program</h2>
          <p className="empty">No program yet. Thrive will prepare one with you once the doctor certifies the worker for some work.</p>
        </section>
      ) : null}

      {isAdmin && live ? (
        <details className="panel" open={!live.worker_agreed_on}>
          <summary>Record consultation, agreement and copies</summary>
          <ActionForm action={A.recordProgramAgreement} className="stack" resetOnSuccess={false}>
<div key={live.updated_at} className="stack">
            <input type="hidden" name="id" value={live.id} />
            <div className="form-grid">
              <div className="field">
                <label htmlFor="wc">Worker consulted on</label>
                <input id="wc" name="worker_consulted_on" type="date" defaultValue={live.worker_consulted_on ?? ""} />
              </div>
              <div className="field">
                <label htmlFor="wa">Worker agreed on</label>
                <input id="wa" name="worker_agreed_on" type="date" defaultValue={live.worker_agreed_on ?? ""} />
              </div>
              <div className="field">
                <label htmlFor="cw">Copy given to worker</label>
                <input id="cw" name="copy_to_worker_on" type="date" defaultValue={live.copy_to_worker_on ?? ""} />
              </div>
              <div className="field">
                <label htmlFor="cd">Copy given to treating doctor</label>
                <input id="cd" name="copy_to_doctor_on" type="date" defaultValue={live.copy_to_doctor_on ?? ""} />
              </div>
            </div>
            <div className="field">
              <label htmlFor="wcn">Worker's concerns, if any</label>
              <textarea id="wcn" name="worker_concerns" defaultValue={live.worker_concerns ?? ""} />
            </div>
            <div className="form-actions">
              <SubmitButton>Save</SubmitButton>
            </div>
          </div>
</ActionForm>
        </details>
      ) : null}

      {isAdmin ? (
        draft ? (
          <section className="panel">
            <div className="head" style={{ marginBottom: 8 }}>
              <h2>Draft program, version {draft.version}</h2>
              <span className="pill p-mute">Draft, the employer can't see it yet</span>
            </div>
            <DraftEditor p={draft} />
            <div className="form-actions" style={{ marginTop: 12 }}>
              <Link className="btn" href={`/programs/${draft.id}`} target="_blank">Preview the IM1 version</Link>
              <ActionForm action={A.issueProgram}>
                <input type="hidden" name="id" value={draft.id} />
                <SubmitButton>Issue to the employer</SubmitButton>
              </ActionForm>
              <ActionForm action={A.deleteDraftProgram}>
                <input type="hidden" name="id" value={draft.id} />
                <SubmitButton className="btn link">Delete draft</SubmitButton>
              </ActionForm>
            </div>
          </section>
        ) : (
          <section className="panel">
            <h2>{live ? "Amend the program" : "Build a return to work program"}</h2>
            <p style={{ marginTop: 0 }}>
              {cert
                ? `Starts a draft from the latest certificate (dated ${fmtDate(cert.valid_from)}: ${cert.capacity}), the planned weeks and the suitable duties list. You can edit it before issuing.`
                : "Add the certificate of capacity on the Overview tab first. The program has to match it."}
            </p>
            {cert ? (
              <ActionForm action={A.createProgram}>
                <input type="hidden" name="case_id" value={c.id} />
                <input type="hidden" name="ref" value={c.ref} />
                <SubmitButton>{live ? `Start version ${live.version + 1}` : "Start a draft"}</SubmitButton>
              </ActionForm>
            ) : null}
          </section>
        )
      ) : null}

      {older.length ? (
        <section className="panel">
          <h2>Earlier versions</h2>
          <div className="list">
            {older.map((p) => (
              <div className="row" key={p.id}>
                <div className="grow">
                  <b>Version {p.version}</b>
                  <small>Based on the certificate dated {fmtDate(p.cert_valid_from)}</small>
                </div>
                <Link className="btn" href={`/programs/${p.id}`} target="_blank">Open</Link>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </>
  );
}
