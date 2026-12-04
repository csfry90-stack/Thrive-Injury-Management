"use client";
import { useActionState, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";

export type ActionResult = { ok?: string; error?: string } | null;
type Action = (prev: ActionResult, form: FormData) => Promise<ActionResult>;

export function SubmitButton({ children, className = "btn primary" }: { children: React.ReactNode; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button className={className} disabled={pending} aria-busy={pending}>
      {children}
    </button>
  );
}

// A form that runs a server action and shows its result. Clears itself on success.
export function ActionForm({
  action,
  children,
  className,
  style,
  resetOnSuccess = true,
}: {
  action: Action;
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  resetOnSuccess?: boolean;
}) {
  const [state, formAction] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok && resetOnSuccess) ref.current?.reset();
  }, [state, resetOnSuccess]);
  return (
    <form ref={ref} action={formAction} className={className} style={style}>
      {children}
      {state?.error ? (
        <p className="alert err" role="alert">
          {state.error}
        </p>
      ) : null}
      {state?.ok ? (
        <p className="alert ok" role="status">
          {state.ok}
        </p>
      ) : null}
    </form>
  );
}
