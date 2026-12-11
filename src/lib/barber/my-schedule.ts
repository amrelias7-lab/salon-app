import { formatServicePrice } from "@/lib/admin/services";
import { PHONE_MAX_DIGITS, PHONE_MIN_DIGITS } from "@/lib/auth/credentials";
import {
  formatAppointmentDate,
  formatAppointmentTime,
  isMyAppointmentStatus,
  type MyAppointmentStatus,
  type MyAppointmentTone,
} from "@/lib/booking/my-appointments";
import {
  addDaysToDate,
  formatDateParts,
  utcToZonedParts,
  type DateParts,
} from "@/lib/time-zone";

/**
 * منطق «مواعيدي» للحلاق (5B): تحويل صفوف القاعدة إلى عناصر عرض مجمّعة بالأيام.
 * نقي: لا يقرأ الوقت الحالي بنفسه (`nowMs` يُمرَّر من `getRequestNowMs()`).
 * دوال التنسيق تُستدعى على الخادم (`formatServicePrice` خادم فقط، القسم 1-ح).
 * يعرض اليوم (بتوقيت الصالون) والأيام القادمة فقط، بلا سجل للسابقة وبلا الملغاة.
 */

const MS_PER_HOUR = 3_600_000;

export const BARBER_SCHEDULE_SELECT_COLUMNS =
  "id, starts_at, ends_at, status, source, customer_name, customer_phone, notes, total_price, appointment_services(service_name)";

/** أقصى عدد مواعيد يُقرأ في طلب واحد (الأقرب أولاً). */
export const BARBER_SCHEDULE_READ_LIMIT = 300;

/**
 * هامش رجوع في الاستعلام (36 ساعة) يضمن شمول بداية «اليوم» بتوقيت الصالون
 * مهما كان فرق التوقيت. التصفية الفعلية بتاريخ الصالون تتم في `buildBarberScheduleView`.
 */
export const BARBER_SCHEDULE_LOOKBACK_MS = 36 * MS_PER_HOUR;

export const BARBER_CUSTOMER_NAME_FALLBACK = "عميل";

export type BarberAppointmentSource = "online" | "walk_in";

export type BarberAppointmentItem = {
  id: string;
  startMs: number;
  endMs: number;
  status: MyAppointmentStatus;
  source: BarberAppointmentSource;
  statusLabel: string;
  tone: MyAppointmentTone;
  isOngoing: boolean;
  /** هل بدأ الموعد (البداية ≤ الآن). يُخفى زر «لم يحضر» قبل البدء (5C). */
  hasStarted: boolean;
  timeLabel: string;
  customerName: string;
  customerPhone: string | null;
  customerPhoneHref: string | null;
  notes: string | null;
  serviceNames: string[];
  priceLabel: string;
};

export type BarberDayGroup = {
  key: string;
  label: string;
  isToday: boolean;
  count: number;
  countLabel: string;
  items: BarberAppointmentItem[];
};

export type BarberScheduleView = {
  days: BarberDayGroup[];
  hasUpcoming: boolean;
  hasMore: boolean;
  skippedCount: number;
};

export type BarberScheduleContext = {
  timeZone: string;
  currency: string;
  nowMs: number;
};

const STATUS_LABELS: Record<MyAppointmentStatus, string> = {
  booked: "محجوز",
  arrived: "حضر",
  completed: "مكتمل",
  no_show: "لم يحضر",
  cancelled: "ملغي",
};

const ENDED_STATUS_LABEL = "انتهى الموعد";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function cleanText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  return text ? text : null;
}

/** «موعد واحد» و«موعدان» و«N مواعيد» و«N موعداً». */
export function formatAppointmentCount(count: number): string {
  if (count === 1) return "موعد واحد";
  if (count === 2) return "موعدان";
  if (count >= 3 && count <= 10) return `${count} مواعيد`;
  return `${count} موعداً`;
}

/**
 * الهاتف المخزَّن أرقام دولية بدون + (القسم 1)، فنعرضه بعلامة + ونبني منه رابط اتصال.
 * أي قيمة بغير هذه الصيغة تُعرض كما هي بلا رابط.
 */
function presentPhone(raw: unknown): {
  phone: string | null;
  href: string | null;
} {
  const text = cleanText(raw);
  if (!text) return { phone: null, href: null };

  const isInternational =
    /^\d+$/.test(text) &&
    text.length >= PHONE_MIN_DIGITS &&
    text.length <= PHONE_MAX_DIGITS;

  if (isInternational) return { phone: `+${text}`, href: `tel:+${text}` };
  return { phone: text, href: null };
}

function presentStatus(
  status: MyAppointmentStatus,
  endMs: number,
  nowMs: number
): { label: string; tone: MyAppointmentTone } {
  if (status === "booked" || status === "arrived") {
    return endMs > nowMs
      ? { label: STATUS_LABELS[status], tone: "active" }
      : { label: ENDED_STATUS_LABEL, tone: "neutral" };
  }
  if (status === "completed") {
    return { label: STATUS_LABELS.completed, tone: "neutral" };
  }
  return { label: STATUS_LABELS[status], tone: "muted" };
}

/** يحوّل صف حجز إلى عنصر عرض، أو null إن كان الصف غير سليم. */
export function parseBarberAppointmentRow(
  row: unknown,
  ctx: BarberScheduleContext
): BarberAppointmentItem | null {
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
      if (isRecord(service)) {
        const name = cleanText(service.service_name);
        if (name) serviceNames.push(name);
      }
    }
  }

  const phone = presentPhone(row.customer_phone);
  const presented = presentStatus(status, endMs, ctx.nowMs);
  const isOngoing =
    (status === "booked" || status === "arrived") &&
    startMs <= ctx.nowMs &&
    ctx.nowMs < endMs;

  return {
    id,
    startMs,
    endMs,
    status,
    source: row.source === "walk_in" ? "walk_in" : "online",
    statusLabel: presented.label,
    tone: presented.tone,
    isOngoing,
    hasStarted: startMs <= ctx.nowMs,
    timeLabel: `من ${formatAppointmentTime(startMs, ctx.timeZone)} إلى ${formatAppointmentTime(endMs, ctx.timeZone)}`,
    customerName: cleanText(row.customer_name) ?? BARBER_CUSTOMER_NAME_FALLBACK,
    customerPhone: phone.phone,
    customerPhoneHref: phone.href,
    notes: cleanText(row.notes),
    serviceNames,
    priceLabel: formatServicePrice(price, ctx.currency),
  };
}

function toDateParts(ms: number, timeZone: string): DateParts {
  const zoned = utcToZonedParts(ms, timeZone);
  return { year: zoned.year, month: zoned.month, day: zoned.day };
}

/**
 * يجمّع الصفوف (مرتّبة بالبداية تصاعدياً) في أيام بتوقيت الصالون:
 * اليوم أولاً (يظهر دائماً ولو فارغاً) ثم القادمة. ما قبل اليوم والملغاة يُتخطّى.
 */
export function buildBarberScheduleView(
  rows: readonly unknown[],
  ctx: BarberScheduleContext
): BarberScheduleView {
  const todayDate = toDateParts(ctx.nowMs, ctx.timeZone);
  const todayKey = formatDateParts(todayDate);
  const tomorrowKey = formatDateParts(addDaysToDate(todayDate, 1));
  const currentYear = todayDate.year;

  const groups = new Map<string, BarberAppointmentItem[]>();
  groups.set(todayKey, []);
  let skippedCount = 0;

  for (const row of rows) {
    const item = parseBarberAppointmentRow(row, ctx);
    if (!item) {
      skippedCount += 1;
      continue;
    }
    if (item.status === "cancelled") continue;

    const key = formatDateParts(toDateParts(item.startMs, ctx.timeZone));
    if (key < todayKey) continue;

    const list = groups.get(key);
    if (list) list.push(item);
    else groups.set(key, [item]);
  }

  const days: BarberDayGroup[] = [...groups.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, items]) => {
      items.sort((a, b) => a.startMs - b.startMs || a.id.localeCompare(b.id));

      const isToday = key === todayKey;
      const referenceMs = items[0]?.startMs ?? ctx.nowMs;
      const date = formatAppointmentDate(referenceMs, ctx.timeZone, currentYear);
      const label = isToday
        ? `اليوم · ${date}`
        : key === tomorrowKey
          ? `غداً · ${date}`
          : date;

      return {
        key,
        label,
        isToday,
        count: items.length,
        countLabel: formatAppointmentCount(items.length),
        items,
      };
    });

  return {
    days,
    hasUpcoming: days.some((day) => !day.isToday),
    hasMore: rows.length >= BARBER_SCHEDULE_READ_LIMIT,
    skippedCount,
  };
}