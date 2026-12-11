import { SALON_SETTINGS_ROW_ID } from "@/lib/admin/settings";
import {
  BARBER_SCHEDULE_LOOKBACK_MS,
  BARBER_SCHEDULE_READ_LIMIT,
  BARBER_SCHEDULE_SELECT_COLUMNS,
  buildBarberScheduleView,
  type BarberScheduleView,
} from "@/lib/barber/my-schedule";
import type { BarberSupabaseClient } from "@/lib/barber/guard";
import {
  APPOINTMENT_SETTINGS_SELECT_COLUMNS,
  parseAppointmentSettings,
  type AppointmentSettings,
} from "@/lib/booking/my-appointments";

/** يقرأ المنطقة الزمنية والعملة من `salon_settings` (مقروءة للحلاق). */
async function readScheduleSettings(
  supabase: BarberSupabaseClient
): Promise<AppointmentSettings | null> {
  const { data, error } = await supabase
    .from("salon_settings")
    .select(APPOINTMENT_SETTINGS_SELECT_COLUMNS)
    .eq("id", SALON_SETTINGS_ROW_ID)
    .maybeSingle();

  if (error) {
    console.error("readScheduleSettings failed:", error.code, error.message);
    return null;
  }

  const settings = parseAppointmentSettings(data);
  if (!settings) {
    console.error("readScheduleSettings: invalid or missing settings row");
  }
  return settings;
}

export type BarberScheduleLoadResult =
  | { ok: true; view: BarberScheduleView }
  | { ok: false };

/** مواعيد الحلاق الحالي (اليوم والقادمة) بجلسته وتحت RLS. */
export async function loadBarberSchedule(
  supabase: BarberSupabaseClient,
  userId: string,
  nowMs: number
): Promise<BarberScheduleLoadResult> {
  const sinceIso = new Date(nowMs - BARBER_SCHEDULE_LOOKBACK_MS).toISOString();

  const [settings, appointments] = await Promise.all([
    readScheduleSettings(supabase),
    supabase
      .from("appointments")
      .select(BARBER_SCHEDULE_SELECT_COLUMNS)
      .eq("barber_id", userId)
      .neq("status", "cancelled")
      .gte("starts_at", sinceIso)
      .order("starts_at", { ascending: true })
      .order("id", { ascending: true })
      .limit(BARBER_SCHEDULE_READ_LIMIT),
  ]);

  if (!settings) return { ok: false };

  if (appointments.error) {
    console.error(
      "loadBarberSchedule failed:",
      appointments.error.code,
      appointments.error.message
    );
    return { ok: false };
  }

  const rows: unknown[] = Array.isArray(appointments.data)
    ? appointments.data
    : [];

  const view = buildBarberScheduleView(rows, {
    timeZone: settings.timeZone,
    currency: settings.currency,
    nowMs,
  });

  if (view.skippedCount > 0) {
    console.error(
      `loadBarberSchedule: skipped ${view.skippedCount} invalid appointment row(s)`
    );
  }

  return { ok: true, view };
}