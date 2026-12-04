import { notFound } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/ActionForm";
import { PrintShell } from "@/components/PrintShell";
import { getProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { deleteLetter, saveLetter } from "@/app/(portal)/admin/actions";

export const metadata = { title: "Letter" };

export default async function LetterPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ edit?: string }> }) {
  const [{ id }, { edit }] = await Promise.all([params, searchParams]);
  const me = await getProfile();
  const supabase = await createClient();
  const { data: l } = await supabase.from("letters").select("*, cases(id, ref)").eq("id", id).maybeSingle();
  if (!l) notFound();
  const isAdmin = me?.role === "thrive_admin";
  await supabase.rpc("log_access", { p_action: "view_case", p_case: l.cases.id });
  const back = `${isAdmin ? "/admin/cases" : "/cases"}/${l.cases.ref}?tab=documents`;

  return (
    <PrintShell back={back} toolbar={isAdmin && !edit ? <a className="btn" href={`/letters/${id}?edit=1`}>Edit</a> : null}>
      {isAdmin && edit ? (
        <ActionForm action={saveLetter} className="stack no-print" resetOnSuccess={false}>
<div key={l.updated_at} className="stack">
          <input type="hidden" name="id" value={l.id} />
          <div className="field">
            <label htmlFor="lt">Title (for the case file)</label>
            <input id="lt" name="title" defaultValue={l.title} required />
          </div>
          <div className="field">
            <label htmlFor="lb">Letter</label>
            <textarea id="lb" name="body" defaultValue={l.body} style={{ minHeight: 520, fontFamily: "inherit", lineHeight: 1.6 }} />
            <span className="hint">Fill in anything in [square brackets] before sharing or printing.</span>
          </div>
          <div className="form-actions">
            <label className="check">
              <input type="checkbox" name="shared" defaultChecked={l.shared_with_employer} /> Share with the employer in the portal
            </label>
            <SubmitButton>Save letter</SubmitButton>
            <a className="btn" href={`/letters/${id}`}>Done editing</a>
          </div>
        </div>
</ActionForm>
      ) : (
        <div className="letter-body">{l.body}</div>
      )}
      {isAdmin && edit ? (
        <ActionForm action={deleteLetter} className="no-print" style={{ marginTop: 16 }}>
          <input type="hidden" name="id" value={l.id} />
          <SubmitButton className="btn link">Delete this letter</SubmitButton>
        </ActionForm>
      ) : null}
    </PrintShell>
  );
}
