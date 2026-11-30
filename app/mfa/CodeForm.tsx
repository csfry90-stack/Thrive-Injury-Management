import { ActionForm, SubmitButton } from "@/components/ActionForm";
import { verifyCode } from "../auth-actions";

export function CodeForm({ factorId, next }: { factorId: string; next: string }) {
  return (
    <ActionForm action={verifyCode} className="stack" resetOnSuccess={false}>
      <input type="hidden" name="factorId" value={factorId} />
      <input type="hidden" name="next" value={next} />
      <div className="field">
        <label htmlFor="code">6-digit code</label>
        <input id="code" name="code" className="code-input" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} required autoFocus />
      </div>
      <SubmitButton>Continue</SubmitButton>
    </ActionForm>
  );
}
