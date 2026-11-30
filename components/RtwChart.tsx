import type { RtwWeek } from "@/lib/types";

// Worked weeks are solid, planned weeks hatched. The latest worked week is outlined.
export function RtwChart({ weeks, fullHours }: { weeks: RtwWeek[]; fullHours: number }) {
  if (!weeks.length) {
    return <p className="empty">No return to work plan yet. Thrive will set one up with you once the worker has some capacity.</p>;
  }
  const max = Math.max(fullHours, ...weeks.map((w) => Number(w.planned_hours_per_day)), 1);
  const lastWorked = Math.max(0, ...weeks.filter((w) => w.actual_hours_per_day != null).map((w) => w.week_no));
  const cols = { gridTemplateColumns: `repeat(${weeks.length},1fr)` };
  return (
    <>
      <div className="weeks" style={cols} role="img" aria-label={weeks.map((w) => `Week ${w.week_no}: ${w.actual_hours_per_day ?? w.planned_hours_per_day} hours a day${w.actual_hours_per_day == null ? " planned" : ""}`).join(". ")}>
        {weeks.map((w) => {
          const worked = w.actual_hours_per_day != null;
          const h = Number(worked ? w.actual_hours_per_day : w.planned_hours_per_day);
          return (
            <div key={w.id} className={`wk ${worked ? "" : "plan"} ${w.week_no === lastWorked ? "now" : ""}`}>
              <em>{h}</em>
              <div className="col" style={{ height: `${(h / max) * 100}%` }} />
            </div>
          );
        })}
      </div>
      <div className="wklab" style={cols} aria-hidden="true">
        {weeks.map((w) => (
          <span key={w.id}>Wk {w.week_no}</span>
        ))}
      </div>
      <div className="legend">
        <span>
          <i />
          Worked
        </span>
        <span>
          <i className="p" />
          Planned
        </span>
      </div>
    </>
  );
}
