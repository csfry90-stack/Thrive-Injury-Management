import { CaseTable } from "@/components/CaseTable";
import { requireEmployer } from "@/lib/auth";
import { listCases, nextMeetings, pendingActions } from "@/lib/data";
import { isOffWork } from "@/lib/format";

export const metadata = { title: "Your cases" };

export default async function CasesPage() {
  const { employer } = await requireEmployer();
  const [cases, next, pending] = await Promise.all([listCases(), nextMeetings(), pendingActions()]);
  const open = cases.filter((k) => k.stage < 6);
  const off = open.filter(isOffWork).length;
  return (
    <>
      <div className="head">
        <div>
          <div className="label">{employer.name}</div>
          <h1>Your cases</h1>
        </div>
      </div>
      <div className="stats">
        <div className="stat"><span className="label">Open cases</span><b>{open.length}</b></div>
        <div className="stat"><span className="label">Working</span><b>{open.length - off}</b></div>
        <div className="stat"><span className="label">Off work</span><b>{off}</b></div>
        <div className="stat"><span className="label">Actions for you</span><b>{pending.length}</b></div>
      </div>
      <section className="panel">
        <CaseTable cases={cases} hrefBase="/cases" next={next} />
      </section>
    </>
  );
}
