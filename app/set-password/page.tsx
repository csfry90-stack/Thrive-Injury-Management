import { redirect } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/ActionForm";
import { AuthCard } from "@/components/AuthCard";
import { createClient } from "@/lib/supabase/server";
import { setPassword } from "../auth-actions";

export const metadata = { title: "Choose a password" };

export default async function SetPasswordPage() {
  const supabase = await createClient();
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  // Someone who already has an authenticator must use it before changing their password.
  if (aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2") redirect("/mfa?next=/set-password");
  return (
    <AuthCard title="Choose a password" intro="At least 12 characters, with upper and lower case letters and a number.">
      <ActionForm action={setPassword} className="stack" resetOnSuccess={false}>
        <div className="field">
          <label htmlFor="password">New password</label>
          <input id="password" name="password" type="password" autoComplete="new-password" minLength={12} required />
        </div>
        <div className="field">
          <label htmlFor="confirm">Type it again</label>
          <input id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={12} required />
        </div>
        <SubmitButton>Save password</SubmitButton>
      </ActionForm>
    </AuthCard>
  );
}
