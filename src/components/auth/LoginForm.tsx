// src/components/auth/LoginForm.tsx
"use client";

import { useActionState } from "react";
import {
  FormAlert,
  PasswordField,
  PhoneField,
  SubmitButton,
} from "@/components/auth/AuthFields";
import { loginAction } from "@/lib/auth/actions";
import { INITIAL_AUTH_FORM_STATE } from "@/lib/auth/form-state";

type LoginFormProps = {
  next: string | null;
};

export function LoginForm({ next }: LoginFormProps) {
  const [state, formAction, pending] = useActionState(
    loginAction,
    INITIAL_AUTH_FORM_STATE,
  );

  return (
    <form action={formAction} className="space-y-4" noValidate>
      {next ? <input type="hidden" name="next" value={next} /> : null}
      {state.error ? <FormAlert message={state.error} /> : null}
      <PhoneField
        defaultValue={state.values.phone}
        error={state.fieldErrors.phone}
      />
      <PasswordField
        autoComplete="current-password"
        error={state.fieldErrors.password}
      />
      <SubmitButton pending={pending} pendingLabel="جارٍ الدخول…">
        دخول
      </SubmitButton>
    </form>
  );
}