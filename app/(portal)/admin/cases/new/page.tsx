import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/ActionForm";
import { requireThrive } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { openCase } from "../../actions";
import { CASE_TYPES, CASE_TYPE_ORDER } from "@/lib/membership";

export const metadata = { title: "New case" };

export default async function NewCase({ searchParams }: { searchParams: Promise<{ employer?: string }> }) {
  await requireThrive();
  const { employer } = await searchParams;
  const supabase = await createClient();
  const { data: employers } = await supabase.from("employers").select("id, name").order("name");
  return (
    <>
      <div className="head">
        <div>
          <div className="label">Thrive admin</div>
          <h1>Open a new case</h1>
        </div>
      </div>
      {employers?.length ? (
        <ActionForm action={openCase} className="panel stack" style={{ maxWidth: 620 }} resetOnSuccess={false}>
          <div className="field">
            <label htmlFor="ne">Employer</label>
            <select id="ne" name="employer_id" defaultValue={employer ?? ""} required>
              <option value="" disabled>Choose an employer</option>
              {employers.map((e) => (
                <option key={e.id} value={e.id}>{e.name}</option>
              ))}
            </select>
          </div>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="nw">Worker's name</label>
              <input id="nw" name="worker_name" autoComplete="off" required />
            </div>
            <div className="field">
              <label htmlFor="nr">Role</label>
              <input id="nr" name="job_title" autoComplete="off" />
            </div>
            <div className="field">
              <label htmlFor="ns">Site</label>
              <input id="ns" name="site" autoComplete="off" />
            </div>
          </div>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="ni">Injury</label>
              <input id="ni" name="injury" autoComplete="off" required placeholder="e.g. Lower back strain (lifting)" />
            </div>
            <div className="field">
              <label htmlFor="nd">Date of injury</label>
              <input id="nd" name="injury_date" type="date" />
            </div>
          </div>
          <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="label" style={{ marginBottom: 6 }}>Type of case</legend>
            {CASE_TYPE_ORDER.map((t, i) => (
              <label key={t} className="check" style={{ display: "flex", gap: 8, alignItems: "flex-start", marginBottom: 6 }}>
                <input type="radio" name="case_type" value={t} defaultChecked={i === 0} />
                <span>
                  <b>{CASE_TYPES[t].label}</b>
                  <br />
                  <small className="muted">{CASE_TYPES[t].help}</small>
                </span>
              </label>
            ))}
          </fieldset>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="nc">Claim number (claims only)</label>
              <input id="nc" name="claim_number" autoComplete="off" />
            </div>
            <div className="field">
              <label htmlFor="nin">Insurer</label>
              <input id="nin" name="insurer" autoComplete="off" />
            </div>
          </div>
          <p className="fine muted" style={{ margin: 0 }}>The employer sees this case as soon as it's opened. Keep diagnosis and treatment details for private notes.</p>
          <div className="form-actions">
            <SubmitButton>Open case</SubmitButton>
          </div>
        </ActionForm>
      ) : (
        <section className="panel">
          <p className="empty">
            Add an employer first. <Link href="/admin/employers">Go to Employers</Link>
          </p>
        </section>
      )}
    </>
  );
}
