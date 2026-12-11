import { toLatinDigits } from "@/lib/auth/credentials";

/* ------------------------------------------------------------------ */
/* الأنواع والثوابت                                                    */
/* ------------------------------------------------------------------ */

export const WEEKLY_ENTRY_KINDS = ["working_hours", "break"] as const;
export type WeeklyEntryKind = (typeof WEEKLY_ENTRY_KINDS)[number];

/** عناوين الأقسام داخل بطاقة اليوم. */
export const WEEKLY_ENTRY_KIND_LABELS: Record<WeeklyEntryKind, string> = {
  working_hours: "ساعات الدوام",
  break: "الاستراحات",
};

/** أسماء مفردة تُستعمل في الرسائل وفي aria-label. */
export const WEEKLY_ENTRY_NAMES: Record<WeeklyEntryKind, string> = {
  working_hours: "الدوام",
  break: "الاستراحة",
};

export const WEEKLY_ENTRY_ADD_LABELS: Record<WeeklyEntryKind, string> = {
  working_hours: "إضافة دوام",
  break: "إضافة استراحة",
};

export const WEEKLY_ENTRY_EMPTY_LABELS: Record<WeeklyEntryKind, string> = {
  working_hours: "لا يوجد دوام.",
  break: "لا توجد استراحات.",
};

export type WeekDay = { value: number; label: string };

/** 0 = الأحد ... 6 = السبت (يطابق عمود day_of_week في القاعدة). */
export const WEEK_DAYS: readonly WeekDay[] = [
  { value: 0, label: "الأحد" },
  { value: 1, label: "الاثنين" },
  { value: 2, label: "الثلاثاء" },
  { value: 3, label: "الأربعاء" },
  { value: 4, label: "الخميس" },
  { value: 5, label: "الجمعة" },
  { value: 6, label: "السبت" },
];

export const SCHEDULE_ENTRY_FIELDS = ["startTime", "endTime"] as const;
export type ScheduleEntryField = (typeof SCHEDULE_ENTRY_FIELDS)[number];
export type ScheduleEntryValues = Record<ScheduleEntryField, string>;
export type ScheduleEntryFieldErrors = Partial<Record<ScheduleEntryField, string>>;

export type ScheduleEntryData = {
  /** بصيغة HH:MM */
  startTime: string;
  /** بصيغة HH:MM */
  endTime: string;
};

export type ScheduleEntryValidation =
  | { ok: true; data: ScheduleEntryData }
  | { ok: false; errors: ScheduleEntryFieldErrors };

/** صف جاهز للعرض (قابل للتمرير من الخادم إلى المتصفح). */
export type ScheduleEntry = {
  id: string;
  kind: WeeklyEntryKind;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  startLabel: string;
  endLabel: string;
};

export type ScheduleOwnerRow = {
  id: string;
  barberId: string;
  kind: WeeklyEntryKind;
  dayOfWeek: number;
};

export type TimeRange = {
  id: string;
  startTime: string;
  endTime: string;
};

export type BarberOption = {
  id: string;
  name: string;
  isActive: boolean;
};

export const EMPTY_SCHEDULE_ENTRY_VALUES: ScheduleEntryValues = {
  startTime: "",
  endTime: "",
};

export const SCHEDULE_SELECT_COLUMNS = "id, kind, day_of_week, start_time, end_time";

export const SCHEDULE_TIME_ERROR_MESSAGE = "أدخل وقتاً صالحاً.";

/** سقف طول أي نص خام قادم من النموذج. */
const MAX_RAW_FIELD_LENGTH = 50;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/* ------------------------------------------------------------------ */
/* مساعدات عامة                                                        */
/* ------------------------------------------------------------------ */

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

export function isValidScheduleId(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

export function isWeeklyEntryKind(value: unknown): value is WeeklyEntryKind {
  return (
    typeof value === "string" &&
    (WEEKLY_ENTRY_KINDS as readonly string[]).includes(value)
  );
}

/** يقبل "0" إلى "6" فقط (نصاً)، وإلا null. */
export function parseDayOfWeek(raw: string): number | null {
  const value = toLatinDigits(raw).trim();
  if (!/^[0-6]$/.test(value)) return null;
  return Number(value);
}

/* ------------------------------------------------------------------ */
/* الوقت                                                               */
/* ------------------------------------------------------------------ */

/**
 * وقت من النموذج: HH:MM أو H:MM (أرقام لاتينية أو عربية).
 * يرجع HH:MM أو null. الحد الأعلى 23:59 (الفترة لا تعبر منتصف الليل).
 */
export function parseTimeInput(raw: string): string | null {
  const value = toLatinDigits(raw).trim();
  const match = /^(\d{1,2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return `${pad2(hours)}:${pad2(minutes)}`;
}

/** وقت من القاعدة: HH:MM:SS أو HH:MM. يرجع HH:MM أو null. */
export function parseDbTime(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const match = /^(\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/.exec(value);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return `${pad2(hours)}:${pad2(minutes)}`;
}

/** "HH:MM" إلى دقائق من بداية اليوم. */
export function timeToMinutes(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

/** عرض بنظام 12 ساعة: "9:00 ص" و"5:30 م". دالة نصية بحتة فلا تختلف بين الخادم والمتصفح. */
export function formatTimeLabel(time: string): string {
  const [hours, minutes] = time.split(":").map(Number);
  const suffix = hours < 12 ? "ص" : "م";
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${hour12}:${pad2(minutes)} ${suffix}`;
}

/* ------------------------------------------------------------------ */
/* قراءة النموذج والتحقق                                               */
/* ------------------------------------------------------------------ */

export function readScheduleFormText(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.slice(0, MAX_RAW_FIELD_LENGTH) : "";
}

export function readScheduleEntryFormValues(formData: FormData): ScheduleEntryValues {
  return {
    startTime: readScheduleFormText(formData, "startTime"),
    endTime: readScheduleFormText(formData, "endTime"),
  };
}

export function validateScheduleEntryValues(
  values: ScheduleEntryValues,
): ScheduleEntryValidation {
  const errors: ScheduleEntryFieldErrors = {};
  let startTime: string | null = null;
  let endTime: string | null = null;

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

  if (
    startTime !== null &&
    endTime !== null &&
    timeToMinutes(endTime) <= timeToMinutes(startTime)
  ) {
    errors.endTime = "وقت النهاية يجب أن يكون بعد وقت البداية في اليوم نفسه.";
  }

  if (Object.keys(errors).length > 0 || startTime === null || endTime === null) {
    return { ok: false, errors };
  }

  return { ok: true, data: { startTime, endTime } };
}

export function scheduleEntryDataToValues(data: ScheduleEntryData): ScheduleEntryValues {
  return { startTime: data.startTime, endTime: data.endTime };
}

export function scheduleEntryToValues(entry: ScheduleEntry): ScheduleEntryValues {
  return { startTime: entry.startTime, endTime: entry.endTime };
}

/* ------------------------------------------------------------------ */
/* التداخل                                                             */
/* ------------------------------------------------------------------ */

/**
 * أول فترة تتداخل مع المرشّحة (التلامس عند الطرف مسموح: نهاية 12:00 وبداية 12:00).
 * `excludeId` لاستثناء الفترة التي تُعدَّل.
 */
export function findOverlappingRange(
  existing: readonly TimeRange[],
  candidate: ScheduleEntryData,
  excludeId?: string,
): TimeRange | null {
  const start = timeToMinutes(candidate.startTime);
  const end = timeToMinutes(candidate.endTime);

  for (const range of existing) {
    if (excludeId !== undefined && range.id === excludeId) continue;
    const rangeStart = timeToMinutes(range.startTime);
    const rangeEnd = timeToMinutes(range.endTime);
    if (start < rangeEnd && end > rangeStart) return range;
  }

  return null;
}

/* ------------------------------------------------------------------ */
/* تحويل صفوف القاعدة (بلا أنواع مولّدة)                                */
/* ------------------------------------------------------------------ */

function asRecord(row: unknown): Record<string, unknown> | null {
  return typeof row === "object" && row !== null
    ? (row as Record<string, unknown>)
    : null;
}

function isDayOfWeekValue(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 6;
}

export function parseScheduleRow(row: unknown): ScheduleEntry | null {
  const record = asRecord(row);
  if (!record) return null;

  const { id, kind, day_of_week: dayOfWeek } = record;
  if (typeof id !== "string" || !isWeeklyEntryKind(kind) || !isDayOfWeekValue(dayOfWeek)) {
    return null;
  }

  const startTime = parseDbTime(record.start_time);
  const endTime = parseDbTime(record.end_time);
  if (startTime === null || endTime === null) return null;

  return {
    id,
    kind,
    dayOfWeek,
    startTime,
    endTime,
    startLabel: formatTimeLabel(startTime),
    endLabel: formatTimeLabel(endTime),
  };
}

/** صف الفترة كما يُقرأ قبل التعديل: لمعرفة الحلاق واليوم والنوع. */
export function parseScheduleOwnerRow(row: unknown): ScheduleOwnerRow | null {
  const record = asRecord(row);
  if (!record) return null;

  const { id, barber_id: barberId, kind, day_of_week: dayOfWeek } = record;
  if (
    typeof id !== "string" ||
    !isValidScheduleId(barberId) ||
    !isWeeklyEntryKind(kind) ||
    !isDayOfWeekValue(dayOfWeek)
  ) {
    return null;
  }

  return { id, barberId, kind, dayOfWeek };
}

export function parseTimeRangeRows(rows: unknown): TimeRange[] {
  if (!Array.isArray(rows)) return [];

  const ranges: TimeRange[] = [];
  for (const row of rows) {
    const record = asRecord(row);
    if (!record) continue;
    const startTime = parseDbTime(record.start_time);
    const endTime = parseDbTime(record.end_time);
    if (typeof record.id !== "string" || startTime === null || endTime === null) continue;
    ranges.push({ id: record.id, startTime, endTime });
  }
  return ranges;
}

export function parseBarberOptionRow(row: unknown): BarberOption | null {
  const record = asRecord(row);
  if (!record) return null;

  const { id, full_name: fullName, is_active: isActive } = record;
  if (!isValidScheduleId(id)) return null;

  const name =
    typeof fullName === "string" && fullName.trim() !== ""
      ? fullName.trim()
      : "حلاق بدون اسم";

  return { id, name, isActive: isActive === true };
}

/** فترات يوم ونوع معيّنين، مرتّبة بوقت البداية. */
export function getEntriesFor(
  entries: readonly ScheduleEntry[],
  dayOfWeek: number,
  kind: WeeklyEntryKind,
): ScheduleEntry[] {
  return entries
    .filter((entry) => entry.dayOfWeek === dayOfWeek && entry.kind === kind)
    .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
}