// src/components/auth/SignupForm.tsx
"use client";

import { useActionState } from "react";
import {
  FormAlert,
  NameField,
  PasswordField,
  PhoneField,
  SubmitButton,
} from "@/components/auth/AuthFields";
import { signupAction } from "@/lib/auth/actions";
import { INITIAL_AUTH_FORM_STATE } from "@/lib/auth/form-state";
import { PASSWORD_MIN_LENGTH } from "@/lib/auth/credentials";

type SignupFormProps = {
  next: string | null;
};

export function SignupForm({ next }: SignupFormProps) {
  const [state, formAction, pending] = useActionState(
    signupAction,
    INITIAL_AUTH_FORM_STATE,
  );

  return (
    <form action={formAction} className="space-y-4" noValidate>
      {next ? <input type="hidden" name="next" value={next} /> : null}
      {state.error ? <FormAlert message={state.error} /> : null}
      <NameField
        defaultValue={state.values.fullName}
        error={state.fieldErrors.fullName}
      />
      <PhoneField
        defaultValue={state.values.phone}
        error={state.fieldErrors.phone}
      />
      <PasswordField
        autoComplete="new-password"
        error={state.fieldErrors.password}
        hint={`${PASSWORD_MIN_LENGTH} أحرف على الأقل.`}
      />
      <SubmitButton pending={pending} pendingLabel="جارٍ إنشاء الحساب…">
        إنشاء الحساب
      </SubmitButton>
    </form>
  );
}