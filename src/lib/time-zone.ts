/**
 * أدوات المناطق الزمنية (نقية، تصلح للخادم والمتصفح، بدون مكتبات).
 * "وقت محلي" هو التاريخ والساعة كما تُرى على ساعة الحائط في منطقة معيّنة،
 * و"لحظة" هي عدد ميلي ثانية UTC.
 */

export type DateParts = { year: number; month: number; day: number };
export type ZonedParts = DateParts & { hour: number; minute: number };

const MS_PER_MINUTE = 60 * 1000;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function getFormatter(timeZone: string): Intl.DateTimeFormat {
  const cached = formatterCache.get(timeZone);
  if (cached) return cached;

  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  formatterCache.set(timeZone, formatter);
  return formatter;
}

type RawParts = ZonedParts & { second: number };

function readZonedParts(utcMs: number, timeZone: string): RawParts {
  const parts = getFormatter(timeZone).formatToParts(new Date(utcMs));

  const read = (type: Intl.DateTimeFormatPartTypes): number => {
    const part = parts.find((item) => item.type === type);
    return part ? Number(part.value) : Number.NaN;
  };

  const hour = read("hour");

  return {
    year: read("year"),
    month: read("month"),
    day: read("day"),
    hour: hour === 24 ? 0 : hour,
    minute: read("minute"),
    second: read("second"),
  };
}

/** فرق المنطقة عن UTC بالدقائق عند لحظة معيّنة (موجب شرق غرينتش). */
export function getTimeZoneOffsetMinutes(utcMs: number, timeZone: string): number {
  const raw = readZonedParts(utcMs, timeZone);
  const wallClockAsUtc = Date.UTC(
    raw.year,
    raw.month - 1,
    raw.day,
    raw.hour,
    raw.minute,
    raw.second,
  );
  const truncated = Math.floor(utcMs / 1000) * 1000;
  return Math.round((wallClockAsUtc - truncated) / MS_PER_MINUTE);
}

/** لحظة UTC إلى التاريخ والوقت المحلي في المنطقة. */
export function utcToZonedParts(utcMs: number, timeZone: string): ZonedParts {
  const raw = readZonedParts(utcMs, timeZone);
  return {
    year: raw.year,
    month: raw.month,
    day: raw.day,
    hour: raw.hour,
    minute: raw.minute,
  };
}

function isSameZonedParts(a: ZonedParts, b: ZonedParts): boolean {
  return (
    a.year === b.year &&
    a.month === b.month &&
    a.day === b.day &&
    a.hour === b.hour &&
    a.minute === b.minute
  );
}

/**
 * الوقت المحلي في المنطقة إلى لحظة UTC.
 * - وقت مكرر (عند الرجوع من التوقيت الصيفي): تُختار اللحظة الأولى.
 * - وقت غير موجود (عند التقديم للتوقيت الصيفي): exists = false، و ms هي أقرب لحظة بعده.
 */
export function zonedPartsToUtc(
  parts: ZonedParts,
  timeZone: string,
): { ms: number; exists: boolean } {
  const wallClockAsUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
  );

  const offsetBefore = getTimeZoneOffsetMinutes(wallClockAsUtc - MS_PER_DAY, timeZone);
  const offsetAfter = getTimeZoneOffsetMinutes(wallClockAsUtc + MS_PER_DAY, timeZone);

  const candidates = [
    wallClockAsUtc - offsetBefore * MS_PER_MINUTE,
    wallClockAsUtc - offsetAfter * MS_PER_MINUTE,
  ];

  const valid = candidates.filter((candidate) =>
    isSameZonedParts(utcToZonedParts(candidate, timeZone), parts),
  );

  if (valid.length > 0) {
    return { ms: Math.min(...valid), exists: true };
  }
  return { ms: Math.max(...candidates), exists: false };
}

/** إضافة أيام (أو طرحها بقيمة سالبة) إلى تاريخ تقويمي. */
export function addDaysToDate(date: DateParts, days: number): DateParts {
  const shifted = new Date(Date.UTC(date.year, date.month - 1, date.day + days));
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  };
}

/** 0 = الأحد ... 6 = السبت (يطابق day_of_week في القاعدة). */
export function dayOfWeekOf(date: DateParts): number {
  return new Date(Date.UTC(date.year, date.month - 1, date.day)).getUTCDay();
}

/** سالب إن كان a قبل b، وصفر إن تساويا، وموجب إن كان a بعد b. */
export function compareDateParts(a: DateParts, b: DateParts): number {
  return (
    Date.UTC(a.year, a.month - 1, a.day) - Date.UTC(b.year, b.month - 1, b.day)
  );
}

/** YYYY-MM-DD (صيغة حقل type="date"). */
export function formatDateParts(date: DateParts): string {
  const month = String(date.month).padStart(2, "0");
  const day = String(date.day).padStart(2, "0");
  return `${date.year}-${month}-${day}`;
}