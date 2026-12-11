import type { CSSProperties } from "react";

/**
 * الهوية البصرية للصالون (أنواع وقيم افتراضية ودوال نقية).
 * هذا الملف لا يتصل بقاعدة البيانات، لذلك يصلح للاستخدام في الخادم وفي المتصفح معاً
 * (مثلاً لمعاينة اللون مباشرة في لوحة الإعدادات لاحقاً).
 * القراءة الفعلية من salon_settings موجودة في branding.server.ts.
 */

export type SalonBranding = {
  salonName: string;
  logoUrl: string | null;
  watermarkUrl: string | null;
  primaryColor: string;
  timezone: string;
  currency: string;
};

/** نفس القيم الافتراضية المعرّفة في جدول salon_settings، تُستخدم عند تعذّر القراءة. */
export const DEFAULT_BRANDING: SalonBranding = {
  salonName: "صالوني",
  logoUrl: null,
  watermarkUrl: null,
  primaryColor: "#B4472A",
  timezone: "Asia/Riyadh",
  currency: "SAR",
};

const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

/** لون hex من 6 خانات مثل #B4472A (نفس قيد قاعدة البيانات). */
export function isValidHexColor(value: unknown): value is string {
  return typeof value === "string" && HEX_COLOR_PATTERN.test(value);
}

function cleanText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** يقبل روابط http و https فقط، ويُرجع null لأي قيمة أخرى. */
function cleanUrl(value: unknown): string | null {
  const text = cleanText(value);
  if (!text) return null;
  try {
    const protocol = new URL(text).protocol;
    return protocol === "https:" || protocol === "http:" ? text : null;
  } catch {
    return null;
  }
}

/**
 * يحوّل صف salon_settings القادم من القاعدة إلى SalonBranding آمنة.
 * أي حقل ناقص أو غير صالح يُستبدل بقيمته الافتراضية بدل أن يكسر الصفحة.
 */
export function normalizeSalonSettings(row: unknown): SalonBranding {
  if (typeof row !== "object" || row === null) return DEFAULT_BRANDING;

  const record = row as Record<string, unknown>;
  const color = record.primary_color;

  return {
    salonName: cleanText(record.salon_name) ?? DEFAULT_BRANDING.salonName,
    logoUrl: cleanUrl(record.logo_url),
    watermarkUrl: cleanUrl(record.watermark_url),
    primaryColor: isValidHexColor(color)
      ? color.toUpperCase()
      : DEFAULT_BRANDING.primaryColor,
    timezone: cleanText(record.timezone) ?? DEFAULT_BRANDING.timezone,
    currency: cleanText(record.currency) ?? DEFAULT_BRANDING.currency,
  };
}

/* ───────────── اختيار لون النص المقروء فوق اللون الرئيسي ───────────── */

const LIGHT_TEXT = "#FFFFFF";
const DARK_TEXT = "#1F2328";

function toLinear(channel: number): number {
  const scaled = channel / 255;
  return scaled <= 0.03928
    ? scaled / 12.92
    : Math.pow((scaled + 0.055) / 1.055, 2.4);
}

/** السطوع النسبي حسب معيار WCAG. */
function relativeLuminance(hex: string): number {
  const value = parseInt(hex.slice(1), 16);
  const red = (value >> 16) & 255;
  const green = (value >> 8) & 255;
  const blue = value & 255;
  return 0.2126 * toLinear(red) + 0.7152 * toLinear(green) + 0.0722 * toLinear(blue);
}

/** يختار الأبيض أو الداكن، أيهما أعلى تبايناً مع لون الخلفية المعطى. */
export function getReadableTextColor(backgroundHex: string): string {
  const background = relativeLuminance(backgroundHex);
  const contrastWithLight = (relativeLuminance(LIGHT_TEXT) + 0.05) / (background + 0.05);
  const contrastWithDark = (background + 0.05) / (relativeLuminance(DARK_TEXT) + 0.05);
  return contrastWithLight >= contrastWithDark ? LIGHT_TEXT : DARK_TEXT;
}

/* ───────────── متغيرات CSS ───────────── */

/**
 * متغيرات CSS التي يضعها layout.tsx على وسم <html>:
 *   --brand           اللون الرئيسي من salon_settings
 *   --brand-contrast  لون النص المناسب فوقه (أبيض أو داكن)
 * أما --brand-strong و --brand-soft فتُشتق منهما داخل globals.css.
 */
export function brandCssVariables(branding: SalonBranding): CSSProperties {
  const primary = isValidHexColor(branding.primaryColor)
    ? branding.primaryColor
    : DEFAULT_BRANDING.primaryColor;

  return {
    "--brand": primary,
    "--brand-contrast": getReadableTextColor(primary),
  } as CSSProperties;
}
