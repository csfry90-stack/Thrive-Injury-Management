import { STAGES, stagesFor } from "@/lib/format";

export function StageTrack({ stage, caseType }: { stage: number; caseType?: string }) {
  const steps = stagesFor(caseType ?? "claim");
  return (
    <div className="stages" role="list" aria-label={`Stage: ${STAGES[stage]}`}>
      {steps.map(({ i, label }) => (
        <div key={label} role="listitem" className={`stage ${i < stage ? "done" : i === stage ? "now" : ""}`}>
          <div className="bar" />
          <span>{label}</span>
        </div>
      ))}
    </div>
  );
}
