import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { AuthErrorCode } from "@/lib/auth/errors";
import { fetchAuthProfile } from "@/lib/auth/profile";
import { AUTH_ROUTES, resolvePostLoginPath } from "@/lib/auth/routes";

/**
 * الأصل (origin) الصحيح للتوجيه، مع مراعاة الاستضافة خلف وسيط (x-forwarded-*).
 */
function getRequestOrigin(request: NextRequest): string {
  if (process.env.NODE_ENV === "development") {
    return request.nextUrl.origin;
  }

  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  if (!forwardedHost || !/^[a-z0-9.-]+(:\d+)?$/i.test(forwardedHost)) {
    return request.nextUrl.origin;
  }

  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const protocol = forwardedProto === "http" ? "http" : "https";

  return `${protocol}://${forwardedHost}`;
}

/**
 * تبادل رمز المصادقة (PKCE) بجلسة: يُستدعى من روابط تأكيد البريد واستعادة كلمة المرور والدخول الخارجي.
 * ثم يوجّه المستخدم حسب دوره في profiles.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const origin = getRequestOrigin(request);

  const redirectTo = (path: string) => NextResponse.redirect(`${origin}${path}`);
  const redirectToLogin = (error: AuthErrorCode) =>
    redirectTo(`${AUTH_ROUTES.login}?error=${error}`);

  const providerError = searchParams.get("error");
  const code = searchParams.get("code");

  if (providerError || !code) {
    if (providerError) {
      console.error(
        "[auth/callback] أعاد مزود المصادقة خطأ:",
        providerError,
        searchParams.get("error_description") ?? "",
      );
    }
    return redirectToLogin("auth_callback_failed");
  }

  const supabase = await createClient();

  const { data, error } = await supabase.auth.exchangeCodeForSession(code);

  if (error || !data.user) {
    console.error("[auth/callback] فشل تبادل الرمز:", error?.message ?? "لا يوجد مستخدم");
    return redirectToLogin("auth_callback_failed");
  }

  const lookup = await fetchAuthProfile(supabase, data.user.id);

  if (lookup.status === "ok") {
    const target = resolvePostLoginPath(lookup.profile.role, searchParams.get("next"));
    return redirectTo(target);
  }

  if (lookup.status === "error") {
    // عطل مؤقت: نترك الجلسة كما هي ونعرض الرسالة في شاشة الدخول
    return redirectToLogin("auth_unavailable");
  }

  // حساب موقوف أو بدون profile: لا نبقي الجلسة
  const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
  if (signOutError) {
    console.error("[auth/callback] تعذّر إنهاء الجلسة:", signOutError.message);
  }

  return redirectToLogin(lookup.status === "missing" ? "profile_missing" : "account_disabled");
}