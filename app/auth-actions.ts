"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/components/ActionForm";

const safeNext = (v: FormDataEntryValue | null) => {
  const s = String(v || "");
  return s.startsWith("/") && !s.startsWith("//") ? s : "/";
};

export async function signIn(_: ActionResult, form: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: String(form.get("email") || "").trim(),
    password: String(form.get("password") || ""),
  });
  if (error) return { error: "That email and password don't match an account. Check them and try again." };
  redirect("/mfa");
}

export async function verifyCode(_: ActionResult, form: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const factorId = String(form.get("factorId") || "");
  const code = String(form.get("code") || "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return { error: "Enter the 6-digit code from your authenticator app." };
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
  if (error) return { error: "That code didn't work. Codes change every 30 seconds, so try the newest one." };
  redirect(safeNext(form.get("next")));
}

export async function sendReset(_: ActionResult, form: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const email = String(form.get("email") || "").trim();
  if (!email) return { error: "Enter your work email." };
  await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/auth/confirm?next=/set-password`,
  });
  // Same answer either way, so the form can't be used to find out who has an account.
  return { ok: "If that email has a portal account, a reset link is on its way. It expires in an hour." };
}

export async function setPassword(_: ActionResult, form: FormData): Promise<ActionResult> {
  const password = String(form.get("password") || "");
  if (password.length < 12) return { error: "Use at least 12 characters." };
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password))
    return { error: "Include upper and lower case letters and at least one number." };
  if (password !== String(form.get("confirm") || "")) return { error: "The two passwords don't match." };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: error.message };
  redirect("/mfa");
}

// Starts authenticator set-up. Called from the browser once, so a page refresh
// after scanning doesn't silently swap the code the person has already scanned.
export async function startEnrollment(): Promise<{ factorId: string; qr: string; secret: string } | { error: string }> {
  const supabase = await createClient();
  const { data } = await supabase.auth.mfa.listFactors();
  if (data?.totp?.length) return { error: "already-enrolled" };
  for (const f of data?.all ?? []) {
    if (f.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: f.id });
  }
  const { data: enrolled, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    issuer: "Thrive Client Portal",
    friendlyName: `Authenticator ${Date.now()}`,
  });
  if (error || !enrolled) return { error: "We couldn't start the set-up. Refresh the page to try again." };
  return { factorId: enrolled.id, qr: enrolled.totp.qr_code, secret: enrolled.totp.secret };
}
