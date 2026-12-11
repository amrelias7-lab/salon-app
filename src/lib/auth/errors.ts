/**
 * رموز تُمرَّر في الرابط كـ /login?error=<code> وتُعرض في شاشة الدخول (الجزء التالي).
 */
export const AUTH_ERROR_CODES = [
  "account_disabled",
  "profile_missing",
  "auth_unavailable",
  "auth_callback_failed",
] as const;

export type AuthErrorCode = (typeof AUTH_ERROR_CODES)[number];

export const AUTH_ERROR_MESSAGES: Record<AuthErrorCode, string> = {
  account_disabled: "هذا الحساب موقوف حالياً. تواصل مع الصالون لإعادة تفعيله.",
  profile_missing: "تعذّر العثور على ملف حسابك. تواصل مع الصالون.",
  auth_unavailable: "تعذّر التحقق من حسابك الآن. حاول مرة أخرى بعد قليل.",
  auth_callback_failed:
    "تعذّر إكمال تسجيل الدخول. قد يكون الرابط منتهياً أو مفتوحاً من متصفح غير الذي بدأت منه. حاول مرة أخرى.",
};

export function isAuthErrorCode(value: unknown): value is AuthErrorCode {
  return typeof value === "string" && (AUTH_ERROR_CODES as readonly string[]).includes(value);
}

/** ترجع الرسالة العربية للرمز، أو null إن لم يكن الرمز معروفاً. */
export function getAuthErrorMessage(code: string | null | undefined): string | null {
  return isAuthErrorCode(code) ? AUTH_ERROR_MESSAGES[code] : null;
}