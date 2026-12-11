import {
  SCHEDULE_TIME_ERROR_MESSAGE,
  WEEK_DAYS,
  formatTimeLabel,
  parseTimeInput,
} from "@/lib/admin/schedules";
import { toLatinDigits } from "@/lib/auth/credentials";
import {
  addDaysToDate,
  compareDateParts,
  dayOfWeekOf,
  formatDateParts,
  utcToZonedParts,
  zonedPartsToUtc,
  type DateParts,
  type ZonedParts,
} from "@/lib/time-zone";

/* ------------------------------------------------------------------ */
/* الأنواع والثوابت                                                    */
/* ------------------------------------------------------------------ */

export const TIME_OFF_FIELDS = [
  "startDate",
  "startTime",
  "endDate",
  "endTime",
  "allDay",
  "reason",
] as const;
export type TimeOffField = (typeof TIME_OFF_FIELDS)[number];

/** كلها نصوص كما تصل من النموذج. allDay: "1" (يوم كامل) أو "" (بوقت). */
export type TimeOffValues = Record<TimeOffField, string>;
export type TimeOffFieldErrors = Partial<Record<TimeOffField, string>>;

export const ALL_DAY_ON = "1";
export const ALL_DAY_OFF = "";

/** الافتراضي لإجازة جديدة: يوم كامل. */
export const EMPTY_TIME_OFF_VALUES: TimeOffValues = {
  startDate: "",
  startTime: "",
  endDate: "",
  endTime: "",
  allDay: ALL_DAY_ON,
  reason: "",
};

export const TIME_OFF_SELECT_COLUMNS = "id, off_starts_at, off_ends_at, reason";

export const TIME_OFF_REASON_MAX_LENGTH = 120;
/** أطول مدة لإجازة واحدة (حد من التطبيق فقط). */
export const TIME_OFF_MAX_DAYS = 366;
export const TIME_OFF_MIN_YEAR = 2000;
export const TIME_OFF_MAX_YEAR = 2100;
/** عدد الإجازات المنتهية المعروضة. */
export const PAST_TIME_OFF_DISPLAY_LIMIT = 10;

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const MAX_RAW_FIELD_LENGTH = 500;

const DATE_ERROR_MESSAGE = "أدخل تاريخاً صالحاً.";
const TIME_GAP_MESSAGE =
  "هذا الوقت غير موجود في منطقة الصالون الزمنية بسبب تغيير التوقيت الصيفي. اختر وقتاً آخر.";

export type TimeOffData = {
  /** لحظة البداية بصيغة ISO (UTC) كما تُحفظ في off_starts_at */
  startsAt: string;
  /** لحظة النهاية بصيغة ISO (UTC) كما تُحفظ في off_ends_at (النهاية غير شاملة) */
  endsAt: string;
  startMs: number;
  endMs: number;
  reason: string | null;
  /** قيم النموذج بعد التطبيع */
  values: TimeOffValues;
};

export type TimeOffValidation =
  | { ok: true; data: TimeOffData }
  | { ok: false; errors: TimeOffFieldErrors };

export type TimeOffPhase = "current" | "upcoming" | "past";

/** صف جاهز للعرض (قابل للتمرير من الخادم إلى المتصفح). */
export type TimeOffEntry = {
  id: string;
  startMs: number;
  phase: TimeOffPhase;
  allDay: boolean;
  /** نص جاهز بتوقيت الصالون */
  summary: string;
  reason: string | null;
  /** قيم النموذج عند التعديل */
  values: TimeOffValues;
};

export type TimeOffView = {
  /** الجارية والقادمة، بترتيب البداية تصاعدياً */
  active: TimeOffEntry[];
  /** آخر المنتهية (بحد PAST_TIME_OFF_DISPLAY_LIMIT)، الأحدث أولاً */
  past: TimeOffEntry[];
  hiddenPastCount: number;
  skippedCount: number;
};

/* ------------------------------------------------------------------ */
/* مساعدات                                                             */
/* ------------------------------------------------------------------ */

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function toDateParts(parts: ZonedParts): DateParts {
  return { year: parts.year, month: parts.month, day: parts.day };
}

function isMidnight(parts: ZonedParts): boolean {
  return parts.hour === 0 && parts.minute === 0;
}

function dateLabel(date: DateParts): string {
  const weekday = WEEK_DAYS.find((day) => day.value === dayOfWeekOf(date));
  return `${weekday ? weekday.label : ""} ${formatDateParts(date)}`.trim();
}

function toHourMinute(time: string): { hour: number; minute: number } {
  const [hour, minute] = time.split(":").map(Number);
  return { hour, minute };
}

function isAllDayValue(raw: string): boolean {
  return raw === "1" || raw === "on";
}

/** يقبل YYYY-MM-DD (أرقام لاتينية أو عربية) ويرفض التواريخ غير الموجودة. */
export function parseDateInput(raw: string): DateParts | null {
  const value = toLatinDigits(raw).trim();
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(value);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (year < TIME_OFF_MIN_YEAR || year > TIME_OFF_MAX_YEAR) return null;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }

  return { year, month, day };
}

export function cleanTimeOffReason(input: string): string {
  const spaced = input.replace(/\s+/g, " ").trim();
  let result = "";
  for (const char of spaced) {
    const code = char.codePointAt(0) ?? 0;
    if (code >= 32 && code !== 127) result += char;
  }
  return result.trim();
}

/* ------------------------------------------------------------------ */
/* قراءة النموذج والتحقق                                               */
/* ------------------------------------------------------------------ */

export function readTimeOffFormText(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.slice(0, MAX_RAW_FIELD_LENGTH) : "";
}

export function readTimeOffFormValues(formData: FormData): TimeOffValues {
  return {
    startDate: readTimeOffFormText(formData, "startDate"),
    startTime: readTimeOffFormText(formData, "startTime"),
    endDate: readTimeOffFormText(formData, "endDate"),
    endTime: readTimeOffFormText(formData, "endTime"),
    allDay: isAllDayValue(readTimeOffFormText(formData, "allDay"))
      ? ALL_DAY_ON
      : ALL_DAY_OFF,
    reason: readTimeOffFormText(formData, "reason"),
  };
}

/**
 * يتحقق من القيم ويحوّل التاريخ والوقت من توقيت الصالون إلى لحظات UTC.
 * - يوم كامل: من 00:00 في تاريخ البداية حتى 00:00 في اليوم التالي لتاريخ النهاية
 *   (تاريخ النهاية شامل، وإن تُرك فارغاً فالإجازة يوم واحد).
 * - بوقت: من تاريخ ووقت البداية إلى تاريخ ووقت النهاية.
 */
export function validateTimeOffValues(
  values: TimeOffValues,
  timeZone: string,
): TimeOffValidation {
  const errors: TimeOffFieldErrors = {};
  const allDay = isAllDayValue(values.allDay);

  let startDate: DateParts | null = null;
  let endDate: DateParts | null = null;
  let startTime: string | null = null;
  let endTime: string | null = null;

  if (values.startDate.trim() === "") {
    errors.startDate = "تاريخ البداية مطلوب.";
  } else {
    startDate = parseDateInput(values.startDate);
    if (startDate === null) errors.startDate = DATE_ERROR_MESSAGE;
  }

  if (values.endDate.trim() === "") {
    if (allDay) {
      endDate = startDate;
    } else {
      errors.endDate = "تاريخ النهاية مطلوب.";
    }
  } else {
    endDate = parseDateInput(values.endDate);
    if (endDate === null) errors.endDate = DATE_ERROR_MESSAGE;
  }

  if (!allDay) {
    if (values.startTime.trim() === "") {
      errors.startTime = "وقت البداية مطلوب.";
    } else {
      startTime = parseTimeInput(values.startTime);
      if (startTime === null) errors.startTime = SCHEDULE_TIME_ERROR_MESSAGE;
    }

    if (values.endTime.trim() === "") {
      errors.endTime = "وقت النهاية مطلوب.";
    } else {
      endTime = parseTimeInput(values.endTime);
      if (endTime === null) errors.endTime = SCHEDULE_TIME_ERROR_MESSAGE;
    }
  }

  if (
    startDate !== null &&
    endDate !== null &&
    errors.endDate === undefined &&
    compareDateParts(endDate, startDate) < 0
  ) {
    errors.endDate = "تاريخ النهاية يجب ألا يسبق تاريخ البداية.";
  }

  const cleanedReason = cleanTimeOffReason(values.reason);
  if (cleanedReason.length > TIME_OFF_REASON_MAX_LENGTH) {
    errors.reason = `السبب لا يتجاوز ${TIME_OFF_REASON_MAX_LENGTH} حرفاً.`;
  }
  const reason = cleanedReason === "" ? null : cleanedReason;

  if (Object.keys(errors).length > 0 || startDate === null || endDate === null) {
    return { ok: false, errors };
  }

  let startMs: number;
  let endMs: number;

  if (allDay) {
    startMs = zonedPartsToUtc({ ...startDate, hour: 0, minute: 0 }, timeZone).ms;
    endMs = zonedPartsToUtc(
      { ...addDaysToDate(endDate, 1), hour: 0, minute: 0 },
      timeZone,
    ).ms;
  } else {
    if (startTime === null || endTime === null) {
      return { ok: false, errors };
    }

    const start = zonedPartsToUtc(
      { ...startDate, ...toHourMinute(startTime) },
      timeZone,
    );
    const end = zonedPartsToUtc({ ...endDate, ...toHourMinute(endTime) }, timeZone);

    if (!start.exists) errors.startTime = TIME_GAP_MESSAGE;
    if (!end.exists) errors.endTime = TIME_GAP_MESSAGE;
    if (Object.keys(errors).length > 0) {
      return { ok: false, errors };
    }

    startMs = start.ms;
    endMs = end.ms;

    if (endMs <= startMs) {
      errors.endTime = "وقت النهاية يجب أن يكون بعد وقت البداية.";
      return { ok: false, errors };
    }
  }

  if (endMs - startMs > TIME_OFF_MAX_DAYS * MS_PER_DAY) {
    errors.endDate = `مدة الإجازة لا تتجاوز ${TIME_OFF_MAX_DAYS} يوماً.`;
    return { ok: false, errors };
  }

  return {
    ok: true,
    data: {
      startsAt: new Date(startMs).toISOString(),
      endsAt: new Date(endMs).toISOString(),
      startMs,
      endMs,
      reason,
      values: {
        ...analyzeTimeOffRange(startMs, endMs, timeZone).values,
        reason: reason ?? "",
      },
    },
  };
}

/* ------------------------------------------------------------------ */
/* العرض (بتوقيت الصالون)                                              */
/* ------------------------------------------------------------------ */

type RangeAnalysis = {
  allDay: boolean;
  summary: string;
  values: Omit<TimeOffValues, "reason">;
};

/**
 * يحوّل لحظتين UTC إلى وصف بتوقيت الصالون وإلى قيم نموذج.
 * تُعدّ الفترة "يوماً كاملاً" إن بدأت 00:00 وانتهت 00:00 بتوقيت الصالون.
 */
function analyzeTimeOffRange(
  startMs: number,
  endMs: number,
  timeZone: string,
): RangeAnalysis {
  const start = utcToZonedParts(startMs, timeZone);
  const end = utcToZonedParts(endMs, timeZone);
  const startDate = toDateParts(start);
  const endDate = toDateParts(end);

  if (isMidnight(start) && isMidnight(end)) {
    const lastDay = addDaysToDate(endDate, -1);
    const order = compareDateParts(lastDay, startDate);
    if (order >= 0) {
      return {
        allDay: true,
        summary:
          order === 0
            ? `${dateLabel(startDate)} · يوم كامل`
            : `من ${dateLabel(startDate)} إلى ${dateLabel(lastDay)} · يوم كامل`,
        values: {
          startDate: formatDateParts(startDate),
          startTime: "",
          endDate: formatDateParts(lastDay),
          endTime: "",
          allDay: ALL_DAY_ON,
        },
      };
    }
  }

  const startTime = `${pad2(start.hour)}:${pad2(start.minute)}`;
  const endTime = `${pad2(end.hour)}:${pad2(end.minute)}`;
  const sameDate = compareDateParts(startDate, endDate) === 0;

  return {
    allDay: false,
    summary: sameDate
      ? `${dateLabel(startDate)}، من ${formatTimeLabel(startTime)} إلى ${formatTimeLabel(endTime)}`
      : `من ${dateLabel(startDate)}، ${formatTimeLabel(startTime)} إلى ${dateLabel(endDate)}، ${formatTimeLabel(endTime)}`,
    values: {
      startDate: formatDateParts(startDate),
      startTime,
      endDate: formatDateParts(endDate),
      endTime,
      allDay: ALL_DAY_OFF,
    },
  };
}

/** وصف نصي لفترة إجازة بتوقيت الصالون (للرسائل). */
export function describeTimeOffRange(
  startMs: number,
  endMs: number,
  timeZone: string,
): string {
  return analyzeTimeOffRange(startMs, endMs, timeZone).summary;
}

function parseTimestamp(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? null : ms;
}

function getPhase(startMs: number, endMs: number, nowMs: number): TimeOffPhase {
  if (endMs <= nowMs) return "past";
  if (startMs <= nowMs) return "current";
  return "upcoming";
}

/** تحويل صف من القاعدة (بلا أنواع مولّدة). الصف غير السليم يرجع null. */
export function parseTimeOffRow(
  row: unknown,
  timeZone: string,
  nowMs: number,
): TimeOffEntry | null {
  if (typeof row !== "object" || row === null) return null;
  const record = row as Record<string, unknown>;

  const { id } = record;
  if (typeof id !== "string") return null;

  const startMs = parseTimestamp(record.off_starts_at);
  const endMs = parseTimestamp(record.off_ends_at);
  if (startMs === null || endMs === null || endMs <= startMs) return null;

  const reason =
    typeof record.reason === "string" && record.reason.trim() !== ""
      ? record.reason.trim()
      : null;

  const analysis = analyzeTimeOffRange(startMs, endMs, timeZone);

  return {
    id,
    startMs,
    phase: getPhase(startMs, endMs, nowMs),
    allDay: analysis.allDay,
    summary: analysis.summary,
    reason,
    values: { ...analysis.values, reason: reason ?? "" },
  };
}

/**
 * يبني ما تعرضه الصفحة من صفوف القاعدة.
 * تستدعي Date.now() داخلها، ويجب أن تُستدعى بعد قراءة الكوكيز أو البيانات (كما في الصفحة).
 */
export function buildTimeOffView(rows: unknown, timeZone: string): TimeOffView {
  const nowMs = Date.now();
  const list: unknown[] = Array.isArray(rows) ? rows : [];

  const entries: TimeOffEntry[] = [];
  let skippedCount = 0;

  for (const row of list) {
    const entry = parseTimeOffRow(row, timeZone, nowMs);
    if (entry) {
      entries.push(entry);
    } else {
      skippedCount += 1;
    }
  }

  const active = entries
    .filter((entry) => entry.phase !== "past")
    .sort((a, b) => a.startMs - b.startMs);

  const pastAll = entries
    .filter((entry) => entry.phase === "past")
    .sort((a, b) => b.startMs - a.startMs);

  return {
    active,
    past: pastAll.slice(0, PAST_TIME_OFF_DISPLAY_LIMIT),
    hiddenPastCount: Math.max(0, pastAll.length - PAST_TIME_OFF_DISPLAY_LIMIT),
    skippedCount,
  };
}