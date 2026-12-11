/**
 * الحجز المباشر للحلاق (5D): ثوابت ورابط الصفحة وحالة نموذج التأكيد (نقي).
 *
 * الحالة في رابط /barber/walk-in?service=<id>&service=<id>&time=HHMM&step=services
 * وهي لليوم الحالي بتوقيت الصالون فقط، فلا معامل date. يصلح للخادم والمتصفح.
 * الحجز يُسجَّل دائماً باسم WALK_IN_CUSTOMER_NAME بلا هاتف ولا ملاحظة ولا ربط بحساب زبون.
 */

import { ROLE_HOME } from "@/lib/auth/routes";
import { WEEKDAY_NAMES } from "@/lib/booking/days";
import { BOOKING_PARAMS, formatTimeParam } from "@/lib/booking/selection";
import { dayOfWeekOf, type DateParts } from "@/lib/time-zone";

export const WALK_IN_PATH = `${ROLE_HOME.barber}/walk-in`;

export const WALK_IN_CUSTOMER_NAME = "حجز مباشر";

export const WALK_IN_STEPS = [
  { key: "services", label: "الخدمات" },
  { key: "time", label: "الوقت" },
  { key: "confirm", label: "التأكيد" },
] as const;

export type WalkInStepKey = (typeof WALK_IN_STEPS)[number]["key"];

export const WALK_IN_INVALID_REQUEST_MESSAGE =
  "بيانات الحجز غير مكتملة. ابدأ الحجز المباشر من جديد.";

export const WALK_IN_SLOT_GONE_MESSAGE = "الوقت المختار لم يعد متاحاً. اختر وقتاً آخر.";

export type WalkInHrefInput = {
  serviceIds?: readonly string[];
  time?: number | null;
  step?: "services" | null;
};

/** يبني رابط صفحة الحجز المباشر بالاختيارات الحالية. */
export function buildWalkInHref(input: WalkInHrefInput = {}): string {
  const search = new URLSearchParams();

  for (const id of input.serviceIds ?? []) {
    search.append(BOOKING_PARAMS.service, id);
  }

  if (input.time !== undefined && input.time !== null) {
    search.set(BOOKING_PARAMS.time, formatTimeParam(input.time));
  }

  if (input.step) {
    search.set(BOOKING_PARAMS.step, input.step);
  }

  const query = search.toString();

  return query === "" ? WALK_IN_PATH : `${WALK_IN_PATH}?${query}`;
}

/** «اليوم · الأربعاء 9/12» لتاريخ اليوم بتوقيت الصالون. */
export function describeWalkInDay(today: DateParts): string {
  const weekday = WEEKDAY_NAMES[dayOfWeekOf(today)] ?? "";

  return `اليوم · ${weekday} ${today.day}/${today.month}`;
}

export type WalkInActionState = {
  status: "idle" | "error";
  message: string | null;
};

export const INITIAL_WALK_IN_ACTION_STATE: WalkInActionState = {
  status: "idle",
  message: null,
};

export function walkInActionError(message: string): WalkInActionState {
  return { status: "error", message };
}