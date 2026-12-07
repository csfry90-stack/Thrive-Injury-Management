import { PLANS, PLAN_ORDER, money } from "@/lib/membership";
import type { Employer } from "@/lib/types";

// Membership plan fields for the add and edit employer forms (Thrive only).
export function MembershipFields({ e }: { e?: Employer }) {
  return (
    <>
      <div className="field">
        <label htmlFor="em">Membership</label>
        <select id="em" name="membership" defaultValue={e?.membership ?? "up_to_30"}>
          {PLAN_ORDER.map((p) => {
            const plan = PLANS[p];
            return (
              <option key={p} value={p}>
                {plan.label}
                {plan.monthly ? ` (${money(plan.monthly)} a month, ${plan.hours} h)` : ""}
              </option>
            );
          })}
        </select>
      </div>
      <div className="field">
        <label htmlFor="eh">Hours included a month</label>
        <input id="eh" name="included_hours" type="number" min="0" max="200" step="0.5" defaultValue={e ? String(e.included_hours) : ""} placeholder="Plan default" />
      </div>
      <div className="field">
        <label htmlFor="ems">Member since</label>
        <input id="ems" name="membership_since" type="date" defaultValue={e?.membership_since ?? ""} />
      </div>
    </>
  );
}
