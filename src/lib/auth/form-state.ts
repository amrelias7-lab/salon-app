// src/lib/auth/form-state.ts
// نوع حالة نماذج الدخول والتسجيل وقيمتها الابتدائية.
// ملف مستقل لأن ملف "use server" لا يجوز أن يصدّر ثوابت.

export type AuthFormField = "fullName" | "phone" | "password";

export type AuthFormState = {
  /** رسالة عامة للنموذج كله، أو null. */
  error: string | null;
  /** رسائل خاصة بحقول محددة. */
  fieldErrors: Partial<Record<AuthFormField, string>>;
  /** القيم التي يُعاد ملؤها بعد الخطأ. كلمة المرور لا تُعاد أبداً. */
  values: { fullName: string; phone: string };
};

export const INITIAL_AUTH_FORM_STATE: AuthFormState = {
  error: null,
  fieldErrors: {},
  values: { fullName: "", phone: "" },
};