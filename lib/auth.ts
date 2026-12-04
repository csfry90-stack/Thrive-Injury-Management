import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { createClient } from "./supabase/server";
import type { Employer, Profile } from "./types";

// The signed-in person's profile. The proxy has already required both sign-in factors.
export const getProfile = cache(async (): Promise<Profile | null> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
  return (data as Profile) ?? null;
});

export async function requireThrive() {
  const p = await getProfile();
  if (!p || p.role !== "thrive_admin") notFound();
  return p;
}

export async function requireEmployer(): Promise<{ profile: Profile; employer: Employer }> {
  const p = await getProfile();
  if (!p) redirect("/");
  if (p.role === "thrive_admin") redirect("/admin");
  const supabase = await createClient();
  const { data } = await supabase.from("employers").select("*").eq("id", p.employer_id!).single();
  return { profile: p, employer: data as Employer };
}
