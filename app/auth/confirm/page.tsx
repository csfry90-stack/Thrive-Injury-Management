import { AuthCard } from "@/components/AuthCard";
import { SubmitButton } from "@/components/ActionForm";
import { confirmLink } from "./actions";

export const metadata = { title: "Continue" };

// Landing point for invite and password reset links. It shows a button rather
// than using the link straight away: some email security scanners open every
// link in an email, which would otherwise use up the one-time link.
export default async function ConfirmPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { token_hash = "", type = "", next = "/" } = await searchParams;
  const invite = type === "invite";
  return (
    <AuthCard
      title={invite ? "Set up your account" : "Choose a new password"}
      intro={invite ? "Welcome to the Thrive client portal. Continue to choose your password." : "Continue to choose a new password for your Thrive client portal account."}
    >
      <form action={confirmLink} className="stack">
        <input type="hidden" name="token_hash" value={token_hash} />
        <input type="hidden" name="type" value={type} />
        <input type="hidden" name="next" value={next} />
        <SubmitButton>Continue</SubmitButton>
      </form>
    </AuthCard>
  );
}
