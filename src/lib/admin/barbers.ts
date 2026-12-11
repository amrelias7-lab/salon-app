// قواعد إدارة الحلاقين (3D): أنواع وتحقق وتنسيق. دوال نقية تصلح للخادم والمتصفح.
import type { AdminActionState } from "@/lib/admin/action-state";
import {
  PHONE_ERROR_MESSAGE,
  cleanFullName,
  normalizePhone,
  toLatinDigits,
  validateFullName,
} from "@/lib/auth/credentials";

export const BARBER_FIELDS = ["fullName", "phone", "commissionRate"] as const;
export type BarberField = (typeof BARBER_FIELDS)[number];

/** قيم النموذج كما تصل (نصوص). */
export type BarberValues = Record<BarberField, string>;
export type BarberFieldErrors = Partial<Record<BarberField, string>>;

export type BarberCreateData = {
  fullName: string;
  phone: string; // دولي بأرقام لاتينية بدون +
  commissionRate: number;
};

export type BarberEditData = {
  fullName: string;
  commissionRate: number;
};

export type BarberValidation<TData> =
  | { ok: true; data: TData }
  | { ok: false; errors: BarberFieldErrors };

/** بيانات الدخول التي تُعرض للمدير مرة واحدة بعد الإنشاء أو إعادة التعيين. */
export type BarberCredentialsKind = "created" | "reset";

export type BarberCredentials = {
  kind: BarberCredentialsKind;
  barberName: string;
  phoneLabel: string;
  password: string;
};

/** حالة نتيجة الـ Server Actions: الحالة الموحّدة + بيانات دخول اختيارية. */
export type BarberActionState = AdminActionState<BarberField> & {
  credentials?: BarberCredentials | null;
};

/** صف حلاق جاهز للعرض (قابل للتمرير من الخادم إلى المتصفح). */
export type BarberItem = {
  id: string;
  fullName: string; // قد يكون فارغاً إن لم يُسجَّل اسم
  displayName: string;
  phone: string | null;
  phoneLabel: string;
  commissionRate: number;
  commissionLabel: string;
  isActive: boolean;
};

export const EMPTY_BARBER_VALUES: BarberValues = {
  fullName: "",
  phone: "",
  commissionRate: "0",
};

export const BARBERS_SELECT_COLUMNS =
  "id, full_name, phone, commission_rate, is_active";

export const BARBER_COMMISSION_MAX = 100;

export const BARBER_COMMISSION_ERROR_MESSAGE =
  "نسبة العمولة رقم من 0 إلى 100 (حتى منزلتين عشريتين)، مثل 40 أو 12.5. استخدم النقطة للكسور.";

const BARBER_NAME_FALLBACK = "بدون اسم";

// سقف طول أي نص خام قادم من النموذج.
const MAX_RAW_INPUT_LENGTH = 1000;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidBarberId(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

function readText(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.slice(0, MAX_RAW_INPUT_LENGTH) : "";
}

export function readBarberFormValues(formData: FormData): BarberValues {
  return {
    fullName: readText(formData, "fullName"),
    phone: readText(formData, "phone"),
    commissionRate: readText(formData, "commissionRate"),
  };
}

/**
 * يقبل الأرقام العربية والفارسية، والفاصلة العشرية العربية (٫)، ويتجاهل
 * فاصل الآلاف العربي (٬) والمسافات وعلامة %. الفاصلة العادية مرفوضة عمداً.
 */
export function parseCommissionRate(raw: string): number | null {
  const cleaned = toLatinDigits(raw)
    .replace(/\u066B/g, ".")
    .replace(/[%\u066A\u066C\s]/g, "");

  if (!/^\d{1,3}(\.\d{1,2})?$/.test(cleaned)) return null;

  const value = Number(cleaned);
  if (!Number.isFinite(value) || value < 0 || value > BARBER_COMMISSION_MAX) {
    return null;
  }
  return value;
}

function readCommission(raw: string): { value: number } | { error: string } {
  if (!raw.trim()) {
    return { error: "نسبة العمولة مطلوبة. اكتب 0 إن لم تكن هناك عمولة." };
  }
  const value = parseCommissionRate(raw);
  if (value === null) return { error: BARBER_COMMISSION_ERROR_MESSAGE };
  return { value };
}

/** التحقق عند إنشاء حلاق: الاسم والهاتف والعمولة. */
export function validateNewBarberValues(
  values: BarberValues,
): BarberValidation<BarberCreateData> {
  const errors: BarberFieldErrors = {};

  const fullName = cleanFullName(values.fullName);
  const nameError = validateFullName(fullName);
  if (nameError) errors.fullName = nameError;

  const phoneRaw = values.phone.trim();
  const phone = phoneRaw ? normalizePhone(phoneRaw) : null;
  if (!phoneRaw) {
    errors.phone = "رقم الهاتف مطلوب.";
  } else if (!phone) {
    errors.phone = PHONE_ERROR_MESSAGE;
  }

  const commission = readCommission(values.commissionRate);
  if ("error" in commission) errors.commissionRate = commission.error;

  if (Object.keys(errors).length > 0 || !phone || "error" in commission) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    data: { fullName, phone, commissionRate: commission.value },
  };
}

/** التحقق عند تعديل حلاق: الاسم والعمولة فقط (الهاتف لا يُعدَّل). */
export function validateBarberEditValues(
  values: BarberValues,
): BarberValidation<BarberEditData> {
  const errors: BarberFieldErrors = {};

  const fullName = cleanFullName(values.fullName);
  const nameError = validateFullName(fullName);
  if (nameError) errors.fullName = nameError;

  const commission = readCommission(values.commissionRate);
  if ("error" in commission) errors.commissionRate = commission.error;

  if (Object.keys(errors).length > 0 || "error" in commission) {
    return { ok: false, errors };
  }

  return { ok: true, data: { fullName, commissionRate: commission.value } };
}

/** قيم النموذج بعد حفظ تعديل ناجح. */
export function barberEditDataToValues(data: BarberEditData): BarberValues {
  return {
    fullName: data.fullName,
    phone: "",
    commissionRate: String(data.commissionRate),
  };
}

/** قيم النموذج الابتدائية عند فتح التعديل. */
export function barberItemToValues(item: BarberItem): BarberValues {
  return {
    fullName: item.fullName,
    phone: item.phone ?? "",
    commissionRate: String(item.commissionRate),
  };
}

/** الهاتف المخزَّن دولي بدون + (مثل 9639XXXXXXXX): يُعرض مع + للقراءة. */
export function formatBarberPhone(phone: string | null): string {
  if (!phone) return "—";
  return /^\d{8,15}$/.test(phone) ? `+${phone}` : phone;
}

export function formatCommissionRate(rate: number): string {
  try {
    return `${new Intl.NumberFormat("ar-u-nu-latn", {
      maximumFractionDigits: 2,
    }).format(rate)}%`;
  } catch {
    return `${rate}%`;
  }
}

function toNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

/** يحوّل صفاً من profiles إلى BarberItem، أو null إن كان الصف غير سليم. */
export function parseBarberRow(row: unknown): BarberItem | null {
  if (!row || typeof row !== "object") return null;
  const record = row as Record<string, unknown>;

  if (!isValidBarberId(record.id)) return null;
  if (typeof record.is_active !== "boolean") return null;

  const commissionRate = toNumber(record.commission_rate);
  if (
    commissionRate === null ||
    commissionRate < 0 ||
    commissionRate > BARBER_COMMISSION_MAX
  ) {
    return null;
  }

  const fullName =
    typeof record.full_name === "string" ? record.full_name.trim() : "";
  const phone =
    typeof record.phone === "string" && record.phone.trim() !== ""
      ? record.phone.trim()
      : null;

  return {
    id: record.id,
    fullName,
    displayName: fullName || BARBER_NAME_FALLBACK,
    phone,
    phoneLabel: formatBarberPhone(phone),
    commissionRate,
    commissionLabel: formatCommissionRate(commissionRate),
    isActive: record.is_active,
  };
}