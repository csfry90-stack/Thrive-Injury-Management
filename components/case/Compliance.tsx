import { complianceFor } from "@/lib/compliance";
import type { LoadedCase } from "@/lib/data";

const PILL = { ok: ["p-good", "On track"], due: ["p-warn", "Coming up"], overdue: ["p-warn", "Needs action"], info: ["p-mute", "Rule"] } as const;

export function CompliancePanel({ data, isAdmin }: { data: LoadedCase; isAdmin: boolean }) {
  const items = complianceFor(data.c, data.certs, data.programs);
  if (!items.length) return null;
  return (
    <section className="panel">
      <h2>WA compliance dates</h2>
      <div className="list">
        {items.map((i) => (
          <div className="row" key={i.key}>
            <span className={`pill ${PILL[i.status][0]}`}>{i.status === "overdue" ? "Overdue" : PILL[i.status][1]}</span>
            <div className="grow">
              <b>{i.label}</b>
              <small>{i.detail}</small>
            </div>
          </div>
        ))}
      </div>
      <p className="fine muted" style={{ margin: "10px 0 0" }}>
        {isAdmin
          ? "Worked out from the case dates, certificates and programs, using WorkCover WA's employer guidance. Record the first day of incapacity on the case for an exact 12-month date."
          : "These are your obligations as the employer under WA workers compensation law, worked out from this case. Thrive will remind you as dates come up. They're a guide, not legal advice."}
      </p>
    </section>
  );
}
