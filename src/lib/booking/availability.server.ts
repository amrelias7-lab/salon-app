/**
 * قراءة ما يلزم لحساب أوقات حلاق واحد بجلسة الزبون (تحت RLS):
 * قواعد الحجز من salon_settings، وجدول الحلاق وإجازاته من barber_schedules،
 * والحجوزات المشغولة من get_barber_busy_times على دفعات لا تتجاوز 31 يوماً.
 * خادم فقط. nowMs يُقرأ في الصفحة بعد await connection().
 */

import { isValidTimeZone, SALON_SETTINGS_ROW_ID } from "@/lib/admin/settings";
import {
  AVAILABILITY_SCHEDULE_SELECT_COLUMNS,
  BUSY_TIMES_MAX_RANGE_DAYS,
  buildBarberAvailability,
  getLocalDayRange,
  listBookingDates,
  type BarberAvailability,
  type BookingRules,
} from "@/lib/booking/slots";
import type { ClientSupabaseClient } from "@/lib/client/guard";
import type { DateParts } from "@/lib/time-zone";

const BOOKING_RULES_SELECT_COLUMNS =
  "timezone, slot_interval_minutes, min_notice_minutes, max_advance_days";
const MS_PER_DAY = 86_400_000;
const BUSY_CHUNK_MS = BUSY_TIMES_MAX_RANGE_DAYS * MS_PER_DAY;
const MINUTES_PER_DAY = 1440;

export type BookingAvailabilityFailure = "settings" | "schedules" | "busy_times";

export type BookingAvailabilityResult =
  | {
      ok: true;
      rules: BookingRules;
      dates: DateParts[];
      availability: BarberAvailability;
    }
  | {
      ok: false;
      failure: BookingAvailabilityFailure;
    };

function readNonNegativeInteger(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : null;
}

function parseBookingRules(row: unknown): BookingRules | null {
  if (typeof row !== "object" || row === null) {
    return null;
  }

  const record = row as Record<string, unknown>;
  const timeZone = typeof record.timezone === "string" ? record.timezone : null;
  const slotIntervalMinutes = readNonNegativeInteger(record.slot_interval_minutes);
  const minNoticeMinutes = readNonNegativeInteger(record.min_notice_minutes);
  const maxAdvanceDays = readNonNegativeInteger(record.max_advance_days);

  if (
    timeZone === null ||
    !isValidTimeZone(timeZone) ||
    slotIntervalMinutes === null ||
    slotIntervalMinutes === 0 ||
    slotIntervalMinutes > MINUTES_PER_DAY ||
    minNoticeMinutes === null ||
    maxAdvanceDays === null
  ) {
    return null;
  }

  return { timeZone, slotIntervalMinutes, minNoticeMinutes, maxAdvanceDays };
}

async function fetchBusyRows(
  supabase: ClientSupabaseClient,
  barberId: string,
  fromMs: number,
  toMs: number,
): Promise<unknown[] | null> {
  const ranges: { from: string; to: string }[] = [];

  for (let start = fromMs; start < toMs; start += BUSY_CHUNK_MS) {
    const end = Math.min(start + BUSY_CHUNK_MS, toMs);
    ranges.push({ from: new Date(start).toISOString(), to: new Date(end).toISOString() });
  }

  const results = await Promise.all(
    ranges.map((range) =>
      supabase.rpc("get_barber_busy_times", {
        p_barber_id: barberId,
        p_from: range.from,
        p_to: range.to,
      }),
    ),
  );

  const rows: unknown[] = [];

  for (const result of results) {
    if (result.error) {
      console.error("[client/booking] تعذّرت قراءة الأوقات المشغولة", {
        code: result.error.code,
        message: result.error.message,
      });

      return null;
    }

    if (Array.isArray(result.data)) {
      rows.push(...result.data);
    }
  }

  return rows;
}

/** يجمع قواعد الحجز وأيام النافذة وتوفّر الحلاق، أو يرجع سبب الفشل. */
export async function loadBookingAvailability(
  supabase: ClientSupabaseClient,
  barberId: string,
  nowMs: number,
): Promise<BookingAvailabilityResult> {
  const settingsResult = await supabase
    .from("salon_settings")
    .select(BOOKING_RULES_SELECT_COLUMNS)
    .eq("id", SALON_SETTINGS_ROW_ID)
    .maybeSingle();

  if (settingsResult.error) {
    console.error("[client/booking] تعذّرت قراءة قواعد الحجز", {
      code: settingsResult.error.code,
    });

    return { ok: false, failure: "settings" };
  }

  const rules = parseBookingRules(settingsResult.data);

  if (rules === null) {
    console.error("[client/booking] قواعد الحجز غير صالحة أو الصف غير موجود");

    return { ok: false, failure: "settings" };
  }

  const dates = listBookingDates(rules, nowMs);
  const firstDate = dates[0];
  const lastDate = dates[dates.length - 1];

  if (!firstDate || !lastDate) {
    return {
      ok: true,
      rules,
      dates: [],
      availability: { workingHours: [], breaks: [], timeOff: [], busy: [] },
    };
  }

  const fromMs = getLocalDayRange(firstDate, rules.timeZone).startMs;
  const toMs = getLocalDayRange(lastDate, rules.timeZone).endMs;

  const [schedulesResult, busyRows] = await Promise.all([
    supabase
      .from("barber_schedules")
      .select(AVAILABILITY_SCHEDULE_SELECT_COLUMNS)
      .eq("barber_id", barberId),
    fetchBusyRows(supabase, barberId, fromMs, toMs),
  ]);

  if (schedulesResult.error) {
    console.error("[client/booking] تعذّرت قراءة جدول الحلاق", {
      code: schedulesResult.error.code,
    });

    return { ok: false, failure: "schedules" };
  }

  if (busyRows === null) {
    return { ok: false, failure: "busy_times" };
  }

  const { availability, skippedCount } = buildBarberAvailability(
    schedulesResult.data ?? [],
    busyRows,
  );

  if (skippedCount > 0) {
    console.warn("[client/booking] تُخطّيت صفوف جدول أو حجوزات غير سليمة", {
      count: skippedCount,
    });
  }

  return { ok: true, rules, dates, availability };
}