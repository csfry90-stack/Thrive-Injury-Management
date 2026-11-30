import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/ActionForm";
import { requireThrive } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createEmployer } from "../actions";

export const metadata = { title: "Employers" };

export default async function Employers() {
  await requireThrive();
  const supabase = await createClient();
  const [{ data: employers }, { data: cases }, { data: people }] = await Promise.all([
    supabase.from("employers").select("*").order("name"),
    supabase.from("cases").select("employer_id, stage"),
    supabase.from("profiles").select("employer_id").not("employer_id", "is", null),
  ]);
  const count = <T extends { employer_id: string | null }>(rows: T[] | null, id: string, f: (r: T) => boolean = () => true) =>
    (rows ?? []).filter((r) => r.employer_id === id && f(r)).length;
  return (
    <>
      <div className="head">
        <div>
          <div className="label">Thrive admin</div>
          <h1>Employers</h1>
        </div>
      </div>
      <section className="panel">
        {employers?.length ? (
          <div className="list">
            {employers.map((e) => (
              <div className="row" key={e.id}>
                <div className="grow">
                  <b>{e.name}</b>
                  <small>
                    {count(cases, e.id, (c) => c.stage < 6)} open cases · {count(people, e.id)} people with access
                  </small>
                </div>
                <span className="pill p-info">{e.tier}</span>
                <Link className="btn" href={`/admin/cases?employer=${e.id}`}>View cases</Link>
                <Link className="btn" href={`/admin/employers/${e.id}`}>Details and people</Link>
              </div>
            ))}
          </div>
        ) : (
          <p className="empty">No employers yet.</p>
        )}
      </section>
      <details className="panel">
        <summary>Add an employer</summary>
        <ActionForm action={createEmployer} className="stack" resetOnSuccess={false}>
          <div className="form-grid">
            <div className="field"><label htmlFor="en">Name</label><input id="en" name="name" required /></div>
            <div className="field"><label htmlFor="ea">ABN</label><input id="ea" name="abn" /></div>
            <div className="field"><label htmlFor="ei">Industry</label><input id="ei" name="industry" /></div>
            <div className="field">
              <label htmlFor="et">Service tier</label>
              <select id="et" name="tier" defaultValue="Essential">
                <option>Essential</option><option>Professional</option><option>Complete</option>
              </select>
            </div>
            <div className="field"><label htmlFor="es">Start date</label><input id="es" name="start_date" type="date" /></div>
          </div>
          <div className="form-actions"><SubmitButton>Add employer</SubmitButton></div>
        </ActionForm>
      </details>
    </>
  );
}
