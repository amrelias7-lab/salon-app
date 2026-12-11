/**
 * عرض حجز الزبون: صفحة التفاصيل الآن، وقائمة «حجوزاتي» في 4G.
 * نقي. parseClientAppointmentRow تُستدعى على الخادم فقط لأنها تنسّق الأسعار بـ formatServicePrice.
 */

import { formatServiceDuration, formatServicePrice } from "@/lib/admin/services";
import { ROLE_HOME } from "@/lib/auth/routes";
import { WEEKDAY_NAMES } from "@/lib/booking/days";
import { isBookingId } from "@/lib/booking/selection";
import { formatSlotTimeLabel, parseInstantMs } from "@/lib/booking/slots";
import { dayOfWeekOf, formatDateParts, utcToZonedParts } from "@/lib/time-zone";

export const CLIENT_APPOINTMENTS_PATH = `${ROLE_HOME.client}/appointments`;

export const NEW_APPOINTMENT_PARAM = "new";

export const APPOINTMENT_STATUSES = [
  "booked",
  "arrived",
  "completed",
  "no_show",
  "cancelled",
] as const;

export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

export const APPOINTMENT_STATUS_LABELS: Record<AppointmentStatus, string> = {
  booked: "محجوز",
  arrived: "وصل",
  completed: "مكتمل",
  no_show: "لم يحضر",
  cancelled: "ملغى",
};

export const CLIENT_APPOINTMENT_SELECT_COLUMNS =
  "id, barber_id, starts_at, ends_at, status, total_price, notes, appointment_services(service_name, unit_price, duration_minutes)";

export type ClientAppointmentService = {
  name: string;
  priceLabel: string;
  durationLabel: string;
};

export type ClientAppointment = {
  id: string;
  barberId: string;
  startMs: number;
  endMs: number;
  status: AppointmentStatus;
  statusLabel: string;
  dateLabel: string;
  timeLabel: string;
  totalPriceLabel: string;
  notes: string | null;
  services: ClientAppointmentService[];
};

/** رابط تفاصيل الحجز، مع ?new=1 بعد حجز جديد. */
export function buildAppointmentHref(
  appointmentId: string,
  options: { isNew?: boolean } = {},
): string {
  const base = `${CLIENT_APPOINTMENTS_PATH}/${appointmentId}`;

  return options.isNew ? `${base}?${NEW_APPOINTMENT_PARAM}=1` : base;
}

function isAppointmentStatus(value: unknown): value is AppointmentStatus {
  return (
    typeof value === "string" && (APPOINTMENT_STATUSES as readonly string[]).includes(value)
  );
}

function readNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);

    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
}

/** «الأربعاء 9/12/2026» و«من 9:00 ص إلى 9:20 ص» بتوقيت الصالون. */
export function describeAppointmentTime(
  startMs: number,
  endMs: number,
  timeZone: string,
): { dateLabel: string; timeLabel: string } {
  const start = utcToZonedParts(startMs, timeZone);
  const end = utcToZonedParts(endMs, timeZone);
  const date = { year: start.year, month: start.month, day: start.day };
  const [year, month, day] = formatDateParts(date).split("-").map(Number);
  const weekday = WEEKDAY_NAMES[dayOfWeekOf(date)] ?? "";
  const startLabel = formatSlotTimeLabel(start.hour * 60 + start.minute);
  const endLabel = formatSlotTimeLabel(end.hour * 60 + end.minute);

  return {
    dateLabel: `${weekday} ${day}/${month}/${year}`,
    timeLabel: `من ${startLabel} إلى ${endLabel}`,
  };
}

function parseAppointmentServices(value: unknown, currency: string): ClientAppointmentService[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const services: ClientAppointmentService[] = [];

  for (const item of value) {
    if (typeof item !== "object" || item === null) {
      continue;
    }

    const record = item as Record<string, unknown>;
    const name =
      typeof record.service_name === "string" && record.service_name.trim() !== ""
        ? record.service_name.trim()
        : "خدمة";
    const price = readNumber(record.unit_price);
    const duration = readNumber(record.duration_minutes);

    services.push({
      name,
      priceLabel: price === null ? "—" : formatServicePrice(price, currency),
      durationLabel: duration === null ? "—" : formatServiceDuration(duration),
    });
  }

  return services;
}

/** صف حجز (مع appointment_services المضمّنة) إلى ClientAppointment، أو null إن كان غير سليم. */
export function parseClientAppointmentRow(
  row: unknown,
  timeZone: string,
  currency: string,
): ClientAppointment | null {
  if (typeof row !== "object" || row === null) {
    return null;
  }

  const record = row as Record<string, unknown>;
  const id = typeof record.id === "string" ? record.id.toLowerCase() : null;
  const barberId = typeof record.barber_id === "string" ? record.barber_id.toLowerCase() : null;
  const startMs = parseInstantMs(record.starts_at);
  const endMs = parseInstantMs(record.ends_at);
  const totalPrice = readNumber(record.total_price);

  if (
    !isBookingId(id) ||
    !isBookingId(barberId) ||
    startMs === null ||
    endMs === null ||
    endMs <= startMs ||
    !isAppointmentStatus(record.status)
  ) {
    return null;
  }

  const { dateLabel, timeLabel } = describeAppointmentTime(startMs, endMs, timeZone);
  const notes =
    typeof record.notes === "string" && record.notes.trim() !== "" ? record.notes.trim() : null;

  return {
    id,
    barberId,
    startMs,
    endMs,
    status: record.status,
    statusLabel: APPOINTMENT_STATUS_LABELS[record.status],
    dateLabel,
    timeLabel,
    totalPriceLabel: totalPrice === null ? "—" : formatServicePrice(totalPrice, currency),
    notes,
    services: parseAppointmentServices(record.appointment_services, currency),
  };
}