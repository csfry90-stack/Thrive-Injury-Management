import { ActionForm, SubmitButton } from "@/components/ActionForm";
import { requireThrive } from "@/lib/auth";
import { PLACEHOLDERS } from "@/lib/letters";
import { createClient } from "@/lib/supabase/server";
import type { LetterTemplate } from "@/lib/types";
import { deleteTemplate, saveTemplate } from "../actions";

export const metadata = { title: "Letter templates" };

function TemplateForm({ t }: { t?: LetterTemplate }) {
  return (
    <ActionForm action={saveTemplate} className="stack" resetOnSuccess={!t}>
      {t ? <input type="hidden" name="id" value={t.id} /> : null}
      <div className="form-grid">
        <div className="field">
          <label htmlFor={`n-${t?.id ?? "new"}`}>Name</label>
          <input id={`n-${t?.id ?? "new"}`} name="name" defaultValue={t?.name} required />
        </div>
        <div className="field">
          <label htmlFor={`d-${t?.id ?? "new"}`}>What it's for</label>
          <input id={`d-${t?.id ?? "new"}`} name="description" defaultValue={t?.description ?? ""} />
        </div>
      </div>
      <div className="field">
        <label htmlFor={`b-${t?.id ?? "new"}`}>Letter text</label>
        <textarea id={`b-${t?.id ?? "new"}`} name="body" defaultValue={t?.body} required style={{ minHeight: 320, lineHeight: 1.5 }} />
      </div>
      <div className="form-actions">
        <SubmitButton>{t ? "Save template" : "Add template"}</SubmitButton>
      </div>
    </ActionForm>
  );
}

export default async function Templates() {
  await requireThrive();
  const supabase = await createClient();
  const { data } = await supabase.from("letter_templates").select("*").order("name");
  const templates = (data ?? []) as LetterTemplate[];
  return (
    <>
      <div className="head">
        <div>
          <div className="label">Thrive admin</div>
          <h1>Letter templates</h1>
        </div>
      </div>
      <section className="panel">
        <h2>Placeholders</h2>
        <p style={{ marginTop: 0 }}>Type these in a template and they're filled from the case when you write a letter. Anything in [square brackets] is left for you to fill in.</p>
        <div className="form-grid" style={{ fontSize: ".85rem" }}>
          {PLACEHOLDERS.map(([k, label]) => (
            <div key={k}>
              <code className="mono">{`{{${k}}}`}</code>
              <div className="muted">{label}</div>
            </div>
          ))}
        </div>
      </section>
      {templates.map((t) => (
        <details className="panel" key={t.id}>
          <summary>{t.name}</summary>
          {t.description ? <p className="fine muted" style={{ marginTop: 0 }}>{t.description}</p> : null}
          <TemplateForm t={t} />
          <ActionForm action={deleteTemplate} style={{ marginTop: 8 }}>
            <input type="hidden" name="id" value={t.id} />
            <SubmitButton className="btn link">Delete template</SubmitButton>
          </ActionForm>
        </details>
      ))}
      <details className="panel">
        <summary>Add a template</summary>
        <TemplateForm />
      </details>
    </>
  );
}
