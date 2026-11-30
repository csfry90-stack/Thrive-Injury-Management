import { notFound } from "next/navigation";
import { CASE_TABS, CaseView, type CaseTab } from "@/components/case/CaseView";
import { requireEmployer } from "@/lib/auth";
import { loadCase } from "@/lib/data";

export default async function EmployerCasePage({
  params,
  searchParams,
}: {
  params: Promise<{ ref: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  await requireEmployer();
  const [{ ref }, { tab }] = await Promise.all([params, searchParams]);
  const data = await loadCase(ref, false);
  if (!data) notFound();
  const t = (CASE_TABS.some(([k]) => k === tab) ? tab : "overview") as CaseTab;
  return <CaseView data={data} tab={t} isAdmin={false} />;
}
