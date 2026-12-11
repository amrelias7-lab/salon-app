/**
 * حساب أوقات الحجز المتاحة للزبون.
 *
 * يطابق فحوص مسار الزبون في book_appointment حرفياً وبالترتيب نفسه (ثبت في 4A):
 * too_soon ← too_far_in_advance ← invalid_slot ← عبور منتصف الليل المحلي
 * ← فترة دوام واحدة تحتوي الموعد ← الاستراحات ← الإجازات ← الحجوزات القائمة.
 *
 * نقي: يصلح للخادم والمتصفح، ولا يقرأ الوقت الحالي بنفسه (nowMs يُمرَّر من المستدعي
 * بعد await connection()). القاعدة تبقى الحكم النهائي عند الحجز.
 */

import type { SlotRejection } from "@/lib/booking/errors";
import {
  addDaysToDate,
  compareDateParts,
  dayOfWeekOf,
  utcToZonedParts,
  zonedPartsToUtc,
  type DateParts,
  type ZonedParts,
} from "@/lib/time-zone";

const MS_PER_MINUTE = 60_000;
const MS_PER_DAY = 86_400_000;
const MINUTES_PER_DAY = 1440;
const MAX_LISTED_DATES = 366;
const DB_TIME_PATTERN = /^(\d{2}):(\d{2})(?::(\d{2}(?:\.\d+)?))?$/;
const DAY_OF_WEEK_TEXT_PATTERN = /^[0-6]$/;

/** فترة بدقائق اليوم المحلية (0 = منتصف الليل)، والنهاية غير شاملة. */
export type MinuteRange = {
  startMinutes: number;
  endMinutes: number;
};

/** فترة أسبوعية (دوام أو استراحة) ليوم محدد: 0 = الأحد ... 6 = السبت. */
export type WeeklyMinuteRange = MinuteRange & {
  dayOfWeek: number;
};

/** فترة بلحظات UTC بالمللي ثانية، والنهاية غير شاملة. */
export type InstantRange = {
  startMs: number;
  endMs: number;
};

export type LocalDayRange = InstantRange & {
  startIso: string;
  endIso: string;
};

/** قواعد الحجز من salon_settings. */
export type BookingRules = {
  timeZone: string;
  slotIntervalMinutes: number;
  minNoticeMinutes: number;
  maxAdvanceDays: number;
};

/** ما يحتاجه الحساب عن حلاق واحد. */
export type BarberAvailability = {
  workingHours: WeeklyMinuteRange[];
  breaks: WeeklyMinuteRange[];
  timeOff: InstantRange[];
  busy: InstantRange[];
};

export type BarberAvailabilityResult = {
  availability: BarberAvailability;
  skippedCount: number;
};

export type AvailableSlot = {
  startMs: number;
  endMs: number;
  startIso: string;
  startMinutes: number;
  endMinutes: number;
  label: string;
  endLabel: string;
};

export type BookingWindow = {
  earliestStartMs: number;
  latestStartMs: number;
  firstDate: DateParts;
  lastDate: DateParts;
};

/** أعمدة barber_schedules اللازمة لبناء BarberAvailability. */
export const AVAILABILITY_SCHEDULE_SELECT_COLUMNS =
  "kind, day_of_week, start_time, end_time, off_starts_at, off_ends_at";

/** أقصى مدى تقبله get_barber_busy_times. */
export const BUSY_TIMES_MAX_RANGE_DAYS = 31;

type UnknownRow = Record<string, unknown>;

function isPositiveInteger(value: number): boolean {
  return Number.isInteger(value) && value > 0;
}

function isUsableRules(rules: BookingRules): boolean {
  return (
    typeof rules.timeZone === "string" &&
    rules.timeZone.length > 0 &&
    isPositiveInteger(rules.slotIntervalMinutes) &&
    rules.slotIntervalMinutes <= MINUTES_PER_DAY &&
    Number.isFinite(rules.minNoticeMinutes) &&
    rules.minNoticeMinutes >= 0 &&
    Number.isFinite(rules.maxAdvanceDays) &&
    rules.maxAdvanceDays >= 0
  );
}

function toDateParts(parts: DateParts): DateParts {
  return { year: parts.year, month: parts.month, day: parts.day };
}

function localMinutesOf(parts: ZonedParts): number {
  return parts.hour * 60 + parts.minute;
}

/** تقاطع صارم: التلامس عند الطرف ليس تقاطعاً (يطابق مقارنات الدالة). */
function overlaps(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && aEnd > bStart;
}

function toIsoString(ms: number): string {
  return new Date(ms).toISOString();
}

function asRow(value: unknown): UnknownRow | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }

  return value as UnknownRow;
}

function readDayOfWeek(value: unknown): number | null {
  if (typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 6) {
    return value;
  }

  if (typeof value === "string" && DAY_OF_WEEK_TEXT_PATTERN.test(value)) {
    return Number(value);
  }

  return null;
}

function readInstantRange(start: unknown, end: unknown): InstantRange | null {
  const startMs = parseInstantMs(start);
  const endMs = parseInstantMs(end);

  if (startMs === null || endMs === null || endMs <= startMs) {
    return null;
  }

  return { startMs, endMs };
}

/** «9:00 ص» و«5:30 م» من دقائق اليوم المحلية. */
export function formatSlotTimeLabel(minutes: number): string {
  const whole = Math.floor(minutes);
  const normalized = ((whole % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  const hour = Math.floor(normalized / 60);
  const minute = normalized % 60;
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  const period = hour < 12 ? "ص" : "م";

  return `${hour12}:${String(minute).padStart(2, "0")} ${period}`;
}

/** قيمة عمود time من القاعدة ("09:00:00" أو "09:00") إلى دقائق، وإلا null. */
export function parseDbTimeMinutes(value: unknown): number | null {
  if (typeof value !== "string") {
    return null;
  }

  const match = DB_TIME_PATTERN.exec(value.trim());

  if (!match) {
    return null;
  }

  const hour = Number(match[1]);
  const minute = Number(match[2]);
  const second = match[3] === undefined ? 0 : Number(match[3]);

  if (minute > 59 || second >= 60) {
    return null;
  }

  if (hour > 24 || (hour === 24 && (minute > 0 || second > 0))) {
    return null;
  }

  return hour * 60 + minute + second / 60;
}

/** قيمة timestamptz من القاعدة (نص ISO) إلى مللي ثانية، وإلا null. */
export function parseInstantMs(value: unknown): number | null {
  if (typeof value !== "string" || value.trim() === "") {
    return null;
  }

  const ms = Date.parse(value);

  return Number.isFinite(ms) ? ms : null;
}

/**
 * يبني BarberAvailability من صفوف barber_schedules (بالأعمدة
 * AVAILABILITY_SCHEDULE_SELECT_COLUMNS) وصفوف get_barber_busy_times.
 * الصف غير السليم يُتخطّى ويُعدّ في skippedCount ليُسجَّل في سجل الخادم.
 */
export function buildBarberAvailability(
  scheduleRows: readonly unknown[],
  busyRows: readonly unknown[],
): BarberAvailabilityResult {
  const availability: BarberAvailability = {
    workingHours: [],
    breaks: [],
    timeOff: [],
    busy: [],
  };
  let skippedCount = 0;

  for (const value of scheduleRows) {
    const row = asRow(value);

    if (!row) {
      skippedCount += 1;
      continue;
    }

    if (row.kind === "working_hours" || row.kind === "break") {
      const dayOfWeek = readDayOfWeek(row.day_of_week);
      const startMinutes = parseDbTimeMinutes(row.start_time);
      const endMinutes = parseDbTimeMinutes(row.end_time);

      if (
        dayOfWeek === null ||
        startMinutes === null ||
        endMinutes === null ||
        endMinutes <= startMinutes
      ) {
        skippedCount += 1;
        continue;
      }

      const range: WeeklyMinuteRange = { dayOfWeek, startMinutes, endMinutes };

      if (row.kind === "working_hours") {
        availability.workingHours.push(range);
      } else {
        availability.breaks.push(range);
      }

      continue;
    }

    if (row.kind === "time_off") {
      const range = readInstantRange(row.off_starts_at, row.off_ends_at);

      if (!range) {
        skippedCount += 1;
        continue;
      }

      availability.timeOff.push(range);
      continue;
    }

    skippedCount += 1;
  }

  for (const value of busyRows) {
    const row = asRow(value);
    const range = row ? readInstantRange(row.starts_at, row.ends_at) : null;

    if (!range) {
      skippedCount += 1;
      continue;
    }

    availability.busy.push(range);
  }

  return { availability, skippedCount };
}

/** بداية اليوم المحلي ونهايته بلحظات UTC (لاستعلام الحجوزات والإجازات ليوم واحد). */
export function getLocalDayRange(date: DateParts, timeZone: string): LocalDayRange {
  const day = toDateParts(date);
  const nextDay = toDateParts(addDaysToDate(day, 1));
  const startMs = zonedPartsToUtc({ ...day, hour: 0, minute: 0 }, timeZone).ms;
  const endMs = zonedPartsToUtc({ ...nextDay, hour: 0, minute: 0 }, timeZone).ms;

  return {
    startMs,
    endMs,
    startIso: toIsoString(startMs),
    endIso: toIsoString(endMs),
  };
}

/**
 * نافذة الحجز كما تفحصها الدالة: أقرب بداية = الآن + المهلة المسبقة،
 * وأبعد بداية = الآن + max_advance_days يوماً (من اللحظة الحالية لا من التاريخ).
 */
export function getBookingWindow(rules: BookingRules, nowMs: number): BookingWindow {
  const earliestStartMs = nowMs + rules.minNoticeMinutes * MS_PER_MINUTE;
  const latestStartMs = nowMs + rules.maxAdvanceDays * MS_PER_DAY;

  return {
    earliestStartMs,
    latestStartMs,
    firstDate: toDateParts(utcToZonedParts(earliestStartMs, rules.timeZone)),
    lastDate: toDateParts(utcToZonedParts(latestStartMs, rules.timeZone)),
  };
}

/** الأيام المحلية التي قد يوجد فيها وقت قابل للحجز (الأول والأخير قد يكونان جزئيين). */
export function listBookingDates(rules: BookingRules, nowMs: number): DateParts[] {
  if (!isUsableRules(rules) || !Number.isFinite(nowMs)) {
    return [];
  }

  const window = getBookingWindow(rules, nowMs);
  const dates: DateParts[] = [];
  let current = window.firstDate;

  while (compareDateParts(current, window.lastDate) <= 0 && dates.length < MAX_LISTED_DATES) {
    dates.push(current);
    current = toDateParts(addDaysToDate(current, 1));
  }

  return dates;
}

/**
 * يفحص بداية بعينها كما تفحصها book_appointment للزبون، ويرجع رمز أول رفض
 * بترتيب الدالة نفسه، أو null إن كان الوقت مقبولاً.
 */
export function checkSlotStart(
  startMs: number,
  durationMinutes: number,
  rules: BookingRules,
  availability: BarberAvailability,
  nowMs: number,
): SlotRejection | null {
  if (!Number.isFinite(startMs) || !Number.isFinite(nowMs) || !isUsableRules(rules)) {
    return "invalid_start_time";
  }

  if (!isPositiveInteger(durationMinutes)) {
    return "no_services_selected";
  }

  if (startMs < nowMs + rules.minNoticeMinutes * MS_PER_MINUTE) {
    return "too_soon";
  }

  if (startMs > nowMs + rules.maxAdvanceDays * MS_PER_DAY) {
    return "too_far_in_advance";
  }

  const endMs = startMs + durationMinutes * MS_PER_MINUTE;
  const startLocal = utcToZonedParts(startMs, rules.timeZone);
  const endLocal = utcToZonedParts(endMs, rules.timeZone);
  const startMinutes = localMinutesOf(startLocal);

  if (startMs % MS_PER_MINUTE !== 0 || startMinutes % rules.slotIntervalMinutes !== 0) {
    return "invalid_slot";
  }

  const startDate = toDateParts(startLocal);

  if (compareDateParts(startDate, toDateParts(endLocal)) !== 0) {
    return "outside_working_hours";
  }

  const endMinutes = localMinutesOf(endLocal);
  const dayOfWeek = dayOfWeekOf(startDate);

  const insideOnePeriod = availability.workingHours.some(
    (range) =>
      range.dayOfWeek === dayOfWeek &&
      range.startMinutes <= startMinutes &&
      range.endMinutes >= endMinutes,
  );

  if (!insideOnePeriod) {
    return "outside_working_hours";
  }

  const duringBreak = availability.breaks.some(
    (range) =>
      range.dayOfWeek === dayOfWeek &&
      overlaps(range.startMinutes, range.endMinutes, startMinutes, endMinutes),
  );

  if (duringBreak) {
    return "during_break";
  }

  if (availability.timeOff.some((range) => overlaps(range.startMs, range.endMs, startMs, endMs))) {
    return "barber_on_leave";
  }

  if (availability.busy.some((range) => overlaps(range.startMs, range.endMs, startMs, endMs))) {
    return "slot_unavailable";
  }

  return null;
}

/**
 * الأوقات المتاحة ليوم محلي واحد لحلاق واحد ومدة إجمالية محددة.
 * المرشّحات كل slotIntervalMinutes من منتصف الليل المحلي (كمحاذاة الدالة).
 * الوقت غير الموجود بسبب التوقيت الصيفي يُتخطّى، والساعة المكررة يُعرض أول ظهور لها فقط.
 */
export function computeAvailableSlots(
  date: DateParts,
  durationMinutes: number,
  rules: BookingRules,
  availability: BarberAvailability,
  nowMs: number,
): AvailableSlot[] {
  if (!isUsableRules(rules) || !isPositiveInteger(durationMinutes) || !Number.isFinite(nowMs)) {
    return [];
  }

  const day = toDateParts(date);
  const dayOfWeek = dayOfWeekOf(day);

  if (!availability.workingHours.some((range) => range.dayOfWeek === dayOfWeek)) {
    return [];
  }

  const slots: AvailableSlot[] = [];

  for (let minutes = 0; minutes < MINUTES_PER_DAY; minutes += rules.slotIntervalMinutes) {
    const resolved = zonedPartsToUtc(
      { ...day, hour: Math.floor(minutes / 60), minute: minutes % 60 },
      rules.timeZone,
    );

    if (!resolved.exists) {
      continue;
    }

    const startMs = resolved.ms;

    if (checkSlotStart(startMs, durationMinutes, rules, availability, nowMs) !== null) {
      continue;
    }

    const startLocal = utcToZonedParts(startMs, rules.timeZone);

    if (compareDateParts(toDateParts(startLocal), day) !== 0) {
      continue;
    }

    const endMs = startMs + durationMinutes * MS_PER_MINUTE;
    const startMinutes = localMinutesOf(startLocal);
    const endMinutes = localMinutesOf(utcToZonedParts(endMs, rules.timeZone));

    slots.push({
      startMs,
      endMs,
      startIso: toIsoString(startMs),
      startMinutes,
      endMinutes,
      label: formatSlotTimeLabel(startMinutes),
      endLabel: formatSlotTimeLabel(endMinutes),
    });
  }

  return slots;
}