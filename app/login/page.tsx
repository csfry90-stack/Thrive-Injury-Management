import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/ActionForm";
import { AuthCard } from "@/components/AuthCard";
import { Icon } from "@/components/Icon";
import { signIn } from "../auth-actions";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ reason?: string }> }) {
  const { reason } = await searchParams;
  return (
    <AuthCard
      title="Sign in"
      intro="See your injured workers' progress and what Thrive needs from you."
    >
      {reason === "timeout" ? <p className="alert ok">You were signed out after a period of inactivity. Sign in again to continue.</p> : null}
      {reason === "link" ? <p className="alert err">That link has expired or was already used. If it was an invite, ask Thrive to send it again. If you were resetting your password, use "Forgot password" below.</p> : null}
      <ActionForm action={signIn} className="stack" resetOnSuccess={false}>
        <div className="field">
          <label htmlFor="email">Work email</label>
          <input id="email" name="email" type="email" autoComplete="username" required />
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <input id="password" name="password" type="password" autoComplete="current-password" required />
        </div>
        <SubmitButton>Sign in</SubmitButton>
      </ActionForm>
      <Link href="/forgot-password" className="fine muted">Forgot your password?</Link>
      <div className="lock">
        <Icon name="lock" />
        <span>After your password you'll enter a code from your authenticator app.</span>
      </div>
      <p className="fine">Accounts are set up by Thrive. Each employer only sees its own workers.</p>
      <p className="contact">Need access? Cameron Fry · 0458 026 283 · cam@thriveinjurymanagement.com.au</p>
    </AuthCard>
  );
}
