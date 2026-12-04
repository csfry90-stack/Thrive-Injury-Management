import { ActionForm, SubmitButton } from "@/components/ActionForm";
import { fmtDate, fmtTime, todayPerth } from "@/lib/format";
import type { LoadedCase } from "@/lib/data";
import * as A from "@/app/(portal)/admin/actions";
import { postMessage } from "@/app/(portal)/employer-actions";

export function MessagesTab({ data, isAdmin }: { data: LoadedCase; isAdmin: boolean }) {
  const { c, messages } = data;
  return (
    <>
      <section className="panel">
        <h2>{isAdmin ? "Messages and contact log" : "Messages with Thrive"}</h2>
        {messages.length ? (
          <div className="thread" style={{ maxHeight: 520 }}>
            {messages.map((m) => {
              const mine = isAdmin ? m.from_thrive : !m.from_thrive;
              if (m.kind === "message")
                return (
                  <div key={m.id} className={`msg ${mine ? "me" : "them"}`}>
                    <div style={{ whiteSpace: "pre-wrap" }}>{m.body}</div>
                    <small>
                      {m.sender_name} · {fmtDate(m.occurred_at)}, {fmtTime(m.occurred_at)}
                    </small>
                  </div>
                );
              return (
                <div key={m.id} className="logged">
                  <div className="logged-head">
                    <span className="badge-mini">{m.kind === "phone" ? "Phone call" : m.direction === "out" ? "Email sent" : "Email received"}</span>
                    {isAdmin && !m.visible_to_employer ? <span className="badge-mini">Thrive only</span> : null}
                    <small className="muted">
                      {fmtDate(m.occurred_at)}, {fmtTime(m.occurred_at)}
                    </small>
                  </div>
                  {m.subject ? <b>{m.subject}</b> : null}
                  <small className="muted" style={{ display: "block" }}>
                    {[m.email_from && `From ${m.email_from}`, m.email_to && `to ${m.email_to}`].filter(Boolean).join(" ")}
                  </small>
                  <div style={{ whiteSpace: "pre-wrap", marginTop: 6 }}>{m.body}</div>
                  {isAdmin ? (
                    <div className="form-actions" style={{ marginTop: 6 }}>
                      <ActionForm action={A.setMessageVisible}>
                        <input type="hidden" name="id" value={m.id} />
                        <input type="hidden" name="visible" value={String(!m.visible_to_employer)} />
                        <SubmitButton className="btn link">{m.visible_to_employer ? "Make Thrive only" : "Show to employer"}</SubmitButton>
                      </ActionForm>
                      <ActionForm action={A.deleteLoggedContact}>
                        <input type="hidden" name="id" value={m.id} />
                        <SubmitButton className="btn link">Remove</SubmitButton>
                      </ActionForm>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : (
          <p className="empty">No messages yet.</p>
        )}
        <ActionForm action={isAdmin ? A.sendThriveMessage : postMessage} className="compose">
          <input type="hidden" name="case_id" value={c.id} />
          <textarea name="body" aria-label="Message" placeholder={isAdmin ? "Message to the employer. They get an email to say it's here." : `Write a message to ${c.employers?.coordinator_name?.split(" ")[0] ?? "Thrive"}`} required />
          <SubmitButton>Send</SubmitButton>
        </ActionForm>
        <p className="fine muted" style={{ margin: "8px 0 0" }}>
          {isAdmin ? "Messages are seen by the employer's portal users. Keep medical details out of them." : "Please don't include medical details. Thrive will reply here."}
        </p>
      </section>
      {isAdmin ? (
        <details className="panel">
          <summary>Log an email or phone call</summary>
          <ActionForm action={A.logContact} className="stack">
            <input type="hidden" name="case_id" value={c.id} />
            <div className="form-grid">
              <div className="field">
                <label htmlFor="lk">Type</label>
                <select id="lk" name="kind" defaultValue="email">
                  <option value="email">Email</option>
                  <option value="phone">Phone call</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="ldir">Direction</label>
                <select id="ldir" name="direction" defaultValue="in">
                  <option value="in">Received</option>
                  <option value="out">Sent</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="ldate">Date</label>
                <input id="ldate" name="date" type="date" defaultValue={todayPerth()} />
              </div>
              <div className="field">
                <label htmlFor="ltime">Time</label>
                <input id="ltime" name="time" type="time" />
              </div>
            </div>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="lfrom">From</label>
                <input id="lfrom" name="email_from" placeholder="Name or email" />
              </div>
              <div className="field">
                <label htmlFor="lto">To</label>
                <input id="lto" name="email_to" />
              </div>
              <div className="field">
                <label htmlFor="lsub">Subject</label>
                <input id="lsub" name="subject" />
              </div>
            </div>
            <div className="field">
              <label htmlFor="lbody">Email text or call notes</label>
              <textarea id="lbody" name="body" required style={{ minHeight: 120 }} placeholder="Paste the email here" />
            </div>
            <div className="form-actions">
              <label className="check">
                <input type="checkbox" name="visible" /> Employer can see this
              </label>
              <SubmitButton>Log it</SubmitButton>
            </div>
          </ActionForm>
        </details>
      ) : null}
    </>
  );
}
