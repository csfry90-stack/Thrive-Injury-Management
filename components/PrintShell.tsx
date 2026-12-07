import { Brand } from "./Brand";
import { PrintButton } from "./PrintButton";

export function PrintShell({ back, children, toolbar }: { back: string; children: React.ReactNode; toolbar?: React.ReactNode }) {
  return (
    <div className="print-wrap">
      <div className="print-toolbar no-print">
        <a className="back" href={back}>← Back to the case</a>
        <div className="form-actions">
          {toolbar}
          <PrintButton />
        </div>
      </div>
      <article className="paper">
        <header className="paper-head">
          <Brand tagline print />
        </header>
        {children}
      </article>
    </div>
  );
}
