"use client";
import { useRef, useState } from "react";
import { createClient } from "@/lib/supabase/browser";
import { recordDocument } from "@/app/(portal)/admin/actions";

// Uploads straight from the browser to private storage (so large files don't
// pass through the web server), then records the document.
export function UploadForm({ caseId, employerId }: { caseId: string; employerId: string }) {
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
    const path = `${employerId}/${caseId}/${crypto.randomUUID()}-${safe}`;
    const supabase = createClient();
    const { error } = await supabase.storage.from("case-documents").upload(path, file, { contentType: file.type || undefined });
    if (error) {
      setBusy(false);
      return setMsg({ error: "The upload failed. Try again." });
    }
    const res = await recordDocument({
      case_id: caseId,
      name: String(fd.get("name") || "").trim() || file.name,
      description: String(fd.get("description") || "").trim(),
      storage_path: path,
      mime_type: file.type,
      size_bytes: file.size,
      shared: fd.get("shared") === "on",
      employer_action: (String(fd.get("employer_action") || "") as "" | "sign" | "complete"),
    });
    setBusy(false);
    setMsg(res);
    if (res?.ok) form.current?.reset();
  }

  return (
    <form ref={form} onSubmit={onSubmit} className="stack">
      <div className="field">
        <label htmlFor="file">File</label>
        <input id="file" name="file" type="file" required />
      </div>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="dn">Name</label>
          <input id="dn" name="name" placeholder="Return to work plan (version 2)" />
        </div>
        <div className="field">
          <label htmlFor="dd">Note for the employer</label>
          <input id="dd" name="description" placeholder="Modified duties, valid to 12 Dec" />
        </div>
        <div className="field">
          <label htmlFor="da">Employer needs to</label>
          <select id="da" name="employer_action" defaultValue="">
            <option value="">Nothing, just view</option>
            <option value="sign">Sign it</option>
            <option value="complete">Complete it</option>
          </select>
        </div>
      </div>
      <div className="form-actions">
        <label className="check">
          <input type="checkbox" name="shared" /> Share with the employer
        </label>
        <button className="btn primary" disabled={busy} aria-busy={busy}>
          {busy ? "Uploading…" : "Upload"}
        </button>
      </div>
      <p className="fine muted" style={{ margin: 0 }}>Leave sharing off for medical reports. Only shared documents appear in the employer's portal.</p>
      {msg?.error ? <p className="alert err" role="alert">{msg.error}</p> : null}
      {msg?.ok ? <p className="alert ok" role="status">{msg.ok}</p> : null}
    </form>
  );
}
