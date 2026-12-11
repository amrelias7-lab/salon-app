// شكل نتيجة موحّد لكل Server Actions الإدارية (يُستعمل مع useActionState).
// ملف نقي: يصلح للخادم والمتصفح، وليس فيه "use server".

export type AdminActionStatus = "idle" | "success" | "error";

export type AdminActionState<TField extends string = string> = {
  status: AdminActionStatus;
  /** رسالة عربية عامة للنجاح أو الخطأ، أو null */
  message: string | null;
  /** أخطاء لكل حقل (المفتاح اسم الحقل) */
  fieldErrors: Partial<Record<TField, string>>;
  /** قيم النصوص لإعادة ملء النموذج (لا تُعاد فيها كلمات المرور أبداً) */
  values: Partial<Record<TField, string>>;
};

export const ADMIN_GENERIC_ERROR_MESSAGE =
  "تعذّر تنفيذ العملية. حاول مرة أخرى.";

export function initialAdminActionState<
  TField extends string = string,
>(): AdminActionState<TField> {
  return { status: "idle", message: null, fieldErrors: {}, values: {} };
}

export function adminActionSuccess<TField extends string = string>(
  message: string,
  values: Partial<Record<TField, string>> = {},
): AdminActionState<TField> {
  return { status: "success", message, fieldErrors: {}, values };
}

export function adminActionError<TField extends string = string>(
  message: string,
  options: {
    fieldErrors?: Partial<Record<TField, string>>;
    values?: Partial<Record<TField, string>>;
  } = {},
): AdminActionState<TField> {
  return {
    status: "error",
    message,
    fieldErrors: options.fieldErrors ?? {},
    values: options.values ?? {},
  };
}