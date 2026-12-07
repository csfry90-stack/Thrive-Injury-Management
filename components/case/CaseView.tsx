import Link from "next/link";
import { Icon } from "@/components/Icon";
import { RtwChart } from "@/components/RtwChart";
import { StageTrack } from "@/components/StageTrack";
import { CASE_TYPES } from "@/lib/membership";
import { ActionForm, SubmitButton } from "@/components/ActionForm";
import { STAGES, dayParts, fmtDate, fmtTime, hoursADay, stagePill } from "@/lib/format";
import type { LoadedCase } from "@/lib/data";
import type { Meeting } from "@/lib/types";
import { completeDocument, respondToMeeting } from "@/app/(portal)/employer-actions";
import * as Admin from "./AdminPanels";
import { CompliancePanel } from "./Compliance";
import { MessagesTab } from "./Messages";
import { ProgramTab } from "./ProgramTab";

export const CASE_TABS = [
  ["overview", "Overview"],
  ["rtw", "Return to work"],
  ["program", "RTW program"],
  ["meetings", "Meetings"],
  ["documents", "Documents"],
  ["messages", "Messages"],
  ["history", "History"],
] as const;
export type CaseTab = (typeof CASE_TABS)[number][0] | "thrive";

function When({ m }: { m: Pick<Meeting, "starts_at"> }) {
  const p = dayParts(m.starts_at);
  return (
    <div className="next">
      <div className="when">
        <small>{p.day}</small>
        <b>{p.date}</b>
        <small>{p.month}</small>
      </div>
    </div>
  );
}

export function MeetingState({ m, canRespond }: { m: Meeting; canRespond: boolean }) {
  if (m.state === "confirmed") return <span className="pill p-good">Confirmed</span>;
  if (m.state === "change_requested") return <span className="pill p-info">Change requested</span>;
  if (!canRespond) return <span className="pill p-warn">Waiting on employer</span>;
  return (
    <div className="form-actions">
      <ActionForm action={respondToMeeting}>
        <input type="hidden" name="id" value={m.id} />
        <input type="hidden" name="state" value="confirmed" />
        <SubmitButton>Confirm</SubmitButton>
      </ActionForm>
      <ActionForm action={respondToMeeting}>
        <input type="hidden" name="id" value={m.id} />
        <input type="hidden" name="state" value="change_requested" />
        <SubmitButton className="btn">Request a change</SubmitButton>
      </ActionForm>
    </div>
  );
}

export function CaseView({ data, tab, isAdmin, templates = [] }: { data: LoadedCase; tab: CaseTab; isAdmin: boolean; templates?: { id: string; name: string }[] }) {
  const { c } = data;
  const base = isAdmin ? `/admin/cases/${c.ref}` : `/cases/${c.ref}`;
  const tabs: (readonly [CaseTab, string])[] = [...CASE_TABS, ...(isAdmin ? [["thrive", "Notes and hours"] as const] : [])];
  const cert = data.certs[0];
  const upcoming = data.meetings.find((m) => new Date(m.starts_at) >= new Date());

  return (
    <>
      <div className="head">
        <div>
          <Link className="back" href={isAdmin ? "/admin/cases" : "/cases"}>
            ← All cases
          </Link>
          <div className="label">
            {isAdmin ? `${c.employers?.name} · ` : ""}Case {c.ref}
          </div>
          <h1>{c.workers.full_name}</h1>
          <div className="meta">
            {c.workers.job_title ? <span>{c.workers.job_title}</span> : null}
            <span>{c.injury}</span>
            <span>Injured {fmtDate(c.injury_date)}</span>
          </div>
        </div>
        <div className="form-actions" style={{ flexDirection: "column", alignItems: "flex-end", gap: 6 }}>
          <span className={`pill ${stagePill(c.stage)}`}>{STAGES[c.stage]}</span>
          <span className="pill p-mute">{CASE_TYPES[c.case_type].short}</span>
        </div>
      </div>

      <div className="subtabs" role="tablist">
        {tabs.map(([k, l]) => (
          <Link key={k} role="tab" aria-selected={tab === k} href={k === "overview" ? base : `${base}?tab=${k}`} scroll={false}>
            {l}
          </Link>
        ))}
      </div>

      {tab === "overview" ? (
        <>
          <section className="panel">
            <h2>{c.case_type === "claim" ? "Where the claim is up to" : "Where the case is up to"}</h2>
            <StageTrack stage={c.stage} caseType={c.case_type} />
          </section>
          <div className="grid2">
            <section className="panel">
              <h2>Coming up</h2>
              {upcoming ? (
                <div className="next">
                  <When m={upcoming} />
                  <div>
                    <b>{upcoming.title}</b>
                    <div className="muted">
                      {fmtTime(upcoming.starts_at)}
                      {upcoming.location ? ` · ${upcoming.location}` : ""}
                    </div>
                  </div>
                </div>
              ) : (
                <p className="empty">Nothing booked.</p>
              )}
              {c.next_step ? (
                <p style={{ margin: "14px 0 0" }}>
                  <span className="label">Next step</span>
                  <br />
                  {c.next_step}
                </p>
              ) : null}
            </section>
            <section className="panel">
              <h2>Case details</h2>
              <dl className="kv">
                <dt>Role</dt>
                <dd>{[c.workers.job_title, c.workers.site].filter(Boolean).join(", ") || "Not set"}</dd>
                <dt>Injured</dt>
                <dd>{fmtDate(c.injury_date)}</dd>
                <dt>Type</dt>
                <dd>{CASE_TYPES[c.case_type].label}</dd>
                {c.case_type === "claim" ? (
                  <>
                    <dt>Claim</dt>
                    <dd className="mono">{c.claim_number ?? "Not yet lodged"}</dd>
                  </>
                ) : null}
                <dt>Capacity</dt>
                <dd>
                  {cert ? (
                    <>
                      {cert.capacity}
                      {cert.valid_to ? ` to ${fmtDate(cert.valid_to)}` : cert.valid_from ? ` from ${fmtDate(cert.valid_from)}` : ""}
                      {cert.restrictions ? <div className="muted">{cert.restrictions}</div> : null}
                    </>
                  ) : (
                    "No certificate yet"
                  )}
                </dd>
                <dt>Hours a day now</dt>
                <dd>{hoursADay(c)}</dd>
                <dt>Days lost</dt>
                <dd>{c.days_lost}</dd>
                <dt>Thrive case coordinator</dt>
                <dd>{c.employers?.coordinator_name}</dd>
              </dl>
            </section>
          </div>
          <CompliancePanel data={data} isAdmin={isAdmin} />
          {isAdmin ? <Admin.OverviewPanels data={data} /> : null}
          <p className="privacy">
            <Icon name="shield" />
            <span>
              {isAdmin
                ? "The employer sees work capacity and return to work details only. Notes, hours and unshared documents are Thrive only."
                : "You see work capacity and return to work details. Medical notes and treatment details are not shown in this portal."}
            </span>
          </p>
        </>
      ) : null}

      {tab === "rtw" ? (
        <>
          <div className="grid2">
            <section className="panel">
              <h2>Hours per day, week by week</h2>
              <RtwChart weeks={data.weeks} fullHours={Number(c.hours_per_day_full)} />
            </section>
            <section className="panel">
              <h2>Suitable duties</h2>
              {data.duties.length ? (
                <ul className="duties">
                  {data.duties.map((d) => (
                    <li key={d.id}>
                      <span className={d.allowed ? "ok" : "no"} aria-label={d.allowed ? "Allowed" : "Not allowed"}>
                        {d.allowed ? "✓" : "✕"}
                      </span>
                      <span style={{ flex: 1 }}>{d.description}</span>
                      {isAdmin ? <Admin.DeleteButton table="duties" id={d.id} /> : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="empty">Not set yet.</p>
              )}
            </section>
          </div>
          <section className="panel">
            <h2>Goal</h2>
            <p style={{ margin: 0 }}>{c.rtw_goal || "To be set once the claim is accepted."}</p>
          </section>
          {isAdmin ? <Admin.RtwPanels data={data} /> : null}
        </>
      ) : null}

      {tab === "meetings" ? (
        <>
          <section className="panel">
            <h2>Meetings and key dates</h2>
            {data.meetings.length ? (
              <div className="list">
                {data.meetings.map((m) => (
                  <div className="row" key={m.id}>
                    <When m={m} />
                    <div className="grow">
                      <b>{m.title}</b>
                      <small>
                        {fmtTime(m.starts_at)}
                        {m.location ? ` · ${m.location}` : ""}
                      </small>
                    </div>
                    <MeetingState m={m} canRespond={!isAdmin} />
                    {isAdmin ? <Admin.DeleteButton table="meetings" id={m.id} /> : null}
                  </div>
                ))}
              </div>
            ) : (
              <p className="empty">Nothing booked.</p>
            )}
          </section>
          {isAdmin ? <Admin.MeetingPanel caseId={c.id} /> : null}
        </>
      ) : null}

      {tab === "documents" ? (
        <>
          <section className="panel">
            <h2>Documents</h2>
            {data.docs.length ? (
              <div className="list">
                {data.docs.map((d) => {
                  const needs = d.employer_action && !d.action_done_at;
                  return (
                    <div className="row" key={d.id}>
                      <div className="ficon">{(d.name.split(".").length > 1 ? d.name.split(".").pop()! : d.mime_type?.split("/").pop() || "file").slice(0, 4).toUpperCase()}</div>
                      <div className="grow">
                        <b>{d.name}</b>
                        <small>
                          {d.description ? `${d.description} · ` : ""}
                          {needs ? (d.employer_action === "sign" ? "Needs the employer's signature" : "Needs the employer to complete") : d.action_done_at ? `Done by employer ${fmtDate(d.action_done_at)}` : `Added ${fmtDate(d.uploaded_at)}`}
                        </small>
                      </div>
                      {isAdmin ? <span className={`badge-mini`}>{d.shared_with_employer ? "Shared" : "Thrive only"}</span> : null}
                      <a className="btn" href={`/documents/${d.id}`} target="_blank" rel="noopener">
                        View
                      </a>
                      {!isAdmin && needs ? (
                        <ActionForm action={completeDocument}>
                          <input type="hidden" name="id" value={d.id} />
                          <SubmitButton>{d.employer_action === "sign" ? "Mark as signed" : "Mark as done"}</SubmitButton>
                        </ActionForm>
                      ) : null}
                      {isAdmin ? <Admin.DocumentControls id={d.id} shared={d.shared_with_employer} /> : null}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="empty">No documents yet.</p>
            )}
          </section>
          {isAdmin || data.letters.length ? <Admin.LettersPanel data={data} isAdmin={isAdmin} templates={templates} /> : null}
          {isAdmin ? <Admin.UploadPanel caseId={c.id} employerId={c.employer_id} /> : null}
        </>
      ) : null}

      {tab === "history" ? (
        <>
          <section className="panel">
            <h2>Case history</h2>
            {data.events.length ? (
              <ol className="tl">
                {data.events.map((e) => (
                  <li key={e.id} className={e.is_key ? "key" : ""}>
                    <time dateTime={e.occurred_on}>{fmtDate(e.occurred_on)}</time>
                    <p>
                      {e.body}
                      {isAdmin && !e.visible_to_employer ? <span className="badge-mini" style={{ marginLeft: 8 }}>Thrive only</span> : null}
                    </p>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="empty">Nothing yet.</p>
            )}
          </section>
          {isAdmin ? <Admin.EventPanel caseId={c.id} /> : null}
        </>
      ) : null}

      {tab === "program" ? <ProgramTab data={data} isAdmin={isAdmin} /> : null}
      {tab === "messages" ? <MessagesTab data={data} isAdmin={isAdmin} /> : null}
      {tab === "thrive" && isAdmin ? <Admin.ThrivePanels data={data} /> : null}
    </>
  );
}
