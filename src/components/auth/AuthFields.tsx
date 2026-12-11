// src/components/auth/AuthFields.tsx
"use client";

import { useId, useState, type ReactNode } from "react";

export const inputClassName =
  "w-full rounded-xl border border-line bg-surface-raised px-4 py-3 text-base text-ink placeholder:text-muted/70 aria-invalid:border-red-600";

type FieldFrameProps = {
  id: string;
  label: string;
  error: string | undefined;
  hint: string | undefined;
  children: ReactNode;
};

function FieldFrame({ id, label, error, hint, children }: FieldFrameProps) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-ink">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-message`} className="text-sm text-red-700">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-message`} className="text-sm text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

type NameFieldProps = {
  defaultValue: string;
  error?: string;
};

export function NameField({ defaultValue, error }: NameFieldProps) {
  const id = useId();
  return (
    <FieldFrame id={id} label="الاسم الكامل" error={error} hint={undefined}>
      <input
        id={id}
        name="fullName"
        type="text"
        defaultValue={defaultValue}
        autoComplete="name"
        placeholder="اسمك كما تحب أن يظهر"
        className={inputClassName}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-message` : undefined}
      />
    </FieldFrame>
  );
}

type PhoneFieldProps = {
  defaultValue: string;
  error?: string;
};

export function PhoneField({ defaultValue, error }: PhoneFieldProps) {
  const id = useId();
  const hint = "رقم هاتفك هو اسم الدخول الخاص بك.";
  return (
    <FieldFrame id={id} label="رقم الهاتف" error={error} hint={hint}>
      <input
        id={id}
        name="phone"
        type="tel"
        inputMode="tel"
        dir="ltr"
        defaultValue={defaultValue}
        autoComplete="username"
        placeholder="رقم الهاتف"
        className={`${inputClassName} text-right`}
        aria-invalid={error ? true : undefined}
        aria-describedby={`${id}-message`}
      />
    </FieldFrame>
  );
}

type PasswordFieldProps = {
  autoComplete: "current-password" | "new-password";
  error?: string;
  hint?: string;
};

export function PasswordField({ autoComplete, error, hint }: PasswordFieldProps) {
  const id = useId();
  const [visible, setVisible] = useState(false);

  return (
    <FieldFrame id={id} label="كلمة المرور" error={error} hint={hint}>
      <div className="relative">
        <input
          id={id}
          name="password"
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          className={`${inputClassName} pe-20`}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? `${id}-message` : undefined}
        />
        <button
          type="button"
          onClick={() => setVisible((current) => !current)}
          aria-pressed={visible}
          className="absolute inset-y-0 end-2 my-auto h-9 rounded-lg px-3 text-sm font-medium text-brand"
        >
          {visible ? "إخفاء" : "إظهار"}
        </button>
      </div>
    </FieldFrame>
  );
}

type SubmitButtonProps = {
  pending: boolean;
  pendingLabel: string;
  children: ReactNode;
};

export function SubmitButton({ pending, pendingLabel, children }: SubmitButtonProps) {
  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending}
      className="w-full rounded-xl bg-brand px-4 py-3 text-base font-bold text-brand-contrast hover:bg-brand-strong disabled:cursor-not-allowed disabled:opacity-60"
    >
      {pending ? pendingLabel : children}
    </button>
  );
}

export function FormAlert({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
    >
      {message}
    </div>
  );
}