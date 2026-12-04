"use client";
import { useEffect, useState } from "react";
import { startEnrollment } from "../auth-actions";
import { CodeForm } from "./CodeForm";

export function EnrollTotp({ next }: { next: string }) {
  const [state, setState] = useState<Awaited<ReturnType<typeof startEnrollment>> | null>(null);
  useEffect(() => {
    let live = true;
    startEnrollment().then((r) => {
      if (!live) return;
      if ("error" in r && r.error === "already-enrolled") window.location.reload();
      else setState(r);
    });
    return () => {
      live = false;
    };
  }, []);

  if (!state) return <p className="muted">Preparing your set-up code…</p>;
  if ("error" in state) return <p className="alert err">{state.error}</p>;
  return (
    <>
      <div className="qr">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={state.qr} alt="QR code to add Thrive Client Portal to your authenticator app" />
      </div>
      <details>
        <summary className="fine muted">Can't scan it? Enter this key instead</summary>
        <p className="secret">{state.secret}</p>
      </details>
      <CodeForm factorId={state.factorId} next={next} />
    </>
  );
}
