/**
 * ثوابت ودوال نقية (تصلح للخادم والمتصفح) لرفع اللوجو والعلامة المائية.
 * الخطوة 3B-2.
 */

export const BRANDING_ASSET_BUCKET = "salon-assets";

export const BRANDING_ASSET_KINDS = ["logo", "watermark"] as const;
export type BrandingAssetKind = (typeof BRANDING_ASSET_KINDS)[number];

export const BRANDING_ASSET_LABELS: Record<BrandingAssetKind, string> = {
  logo: "اللوجو",
  watermark: "العلامة المائية",
};

export const BRANDING_ASSET_COLUMNS: Record<
  BrandingAssetKind,
  "logo_url" | "watermark_url"
> = {
  logo: "logo_url",
  watermark: "watermark_url",
};

/**
 * الحد الأقصى المعتمد في التطبيق. سقف الـ Bucket في القاعدة 5 ميغابايت،
 * فلا ترفع هذا الثابت فوق 5 * 1024 * 1024.
 */
export const BRANDING_ASSET_MAX_BYTES = 2 * 1024 * 1024;
export const BRANDING_ASSET_MAX_LABEL = "2 ميغابايت";

const EXTENSION_BY_MIME: Readonly<Record<string, string>> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

const MIME_BY_EXTENSION: Readonly<Record<string, string>> = {
  png: "image/png",
  jpg: "image/jpeg",
  webp: "image/webp",
};

/** قيمة خاصية accept في حقل الملف. */
export const BRANDING_ASSET_ACCEPT = Object.keys(EXTENSION_BY_MIME).join(",");

/** صيغة المسار الوحيدة المقبولة داخل الـ Bucket. */
const ASSET_PATH_PATTERN = /^(logo|watermark)\/[0-9a-f]{32}\.(png|jpg|webp)$/;

function lookup(
  map: Readonly<Record<string, string>>,
  key: string,
): string | null {
  return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : null;
}

export function isBrandingAssetKind(value: unknown): value is BrandingAssetKind {
  return (
    typeof value === "string" &&
    (BRANDING_ASSET_KINDS as readonly string[]).includes(value)
  );
}

/** الامتداد المقابل لنوع MIME مسموح، أو null. */
export function getBrandingAssetExtension(mimeType: string): string | null {
  return lookup(EXTENSION_BY_MIME, mimeType.split(";")[0].trim().toLowerCase());
}

export function isAllowedBrandingAssetMime(value: unknown): boolean {
  return typeof value === "string" && getBrandingAssetExtension(value) !== null;
}

/** ترجع رسالة عربية إن كان الملف غير صالح، وإلا null. */
export function validateBrandingAssetFile(file: {
  type: string;
  size: number;
}): string | null {
  if (getBrandingAssetExtension(file.type) === null) {
    return "نوع الملف غير مدعوم. الأنواع المسموحة: PNG أو JPEG أو WebP.";
  }
  if (file.size <= 0) {
    return "الملف فارغ. اختر صورة أخرى.";
  }
  if (file.size > BRANDING_ASSET_MAX_BYTES) {
    return `حجم الملف أكبر من الحد المسموح (${BRANDING_ASSET_MAX_LABEL}).`;
  }
  return null;
}

function createRandomId(): string {
  // getRandomValues متاحة حتى في الصفحات غير الآمنة (مثل فتح التطبيق من الجوال عبر http على الشبكة المحلية)،
  // بخلاف crypto.randomUUID.
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** مسار جديد فريد داخل الـ Bucket، مثل logo/3f2a...c9.png. */
export function buildBrandingAssetPath(
  kind: BrandingAssetKind,
  mimeType: string,
): string | null {
  const extension = getBrandingAssetExtension(mimeType);
  if (!extension) return null;
  return `${kind}/${createRandomId()}.${extension}`;
}

export type ParsedBrandingAssetPath = {
  folder: BrandingAssetKind;
  fileName: string;
  mimeType: string;
};

/** تتحقق من أن المسار بصيغتنا ومطابق للنوع المطلوب. */
export function parseBrandingAssetPath(
  kind: BrandingAssetKind,
  path: unknown,
): ParsedBrandingAssetPath | null {
  if (typeof path !== "string") return null;
  const match = ASSET_PATH_PATTERN.exec(path);
  if (!match) return null;

  const folder = match[1];
  if (folder !== kind) return null;

  const mimeType = lookup(MIME_BY_EXTENSION, match[2]);
  if (!mimeType) return null;

  return { folder: kind, fileName: path.slice(folder.length + 1), mimeType };
}

/**
 * تستخرج مسار الملف من رابط عام لـ salon-assets، بشرط أن يطابق صيغتنا.
 * أي رابط آخر (مرفوع يدوياً أو من مصدر خارجي) يرجع null فلا نحذفه.
 */
export function getBrandingAssetPathFromUrl(
  url: string | null | undefined,
): string | null {
  if (!url) return null;

  const marker = `/storage/v1/object/public/${BRANDING_ASSET_BUCKET}/`;
  const index = url.indexOf(marker);
  if (index === -1) return null;

  let rest = url.slice(index + marker.length).split(/[?#]/)[0];
  try {
    rest = decodeURIComponent(rest);
  } catch {
    return null;
  }

  return ASSET_PATH_PATTERN.test(rest) ? rest : null;
}