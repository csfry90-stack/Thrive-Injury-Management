import { AuthCard } from "@/components/AuthCard";
import { createClient } from "@/lib/supabase/server";
import { CodeForm } from "./CodeForm";
import { EnrollTotp } from "./EnrollTotp";

export const metadata = { title: "Sign-in code" };
export const dynamic = "force-dynamic";

export default async function MfaPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next: rawNext } = await searchParams;
  const next = rawNext?.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/";
  const supabase = await createClient();
  const { data } = await supabase.auth.mfa.listFactors();
  const verified = data?.totp?.[0];

  if (verified) {
    return (
      <AuthCard title="Enter your code" intro="Open your authenticator app and enter the code shown for Thrive Client Portal.">
        <CodeForm factorId={verified.id} next={next} />
        <p className="fine muted" style={{ margin: 0 }}>Lost your phone? Contact Cam at Thrive to reset your sign-in code.</p>
        <form action="/auth/signout" method="post">
          <button className="btn link">Sign out</button>
        </form>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Set up your sign-in code"
      intro="Thrive's portal holds health information, so every sign-in needs a code from an authenticator app as well as your password."
    >
      <ol style={{ margin: 0, paddingLeft: 18, fontSize: ".9rem" }}>
        <li>Install an authenticator app on your phone, such as Microsoft Authenticator or Google Authenticator.</li>
        <li>In the app, add an account and scan this code.</li>
        <li>Enter the 6-digit code the app shows.</li>
      </ol>
      <EnrollTotp next={next} />
      <form action="/auth/signout" method="post">
        <button className="btn link">Sign out</button>
      </form>
    </AuthCard>
  );
}
