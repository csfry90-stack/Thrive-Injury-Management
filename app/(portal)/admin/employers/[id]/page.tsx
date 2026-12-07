import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/ActionForm";
import { requireThrive } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Employer, Profile } from "@/lib/types";
import { invitePerson, removePerson, resendInvite, updateEmployer } from "../../actions";

export const metadata = { title: "Employer" };

export default async function EmployerDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireThrive();
  const { id } = await params;
  const supabase = await createClient();
  const [{ data: e }, { data: people }] = await Promise.all([
    supabase.from("employers").select("*").eq("id", id).maybeSingle(),
    supabase.from("profiles").select("*").eq("employer_id", id).order("full_name"),
  ]);
  if (!e) notFound();
  const emp = e as Employer;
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
          <Link className="btn primary" href={`/admin/cases/new?employer=${emp.id}`}>New case</Link>
        </div>
      </div>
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
            <div className="field">
              <label htmlFor="et">Service tier</label>
              <select id="et" name="tier" defaultValue={emp.tier}>
                <option>Essential</option><option>Professional</option><option>Complete</option>
              </select>
            </div>
            <div className="field"><label htmlFor="es">Start date</label><input id="es" name="start_date" type="date" defaultValue={emp.start_date ?? ""} /></div>
            <div className="field"><label htmlFor="ec">Thrive case coordinator</label><input id="ec" name="coordinator_name" defaultValue={emp.coordinator_name} /></div>
          </div>
          <div className="form-actions"><SubmitButton>Save details</SubmitButton></div>
        </ActionForm>
      </details>
    </>
  );
}
