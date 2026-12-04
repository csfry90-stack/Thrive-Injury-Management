import { Icon } from "@/components/Icon";
import { ActionForm, SubmitButton } from "@/components/ActionForm";
import { setEmailAlerts } from "../employer-actions";
import { requireEmployer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";

export const metadata = { title: "Your account" };

const TIERS = ["Essential", "Professional", "Complete"] as const;

export default async function AccountPage() {
  const { employer, profile } = await requireEmployer();
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("*").eq("employer_id", employer.id).order("full_name");
  const people = (data ?? []) as Profile[];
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
      <section className="panel">
        <h2>Your service</h2>
        <p style={{ margin: "0 0 12px" }}>Monthly outsourced injury management</p>
        <div className="tiers">
          {TIERS.map((t) => (
            <div key={t} className={`tier ${t === employer.tier ? "on" : ""}`}>
              <b>{t}</b>
              {t === employer.tier ? "Your current tier" : " "}
            </div>
          ))}
        </div>
      </section>
      <section className="panel">
        <h2>Thrive response times</h2>
        <div className="tiles">
          <div className="tile"><span>New injury reported</span><b>To confirm</b></div>
          <div className="tile"><span>Message to your coordinator</span><b>To confirm</b></div>
          <div className="tile"><span>Updated return to work plan</span><b>To confirm</b></div>
        </div>
        <p className="guess" style={{ margin: "12px 0 0" }}>Placeholder: these will show Thrive's published response-time standard.</p>
      </section>
      <p className="privacy">
        <Icon name="shield" />
        <span>Each employer has its own login and sees only its own workers. Thrive staff can see every employer.</span>
      </p>
    </>
  );
}
