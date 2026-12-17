"use client";

import { createContext, startTransition, useActionState, useContext, useEffect, useRef, type FormEvent, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import type { ActionResult } from "@/server/actions";
import { useT } from "@/lib/i18n/client";

type Action = (state: ActionResult, fd: FormData) => Promise<ActionResult>;

const Pending = createContext(false);

/**
 * Submit through onSubmit instead of `action={...}`: React resets a form after an action
 * runs, which would wipe what the user typed when the server answers with an error.
 */
export function submitWithoutReset(e: FormEvent<HTMLFormElement>, run: (fd: FormData) => void) {
  e.preventDefault();
  const submitter = (e.nativeEvent as SubmitEvent).submitter;
  const fd = new FormData(e.currentTarget, submitter);
  startTransition(() => run(fd));
}

/** A form bound to a server action that returns { error | message }. */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess = false,
  onSuccess,
}: {
  action: Action;
  children: ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
  onSuccess?: () => void;
}) {
  const t = useT();
  const [state, formAction, pending] = useActionState(action, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) {
      if (resetOnSuccess) ref.current?.reset();
      onSuccess?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  return (
    <form ref={ref} onSubmit={(e) => submitWithoutReset(e, formAction)} className={className}>
      <Pending.Provider value={pending}>{children}</Pending.Provider>
      {state.error && <p className="mt-2 text-sm text-red-700" role="alert">{t(state.error)}</p>}
      {state.ok && state.message && <p className="mt-2 text-sm text-emerald-700">{t(state.message)}</p>}
    </form>
  );
}

export function SubmitButton({ children, className = "btn-primary" }: { children: ReactNode; className?: string }) {
  const { pending: formPending } = useFormStatus();
  const pending = useContext(Pending) || formPending;
  const t = useT();
  return (
    <button type="submit" disabled={pending} className={className}>
      {pending ? t("Saving…") : children}
    </button>
  );
}

/** A small form that posts to a void server action, optionally asking first. */
export function ConfirmButton({
  action,
  fields,
  children,
  confirmText,
  className = "btn-ghost",
}: {
  action: (fd: FormData) => Promise<void>;
  fields: Record<string, string>;
  children: ReactNode;
  confirmText?: string;
  className?: string;
}) {
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (confirmText && !window.confirm(confirmText)) e.preventDefault();
      }}
    >
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <button type="submit" className={className}>
        {children}
      </button>
    </form>
  );
}
