import { PREVENTION_TABS, PreventionView, type PreventionTab } from "@/components/prevention/PreventionView";
import { requireEmployer } from "@/lib/auth";
import { loadPrevention } from "@/lib/data";

export const metadata = { title: "Prevention" };

export default async function EmployerPreventionPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { employer } = await requireEmployer();
  const { tab } = await searchParams;
  const data = await loadPrevention(employer.id, false);
  const t = (PREVENTION_TABS.some(([k]) => k === tab) ? tab : "overview") as PreventionTab;
  return <PreventionView employer={employer} data={data} tab={t} isAdmin={false} />;
}
