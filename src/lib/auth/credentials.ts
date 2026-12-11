// src/lib/auth/credentials.ts
// قواعد بيانات الدخول: الهاتف وكلمة المرور والاسم.
// دوال نقية تصلح للخادم والمتصفح. لا تستورد أي شيء من Supabase.

/** نطاق البريد الداخلي المولَّد من رقم الهاتف. غيّره هنا فقط إن رفضه Supabase. */
export const INTERNAL_EMAIL_DOMAIN = "salon.local";

/**
 * رمز الدولة (أرقام فقط بدون + أو 00)، مثال: "966".
 * عند ضبطه يتحول الرقم المحلي الذي يبدأ بصفر (05...) إلى رقم دولي (9665...).
 * اتركه null إلى أن تحسم الدولة، وحدّده قبل إنشاء حسابات حقيقية.
 */
export const PHONE_DEFAULT_COUNTRY_CODE: string | null = "963";

export const PHONE_MIN_DIGITS = 8;
export const PHONE_MAX_DIGITS = 15;
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_BYTES = 72;
export const FULL_NAME_MIN_LENGTH = 2;
export const FULL_NAME_MAX_LENGTH = 60;

export const PHONE_ERROR_MESSAGE = `أدخل رقم هاتف صحيح (من ${PHONE_MIN_DIGITS} إلى ${PHONE_MAX_DIGITS} رقماً).`;

/** يحوّل الأرقام العربية الهندية (٠-٩) والفارسية (۰-۹) إلى أرقام لاتينية. */
export function toLatinDigits(value: string): string {
  let result = "";
  for (const character of value) {
    const code = character.codePointAt(0) ?? 0;
    if (code >= 0x0660 && code <= 0x0669) {
      result += String(code - 0x0660);
    } else if (code >= 0x06f0 && code <= 0x06f9) {
      result += String(code - 0x06f0);
    } else {
      result += character;
    }
  }
  return result;
}

/**
 * يرجع الرقم كأرقام لاتينية فقط (بدون + أو مسافات أو شرطات)، أو null إن كان غير صالح.
 * - يبدأ بـ + : يُعتبر دولياً كما هو.
 * - يبدأ بـ 00 : تُحذف الـ 00 ويُعتبر دولياً.
 * - غير ذلك: يبقى كما هو، إلا إذا ضُبط PHONE_DEFAULT_COUNTRY_CODE.
 */
export function normalizePhone(input: string): string | null {
  const latin = toLatinDigits(input).trim();
  const hasPlus = latin.startsWith("+");
  let digits = latin.replace(/\D/g, "");

  if (!hasPlus && digits.startsWith("00")) {
    digits = digits.slice(2);
  } else if (
    !hasPlus &&
    PHONE_DEFAULT_COUNTRY_CODE !== null &&
    digits.startsWith("0")
  ) {
    digits = `${PHONE_DEFAULT_COUNTRY_CODE}${digits.slice(1)}`;
  }

  if (digits.length < PHONE_MIN_DIGITS || digits.length > PHONE_MAX_DIGITS) {
    return null;
  }
  return digits;
}

/** البريد الداخلي الذي يستخدمه Supabase Auth خلف الكواليس. لا يراه المستخدم. */
export function phoneToInternalEmail(phone: string): string {
  return `${phone}@${INTERNAL_EMAIL_DOMAIN}`;
}

/** ينظّف الاسم: يحذف محارف التحكم ويدمج المسافات المتكررة ويقصّ الأطراف. */
export function cleanFullName(input: string): string {
  return input.replace(/\p{Cc}/gu, " ").replace(/\s+/g, " ").trim();
}

export function validateFullName(name: string): string | null {
  if (name.length < FULL_NAME_MIN_LENGTH) {
    return "أدخل اسمك الكامل.";
  }
  if (name.length > FULL_NAME_MAX_LENGTH) {
    return `الاسم طويل جداً (${FULL_NAME_MAX_LENGTH} حرفاً كحد أقصى).`;
  }
  return null;
}

/** قواعد كلمة المرور عند إنشاء حساب جديد فقط. تسجيل الدخول لا يفرض طولاً. */
export function validateNewPassword(password: string): string | null {
  if (password.length < PASSWORD_MIN_LENGTH) {
    return `كلمة المرور يجب ألا تقل عن ${PASSWORD_MIN_LENGTH} أحرف.`;
  }
  if (new TextEncoder().encode(password).length > PASSWORD_MAX_BYTES) {
    return "كلمة المرور طويلة جداً. اختر كلمة أقصر.";
  }
  return null;
}