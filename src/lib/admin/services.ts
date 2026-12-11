// قواعد الخدمات والتحقق منها.
// دوال نقية تصلح للخادم والمتصفح (لا "use server" ولا كوكيز).

import { toLatinDigits } from "@/lib/auth/credentials";

export const SERVICE_FIELDS = [
  "name",
  "description",
  "price",
  "durationMinutes",
] as const;

export type ServiceField = (typeof SERVICE_FIELDS)[number];

/** قيم النموذج كما تصل (كلها نصوص). */
export type ServiceValues = Record<ServiceField, string>;
export type ServiceFieldErrors = Partial<Record<ServiceField, string>>;

/** القيم بعد التحقق وبأنواعها الفعلية. */
export type ServiceData = {
  name: string;
  description: string | null;
  price: number;
  durationMinutes: number;
};

/** عنصر القائمة كما تعرضه الواجهة (قابل للتمرير من الخادم إلى المتصفح). */
export type ServiceItem = ServiceData & {
  id: string;
  isActive: boolean;
  priceLabel: string;
  durationLabel: string;
};

export type ServiceValidation =
  | { ok: true; data: ServiceData }
  | { ok: false; errors: ServiceFieldErrors };

export const SERVICE_MOVE_DIRECTIONS = ["up", "down"] as const;
export type ServiceMoveDirection = (typeof SERVICE_MOVE_DIRECTIONS)[number];

export const EMPTY_SERVICE_VALUES: ServiceValues = {
  name: "",
  description: "",
  price: "",
  durationMinutes: "",
};

export const SERVICES_SELECT_COLUMNS =
  "id, name, description, price, duration_minutes, is_active";

// حدود التطبيق (قيود القاعدة: السعر >= 0، والمدة من 5 إلى 600، والاسم غير فارغ).
export const SERVICE_NAME_MIN_LENGTH = 2;
export const SERVICE_NAME_MAX_LENGTH = 60;
export const SERVICE_DESCRIPTION_MAX_LENGTH = 300;
export const SERVICE_DURATION_MIN = 5;
export const SERVICE_DURATION_MAX = 600;

/** سقف طول أي نص خام يصل من النموذج قبل المعالجة. */
const RAW_INPUT_MAX_LENGTH = 1000;

export const SERVICE_PRICE_ERROR_MESSAGE =
  "أدخل سعراً صالحاً بالأرقام (مثال: 100 أو 100.50) وبحد أقصى منزلتين عشريتين.";

export const SERVICE_DURATION_ERROR_MESSAGE = `المدة بالدقائق، عدد صحيح من ${SERVICE_DURATION_MIN} إلى ${SERVICE_DURATION_MAX}.`;

const SERVICE_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidServiceId(value: unknown): value is string {
  return typeof value === "string" && SERVICE_ID_PATTERN.test(value);
}

export function isServiceMoveDirection(
  value: unknown,
): value is ServiceMoveDirection {
  return (
    typeof value === "string" &&
    (SERVICE_MOVE_DIRECTIONS as readonly string[]).includes(value)
  );
}

/** اسم الخدمة: بدون محارف تحكم، ومسافات موحّدة ومقصوصة. */
export function cleanServiceName(input: string): string {
  return input.replace(/\p{Cc}/gu, " ").replace(/\s+/g, " ").trim();
}

/** الوصف: يحافظ على الأسطر، وبدون محارف تحكم، وبدون أسطر فارغة متتالية. */
export function cleanServiceDescription(input: string): string {
  return input
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/\p{Cc}/gu, " ").replace(/\s+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * السعر: يقبل الأرقام العربية والفارسية، والفاصلة العشرية العربية (٫)،
 * ويتجاهل فاصل الآلاف العربي (٬) والمسافات. الفاصلة العادية (,) مرفوضة
 * عمداً لأنها قد تعني آلافاً أو كسراً، فنتجنب سعراً خاطئاً بصمت.
 * الحد: 8 خانات صحيحة ومنزلتان عشريتان (يطابق numeric(10,2)).
 */
export function parseServicePrice(raw: string): number | null {
  const normalized = toLatinDigits(raw)
    .replace(/\u066B/g, ".")
    .replace(/[\u066C\s]/g, "");
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(normalized)) return null;
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

/** المدة: عدد صحيح من 5 إلى 600 (أرقام لاتينية أو عربية). */
export function parseServiceDuration(raw: string): number | null {
  const normalized = toLatinDigits(raw).replace(/\s/g, "");
  if (!/^\d{1,3}$/.test(normalized)) return null;
  const value = Number(normalized);
  return value >= SERVICE_DURATION_MIN && value <= SERVICE_DURATION_MAX
    ? value
    : null;
}

export function readServiceFormValues(formData: FormData): ServiceValues {
  const read = (key: ServiceField): string => {
    const value = formData.get(key);
    return typeof value === "string" ? value.slice(0, RAW_INPUT_MAX_LENGTH) : "";
  };
  return {
    name: read("name"),
    description: read("description"),
    price: read("price"),
    durationMinutes: read("durationMinutes"),
  };
}

export function validateServiceValues(values: ServiceValues): ServiceValidation {
  const errors: ServiceFieldErrors = {};

  const name = cleanServiceName(values.name);
  if (name.length === 0) {
    errors.name = "اسم الخدمة مطلوب.";
  } else if (
    name.length < SERVICE_NAME_MIN_LENGTH ||
    name.length > SERVICE_NAME_MAX_LENGTH
  ) {
    errors.name = `اسم الخدمة من ${SERVICE_NAME_MIN_LENGTH} إلى ${SERVICE_NAME_MAX_LENGTH} حرفاً.`;
  }

  const description = cleanServiceDescription(values.description);
  if (description.length > SERVICE_DESCRIPTION_MAX_LENGTH) {
    errors.description = `الوصف لا يتجاوز ${SERVICE_DESCRIPTION_MAX_LENGTH} حرف.`;
  }

  const price = parseServicePrice(values.price);
  if (price === null) {
    errors.price =
      values.price.trim() === "" ? "السعر مطلوب." : SERVICE_PRICE_ERROR_MESSAGE;
  }

  const durationMinutes = parseServiceDuration(values.durationMinutes);
  if (durationMinutes === null) {
    errors.durationMinutes =
      values.durationMinutes.trim() === ""
        ? "المدة مطلوبة."
        : SERVICE_DURATION_ERROR_MESSAGE;
  }

  if (
    Object.keys(errors).length > 0 ||
    price === null ||
    durationMinutes === null
  ) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    data: {
      name,
      description: description === "" ? null : description,
      price,
      durationMinutes,
    },
  };
}

/** من القيم الصالحة إلى قيم النموذج (لإعادة الملء بعد الحفظ أو عند التعديل). */
export function serviceDataToValues(data: ServiceData): ServiceValues {
  return {
    name: data.name,
    description: data.description ?? "",
    price: String(data.price),
    durationMinutes: String(data.durationMinutes),
  };
}

/** يُستدعى على الخادم فقط لتفادي اختلاف التنسيق بين الخادم والمتصفح. */
export function formatServicePrice(price: number, currency: string): string {
  try {
    return new Intl.NumberFormat("ar-u-nu-latn", {
      style: "currency",
      currency,
      minimumFractionDigits: Number.isInteger(price) ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(price);
  } catch {
    return `${price} ${currency}`;
  }
}

export function formatServiceDuration(minutes: number): string {
  return `${minutes} دقيقة`;
}

/** يحوّل صفاً من القاعدة إلى عنصر للواجهة، أو null إن كان الصف غير سليم. */
export function parseServiceRow(
  row: unknown,
  currency: string,
): ServiceItem | null {
  if (typeof row !== "object" || row === null) return null;
  const record = row as Record<string, unknown>;

  const price = Number(record.price);
  const durationMinutes = Number(record.duration_minutes);
  if (
    typeof record.id !== "string" ||
    typeof record.name !== "string" ||
    typeof record.is_active !== "boolean" ||
    !Number.isFinite(price) ||
    !Number.isFinite(durationMinutes)
  ) {
    return null;
  }

  const description =
    typeof record.description === "string" && record.description.trim() !== ""
      ? record.description
      : null;

  return {
    id: record.id,
    name: record.name,
    description,
    price,
    durationMinutes,
    isActive: record.is_active,
    priceLabel: formatServicePrice(price, currency),
    durationLabel: formatServiceDuration(durationMinutes),
  };
}