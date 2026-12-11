/**
 * رموز أخطاء الحجز التي ترفعها القاعدة، ورسائلها العربية للزبون.
 *
 * book_appointment وget_barber_busy_times ترفعان الرمز نفسه نصاً للرسالة
 * (ثبت بقراءة التعريف في 4A)، فيصل إلى التطبيق في error.message.
 * نقي: يصلح للخادم والمتصفح.
 */

export const BOOKING_ERROR_CODES = [
  "not_authenticated",
  "account_disabled",
  "invalid_start_time",
  "barber_not_found",
  "no_services_selected",
  "service_not_available",
  "client_blocked_due_to_no_shows",
  "too_soon",
  "too_far_in_advance",
  "invalid_slot",
  "outside_working_hours",
  "during_break",
  "barber_on_leave",
  "barbers_can_only_book_for_themselves",
  "client_not_found",
  "customer_name_required",
  "slot_unavailable",
  "invalid_range",
] as const;

export type BookingErrorCode = (typeof BOOKING_ERROR_CODES)[number];

/** أسباب رفض وقت بعينه كما تحسبها slots.ts، وهي مجموعة جزئية من رموز القاعدة. */
export const SLOT_REJECTION_CODES = [
  "invalid_start_time",
  "no_services_selected",
  "too_soon",
  "too_far_in_advance",
  "invalid_slot",
  "outside_working_hours",
  "during_break",
  "barber_on_leave",
  "slot_unavailable",
] as const satisfies readonly BookingErrorCode[];

export type SlotRejection = (typeof SLOT_REJECTION_CODES)[number];

/** رموز تعني أن قائمة الأوقات المعروضة لم تعد صحيحة، فتُعاد قراءتها. */
export const BOOKING_RELOAD_CODES = [
  "too_soon",
  "too_far_in_advance",
  "invalid_slot",
  "outside_working_hours",
  "during_break",
  "barber_on_leave",
  "slot_unavailable",
] as const satisfies readonly BookingErrorCode[];

export const BOOKING_GENERIC_ERROR_MESSAGE =
  "تعذّر إتمام الحجز الآن. حاول مرة أخرى بعد قليل.";

export const BOOKING_ERROR_MESSAGES: Record<BookingErrorCode, string> = {
  not_authenticated: "انتهت جلستك. سجّل الدخول مرة أخرى ثم أعد المحاولة.",
  account_disabled: "هذا الحساب موقوف حالياً. تواصل مع الصالون لإعادة تفعيله.",
  invalid_start_time: "وقت الموعد غير صالح. اختر وقتاً من القائمة.",
  barber_not_found: "الحلاق المختار غير متاح حالياً. اختر حلاقاً آخر.",
  no_services_selected: "اختر خدمة واحدة على الأقل.",
  service_not_available: "إحدى الخدمات المختارة لم تعد متاحة. اختر الخدمات من جديد.",
  client_blocked_due_to_no_shows:
    "الحجز أونلاين متوقف لحسابك بسبب تكرار عدم الحضور. تواصل مع الصالون.",
  too_soon: "هذا الوقت أقرب من المهلة المسموحة للحجز. اختر وقتاً أبعد.",
  too_far_in_advance: "هذا الموعد أبعد مما يسمح به الصالون للحجز المسبق. اختر يوماً أقرب.",
  invalid_slot: "هذا الوقت لا يطابق مواعيد الصالون. اختر وقتاً من القائمة.",
  outside_working_hours: "هذا الوقت خارج دوام الحلاق. اختر وقتاً آخر.",
  during_break: "هذا الوقت يتقاطع مع استراحة الحلاق. اختر وقتاً آخر.",
  barber_on_leave: "الحلاق في إجازة في هذا الوقت. اختر يوماً آخر أو حلاقاً آخر.",
  barbers_can_only_book_for_themselves: "يمكن للحلاق الحجز لنفسه فقط.",
  client_not_found: "الزبون المختار غير موجود.",
  customer_name_required: "اسم الزبون مطلوب.",
  slot_unavailable: "حُجز هذا الوقت للتو. اختر وقتاً آخر.",
  invalid_range: "نطاق التاريخ غير صالح.",
};

const BOOKING_ERROR_CODE_SET: ReadonlySet<string> = new Set(BOOKING_ERROR_CODES);
const BOOKING_RELOAD_CODE_SET: ReadonlySet<string> = new Set(BOOKING_RELOAD_CODES);

export function isBookingErrorCode(value: unknown): value is BookingErrorCode {
  return typeof value === "string" && BOOKING_ERROR_CODE_SET.has(value);
}

/** يستخرج رمز الحجز من خطأ Supabase (أو أي كائن فيه message)، وإلا null. */
export function getBookingErrorCode(error: unknown): BookingErrorCode | null {
  if (typeof error !== "object" || error === null) {
    return null;
  }

  const message = (error as { message?: unknown }).message;

  if (typeof message !== "string") {
    return null;
  }

  const code = message.trim();

  return isBookingErrorCode(code) ? code : null;
}

/** الرسالة العربية المناسبة للخطأ، أو الرسالة العامة إن لم يكن رمزاً معروفاً. */
export function getBookingErrorMessage(error: unknown): string {
  const code = getBookingErrorCode(error);

  return code === null ? BOOKING_GENERIC_ERROR_MESSAGE : BOOKING_ERROR_MESSAGES[code];
}

export function shouldReloadSlots(code: BookingErrorCode): boolean {
  return BOOKING_RELOAD_CODE_SET.has(code);
}