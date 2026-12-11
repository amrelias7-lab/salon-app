/**
 * حالة خطوات الحجز في رابط الصفحة:
 * /client?service=<id>&service=<id>&barber=<id>&date=YYYY-MM-DD&time=HHMM&step=services|barber
 *
 * الرابط مصدر الحقيقة: التحديث والرجوع ونسخ الرابط تعمل بلا حالة في المتصفح،
 * والخادم يتحقق من كل قيمة قبل استعمالها (اليوم والوقت يُقبلان فقط إن كانا ضمن
 * ما يحسبه slots.ts). date وtime بتوقيت الصالون. نقي: يصلح للخادم والمتصفح.
 */

import { ROLE_HOME } from "@/lib/auth/routes";

export const BOOKING_PATH = ROLE_HOME.client;

export const BOOKING_PARAMS = {
  service: "service",
  barber: "barber",
  date: "date",
  time: "time",
  step: "step",
} as const;

export const MAX_BOOKING_SERVICES = 10;

export const BOOKING_STEPS = [
  { key: "services", label: "الخدمات" },
  { key: "barber", label: "الحلاق" },
  { key: "datetime", label: "الموعد" },
  { key: "confirm", label: "التأكيد" },
] as const;

export type BookingStepKey = (typeof BOOKING_STEPS)[number]["key"];

/** خطوات يمكن العودة إليها صراحة عبر ?step= لتعديل اختيار سابق. */
export const BOOKING_STEP_OVERRIDES = ["services", "barber"] as const;

export type BookingStepOverride = (typeof BOOKING_STEP_OVERRIDES)[number];

export type BookingSearchParams = Record<string, string | string[] | undefined>;

export type BookingParams = {
  serviceIds: string[];
  barberId: string | null;
  date: string | null;
  time: number | null;
  step: BookingStepOverride | null;
  hasInvalidServiceParam: boolean;
  hasInvalidBarberParam: boolean;
  hasInvalidDateParam: boolean;
  hasInvalidTimeParam: boolean;
};

export type BookingHrefInput = {
  serviceIds?: readonly string[];
  barberId?: string | null;
  date?: string | null;
  time?: number | null;
  step?: BookingStepOverride | null;
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DATE_PARAM_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PARAM_PATTERN = /^\d{4}$/;
const MAX_RAW_SERVICE_VALUES = 50;

/** معرّف بصيغة UUID بأحرف صغيرة (كما ترجعه القاعدة). */
export function isBookingId(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

/** دقائق اليوم المحلية إلى قيمة معامل الوقت (570 → "0930"). */
export function formatTimeParam(minutes: number): string {
  const whole = Math.floor(minutes);
  const hour = Math.floor(whole / 60);
  const minute = whole % 60;

  return `${String(hour).padStart(2, "0")}${String(minute).padStart(2, "0")}`;
}

/** قيمة معامل الوقت ("0930") إلى دقائق اليوم المحلية، وإلا null. */
export function parseTimeParam(raw: string): number | null {
  const value = raw.trim();

  if (!TIME_PARAM_PATTERN.test(value)) {
    return null;
  }

  const hour = Number(value.slice(0, 2));
  const minute = Number(value.slice(2));

  if (hour > 23 || minute > 59) {
    return null;
  }

  return hour * 60 + minute;
}

function readParamValues(params: BookingSearchParams, name: string): string[] {
  const value = params[name];

  if (value === undefined) {
    return [];
  }

  return Array.isArray(value) ? value : [value];
}

function readFirstParam(params: BookingSearchParams, name: string): string | null {
  const value = readParamValues(params, name)[0];

  if (value === undefined || value.trim() === "") {
    return null;
  }

  return value.trim();
}

function normalizeId(raw: string): string {
  return raw.trim().toLowerCase();
}

function isStepOverride(value: unknown): value is BookingStepOverride {
  return (
    typeof value === "string" && (BOOKING_STEP_OVERRIDES as readonly string[]).includes(value)
  );
}

/** يقرأ معاملات الحجز من الرابط وينقّيها (بلا تحقق من وجودها في القاعدة). */
export function parseBookingParams(params: BookingSearchParams): BookingParams {
  const serviceIds: string[] = [];
  let hasInvalidServiceParam = false;

  const rawServices = readParamValues(params, BOOKING_PARAMS.service);

  if (rawServices.length > MAX_RAW_SERVICE_VALUES) {
    hasInvalidServiceParam = true;
  }

  for (const raw of rawServices.slice(0, MAX_RAW_SERVICE_VALUES)) {
    const id = normalizeId(raw);

    if (!isBookingId(id)) {
      hasInvalidServiceParam = true;
      continue;
    }

    if (serviceIds.includes(id)) {
      continue;
    }

    if (serviceIds.length >= MAX_BOOKING_SERVICES) {
      hasInvalidServiceParam = true;
      continue;
    }

    serviceIds.push(id);
  }

  let barberId: string | null = null;
  let hasInvalidBarberParam = false;
  const rawBarber = readFirstParam(params, BOOKING_PARAMS.barber);

  if (rawBarber !== null) {
    const id = normalizeId(rawBarber);

    if (isBookingId(id)) {
      barberId = id;
    } else {
      hasInvalidBarberParam = true;
    }
  }

  let date: string | null = null;
  let hasInvalidDateParam = false;
  const rawDate = readFirstParam(params, BOOKING_PARAMS.date);

  if (rawDate !== null) {
    if (DATE_PARAM_PATTERN.test(rawDate)) {
      date = rawDate;
    } else {
      hasInvalidDateParam = true;
    }
  }

  let time: number | null = null;
  let hasInvalidTimeParam = false;
  const rawTime = readFirstParam(params, BOOKING_PARAMS.time);

  if (rawTime !== null) {
    const minutes = parseTimeParam(rawTime);

    if (minutes === null) {
      hasInvalidTimeParam = true;
    } else {
      time = minutes;
    }
  }

  const rawStep = readFirstParam(params, BOOKING_PARAMS.step);
  const step = isStepOverride(rawStep) ? rawStep : null;

  return {
    serviceIds,
    barberId,
    date,
    time,
    step,
    hasInvalidServiceParam,
    hasInvalidBarberParam,
    hasInvalidDateParam,
    hasInvalidTimeParam,
  };
}

/** يبني رابط صفحة الحجز بالاختيارات الحالية. */
export function buildBookingHref(input: BookingHrefInput = {}): string {
  const search = new URLSearchParams();

  for (const id of input.serviceIds ?? []) {
    search.append(BOOKING_PARAMS.service, id);
  }

  if (input.barberId) {
    search.set(BOOKING_PARAMS.barber, input.barberId);
  }

  if (input.date) {
    search.set(BOOKING_PARAMS.date, input.date);
  }

  if (input.time !== undefined && input.time !== null) {
    search.set(BOOKING_PARAMS.time, formatTimeParam(input.time));
  }

  if (input.step) {
    search.set(BOOKING_PARAMS.step, input.step);
  }

  const query = search.toString();

  return query === "" ? BOOKING_PATH : `${BOOKING_PATH}?${query}`;
}