import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/ActionForm";
import { AuthCard } from "@/components/AuthCard";
import { sendReset } from "../auth-actions";

export const metadata = { title: "Reset password" };

export default function ForgotPasswordPage() {
  return (
    <AuthCard title="Reset your password" intro="We'll email you a link to choose a new one.">
      <ActionForm action={sendReset} className="stack">
        <div className="field">
          <label htmlFor="email">Work email</label>
          <input id="email" name="email" type="email" autoComplete="username" required />
        </div>
        <SubmitButton>Send reset link</SubmitButton>
      </ActionForm>
      <Link href="/login" className="fine muted">Back to sign in</Link>
    </AuthCard>
  );
}
