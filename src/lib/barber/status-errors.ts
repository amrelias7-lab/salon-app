import type { BarberStatusTarget } from "@/lib/barber/status-transitions";

/**
 * رموز القاعدة التي يترجمها تغيير حالة الموعد من لوحة الحلاق (5C).
 * الرموز تُرفع نصاً حرفياً فتصل في `error.message`، والرمز 42501 (رفض RLS) يُعامل كـ not_allowed.
 */
export const STATUS_ERROR_CODES = [
  "invalid_status_transition",
  "appointment_finalized",
  "not_allowed",
  "protected_appointment_columns",
] as const;

export type StatusErrorCode = (typeof STATUS_ERROR_CODES)[number];

export const STATUS_ERROR_MESSAGES: Record<StatusErrorCode, string> = {
  invalid_status_transition:
    "لا يمكن نقل الموعد إلى هذه الحالة من حالته الحالية.",
  appointment_finalized:
    "هذا الموعد وصل إلى حالة نهائية ولا يمكن تغييرها من لوحة الحلاق.",
  not_allowed: "لا تملك صلاحية تغيير حالة هذا الموعد.",
  protected_appointment_columns:
    "رفضت القاعدة التعديل لأنه يمسّ بيانات محمية في الموعد.",
};

export const STATUS_GENERIC_ERROR_MESSAGE =
  "تعذّر تغيير حالة الموعد. حاول مرة أخرى.";

export const STATUS_INVALID_REQUEST_MESSAGE = "طلب غير صالح.";

export const STATUS_NOT_FOUND_MESSAGE = "هذا الموعد غير موجود.";

export const STATUS_ALREADY_MESSAGE = "الموعد بهذه الحالة بالفعل.";

export const STATUS_CHANGED_MESSAGE =
  "تغيّرت حالة هذا الموعد قبل حفظ طلبك. حُدِّثت الصفحة بآخر حالة.";

/** لم يتعدّل أي صف رغم أن الحالة لم تتغيّر: يُرجَّح أن RLS رفضت التعديل بصمت. */
export const STATUS_SILENT_DENIAL_MESSAGE =
  "لم يُحفظ التغيير: القاعدة لم تعدّل أي موعد رغم أن حالته لم تتغيّر، ويُرجَّح أن سياسة الصلاحيات (RLS) رفضت التعديل بصمت.";

export const STATUS_SUCCESS_MESSAGES: Record<BarberStatusTarget, string> = {
  arrived: "سُجّل حضور الزبون.",
  completed: "سُجّل الموعد مكتملاً.",
  no_show: "سُجّل أن الزبون لم يحضر.",
  cancelled: "أُلغي الموعد.",
};

export type BarberStatusResult = {
  status: "success" | "error";
  message: string;
};

export function statusSuccess(message: string): BarberStatusResult {
  return { status: "success", message };
}

export function statusError(message: string): BarberStatusResult {
  return { status: "error", message };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** يستخرج رمز الخطأ المعروف من خطأ Supabase، أو null إن لم يُعرف. */
export function getStatusErrorCode(error: unknown): StatusErrorCode | null {
  if (!isRecord(error)) return null;

  const message = typeof error.message === "string" ? error.message : "";
  for (const code of STATUS_ERROR_CODES) {
    if (message.includes(code)) return code;
  }

  if (error.code === "42501") return "not_allowed";
  return null;
}

export function getStatusErrorMessage(error: unknown): string {
  const code = getStatusErrorCode(error);
  return code ? STATUS_ERROR_MESSAGES[code] : STATUS_GENERIC_ERROR_MESSAGE;
}