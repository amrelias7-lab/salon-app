/**
 * قراءة ما يلزم لحساب أوقات الحجز المباشر لليوم الحالي بجلسة الحلاق (تحت RLS):
 * المنطقة الزمنية وفاصل الأوقات من salon_settings، وجدول الحلاق وإجازاته من barber_schedules،
 * والحجوزات المشغولة اليوم من get_barber_busy_times.
 *
 * الحجز المباشر لا يخضع للمهلة المسبقة ولا لأبعد يوم، لذلك تُثبَّت القاعدتان هنا
 * (minNoticeMinutes = 0 وmaxAdvanceDays = 1) ولا تُقرآن من الإعدادات.
 * nowMs يُمرَّر من المستدعي (الصفحة بعد getRequestNowMs()، أو الـ Action).
 */

import { isValidTimeZone, SALON_SETTINGS_ROW_ID } from "@/lib/admin/settings";
import type { BarberSupabaseClient } from "@/lib/barber/guard";
import {
  AVAILABILITY_SCHEDULE_SELECT_COLUMNS,
  buildBarberAvailability,
  getLocalDayRange,
  type BarberAvailability,
  type BookingRules,
} from "@/lib/booking/slots";
import { utcToZonedParts, type DateParts } from "@/lib/time-zone";

const WALK_IN_SETTINGS_SELECT_COLUMNS = "timezone, slot_interval_minutes";
const WALK_IN_MIN_NOTICE_MINUTES = 0;
const WALK_IN_MAX_ADVANCE_DAYS = 1;
const MINUTES_PER_DAY = 1440;

export type WalkInAvailabilityFailure = "settings" | "schedules" | "busy_times";

export type WalkInAvailabilityResult =
  | {
      ok: true;
      rules: BookingRules;
      today: DateParts;
      availability: BarberAvailability;
    }
  | {
      ok: false;
      failure: WalkInAvailabilityFailure;
    };

function parseWalkInRules(row: unknown): BookingRules | null {
  if (typeof row !== "object" || row === null) {
    return null;
  }

  const record = row as Record<string, unknown>;
  const timeZone = typeof record.timezone === "string" ? record.timezone : null;
  const interval = record.slot_interval_minutes;

  if (
    timeZone === null ||
    !isValidTimeZone(timeZone) ||
    typeof interval !== "number" ||
    !Number.isInteger(interval) ||
    interval <= 0 ||
    interval > MINUTES_PER_DAY
  ) {
    return null;
  }

  return {
    timeZone,
    slotIntervalMinutes: interval,
    minNoticeMinutes: WALK_IN_MIN_NOTICE_MINUTES,
    maxAdvanceDays: WALK_IN_MAX_ADVANCE_DAYS,
  };
}

/** يجمع قواعد الحجز المباشر وتاريخ اليوم وتوفّر الحلاق لليوم، أو يرجع سبب الفشل. */
export async function loadWalkInAvailability(
  supabase: BarberSupabaseClient,
  barberId: string,
  nowMs: number,
): Promise<WalkInAvailabilityResult> {
  const settingsResult = await supabase
    .from("salon_settings")
    .select(WALK_IN_SETTINGS_SELECT_COLUMNS)
    .eq("id", SALON_SETTINGS_ROW_ID)
    .maybeSingle();

  if (settingsResult.error) {
    console.error("[barber/walk-in] تعذّرت قراءة إعدادات الحجز", {
      code: settingsResult.error.code,
    });

    return { ok: false, failure: "settings" };
  }

  const rules = parseWalkInRules(settingsResult.data);

  if (rules === null) {
    console.error("[barber/walk-in] إعدادات الحجز غير صالحة أو الصف غير موجود");

    return { ok: false, failure: "settings" };
  }

  const local = utcToZonedParts(nowMs, rules.timeZone);
  const today: DateParts = { year: local.year, month: local.month, day: local.day };
  const dayRange = getLocalDayRange(today, rules.timeZone);

  const [schedulesResult, busyResult] = await Promise.all([
    supabase
      .from("barber_schedules")
      .select(AVAILABILITY_SCHEDULE_SELECT_COLUMNS)
      .eq("barber_id", barberId),
    supabase.rpc("get_barber_busy_times", {
      p_barber_id: barberId,
      p_from: dayRange.startIso,
      p_to: dayRange.endIso,
    }),
  ]);

  if (schedulesResult.error) {
    console.error("[barber/walk-in] تعذّرت قراءة جدول الحلاق", {
      code: schedulesResult.error.code,
    });

    return { ok: false, failure: "schedules" };
  }

  if (busyResult.error) {
    console.error("[barber/walk-in] تعذّرت قراءة الأوقات المشغولة", {
      code: busyResult.error.code,
      message: busyResult.error.message,
    });

    return { ok: false, failure: "busy_times" };
  }

  const busyRows: unknown[] = Array.isArray(busyResult.data) ? busyResult.data : [];
  const { availability, skippedCount } = buildBarberAvailability(
    schedulesResult.data ?? [],
    busyRows,
  );

  if (skippedCount > 0) {
    console.warn("[barber/walk-in] تُخطّيت صفوف جدول أو حجوزات غير سليمة", {
      count: skippedCount,
    });
  }

  return { ok: true, rules, today, availability };
}