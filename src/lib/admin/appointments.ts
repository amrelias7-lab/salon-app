/**
 * حجوزات المدير (6A): مواعيد يوم واحد بتوقيت الصالون، مع تصفية اختيارية بحلاق.
 *
 * الحالة في الرابط: /admin/appointments?date=YYYY-MM-DD&barber=<id>
 * (بلا date = اليوم الحالي بتوقيت الصالون، وبلا barber = كل الحلاقين).
 *
 * يُستعمل على الخادم فقط: parseBarberAppointmentRow تستدعي formatServicePrice (خادم فقط، القسم 1-ح).
 * لا يقرأ الوقت الحالي بنفسه (nowMs يصل داخل السياق من getRequestNowMs()).
 */

import { parseDateInput } from "@/lib/admin/time-off";
import { ROLE_HOME } from "@/lib/auth/routes";
import {
  parseBarberAppointmentRow,
  type BarberAppointmentItem,
  type BarberScheduleContext,
} from "@/lib/barber/my-schedule";
import { BARBER_NAME_FALLBACK } from "@/lib/booking/catalog";
import { WEEKDAY_NAMES } from "@/lib/booking/days";
import { isBookingId } from "@/lib/booking/selection";
import {
  addDaysToDate,
  compareDateParts,
  dayOfWeekOf,
  type DateParts,
} from "@/lib/time-zone";

export const ADMIN_APPOINTMENTS_PATH = `${ROLE_HOME.admin}/appointments`;

export const ADMIN_APPOINTMENTS_PARAMS = {
  date: "date",
  barber: "barber",
} as const;

/** أعمدة BARBER_SCHEDULE_SELECT_COLUMNS نفسها مع barber_id (اسم الحلاق يُؤخذ من profiles). */
export const ADMIN_APPOINTMENTS_SELECT_COLUMNS =
  "barber_id, id, starts_at, ends_at, status, source, customer_name, customer_phone, notes, total_price, appointment_services(service_name)";

/** أقصى عدد مواعيد يُقرأ ليوم واحد (بترتيب البداية). */
export const ADMIN_APPOINTMENTS_READ_LIMIT = 300;

export type AdminAppointmentsSearchParams = Record<
  string,
  string | string[] | undefined
>;

export type AdminAppointmentsParams = {
  /** null = لم يُحدَّد تاريخ (اليوم الحالي) أو كان غير صالح */
  date: DateParts | null;
  /** null = كل الحلاقين أو معرّف غير صالح */
  barberId: string | null;
  hasInvalidDateParam: boolean;
  hasInvalidBarberParam: boolean;
};

export type AdminAppointmentItem = BarberAppointmentItem & {
  barberId: string;
  barberName: string;
};

/** مفتاح العدّ بحسب ما تعرضه البطاقة: «ended» لـ booked أو arrived الذي مضى وقته. */
export type AdminStatusKey =
  | "booked"
  | "arrived"
  | "ended"
  | "completed"
  | "no_show"
  | "cancelled";

export const ADMIN_STATUS_ORDER: readonly AdminStatusKey[] = [
  "booked",
  "arrived",
  "ended",
  "completed",
  "no_show",
  "cancelled",
];

export type AdminStatusCount = {
  key: AdminStatusKey;
  label: string;
  count: number;
};

export type AdminAppointmentsView = {
  items: AdminAppointmentItem[];
  total: number;
  counts: AdminStatusCount[];
  hasMore: boolean;
  skippedCount: number;
};

export type AdminAppointmentsHrefInput = {
  /** YYYY-MM-DD، وnull أو غيابه = اليوم الحالي */
  date?: string | null;
  barberId?: string | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readFirstParam(
  params: AdminAppointmentsSearchParams,
  name: string,
): string | null {
  const value = params[name];
  const first = Array.isArray(value) ? value[0] : value;

  if (typeof first !== "string") {
    return null;
  }

  const trimmed = first.trim();

  return trimmed === "" ? null : trimmed;
}

/** يقرأ معاملات الصفحة وينقّيها (بلا تحقق من وجود الحلاق في القاعدة). */
export function parseAdminAppointmentsParams(
  params: AdminAppointmentsSearchParams,
): AdminAppointmentsParams {
  let date: DateParts | null = null;
  let hasInvalidDateParam = false;
  const rawDate = readFirstParam(params, ADMIN_APPOINTMENTS_PARAMS.date);

  if (rawDate !== null) {
    const parsed = parseDateInput(rawDate);

    if (parsed === null) {
      hasInvalidDateParam = true;
    } else {
      date = parsed;
    }
  }

  let barberId: string | null = null;
  let hasInvalidBarberParam = false;
  const rawBarber = readFirstParam(params, ADMIN_APPOINTMENTS_PARAMS.barber);

  if (rawBarber !== null) {
    const id = rawBarber.toLowerCase();

    if (isBookingId(id)) {
      barberId = id;
    } else {
      hasInvalidBarberParam = true;
    }
  }

  return { date, barberId, hasInvalidDateParam, hasInvalidBarberParam };
}

/** يبني رابط الصفحة بالتاريخ والحلاق المطلوبين. */
export function buildAdminAppointmentsHref(
  input: AdminAppointmentsHrefInput = {},
): string {
  const search = new URLSearchParams();

  if (input.date) {
    search.set(ADMIN_APPOINTMENTS_PARAMS.date, input.date);
  }

  if (input.barberId) {
    search.set(ADMIN_APPOINTMENTS_PARAMS.barber, input.barberId);
  }

  const query = search.toString();

  return query === ""
    ? ADMIN_APPOINTMENTS_PATH
    : `${ADMIN_APPOINTMENTS_PATH}?${query}`;
}

/** «اليوم · الأربعاء 9/12» و«غداً · …» و«أمس · …»، أو اليوم بتاريخه (مع السنة إن اختلفت). */
export function describeAdminAppointmentsDay(
  date: DateParts,
  today: DateParts,
): string {
  const weekday = WEEKDAY_NAMES[dayOfWeekOf(date)] ?? "";
  const base =
    date.year === today.year
      ? `${weekday} ${date.day}/${date.month}`
      : `${weekday} ${date.day}/${date.month}/${date.year}`;

  if (compareDateParts(date, today) === 0) {
    return `اليوم · ${base}`;
  }

  if (compareDateParts(date, addDaysToDate(today, 1)) === 0) {
    return `غداً · ${base}`;
  }

  if (compareDateParts(date, addDaysToDate(today, -1)) === 0) {
    return `أمس · ${base}`;
  }

  return base;
}

function getStatusKey(
  item: BarberAppointmentItem,
  nowMs: number,
): AdminStatusKey {
  if ((item.status === "booked" || item.status === "arrived") && item.endMs <= nowMs) {
    return "ended";
  }

  return item.status;
}

/**
 * يحوّل صفوف القاعدة (بالأعمدة ADMIN_APPOINTMENTS_SELECT_COLUMNS) إلى عناصر عرض،
 * مع اسم الحلاق من barberNames (الاحتياطي «حلاق») وعدّادات الحالات.
 * الصف غير السليم يُتخطّى ويُعدّ في skippedCount. تُعرض كل الحالات بما فيها الملغاة.
 */
export function buildAdminAppointmentsView(
  rows: readonly unknown[],
  ctx: BarberScheduleContext,
  barberNames: ReadonlyMap<string, string>,
): AdminAppointmentsView {
  const items: AdminAppointmentItem[] = [];
  const counted = new Map<AdminStatusKey, AdminStatusCount>();
  let skippedCount = 0;

  for (const row of rows) {
    const base = parseBarberAppointmentRow(row, ctx);
    const barberId =
      isRecord(row) && typeof row.barber_id === "string" ? row.barber_id : null;

    if (base === null || barberId === null) {
      skippedCount += 1;
      continue;
    }

    items.push({
      ...base,
      barberId,
      barberName: barberNames.get(barberId) ?? BARBER_NAME_FALLBACK,
    });

    // تسمية العدّاد هي نفسها تسمية البطاقة، فلا تتكرر نصوص الحالات هنا
    const key = getStatusKey(base, ctx.nowMs);
    const current = counted.get(key);

    if (current) {
      current.count += 1;
    } else {
      counted.set(key, { key, label: base.statusLabel, count: 1 });
    }
  }

  items.sort((a, b) => a.startMs - b.startMs || a.id.localeCompare(b.id));

  const counts = ADMIN_STATUS_ORDER.flatMap((key) => {
    const entry = counted.get(key);

    return entry ? [entry] : [];
  });

  return {
    items,
    total: items.length,
    counts,
    hasMore: rows.length >= ADMIN_APPOINTMENTS_READ_LIMIT,
    skippedCount,
  };
}