import { notFound } from "next/navigation";
import { CASE_TABS, CaseView, type CaseTab } from "@/components/case/CaseView";
import { requireThrive } from "@/lib/auth";
import { loadCase } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

export default async function AdminCasePage({
  params,
  searchParams,
}: {
  params: Promise<{ ref: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  await requireThrive();
  const [{ ref }, { tab }] = await Promise.all([params, searchParams]);
  const [data, templates] = await Promise.all([
    loadCase(ref, true),
    createClient().then((s) => s.from("letter_templates").select("id, name").order("name")),
  ]);
  if (!data) notFound();
  const t = (tab === "thrive" || CASE_TABS.some(([k]) => k === tab) ? tab : "overview") as CaseTab;
  return <CaseView data={data} tab={t} isAdmin templates={templates.data ?? []} />;
}
