import { Icon } from "@/components/Icon";
import { ActionForm, SubmitButton } from "@/components/ActionForm";
import { setEmailAlerts } from "../employer-actions";
import { requireEmployer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";
import { MembershipPanel, loadMembershipHours } from "@/components/MembershipPanel";
import { RESPONSE_STANDARD, isMember } from "@/lib/membership";

export const metadata = { title: "Your account" };

export default async function AccountPage() {
  const { employer, profile } = await requireEmployer();
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("*").eq("employer_id", employer.id).order("full_name");
  const people = (data ?? []) as Profile[];
  const months = await loadMembershipHours(employer);
  return (
    <>
      <div className="head">
        <div>
          <div className="label">{employer.name}</div>
          <h1>Your account</h1>
        </div>
      </div>
      <section className="panel">
        <h2>People with access</h2>
        <div className="list">
          {people.map((p) => (
            <div className="row" key={p.id}>
              <div className="grow">
                <b>{p.full_name}</b>
                <small>{p.job_title ?? p.email}</small>
              </div>
              <span className={`pill ${p.role === "employer_admin" ? "p-info" : "p-mute"}`}>
                {p.role === "employer_admin" ? "Admin" : "Can view"}
              </span>
            </div>
          ))}
        </div>
        <p className="fine muted" style={{ marginBottom: 0 }}>To give a colleague access, ask Thrive. Thrive sends them an invite.</p>
      </section>
      <section className="panel">
        <h2>Email alerts</h2>
        <p style={{ marginTop: 0 }}>
          {profile.email_alerts
            ? "On. We email you when Thrive needs something from you, a message arrives, a meeting is tomorrow, a certificate of capacity is ending or a WA compliance date is coming up. Emails don't include medical details."
            : "Off. You'll only see updates when you sign in."}
        </p>
        <ActionForm action={setEmailAlerts}>
          <input type="hidden" name="on" value={String(!profile.email_alerts)} />
          <SubmitButton className="btn">{profile.email_alerts ? "Turn email alerts off" : "Turn email alerts on"}</SubmitButton>
        </ActionForm>
      </section>
      <MembershipPanel employer={employer} months={months} audience="employer" />
      <section className="panel">
        <h2>The Thrive Response Standard</h2>
        <p style={{ marginTop: 0 }}>Our published response times. They're in the service agreement, and we report against them every month, including any month we miss.</p>
        <div className="resp">
          {RESPONSE_STANDARD.map(([time, what]) => (
            <div key={what}><b>{time}</b>{what}</div>
          ))}
        </div>
        <p className="fine muted" style={{ margin: "12px 0 0" }}>
          {isMember(employer.membership)
            ? "Your guarantee: if we miss a published response time in a month, that month's membership fee is credited 20%."
            : "Members get a guarantee: if we miss a published response time in a month, that month's membership fee is credited 20%."}
          {employer.membership === "on_call" ? " Thrive On Call includes priority acknowledgement within 1 hour." : ""}
        </p>
      </section>
      <p className="privacy">
        <Icon name="shield" />
        <span>Each employer has its own login and sees only its own workers. Thrive staff can see every employer.</span>
      </p>
    </>
  );
}
