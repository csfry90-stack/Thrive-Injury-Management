"use server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const TYPES: EmailOtpType[] = ["invite", "recovery", "email", "signup", "magiclink", "email_change"];

// The one-time token is only used when the person presses the button, so mail
// scanners and link previews that open the email link can't use it up first.
export async function confirmLink(f: FormData) {
  const token_hash = String(f.get("token_hash") ?? "");
  const type = String(f.get("type") ?? "") as EmailOtpType;
  const nextParam = String(f.get("next") ?? "/");
  const next = nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/";
  if (token_hash && TYPES.includes(type)) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash });
    if (!error) redirect(next);
    console.error("[auth/confirm]", error.message);
  }
  redirect("/login?reason=link");
}
