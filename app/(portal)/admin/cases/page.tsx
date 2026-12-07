import { CaseTable } from "@/components/CaseTable";
import { requireThrive } from "@/lib/auth";
import { listCases, nextMeetings } from "@/lib/data";
import { monthStartPerth } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "All cases" };

export default async function AllCases({ searchParams }: { searchParams: Promise<{ employer?: string; show?: string }> }) {
  await requireThrive();
  const { employer, show } = await searchParams;
  const supabase = await createClient();
  const [cases, next, employers, time] = await Promise.all([
    listCases(employer || undefined),
    nextMeetings(),
    supabase.from("employers").select("id, name").order("name"),
    supabase.from("time_entries").select("case_id, hours").gte("worked_on", monthStartPerth()),
  ]);
  const hrs = new Map<string, number>();
  for (const t of time.data ?? []) if (t.case_id) hrs.set(t.case_id, (hrs.get(t.case_id) ?? 0) + Number(t.hours));
  const rows = show === "closed" ? cases.filter((k) => k.stage === 6) : show === "all" ? cases : cases.filter((k) => k.stage < 6);
  return (
    <>
      <div className="head">
        <div>
          <div className="label">Thrive admin</div>
          <h1>All cases</h1>
        </div>
        <form className="form-actions" method="get">
          <select name="employer" defaultValue={employer ?? ""} className="sel" aria-label="Filter by employer">
            <option value="">All employers</option>
            {(employers.data ?? []).map((e) => (
              <option key={e.id} value={e.id}>{e.name}</option>
            ))}
          </select>
          <select name="show" defaultValue={show ?? "open"} className="sel" aria-label="Open or closed">
            <option value="open">Open cases</option>
            <option value="closed">Closed cases</option>
            <option value="all">All cases</option>
          </select>
          <button className="btn">Filter</button>
        </form>
      </div>
      <section className="panel">
        <CaseTable cases={rows} hrefBase="/admin/cases" next={next} showEmployer hoursThisMonth={hrs} />
      </section>
    </>
  );
}
