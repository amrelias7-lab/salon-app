/**
 * رموز أخطاء إلغاء الحجز ورسائلها العربية (نقي، يصلح للخادم والمتصفح).
 * الرموز من triggers الحماية في القاعدة (القسم 1)، وتصل في `error.message` حرفياً.
 * ملف مستقل عن `errors.ts` لأن رموز الإلغاء غير رموز `book_appointment`.
 */

export const CANCEL_ERROR_CODES = [
  "cancellation_window_closed",
  "appointment_finalized",
  "invalid_status_transition",
  "clients_can_only_cancel",
  "not_allowed",
] as const;

export type CancelErrorCode = (typeof CANCEL_ERROR_CODES)[number];

export const CANCEL_WINDOW_CLOSED_MESSAGE =
  "انتهت مهلة إلغاء هذا الحجز. للتعديل تواصل مع الصالون.";

export const CANCEL_NOT_CANCELLABLE_MESSAGE =
  "لا يمكن إلغاء هذا الحجز في حالته الحالية.";

export const CANCEL_ERROR_MESSAGES: Record<CancelErrorCode, string> = {
  cancellation_window_closed: CANCEL_WINDOW_CLOSED_MESSAGE,
  appointment_finalized: "لا يمكن تغيير هذا الحجز لأنه منتهٍ.",
  invalid_status_transition: CANCEL_NOT_CANCELLABLE_MESSAGE,
  clients_can_only_cancel: "يمكنك إلغاء الحجز فقط، ولا يمكن تعديله.",
  not_allowed:
    "لا يمكن إلغاء هذا الحجز الآن. قد تكون مهلة الإلغاء انتهت. للتعديل تواصل مع الصالون.",
};

export const CANCEL_GENERIC_ERROR_MESSAGE =
  "تعذّر إلغاء الحجز. حاول مرة أخرى بعد قليل.";

export const CANCEL_INVALID_REQUEST_MESSAGE = "طلب غير صالح.";

export const CANCEL_NOT_FOUND_MESSAGE =
  "الحجز غير موجود أو لا تملك صلاحية إلغائه. حدّث الصفحة وحاول مرة أخرى.";

export const CANCEL_NOT_CONFIRMED_MESSAGE =
  "تعذّر إلغاء الحجز. قد تكون مهلة الإلغاء انتهت أو تغيّرت حالته. حدّث الصفحة وتحقق.";

export const CANCEL_SUCCESS_MESSAGE = "تم إلغاء الحجز.";

export const CANCEL_ALREADY_MESSAGE = "هذا الحجز ملغى بالفعل.";

export type CancelAppointmentResult = {
  status: "success" | "error";
  message: string;
};

export function cancelSuccess(message: string): CancelAppointmentResult {
  return { status: "success", message };
}

export function cancelError(message: string): CancelAppointmentResult {
  return { status: "error", message };
}

type CancelErrorLike = {
  message?: string | null;
  code?: string | null;
};

/** يستخرج رمز الإلغاء المعروف من `error.message`، أو null. */
export function getCancelErrorCode(
  error: CancelErrorLike | null | undefined
): CancelErrorCode | null {
  const message = error?.message ?? "";
  if (!message) return null;
  return CANCEL_ERROR_CODES.find((code) => message.includes(code)) ?? null;
}

/** الرسالة العربية لخطأ من القاعدة (الرمز `42501` يُعامل كـ `not_allowed`). */
export function getCancelErrorMessage(
  error: CancelErrorLike | null | undefined
): string {
  const code = getCancelErrorCode(error);
  if (code) return CANCEL_ERROR_MESSAGES[code];
  if (error?.code === "42501") return CANCEL_ERROR_MESSAGES.not_allowed;
  return CANCEL_GENERIC_ERROR_MESSAGE;
}