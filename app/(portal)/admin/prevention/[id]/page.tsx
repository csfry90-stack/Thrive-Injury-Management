import { notFound } from "next/navigation";
import { PREVENTION_TABS, PreventionView, type PreventionTab } from "@/components/prevention/PreventionView";
import { requireThrive } from "@/lib/auth";
import { loadPrevention } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import type { Employer } from "@/lib/types";

export const metadata = { title: "Prevention" };

export default async function AdminPreventionPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  await requireThrive();
  const [{ id }, { tab }] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const { data: employer } = await supabase.from("employers").select("*").eq("id", id).maybeSingle();
  if (!employer) notFound();
  const data = await loadPrevention(id, true);
  const t = (PREVENTION_TABS.some(([k]) => k === tab) ? tab : "overview") as PreventionTab;
  return <PreventionView employer={employer as Employer} data={data} tab={t} isAdmin />;
}
