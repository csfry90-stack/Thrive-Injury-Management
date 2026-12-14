import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/ActionForm";
import { requireThrive } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Employer, Profile, TimeEntry } from "@/lib/types";
import { deleteRow, invitePerson, logHours, removePerson, resendInvite, updateEmployer } from "../../actions";
import { MembershipFields } from "@/components/MembershipFields";
import { MembershipPanel, loadMembershipHours } from "@/components/MembershipPanel";
import { fmtHours } from "@/lib/membership";
import { fmtDate, todayPerth } from "@/lib/format";

export const metadata = { title: "Employer" };

export default async function EmployerDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireThrive();
  const { id } = await params;
  const supabase = await createClient();
  const [{ data: e }, { data: people }, { data: entries }] = await Promise.all([
    supabase.from("employers").select("*").eq("id", id).maybeSingle(),
    supabase.from("profiles").select("*").eq("employer_id", id).order("full_name"),
    supabase.from("time_entries").select("*").eq("employer_id", id).is("case_id", null).order("worked_on", { ascending: false }).limit(20),
  ]);
  if (!e) notFound();
  const emp = e as Employer;
  const months = await loadMembershipHours(emp, 3);
  return (
    <>
      <div className="head">
        <div>
          <Link className="back" href="/admin/employers">← Employers</Link>
          <div className="label">Employer</div>
          <h1>{emp.name}</h1>
        </div>
        <div className="form-actions">
          <Link className="btn" href={`/admin/cases?employer=${emp.id}`}>View cases</Link>
          <Link className="btn" href={`/admin/prevention/${emp.id}`}>Prevention</Link>
          <Link className="btn primary" href={`/admin/cases/new?employer=${emp.id}`}>New case</Link>
        </div>
      </div>
      <MembershipPanel employer={emp} months={months} audience="thrive" />
      <section className="panel">
        <h2>Membership time not tied to a case</h2>
        <p className="fine muted" style={{ marginTop: 0 }}>
          Advice and other work not tied to a case. Log prevention work (reviews, training, toolbox talks) on the <Link href={`/admin/prevention/${emp.id}?tab=activities`}>Prevention</Link> page so it counts towards their plan; its hours appear here too. Comes out of {emp.name}'s membership hours. Only Thrive sees these entries; the employer sees monthly totals.
        </p>
        {(entries as TimeEntry[] | null)?.length ? (
          <table className="tbl compact" style={{ marginBottom: 12 }}>
            <thead><tr><th>Date</th><th>Hours</th><th>What</th><th></th></tr></thead>
            <tbody>
              {(entries as TimeEntry[]).map((t) => (
                <tr key={t.id}>
                  <td>{fmtDate(t.worked_on)}</td>
                  <td>{fmtHours(Number(t.hours))}</td>
                  <td>{t.activity}</td>
                  <td>
                    <ActionForm action={deleteRow}>
                      <input type="hidden" name="table" value="time_entries" />
                      <input type="hidden" name="id" value={t.id} />
                      <SubmitButton className="btn link">Remove</SubmitButton>
                    </ActionForm>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
        <ActionForm action={logHours} className="stack">
          <input type="hidden" name="employer_id" value={emp.id} />
          <div className="form-grid">
            <div className="field"><label htmlFor="mh">Hours</label><input id="mh" name="hours" type="number" min="0.1" max="24" step="0.1" required /></div>
            <div className="field"><label htmlFor="mw">Date</label><input id="mw" name="worked_on" type="date" defaultValue={todayPerth()} /></div>
            <div className="field wide"><label htmlFor="ma">What you did</label><input id="ma" name="activity" required placeholder="e.g. Manual handling toolbox talk, warehouse" /></div>
          </div>
          <div className="form-actions"><SubmitButton>Log membership time</SubmitButton></div>
        </ActionForm>
      </section>
      <section className="panel">
        <h2>People with access</h2>
        {(people as Profile[] | null)?.length ? (
          <div className="list">
            {(people as Profile[]).map((p) => (
              <div className="row" key={p.id}>
                <div className="grow">
                  <b>{p.full_name}</b>
                  <small>{[p.job_title, p.email].filter(Boolean).join(" · ")}</small>
                </div>
                <span className={`pill ${p.role === "employer_admin" ? "p-info" : "p-mute"}`}>
                  {p.role === "employer_admin" ? "Admin" : "Can view"}
                </span>
                <ActionForm action={resendInvite}>
                  <input type="hidden" name="id" value={p.id} />
                  <SubmitButton className="btn link">Resend invite</SubmitButton>
                </ActionForm>
                <ActionForm action={removePerson}>
                  <input type="hidden" name="id" value={p.id} />
                  <SubmitButton className="btn link">Remove access</SubmitButton>
                </ActionForm>
              </div>
            ))}
          </div>
        ) : (
          <p className="empty">Nobody yet. Invite the employer's contact below.</p>
        )}
      </section>
      <section className="panel">
        <h2>Invite someone</h2>
        <ActionForm action={invitePerson} className="stack">
          <input type="hidden" name="employer_id" value={emp.id} />
          <div className="form-grid">
            <div className="field"><label htmlFor="pn">Name</label><input id="pn" name="full_name" required /></div>
            <div className="field"><label htmlFor="pe">Work email</label><input id="pe" name="email" type="email" required /></div>
            <div className="field"><label htmlFor="pj">Job title</label><input id="pj" name="job_title" /></div>
            <div className="field">
              <label htmlFor="pr">Access</label>
              <select id="pr" name="role" defaultValue="employer_user">
                <option value="employer_admin">Admin</option>
                <option value="employer_user">Can view</option>
              </select>
            </div>
          </div>
          <p className="fine muted" style={{ margin: 0 }}>They get an email to choose a password, then set up an authenticator app. They only ever see {emp.name}'s cases.</p>
          <div className="form-actions"><SubmitButton>Send invite</SubmitButton></div>
        </ActionForm>
      </section>
      <details className="panel">
        <summary>Employer details</summary>
        <ActionForm action={updateEmployer} className="stack" resetOnSuccess={false}>
          <input type="hidden" name="id" value={emp.id} />
          <div className="form-grid">
            <div className="field"><label htmlFor="en">Name</label><input id="en" name="name" defaultValue={emp.name} required /></div>
            <div className="field"><label htmlFor="ea">ABN</label><input id="ea" name="abn" defaultValue={emp.abn ?? ""} /></div>
            <div className="field"><label htmlFor="ei">Industry</label><input id="ei" name="industry" defaultValue={emp.industry ?? ""} /></div>
            <MembershipFields e={emp} />
            <div className="field"><label htmlFor="es">Client since</label><input id="es" name="start_date" type="date" defaultValue={emp.start_date ?? ""} /></div>
            <div className="field"><label htmlFor="ec">Thrive case coordinator</label><input id="ec" name="coordinator_name" defaultValue={emp.coordinator_name} /></div>
          </div>
          <div className="form-actions"><SubmitButton>Save details</SubmitButton></div>
        </ActionForm>
      </details>
    </>
  );
}
