/**
 * أيام الحجز وأوقاتها كما تُعرض للزبون (بتوقيت الصالون). نقي: يصلح للخادم والمتصفح،
 * ويُستدعى على الخادم بعد await connection() لأن nowMs يُمرَّر إليه.
 */

import {
  computeAvailableSlots,
  type AvailableSlot,
  type BarberAvailability,
  type BookingRules,
} from "@/lib/booking/slots";
import {
  addDaysToDate,
  compareDateParts,
  dayOfWeekOf,
  formatDateParts,
  utcToZonedParts,
  type DateParts,
} from "@/lib/time-zone";

/** أسماء أيام الأسبوع بترتيب day_of_week (0 = الأحد). */
export const WEEKDAY_NAMES = [
  "الأحد",
  "الاثنين",
  "الثلاثاء",
  "الأربعاء",
  "الخميس",
  "الجمعة",
  "السبت",
] as const;

export type BookingDay = {
  key: string;
  weekday: string;
  dateLabel: string;
  fullLabel: string;
  slots: AvailableSlot[];
};

export type SlotPeriodKey = "morning" | "afternoon" | "evening";

export type SlotPeriodGroup = {
  key: SlotPeriodKey;
  label: string;
  slots: AvailableSlot[];
};

const SLOT_PERIODS: readonly { key: SlotPeriodKey; label: string; endMinutes: number }[] = [
  { key: "morning", label: "صباحاً", endMinutes: 720 },
  { key: "afternoon", label: "بعد الظهر", endMinutes: 1020 },
  { key: "evening", label: "مساءً", endMinutes: 1440 },
];

function toDateParts(parts: DateParts): DateParts {
  return { year: parts.year, month: parts.month, day: parts.day };
}

/** «9/12»، أو «9/12/2027» إن اختلفت السنة عن سنة اليوم. */
function formatDayMonth(date: DateParts, todayYear: number): string {
  const [year, month, day] = formatDateParts(date).split("-").map(Number);

  return year === todayYear ? `${day}/${month}` : `${day}/${month}/${year}`;
}

/** يبني أيام النافذة مع أوقات كل يوم المتاحة لمدة إجمالية محددة. */
export function buildBookingDays(
  dates: readonly DateParts[],
  durationMinutes: number,
  rules: BookingRules,
  availability: BarberAvailability,
  nowMs: number,
): BookingDay[] {
  const today = toDateParts(utcToZonedParts(nowMs, rules.timeZone));
  const tomorrow = toDateParts(addDaysToDate(today, 1));
  const todayYear = Number(formatDateParts(today).slice(0, 4));

  return dates.map((value) => {
    const date = toDateParts(value);
    const weekdayName = WEEKDAY_NAMES[dayOfWeekOf(date)] ?? "";
    const dateLabel = formatDayMonth(date, todayYear);

    let weekday: string = weekdayName;

    if (compareDateParts(date, today) === 0) {
      weekday = "اليوم";
    } else if (compareDateParts(date, tomorrow) === 0) {
      weekday = "غداً";
    }

    return {
      key: formatDateParts(date),
      weekday,
      dateLabel,
      fullLabel: `${weekdayName} ${dateLabel}`,
      slots: computeAvailableSlots(date, durationMinutes, rules, availability, nowMs),
    };
  });
}

/** يجمّع الأوقات في فترات اليوم (صباحاً، بعد الظهر، مساءً)، ويحذف الفترات الفارغة. */
export function groupSlotsByPeriod(slots: readonly AvailableSlot[]): SlotPeriodGroup[] {
  const groups: SlotPeriodGroup[] = SLOT_PERIODS.map((period) => ({
    key: period.key,
    label: period.label,
    slots: [],
  }));

  for (const slot of slots) {
    const index = SLOT_PERIODS.findIndex((period) => slot.startMinutes < period.endMinutes);
    const target = groups[index === -1 ? groups.length - 1 : index];

    if (target) {
      target.slots.push(slot);
    }
  }

  return groups.filter((group) => group.slots.length > 0);
}

/** «من 9:00 ص إلى 9:20 ص». */
export function describeSlotRange(slot: AvailableSlot): string {
  return `من ${slot.label} إلى ${slot.endLabel}`;
}