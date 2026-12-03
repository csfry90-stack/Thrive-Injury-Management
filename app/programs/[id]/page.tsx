import { notFound } from "next/navigation";
import { PrintShell } from "@/components/PrintShell";
import { getProfile } from "@/lib/auth";
import { fmtDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { Program } from "@/lib/types";

export const metadata = { title: "Return to work program" };

export default async function ProgramPrint({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await getProfile();
  const supabase = await createClient();
  const { data } = await supabase
    .from("rtw_programs")
    .select("*, cases(id, ref, injury_date, claim_number, insurer, workers(full_name, job_title, site), employers(name, abn, coordinator_name))")
    .eq("id", id)
    .maybeSingle();
  if (!data) notFound();
  const p = data as Program & {
    cases: { id: string; ref: string; injury_date: string | null; claim_number: string | null; insurer: string | null; workers: { full_name: string; job_title: string | null; site: string | null }; employers: { name: string; abn: string | null; coordinator_name: string } };
  };
  const c = p.cases;
  await supabase.rpc("log_access", { p_action: "view_case", p_case: c.id });
  const isAdmin = me?.role === "thrive_admin";
  const back = `${isAdmin ? "/admin/cases" : "/cases"}/${c.ref}?tab=program`;
  const blank = " ";

  return (
    <PrintShell back={back}>
      <h1>Return to Work Program</h1>
      <p className="fine" style={{ margin: 0 }}>
        Version {p.version}
        {p.status === "draft" ? " (draft)" : p.status === "superseded" ? " (replaced by a later version)" : ""} · Case {c.ref} · Set out for WorkCover WA's approved form IM1
      </p>

      <h2>1. Worker</h2>
      <dl className="kv">
        <dt>Name</dt><dd>{c.workers.full_name}</dd>
        <dt>Position</dt><dd>{c.workers.job_title ?? blank}</dd>
        <dt>Workplace</dt><dd>{c.workers.site ?? blank}</dd>
        <dt>Date of injury</dt><dd>{fmtDate(c.injury_date)}</dd>
        <dt>Claim number</dt><dd>{c.claim_number ?? "Not yet lodged"}</dd>
        <dt>Insurer</dt><dd>{c.insurer ?? blank}</dd>
      </dl>

      <h2>2. Employer</h2>
      <dl className="kv">
        <dt>Employer</dt><dd>{c.employers.name}</dd>
        <dt>ABN</dt><dd>{c.employers.abn ?? blank}</dd>
        <dt>Supervisor</dt><dd>{p.supervisor_name ?? blank}</dd>
        <dt>Supervisor contact</dt><dd>{p.supervisor_contact ?? blank}</dd>
        <dt>Coordinated by</dt><dd>{c.employers.coordinator_name}, Thrive Injury Management &amp; Prevention (case coordination for the employer)</dd>
      </dl>

      <h2>3. Medical certificate this program is based on</h2>
      <dl className="kv">
        <dt>Treating doctor</dt><dd>{p.treating_doctor ?? blank}</dd>
        <dt>Certificate dated</dt><dd>{fmtDate(p.cert_valid_from)}{p.cert_valid_to ? ` to ${fmtDate(p.cert_valid_to)}` : ""}</dd>
        <dt>Capacity</dt><dd>{p.cert_capacity ?? blank}</dd>
        <dt>Restrictions</dt><dd>{p.cert_restrictions || "None listed"}</dd>
      </dl>

      <h2>4. Return to work goal</h2>
      <p>{p.goal || blank}</p>

      <h2>5. Duties</h2>
      <p className="fine" style={{ marginTop: 0 }}>All duties are within the restrictions on the certificate of capacity dated {fmtDate(p.cert_valid_from)}.</p>
      <table>
        <thead><tr><th>Suitable duties</th><th>Duties to avoid</th></tr></thead>
        <tbody>
          <tr>
            <td style={{ verticalAlign: "top" }}><ul style={{ margin: 0, paddingLeft: 18 }}>{p.duties.filter((d) => d.allowed).map((d, i) => <li key={i}>{d.description}</li>)}</ul></td>
            <td style={{ verticalAlign: "top" }}><ul style={{ margin: 0, paddingLeft: 18 }}>{p.duties.filter((d) => !d.allowed).map((d, i) => <li key={i}>{d.description}</li>)}</ul></td>
          </tr>
        </tbody>
      </table>

      <h2>6. Hours and days</h2>
      {p.schedule.length ? (
        <table>
          <thead><tr><th>Week</th><th>Hours a day</th><th>Days a week</th><th>Hours a week</th></tr></thead>
          <tbody>
            {p.schedule.map((w) => (
              <tr key={w.week_no}><td>Week {w.week_no}</td><td>{w.hours_per_day}</td><td>{w.days_per_week}</td><td>{Math.round(w.hours_per_day * w.days_per_week * 10) / 10}</td></tr>
            ))}
          </tbody>
        </table>
      ) : <p>{blank}</p>}

      <h2>7. Dates</h2>
      <dl className="kv">
        <dt>Program starts</dt><dd>{fmtDate(p.start_date)}</dd>
        <dt>Review by</dt><dd>{fmtDate(p.review_date)}</dd>
      </dl>
      <p className="fine">The program will be amended if the treating doctor issues a new certificate of capacity or changes the restrictions in writing.</p>

      <h2>8. Consultation with the worker</h2>
      <dl className="kv">
        <dt>Worker consulted on</dt><dd>{p.worker_consulted_on ? fmtDate(p.worker_consulted_on) : blank}</dd>
        <dt>Worker's concerns</dt><dd>{p.worker_concerns || "None recorded"}</dd>
        <dt>Worker agreed on</dt><dd>{p.worker_agreed_on ? fmtDate(p.worker_agreed_on) : blank}</dd>
      </dl>

      <h2>9. Signatures</h2>
      <div className="sig">
        <div>Worker: {c.workers.full_name}<br />Signature and date</div>
        <div>
          Employer{p.employer_signed_on ? `: ${p.employer_signed_by}, signed in the portal ${fmtDate(p.employer_signed_on)}` : ""}
          <br />Signature and date
        </div>
      </div>

      <h2>10. Copies given</h2>
      <dl className="kv">
        <dt>Worker</dt><dd>{p.copy_to_worker_on ? fmtDate(p.copy_to_worker_on) : blank}</dd>
        <dt>Treating doctor</dt><dd>{p.copy_to_doctor_on ? fmtDate(p.copy_to_doctor_on) : blank}</dd>
      </dl>

      {isAdmin ? (
        <p className="alert err no-print" style={{ marginTop: 24 }}>
          Thrive only: this page holds the content WorkCover WA asks for in a return to work program. Before relying on it, compare it once against the current IM1 form on the WorkCover WA website and note any fields that differ so the layout can be updated.
        </p>
      ) : null}
    </PrintShell>
  );
}
