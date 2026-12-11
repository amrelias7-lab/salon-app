// src/lib/auth/actions.ts
"use server";

import { redirect } from "next/navigation";
import {
  PHONE_ERROR_MESSAGE,
  cleanFullName,
  normalizePhone,
  phoneToInternalEmail,
  validateFullName,
  validateNewPassword,
} from "@/lib/auth/credentials";
import { getAuthErrorMessage } from "@/lib/auth/errors";
import type { AuthFormState } from "@/lib/auth/form-state";
import {
  AUTH_ROUTES,
  resolvePostLoginPath,
  sanitizeNextPath,
} from "@/lib/auth/routes";
import { isUserRole } from "@/lib/auth/types";
import { createClient } from "@/lib/supabase/server";

type ServerSupabase = Awaited<ReturnType<typeof createClient>>;
type FormValues = AuthFormState["values"];
type FieldErrors = AuthFormState["fieldErrors"];

type AttemptResult =
  | { ok: true; path: string }
  | { ok: false; state: AuthFormState };

type DestinationFailure =
  | "profile_missing"
  | "account_disabled"
  | "auth_unavailable";

type DestinationResult =
  | { ok: true; path: string }
  | { ok: false; code: DestinationFailure };

type SupabaseAuthErrorLike = {
  code?: string;
  message?: string;
  status?: number;
};

const FALLBACK_UNAVAILABLE_MESSAGE =
  "تعذّر الاتصال بالخدمة الآن. حاول مرة أخرى بعد قليل.";

/** رموز أخطاء متوقعة لا حاجة لتسجيلها في سجل الخادم. */
const EXPECTED_AUTH_ERROR_CODES = new Set([
  "invalid_credentials",
  "user_already_exists",
  "email_exists",
  "weak_password",
  "over_request_rate_limit",
]);

function readText(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

/** كلمة المرور لا تُقصّ ولا تُعدَّل. */
function readRawText(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function failure(
  values: FormValues,
  error: string | null,
  fieldErrors: FieldErrors = {},
): AuthFormState {
  return { error, fieldErrors, values };
}

function unavailableMessage(): string {
  return getAuthErrorMessage("auth_unavailable") ?? FALLBACK_UNAVAILABLE_MESSAGE;
}

function logUnexpectedAuthError(
  context: string,
  error: SupabaseAuthErrorLike,
): void {
  if (error.code && EXPECTED_AUTH_ERROR_CODES.has(error.code)) return;
  console.error(
    `[auth] ${context}: code=${error.code ?? "?"} status=${error.status ?? "?"} message=${error.message ?? "?"}`,
  );
}

function describeAuthError(
  error: SupabaseAuthErrorLike | null,
  mode: "login" | "signup",
): string {
  const code = error?.code ?? "";
  const message = (error?.message ?? "").toLowerCase();

  if (code === "invalid_credentials" || message.includes("invalid login credentials")) {
    return "رقم الهاتف أو كلمة المرور غير صحيحة.";
  }
  if (
    code === "user_already_exists" ||
    code === "email_exists" ||
    message.includes("already registered")
  ) {
    return "هذا الرقم مسجّل مسبقاً. سجّل الدخول بدلاً من إنشاء حساب جديد.";
  }
  if (code === "weak_password") {
    return "كلمة المرور ضعيفة. اختر كلمة مرور أطول وأصعب في التخمين.";
  }
  if (code === "over_request_rate_limit" || error?.status === 429) {
    return "محاولات كثيرة خلال وقت قصير. انتظر قليلاً ثم حاول مرة أخرى.";
  }
  if (code === "signup_disabled") {
    return "إنشاء الحسابات الجديدة متوقف حالياً. تواصل مع الصالون.";
  }
  if (code === "email_not_confirmed") {
    return "هذا الحساب غير مفعّل بعد. تواصل مع الصالون.";
  }

  return mode === "login"
    ? "تعذّر تسجيل الدخول الآن. حاول مرة أخرى بعد قليل."
    : "تعذّر إنشاء الحساب الآن. حاول مرة أخرى بعد قليل أو تواصل مع الصالون.";
}

/**
 * يقرأ دور المستخدم وحالة تفعيله بعد نجاح الدخول ويحدد وجهته.
 * القواعد مطابقة لما في المرجع: profile ناقص أو موقوف يُنهى جلسته،
 * وعطل القراءة يُبقي الجلسة.
 */
async function resolveDestination(
  supabase: ServerSupabase,
  userId: string,
  rawNext: string | null,
): Promise<DestinationResult> {
  const { data, error } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", userId)
    .maybeSingle();

  if (error) {
    console.error("[auth] تعذّرت قراءة profiles بعد الدخول:", error.message);
    return { ok: false, code: "auth_unavailable" };
  }
  if (!data) {
    return { ok: false, code: "profile_missing" };
  }
  if (data.is_active !== true) {
    return { ok: false, code: "account_disabled" };
  }
  if (!isUserRole(data.role)) {
    console.error("[auth] دور غير معروف في profiles:", data.role);
    return { ok: false, code: "auth_unavailable" };
  }

  return {
    ok: true,
    path: resolvePostLoginPath(data.role, sanitizeNextPath(rawNext)),
  };
}

async function finishSignIn(
  supabase: ServerSupabase,
  userId: string,
  rawNext: string | null,
  values: FormValues,
): Promise<AttemptResult> {
  const destination = await resolveDestination(supabase, userId, rawNext);
  if (destination.ok) {
    return { ok: true, path: destination.path };
  }

  if (destination.code !== "auth_unavailable") {
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) {
      console.error("[auth] تعذّر إنهاء الجلسة المحلية:", error.message);
    }
  }

  const message =
    getAuthErrorMessage(destination.code) ?? FALLBACK_UNAVAILABLE_MESSAGE;
  return { ok: false, state: failure(values, message) };
}

async function attemptLogin(
  phone: string,
  password: string,
  rawNext: string | null,
  values: FormValues,
): Promise<AttemptResult> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: phoneToInternalEmail(phone),
      password,
    });

    if (error || !data.user) {
      if (error) logUnexpectedAuthError("فشل تسجيل الدخول", error);
      return { ok: false, state: failure(values, describeAuthError(error, "login")) };
    }

    return await finishSignIn(supabase, data.user.id, rawNext, values);
  } catch (error) {
    console.error("[auth] استثناء أثناء تسجيل الدخول:", error);
    return { ok: false, state: failure(values, unavailableMessage()) };
  }
}

async function attemptSignup(
  fullName: string,
  phone: string,
  password: string,
  rawNext: string | null,
  values: FormValues,
): Promise<AttemptResult> {
  try {
    const supabase = await createClient();

    // لا نرسل الدور أبداً. الدور الافتراضي client تضعه قاعدة البيانات.
    const { data, error } = await supabase.auth.signUp({
      email: phoneToInternalEmail(phone),
      password,
      options: { data: { full_name: fullName, phone } },
    });

    if (error) {
      logUnexpectedAuthError("فشل إنشاء الحساب", error);
      if (error.code === "email_address_invalid") {
        console.error(
          "[auth] رفض Supabase عنوان البريد الداخلي. غيّر INTERNAL_EMAIL_DOMAIN في src/lib/auth/credentials.ts إلى نطاق تملكه.",
        );
      }
      return { ok: false, state: failure(values, describeAuthError(error, "signup")) };
    }

    if (!data.user || !data.session) {
      console.error(
        "[auth] أُنشئ الحساب بدون جلسة: غالباً ما زال Confirm email مفعّلاً. عطّله من Authentication > Sign In / Providers > Email.",
      );
      return {
        ok: false,
        state: failure(
          values,
          "تم إنشاء الحساب لكن تعذّر تفعيله تلقائياً. تواصل مع الصالون.",
        ),
      };
    }

    return await finishSignIn(supabase, data.user.id, rawNext, values);
  } catch (error) {
    console.error("[auth] استثناء أثناء إنشاء الحساب:", error);
    return { ok: false, state: failure(values, unavailableMessage()) };
  }
}

/** تسجيل الدخول: هاتف + كلمة مرور. الوجهة تُحسم من profiles.role. */
export async function loginAction(
  _previousState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const rawPhone = readText(formData, "phone");
  const password = readRawText(formData, "password");
  const rawNext = readText(formData, "next") || null;
  const values: FormValues = { fullName: "", phone: rawPhone };

  const phone = normalizePhone(rawPhone);
  const fieldErrors: FieldErrors = {};
  if (!phone) fieldErrors.phone = PHONE_ERROR_MESSAGE;
  if (password.length === 0) fieldErrors.password = "أدخل كلمة المرور.";
  if (!phone || password.length === 0) {
    return failure(values, null, fieldErrors);
  }

  const result = await attemptLogin(phone, password, rawNext, values);
  if (!result.ok) return result.state;

  redirect(result.path);
}

/** إنشاء حساب زبون: الاسم + الهاتف + كلمة المرور. لا يوجد تسجيل ذاتي لغير الزبائن. */
export async function signupAction(
  _previousState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const fullName = cleanFullName(readText(formData, "fullName"));
  const rawPhone = readText(formData, "phone");
  const password = readRawText(formData, "password");
  const rawNext = readText(formData, "next") || null;
  const values: FormValues = { fullName, phone: rawPhone };

  const phone = normalizePhone(rawPhone);
  const fieldErrors: FieldErrors = {};

  const nameError = validateFullName(fullName);
  if (nameError) fieldErrors.fullName = nameError;
  if (!phone) fieldErrors.phone = PHONE_ERROR_MESSAGE;
  const passwordError = validateNewPassword(password);
  if (passwordError) fieldErrors.password = passwordError;

  if (nameError || !phone || passwordError) {
    return failure(values, null, fieldErrors);
  }

  const result = await attemptSignup(fullName, phone, password, rawNext, values);
  if (!result.ok) return result.state;

  redirect(result.path);
}

/** تسجيل الخروج من هذا الجهاز فقط ثم العودة إلى /login. */
export async function logoutAction(): Promise<void> {
  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) {
      console.error("[auth] تعذّر تسجيل الخروج:", error.message);
    }
  } catch (error) {
    console.error("[auth] استثناء أثناء تسجيل الخروج:", error);
  }

  redirect(AUTH_ROUTES.login);
}