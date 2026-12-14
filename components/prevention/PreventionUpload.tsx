"use client";
import { useRef, useState } from "react";
import { createClient } from "@/lib/supabase/browser";
import { recordPreventionDocument } from "@/app/(portal)/admin/prevention-actions";
import { DOC_CATEGORIES, DOC_CATEGORY_ORDER } from "@/lib/prevention";

// Uploads straight from the browser to private storage, then records the
// document. Prevention files live at <employer_id>/prevention/<file>.
export function PreventionUpload({ employerId, activities }: { employerId: string; activities: { id: string; label: string }[] }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok?: string; error?: string } | null>(null);
  const form = useRef<HTMLFormElement>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const file = fd.get("file") as File | null;
    if (!file || !file.size) return setMsg({ error: "Choose a file." });
    if (file.size > 20 * 1024 * 1024) return setMsg({ error: "Files must be under 20 MB." });
    setBusy(true);
    setMsg(null);
    const safe = file.name.replace(/[^\w.\-]+/g, "_").slice(-100);
    const path = `${employerId}/prevention/${crypto.randomUUID()}-${safe}`;
    const supabase = createClient();
    const { error } = await supabase.storage.from("case-documents").upload(path, file, { contentType: file.type || undefined });
    if (error) {
      setBusy(false);
      return setMsg({ error: "The upload failed. Try again." });
    }
    const res = await recordPreventionDocument({
      employer_id: employerId,
      activity_id: String(fd.get("activity_id") || ""),
      category: String(fd.get("category") || "other"),
      name: String(fd.get("name") || "").trim() || file.name,
      description: String(fd.get("description") || "").trim(),
      storage_path: path,
      mime_type: file.type,
      size_bytes: file.size,
      shared: fd.get("shared") === "on",
    });
    setBusy(false);
    setMsg(res);
    if (res?.ok) form.current?.reset();
  }

  return (
    <form ref={form} onSubmit={onSubmit} className="stack">
      <div className="field">
        <label htmlFor="pfile">File</label>
        <input id="pfile" name="file" type="file" required />
      </div>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="pdn">Name</label>
          <input id="pdn" name="name" placeholder="Site risk review report, Kewdale" />
        </div>
        <div className="field">
          <label htmlFor="pdc">Kind</label>
          <select id="pdc" name="category" defaultValue="report">
            {DOC_CATEGORY_ORDER.map((c) => (
              <option key={c} value={c}>
                {DOC_CATEGORIES[c]}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="pdd">Note for the employer</label>
          <input id="pdd" name="description" placeholder="Version 2, December 2026" />
        </div>
        <div className="field">
          <label htmlFor="pda">From activity</label>
          <select id="pda" name="activity_id" defaultValue="">
            <option value="">Not linked</option>
            {activities.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="form-actions">
        <label className="check">
          <input type="checkbox" name="shared" defaultChecked /> Share with the employer
        </label>
        <button className="btn primary" disabled={busy} aria-busy={busy}>
          {busy ? "Uploading…" : "Upload"}
        </button>
      </div>
      {msg?.error ? <p className="alert err" role="alert">{msg.error}</p> : null}
      {msg?.ok ? <p className="alert ok" role="status">{msg.ok}</p> : null}
    </form>
  );
}
