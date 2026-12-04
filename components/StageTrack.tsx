import { STAGES } from "@/lib/format";

export function StageTrack({ stage }: { stage: number }) {
  return (
    <div className="stages" role="list" aria-label={`Claim stage: ${STAGES[stage]}`}>
      {STAGES.map((n, i) => (
        <div key={n} role="listitem" className={`stage ${i < stage ? "done" : i === stage ? "now" : ""}`}>
          <div className="bar" />
          <span>{n}</span>
        </div>
      ))}
    </div>
  );
}
