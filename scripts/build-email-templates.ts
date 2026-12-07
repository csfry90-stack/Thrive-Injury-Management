// Builds the Supabase sign-in email templates from the shared layout.
// Run: node scripts/build-email-templates.ts [logo-url]  (default: the portal's own logo PNG)
// Then paste each file into Supabase > Authentication > Emails.
import { writeFileSync } from "node:fs";
import { button, h1, layout, p } from "../lib/email-layout.ts";

const logo = process.argv[2] || "{{ .SiteURL }}/brand/thrive-logo-800.png";
const link = (type: string) => `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=${type}&next=/set-password`;

const invite = layout({
  logoUrl: logo,
  preheader: "Your Thrive client portal account is ready to set up.",
  body:
    h1("Welcome to the Thrive client portal") +
    p("Thrive Injury Management &amp; Prevention has set up a client portal account for you. In the portal you can follow your workers' claims and return to work, see documents we share with you, and message us.") +
    p("Use the button below to choose your password. You'll then set up a sign-in code on an authenticator app, such as Google Authenticator or Microsoft Authenticator, to keep your account secure.") +
    button(link("invite"), "Set up my account") +
    p("This link works once and expires after 24 hours. If it has expired, contact Thrive and we'll send a new one.", true),
  footerNote: "If you weren't expecting this email, you can ignore it.",
});

const recovery = layout({
  logoUrl: logo,
  preheader: "Choose a new password for your Thrive client portal account.",
  body:
    h1("Reset your password") +
    p("Someone asked to reset the password for your Thrive client portal account. Use the button below to choose a new one.") +
    button(link("recovery"), "Choose a new password") +
    p("This link works once and expires after an hour.", true),
  footerNote: "If you didn't ask for this, you can ignore this email. Your password won't change.",
});

writeFileSync(new URL("../supabase/templates/invite.html", import.meta.url), invite);
writeFileSync(new URL("../supabase/templates/recovery.html", import.meta.url), recovery);
console.log("Wrote supabase/templates/invite.html and recovery.html" + ` with logo ${logo}`);
