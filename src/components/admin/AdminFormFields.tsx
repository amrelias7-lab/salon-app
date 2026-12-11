"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";
import type { AdminActionStatus } from "@/lib/admin/action-state";

export function adminInputClass(hasError: boolean): string {
  return `block min-h-11 w-full rounded-xl border bg-surface-raised px-3 py-2 text-base text-ink placeholder:text-muted disabled:opacity-60 ${
    hasError ? "border-red-600" : "border-line"
  }`;
}

/** قيمة aria-describedby للحقل بحسب وجود التلميح والخطأ */
export function describedBy(
  id: string,
  hasHint: boolean,
  hasError: boolean,
): string | undefined {
  const ids = [hasHint ? `${id}-hint` : null, hasError ? `${id}-error` : null]
    .filter((value): value is string => value !== null)
    .join(" ");
  return ids === "" ? undefined : ids;
}

export function AdminField({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-ink">
        {label}
      </label>
      {children}
      {hint ? (
        <p id={`${id}-hint`} className="text-xs text-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-sm text-red-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function AdminSubmitButton({
  children,
  pendingLabel,
}: {
  children: ReactNode;
  pendingLabel: string;
}) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex min-h-11 items-center justify-center rounded-xl bg-brand px-6 text-sm font-bold text-brand-contrast hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
    >
      {pending ? pendingLabel : children}
    </button>
  );
}

export function AdminFormAlert({
  status,
  message,
}: {
  status: AdminActionStatus;
  message: string | null;
}) {
  if (status === "idle" || !message) {
    return null;
  }

  const isError = status === "error";

  return (
    <div
      role={isError ? "alert" : "status"}
      className={`rounded-xl border px-4 py-3 text-sm ${
        isError
          ? "border-red-300 bg-red-50 text-red-800"
          : "border-green-300 bg-green-50 text-green-800"
      }`}
    >
      {message}
    </div>
  );
}