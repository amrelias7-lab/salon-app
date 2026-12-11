import { formatServicePrice } from "@/lib/admin/services";
import { isValidCurrencyCode, isValidTimeZone } from "@/lib/admin/settings";
import { ROLE_HOME } from "@/lib/auth/routes";
import { BARBER_NAME_FALLBACK } from "@/lib/booking/catalog";
import { WEEKDAY_NAMES } from "@/lib/booking/days";
import { formatSlotTimeLabel } from "@/lib/booking/slots";
import { dayOfWeekOf, utcToZonedParts } from "@/lib/time-zone";

/**
 * منطق «حجوزاتي» (4G): تحويل صفوف القاعدة إلى عناصر عرض، والتجميع، وأهلية الإلغاء.
 * نقي: لا يقرأ الوقت الحالي بنفسه (`nowMs` يُمرَّر من `getRequestNowMs()`).
 * دوال التنسيق تُستدعى على الخادم (`formatServicePrice` خادم فقط، القسم 1-ح).
 */

export const MY_APPOINTMENTS_PATH = `${ROLE_HOME.client}/appointments`;

export const MY_APPOINTMENTS_SELECT_COLUMNS =
  "id, barber_id, starts_at, ends_at, status, total_price, appointment_services(service_name)";

export const APPOINTMENT_SETTINGS_SELECT_COLUMNS =
  "timezone, currency, cancel_before_minutes";

/** أقصى عدد حجوزات يُقرأ في طلب واحد. */
export const MY_APPOINTMENTS_READ_LIMIT = 200;

/** عدد الحجوزات السابقة المعروضة (الأحدث أولاً). */
export const PAST_APPOINTMENTS_DISPLAY_LIMIT = 10;

const MS_PER_MINUTE = 60_000;

export const MY_APPOINTMENT_STATUSES = [
  "booked",
  "arrived",
  "completed",
  "no_show",
  "cancelled",
] as const;

export type MyAppointmentStatus = (typeof MY_APPOINTMENT_STATUSES)[number];

export type MyAppointmentTone = "active" | "neutral" | "muted";

const STATUS_LABELS: Record<MyAppointmentStatus, string> = {
  booked: "محجوز",
  arrived: "تم الحضور",
  completed: "مكتمل",
  no_show: "لم تحضر",
  cancelled: "ملغي",
};

const ENDED_STATUS_LABEL = "انتهى الموعد";

export type AppointmentSettings = {
  timeZone: string;
  currency: string;
  cancelBeforeMinutes: number;
};

export type CancellationInfo =
  | { kind: "none" }
  | { kind: "closed" }
  | { kind: "allowed"; deadlineMs: number };

export type MyAppointmentItem = {
  id: string;
  href: string;
  startMs: number;
  endMs: number;
  status: MyAppointmentStatus;
  isUpcoming: boolean;
  statusLabel: string;
  tone: MyAppointmentTone;
  dateLabel: string;
  timeLabel: string;
  barberName: string;
  serviceNames: string[];
  priceLabel: string;
  cancelState: "allowed" | "closed" | "none";
  cancelDeadlineLabel: string | null;
};

export type MyAppointmentsContext = {
  timeZone: string;
  currency: string;
  cancelBeforeMinutes: number;
  nowMs: number;
  barberNames: ReadonlyMap<string, string>;
};

export type MyAppointmentsView = {
  upcoming: MyAppointmentItem[];
  past: MyAppointmentItem[];
  hasMorePast: boolean;
  skippedCount: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isMyAppointmentStatus(
  value: unknown
): value is MyAppointmentStatus {
  return (
    typeof value === "string" &&
    (MY_APPOINTMENT_STATUSES as readonly string[]).includes(value)
  );
}

/** يتحقق من صف `salon_settings` (المنطقة الزمنية والعملة ومهلة الإلغاء). */
export function parseAppointmentSettings(
  row: unknown
): AppointmentSettings | null {
  if (!isRecord(row)) return null;

  const timezone = row.timezone;
  const currency = row.currency;
  const cancelBefore = row.cancel_before_minutes;

  if (typeof timezone !== "string" || !isValidTimeZone(timezone)) return null;
  if (typeof currency !== "string" || !isValidCurrencyCode(currency)) {
    return null;
  }
  if (
    typeof cancelBefore !== "number" ||
    !Number.isInteger(cancelBefore) ||
    cancelBefore < 0
  ) {
    return null;
  }

  return { timeZone: timezone, currency, cancelBeforeMinutes: cancelBefore };
}

/**
 * أهلية الإلغاء في الواجهة: الحجز `booked` ولم يبدأ، والآن قبل
 * (البداية − مهلة الإلغاء). القاعدة هي الحكم النهائي.
 */
export function evaluateCancellation(input: {
  status: MyAppointmentStatus;
  startMs: number;
  nowMs: number;
  cancelBeforeMinutes: number;
}): CancellationInfo {
  if (input.status !== "booked" || input.nowMs >= input.startMs) {
    return { kind: "none" };
  }

  const deadlineMs = input.startMs - input.cancelBeforeMinutes * MS_PER_MINUTE;
  if (input.nowMs <= deadlineMs) return { kind: "allowed", deadlineMs };
  return { kind: "closed" };
}

/** «الأحد 14/12» (مع السنة إن اختلفت عن سنة الآن) بتوقيت الصالون. */
export function formatAppointmentDate(
  ms: number,
  timeZone: string,
  currentYear: number
): string {
  const parts = utcToZonedParts(ms, timeZone);
  const weekday = WEEKDAY_NAMES[dayOfWeekOf(parts)] ?? "";
  const base = `${parts.day}/${parts.month}`;
  const date = parts.year === currentYear ? base : `${base}/${parts.year}`;
  return weekday ? `${weekday} ${date}` : date;
}

/** «9:00 ص» بتوقيت الصالون. */
export function formatAppointmentTime(ms: number, timeZone: string): string {
  const parts = utcToZonedParts(ms, timeZone);
  return formatSlotTimeLabel(parts.hour * 60 + parts.minute);
}

/** «الأحد 14/12 · 8:00 ص» (يحتاج `nowMs` لتحديد سنة الآن). */
export function formatMomentLabel(
  ms: number,
  timeZone: string,
  nowMs: number
): string {
  const currentYear = utcToZonedParts(nowMs, timeZone).year;
  return `${formatAppointmentDate(ms, timeZone, currentYear)} · ${formatAppointmentTime(ms, timeZone)}`;
}

function countLabel(
  n: number,
  one: string,
  two: string,
  few: string,
  many: string
): string {
  if (n === 1) return one;
  if (n === 2) return two;
  if (n >= 3 && n <= 10) return `${n} ${few}`;
  return `${n} ${many}`;
}

/** جملة مهلة الإلغاء للعرض («مهلة الإلغاء: ساعتان على الأقل قبل الموعد.»). */
export function formatCancelWindow(minutes: number): string {
  if (minutes <= 0) return "يمكن إلغاء الحجز حتى موعده.";

  let amount: string;
  if (minutes % 1440 === 0) {
    amount = countLabel(minutes / 1440, "يوم", "يومان", "أيام", "يوماً");
  } else if (minutes % 60 === 0) {
    amount = countLabel(minutes / 60, "ساعة", "ساعتان", "ساعات", "ساعة");
  } else {
    amount = countLabel(minutes, "دقيقة", "دقيقتان", "دقائق", "دقيقة");
  }

  return `مهلة الإلغاء: ${amount} على الأقل قبل الموعد.`;
}

function presentStatus(
  status: MyAppointmentStatus,
  isUpcoming: boolean
): { label: string; tone: MyAppointmentTone } {
  if (status === "booked" || status === "arrived") {
    return isUpcoming
      ? { label: STATUS_LABELS[status], tone: "active" }
      : { label: ENDED_STATUS_LABEL, tone: "neutral" };
  }
  if (status === "completed") {
    return { label: STATUS_LABELS.completed, tone: "neutral" };
  }
  return { label: STATUS_LABELS[status], tone: "muted" };
}

/** معرّفات الحلاقين الفريدة في الصفوف (لقراءة أسمائهم من `barbers_public`). */
export function collectMyAppointmentBarberIds(
  rows: readonly unknown[]
): string[] {
  const ids = new Set<string>();
  for (const row of rows) {
    if (isRecord(row) && typeof row.barber_id === "string") {
      ids.add(row.barber_id);
    }
  }
  return [...ids];
}

/** يحوّل صف حجز إلى عنصر عرض، أو null إن كان الصف غير سليم. */
export function parseMyAppointmentRow(
  row: unknown,
  ctx: MyAppointmentsContext
): MyAppointmentItem | null {
  if (!isRecord(row)) return null;

  const { id, status, starts_at: startsAt, ends_at: endsAt } = row;
  if (typeof id !== "string" || !isMyAppointmentStatus(status)) return null;
  if (typeof startsAt !== "string" || typeof endsAt !== "string") return null;

  const startMs = Date.parse(startsAt);
  const endMs = Date.parse(endsAt);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return null;
  }

  const rawPrice = row.total_price;
  const price = typeof rawPrice === "string" ? Number(rawPrice) : rawPrice;
  if (typeof price !== "number" || !Number.isFinite(price) || price < 0) {
    return null;
  }

  const serviceNames: string[] = [];
  if (Array.isArray(row.appointment_services)) {
    for (const service of row.appointment_services) {
      if (isRecord(service) && typeof service.service_name === "string") {
        const name = service.service_name.trim();
        if (name) serviceNames.push(name);
      }
    }
  }

  const barberName =
    (typeof row.barber_id === "string"
      ? ctx.barberNames.get(row.barber_id)
      : undefined) ?? BARBER_NAME_FALLBACK;

  const isUpcoming =
    (status === "booked" || status === "arrived") && endMs > ctx.nowMs;
  const presented = presentStatus(status, isUpcoming);

  const cancellation = isUpcoming
    ? evaluateCancellation({
        status,
        startMs,
        nowMs: ctx.nowMs,
        cancelBeforeMinutes: ctx.cancelBeforeMinutes,
      })
    : ({ kind: "none" } as CancellationInfo);

  const currentYear = utcToZonedParts(ctx.nowMs, ctx.timeZone).year;

  return {
    id,
    href: `${MY_APPOINTMENTS_PATH}/${id}`,
    startMs,
    endMs,
    status,
    isUpcoming,
    statusLabel: presented.label,
    tone: presented.tone,
    dateLabel: formatAppointmentDate(startMs, ctx.timeZone, currentYear),
    timeLabel: `من ${formatAppointmentTime(startMs, ctx.timeZone)} إلى ${formatAppointmentTime(endMs, ctx.timeZone)}`,
    barberName,
    serviceNames,
    priceLabel: formatServicePrice(price, ctx.currency),
    cancelState: cancellation.kind,
    cancelDeadlineLabel:
      cancellation.kind === "allowed"
        ? formatMomentLabel(cancellation.deadlineMs, ctx.timeZone, ctx.nowMs)
        : null,
  };
}

/** يقسم الصفوف إلى «قادمة» (الأقرب أولاً) و«سابقة» (الأحدث أولاً، آخر 10). */
export function buildMyAppointmentsView(
  rows: readonly unknown[],
  ctx: MyAppointmentsContext
): MyAppointmentsView {
  const upcoming: MyAppointmentItem[] = [];
  const past: MyAppointmentItem[] = [];
  let skippedCount = 0;

  for (const row of rows) {
    const item = parseMyAppointmentRow(row, ctx);
    if (!item) {
      skippedCount += 1;
      continue;
    }
    if (item.isUpcoming) upcoming.push(item);
    else past.push(item);
  }

  upcoming.sort((a, b) => a.startMs - b.startMs || a.id.localeCompare(b.id));
  past.sort((a, b) => b.startMs - a.startMs || a.id.localeCompare(b.id));

  return {
    upcoming,
    past: past.slice(0, PAST_APPOINTMENTS_DISPLAY_LIMIT),
    hasMorePast:
      past.length > PAST_APPOINTMENTS_DISPLAY_LIMIT ||
      rows.length >= MY_APPOINTMENTS_READ_LIMIT,
    skippedCount,
  };
}

/** صف الحجز لقسم الإلغاء في صفحة التفاصيل (الحالة وبداية الموعد). */
export function parseCancellationRow(
  row: unknown
): { status: MyAppointmentStatus; startMs: number } | null {
  if (!isRecord(row)) return null;
  if (!isMyAppointmentStatus(row.status)) return null;
  if (typeof row.starts_at !== "string") return null;

  const startMs = Date.parse(row.starts_at);
  if (!Number.isFinite(startMs)) return null;

  return { status: row.status, startMs };
}