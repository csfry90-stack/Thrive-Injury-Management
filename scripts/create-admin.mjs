// Creates a Thrive admin account and emails them an invite.
// Usage (with the live project's values in the environment):
//   NEXT_PUBLIC_SUPABASE_URL=... SUPABASE_SECRET_KEY=... NEXT_PUBLIC_SITE_URL=... \
//   node scripts/create-admin.mjs cam@thriveinjurymanagement.com.au "Cam Fry"
import { createClient } from "@supabase/supabase-js";

const [email, name] = process.argv.slice(2);
if (!email || !name) {
  console.error('Usage: node scripts/create-admin.mjs <email> "<full name>"');
  process.exit(1);
}
const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SECRET_KEY: key, NEXT_PUBLIC_SITE_URL: site } = process.env;
if (!url || !key || !site) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY and NEXT_PUBLIC_SITE_URL first.");
  process.exit(1);
}
const supabase = createClient(url, key, { auth: { persistSession: false } });
const { data, error } = await supabase.auth.admin.inviteUserByEmail(email, {
  redirectTo: `${site}/auth/confirm?next=/set-password`,
});
if (error) throw error;
const { error: pErr } = await supabase
  .from("profiles")
  .insert({ id: data.user.id, full_name: name, email, role: "thrive_admin", job_title: "Thrive admin" });
if (pErr) {
  await supabase.auth.admin.deleteUser(data.user.id);
  throw pErr;
}
console.log(`Invite sent to ${email}. They choose a password, then set up an authenticator app.`);
