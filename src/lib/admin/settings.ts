import { toLatinDigits } from "@/lib/auth/credentials";

// قواعد إعدادات الصالون (3B-1). ملف نقي يصلح للخادم والمتصفح، وليس فيه "use server".
//
// القيود الموثّقة في المرجع: اللون hex من 6 خانات، وفاصل المواعيد من
// (5, 10, 15, 20, 30, 60)، وأبعد يوم من 1 إلى 365.
// أما min_notice_minutes وcancel_before_minutes وno_show_block_threshold
// فحدودها هنا حدود تطبيق فقط، وإن رفضت القاعدة قيمة يترجم الـ action الخطأ.

export const SALON_SETTINGS_ROW_ID = 1;

export const SETTINGS_FIELDS = [
  "salonName",
  "primaryColor",
  "timezone",
  "currency",
  "slotIntervalMinutes",
  "minNoticeMinutes",
  "maxAdvanceDays",
  "cancelBeforeMinutes",
  "noShowBlockThreshold",
] as const;

export type SettingsField = (typeof SETTINGS_FIELDS)[number];

/** قيم النموذج كلها نصوص (كما تصل من FormData) */
export type SettingsValues = Record<SettingsField, string>;

export type SettingsFieldErrors = Partial<Record<SettingsField, string>>;

/** القيم بعد التحقق، بأنواعها الفعلية وجاهزة للكتابة في القاعدة */
export type SettingsData = {
  salonName: string;
  primaryColor: string;
  timezone: string;
  currency: string;
  slotIntervalMinutes: number;
  minNoticeMinutes: number;
  maxAdvanceDays: number;
  cancelBeforeMinutes: number;
  noShowBlockThreshold: number;
};

export type SettingsValidation =
  | { ok: true; data: SettingsData }
  | { ok: false; fieldErrors: SettingsFieldErrors };

export type SettingsOption = { value: string; label: string };

// الأعمدة التي تقرؤها شاشة الإعدادات (اللوجو والعلامة المائية في 3B-2)
export const SETTINGS_SELECT_COLUMNS =
  "salon_name, primary_color, timezone, currency, slot_interval_minutes, min_notice_minutes, max_advance_days, cancel_before_minutes, no_show_block_threshold";

export const SALON_NAME_MIN_LENGTH = 2;
export const SALON_NAME_MAX_LENGTH = 60;
export const MINUTES_PER_DAY = 1440;
export const MAX_ADVANCE_DAYS_MIN = 1;
export const MAX_ADVANCE_DAYS_MAX = 365;
export const MINUTES_SETTING_MAX = 43200; // 30 يوماً
export const NO_SHOW_THRESHOLD_MAX = 100;

export const SLOT_INTERVAL_VALUES: readonly number[] = [5, 10, 15, 20, 30, 60];

export const SLOT_INTERVAL_OPTIONS: readonly SettingsOption[] =
  SLOT_INTERVAL_VALUES.map((minutes) => ({
    value: String(minutes),
    label: `${minutes} دقيقة`,
  }));

// أسماء IANA معيارية يعرفها Postgres ومتصفحات الزبائن.
// لإضافة منطقة أخرى يكفي إضافة سطر هنا.
export const TIMEZONE_OPTIONS: readonly SettingsOption[] = [
  { value: "Asia/Damascus", label: "دمشق (سوريا)" },
  { value: "Asia/Beirut", label: "بيروت (لبنان)" },
  { value: "Asia/Amman", label: "عمّان (الأردن)" },
  { value: "Asia/Baghdad", label: "بغداد (العراق)" },
  { value: "Asia/Riyadh", label: "الرياض (السعودية)" },
  { value: "Asia/Kuwait", label: "الكويت" },
  { value: "Asia/Qatar", label: "الدوحة (قطر)" },
  { value: "Asia/Dubai", label: "دبي (الإمارات)" },
  { value: "Africa/Cairo", label: "القاهرة (مصر)" },
  { value: "Europe/Istanbul", label: "إسطنبول (تركيا)" },
];

// رمز العملة نص حر في القاعدة. لإضافة عملة أخرى يكفي إضافة سطر هنا.
export const CURRENCY_OPTIONS: readonly SettingsOption[] = [
  { value: "SYP", label: "الليرة السورية (SYP)" },
  { value: "USD", label: "دولار أمريكي (USD)" },
  { value: "TRY", label: "ليرة تركية (TRY)" },
  { value: "EUR", label: "يورو (EUR)" },
  { value: "SAR", label: "ريال سعودي (SAR)" },
  { value: "AED", label: "درهم إماراتي (AED)" },
  { value: "JOD", label: "دينار أردني (JOD)" },
  { value: "IQD", label: "دينار عراقي (IQD)" },
  { value: "LBP", label: "ليرة لبنانية (LBP)" },
  { value: "EGP", label: "جنيه مصري (EGP)" },
];

/** يضيف القيمة الحالية للقائمة إن لم تكن فيها، حتى لا تختفي من القائمة المنسدلة */
export function withCurrentOption(
  options: readonly SettingsOption[],
  current: string,
): readonly SettingsOption[] {
  const value = current.trim();
  if (value === "" || options.some((option) => option.value === value)) {
    return options;
  }
  return [...options, { value, label: `${value} (القيمة الحالية)` }];
}

export function cleanSalonName(input: string): string {
  return input.replace(/\p{Cc}/gu, " ").replace(/\s+/g, " ").trim();
}

/** يقبل «#B4472A» أو «b4472a» ويرجع «#B4472A»، أو null إن لم يكن صالحاً */
export function normalizeHexColorInput(raw: string): string | null {
  const trimmed = raw.trim();
  const withHash = trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
  const upper = withHash.toUpperCase();
  return /^#[0-9A-F]{6}$/.test(upper) ? upper : null;
}

export function isValidTimeZone(value: string): boolean {
  if (!/^[A-Za-z]+(?:\/[A-Za-z0-9_+-]+)+$/.test(value)) {
    return false;
  }
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export function isValidCurrencyCode(value: string): boolean {
  if (!/^[A-Z]{3}$/.test(value)) {
    return false;
  }
  try {
    new Intl.NumberFormat("en", { style: "currency", currency: value });
    return true;
  } catch {
    return false;
  }
}

/** عدد صحيح غير سالب (تُقبل الأرقام العربية والفارسية)، أو null */
function parseWholeNumber(raw: string): number | null {
  const latin = toLatinDigits(raw).trim();
  if (!/^\d{1,6}$/.test(latin)) {
    return null;
  }
  return Number.parseInt(latin, 10);
}

function parseWholeNumberInRange(
  raw: string,
  min: number,
  max: number,
): number | null {
  const value = parseWholeNumber(raw);
  return value !== null && value >= min && value <= max ? value : null;
}

export function readSettingsFormValues(formData: FormData): SettingsValues {
  const values = {} as SettingsValues;
  for (const field of SETTINGS_FIELDS) {
    const raw = formData.get(field);
    values[field] = typeof raw === "string" ? raw : "";
  }
  return values;
}

/** تحويل صف salon_settings (snake_case) إلى قيم النموذج، أو null إن لم يوجد صف */
export function settingsRowToValues(row: unknown): SettingsValues | null {
  if (typeof row !== "object" || row === null) {
    return null;
  }
  const record = row as Record<string, unknown>;
  const text = (value: unknown): string =>
    typeof value === "string" ? value : "";
  const whole = (value: unknown): string =>
    typeof value === "number" && Number.isFinite(value) ? String(value) : "";

  const rawColor = text(record.primary_color);

  return {
    salonName: text(record.salon_name),
    primaryColor: normalizeHexColorInput(rawColor) ?? rawColor,
    timezone: text(record.timezone),
    currency: text(record.currency),
    slotIntervalMinutes: whole(record.slot_interval_minutes),
    minNoticeMinutes: whole(record.min_notice_minutes),
    maxAdvanceDays: whole(record.max_advance_days),
    cancelBeforeMinutes: whole(record.cancel_before_minutes),
    noShowBlockThreshold: whole(record.no_show_block_threshold),
  };
}

export function settingsDataToValues(data: SettingsData): SettingsValues {
  return {
    salonName: data.salonName,
    primaryColor: data.primaryColor,
    timezone: data.timezone,
    currency: data.currency,
    slotIntervalMinutes: String(data.slotIntervalMinutes),
    minNoticeMinutes: String(data.minNoticeMinutes),
    maxAdvanceDays: String(data.maxAdvanceDays),
    cancelBeforeMinutes: String(data.cancelBeforeMinutes),
    noShowBlockThreshold: String(data.noShowBlockThreshold),
  };
}

export function validateSettingsValues(
  values: SettingsValues,
): SettingsValidation {
  const fieldErrors: SettingsFieldErrors = {};

  const salonName = cleanSalonName(values.salonName);
  if (
    salonName.length < SALON_NAME_MIN_LENGTH ||
    salonName.length > SALON_NAME_MAX_LENGTH
  ) {
    fieldErrors.salonName = `اسم الصالون من ${SALON_NAME_MIN_LENGTH} إلى ${SALON_NAME_MAX_LENGTH} حرفاً.`;
  }

  const primaryColor = normalizeHexColorInput(values.primaryColor);
  if (primaryColor === null) {
    fieldErrors.primaryColor =
      "اللون غير صالح. استخدم صيغة من ست خانات مثل #B4472A.";
  }

  const timezone = values.timezone.trim();
  if (!isValidTimeZone(timezone)) {
    fieldErrors.timezone = "اختر منطقة زمنية صالحة من القائمة.";
  }

  const currency = values.currency.trim().toUpperCase();
  if (!isValidCurrencyCode(currency)) {
    fieldErrors.currency = "اختر عملة صالحة من القائمة.";
  }

  const slotIntervalMinutes = parseWholeNumber(values.slotIntervalMinutes);
  if (
    slotIntervalMinutes === null ||
    !SLOT_INTERVAL_VALUES.includes(slotIntervalMinutes)
  ) {
    fieldErrors.slotIntervalMinutes = "اختر فاصل المواعيد من القائمة.";
  }

  const minNoticeMinutes = parseWholeNumberInRange(
    values.minNoticeMinutes,
    0,
    MINUTES_SETTING_MAX,
  );
  if (minNoticeMinutes === null) {
    fieldErrors.minNoticeMinutes = `أدخل عدداً صحيحاً من 0 إلى ${MINUTES_SETTING_MAX} دقيقة.`;
  }

  const maxAdvanceDays = parseWholeNumberInRange(
    values.maxAdvanceDays,
    MAX_ADVANCE_DAYS_MIN,
    MAX_ADVANCE_DAYS_MAX,
  );
  if (maxAdvanceDays === null) {
    fieldErrors.maxAdvanceDays = `أدخل عدداً صحيحاً من ${MAX_ADVANCE_DAYS_MIN} إلى ${MAX_ADVANCE_DAYS_MAX} يوماً.`;
  }

  const cancelBeforeMinutes = parseWholeNumberInRange(
    values.cancelBeforeMinutes,
    0,
    MINUTES_SETTING_MAX,
  );
  if (cancelBeforeMinutes === null) {
    fieldErrors.cancelBeforeMinutes = `أدخل عدداً صحيحاً من 0 إلى ${MINUTES_SETTING_MAX} دقيقة.`;
  }

  const noShowBlockThreshold = parseWholeNumberInRange(
    values.noShowBlockThreshold,
    0,
    NO_SHOW_THRESHOLD_MAX,
  );
  if (noShowBlockThreshold === null) {
    fieldErrors.noShowBlockThreshold = `أدخل عدداً صحيحاً من 0 إلى ${NO_SHOW_THRESHOLD_MAX} (0 = بدون حظر).`;
  }

  // قاعدة مشتركة: مهلة الحجز المسبقة يجب أن تكون أقل من نافذة الحجز، وإلا لا يبقى وقت متاح
  if (
    minNoticeMinutes !== null &&
    maxAdvanceDays !== null &&
    minNoticeMinutes >= maxAdvanceDays * MINUTES_PER_DAY
  ) {
    fieldErrors.minNoticeMinutes = `يجب أن تكون أقل من ${maxAdvanceDays * MINUTES_PER_DAY} دقيقة (أي أقل من أبعد يوم للحجز).`;
  }

  if (
    Object.keys(fieldErrors).length > 0 ||
    primaryColor === null ||
    slotIntervalMinutes === null ||
    minNoticeMinutes === null ||
    maxAdvanceDays === null ||
    cancelBeforeMinutes === null ||
    noShowBlockThreshold === null
  ) {
    return { ok: false, fieldErrors };
  }

  return {
    ok: true,
    data: {
      salonName,
      primaryColor,
      timezone,
      currency,
      slotIntervalMinutes,
      minNoticeMinutes,
      maxAdvanceDays,
      cancelBeforeMinutes,
      noShowBlockThreshold,
    },
  };
}