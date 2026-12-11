import { SALON_SETTINGS_ROW_ID } from "@/lib/admin/settings";
import {
  BARBERS_PUBLIC_SELECT_COLUMNS,
  parseBookableBarberRow,
} from "@/lib/booking/catalog";
import {
  APPOINTMENT_SETTINGS_SELECT_COLUMNS,
  MY_APPOINTMENTS_READ_LIMIT,
  MY_APPOINTMENTS_SELECT_COLUMNS,
  buildMyAppointmentsView,
  collectMyAppointmentBarberIds,
  evaluateCancellation,
  formatMomentLabel,
  parseAppointmentSettings,
  parseCancellationRow,
  type AppointmentSettings,
  type MyAppointmentsView,
} from "@/lib/booking/my-appointments";
import { isBookingId } from "@/lib/booking/selection";
import type { ClientSupabaseClient } from "@/lib/client/guard";

/** يقرأ المنطقة الزمنية والعملة ومهلة الإلغاء من `salon_settings` (مقروءة للزبون). */
async function readAppointmentSettings(
  supabase: ClientSupabaseClient
): Promise<AppointmentSettings | null> {
  const { data, error } = await supabase
    .from("salon_settings")
    .select(APPOINTMENT_SETTINGS_SELECT_COLUMNS)
    .eq("id", SALON_SETTINGS_ROW_ID)
    .maybeSingle();

  if (error) {
    console.error("readAppointmentSettings failed:", error.code, error.message);
    return null;
  }

  const settings = parseAppointmentSettings(data);
  if (!settings) {
    console.error("readAppointmentSettings: invalid or missing settings row");
  }
  return settings;
}

export type MyAppointmentsLoadResult =
  | { ok: true; view: MyAppointmentsView; cancelBeforeMinutes: number }
  | { ok: false };

/** حجوزات الزبون الحالي (قادمة وسابقة) بجلسته وتحت RLS. */
export async function loadMyAppointments(
  supabase: ClientSupabaseClient,
  userId: string,
  nowMs: number
): Promise<MyAppointmentsLoadResult> {
  const [settings, appointments] = await Promise.all([
    readAppointmentSettings(supabase),
    supabase
      .from("appointments")
      .select(MY_APPOINTMENTS_SELECT_COLUMNS)
      .eq("client_id", userId)
      .order("starts_at", { ascending: false })
      .order("id", { ascending: true })
      .limit(MY_APPOINTMENTS_READ_LIMIT),
  ]);

  if (!settings) return { ok: false };

  if (appointments.error) {
    console.error(
      "loadMyAppointments failed:",
      appointments.error.code,
      appointments.error.message
    );
    return { ok: false };
  }

  const rows: unknown[] = Array.isArray(appointments.data)
    ? appointments.data
    : [];

  // أسماء الحلاقين من العرض العام (الفعّالون فقط؛ غيرهم يظهرون بالاسم الاحتياطي).
  const barberNames = new Map<string, string>();
  const barberIds = collectMyAppointmentBarberIds(rows);

  if (barberIds.length > 0) {
    const { data: barberRows, error: barberError } = await supabase
      .from("barbers_public")
      .select(BARBERS_PUBLIC_SELECT_COLUMNS)
      .in("id", barberIds);

    if (barberError) {
      console.error(
        "loadMyAppointments barbers failed:",
        barberError.code,
        barberError.message
      );
    } else {
      for (const barberRow of barberRows ?? []) {
        const barber = parseBookableBarberRow(barberRow);
        if (barber) barberNames.set(barber.id, barber.name);
      }
    }
  }

  const view = buildMyAppointmentsView(rows, {
    timeZone: settings.timeZone,
    currency: settings.currency,
    cancelBeforeMinutes: settings.cancelBeforeMinutes,
    nowMs,
    barberNames,
  });

  if (view.skippedCount > 0) {
    console.error(
      `loadMyAppointments: skipped ${view.skippedCount} invalid appointment row(s)`
    );
  }

  return {
    ok: true,
    view,
    cancelBeforeMinutes: settings.cancelBeforeMinutes,
  };
}

export type CancellationSectionState =
  | { kind: "hidden" }
  | { kind: "unavailable" }
  | { kind: "closed" }
  | { kind: "allowed"; deadlineLabel: string };

/** حالة قسم الإلغاء في صفحة تفاصيل الحجز. */
export async function loadCancellationSection(
  supabase: ClientSupabaseClient,
  userId: string,
  appointmentId: string,
  nowMs: number
): Promise<CancellationSectionState> {
  if (!isBookingId(appointmentId)) return { kind: "hidden" };

  const [settings, appointment] = await Promise.all([
    readAppointmentSettings(supabase),
    supabase
      .from("appointments")
      .select("status, starts_at")
      .eq("id", appointmentId)
      .eq("client_id", userId)
      .maybeSingle(),
  ]);

  if (appointment.error) {
    console.error(
      "loadCancellationSection failed:",
      appointment.error.code,
      appointment.error.message
    );
    return { kind: "unavailable" };
  }

  const parsed = parseCancellationRow(appointment.data);
  // حجز غير موجود أو غير سليم الصف: لا قسم.
  if (!parsed) return { kind: "hidden" };
  // غير `booked` أو بدأ موعده: لا قسم (الحالة تظهر في الصفحة نفسها).
  if (parsed.status !== "booked" || nowMs >= parsed.startMs) {
    return { kind: "hidden" };
  }

  if (!settings) return { kind: "unavailable" };

  const info = evaluateCancellation({
    status: parsed.status,
    startMs: parsed.startMs,
    nowMs,
    cancelBeforeMinutes: settings.cancelBeforeMinutes,
  });

  if (info.kind === "allowed") {
    return {
      kind: "allowed",
      deadlineLabel: formatMomentLabel(info.deadlineMs, settings.timeZone, nowMs),
    };
  }
  if (info.kind === "closed") return { kind: "closed" };
  return { kind: "hidden" };
}