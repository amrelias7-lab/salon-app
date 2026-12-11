import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseEnv } from "@/lib/supabase/env";
import type { AuthErrorCode } from "./errors";
import { fetchAuthProfile } from "./profile";
import {
  AUTH_ROUTES,
  getRequiredRole,
  getRoleHome,
  isLoginPath,
  resolvePostLoginPath,
  sanitizeNextPath,
} from "./routes";

const SESSION_CACHE_HEADERS = ["cache-control", "expires", "pragma"] as const;

/** يبني استجابة توجيه مع نسخ كوكيز الجلسة وترويسات الكاش من استجابة Supabase. */
function redirectKeepingSession(sessionResponse: NextResponse, url: URL): NextResponse {
  const redirectResponse = NextResponse.redirect(url);

  for (const cookie of sessionResponse.cookies.getAll()) {
    redirectResponse.cookies.set(cookie);
  }

  for (const name of SESSION_CACHE_HEADERS) {
    const value = sessionResponse.headers.get(name);
    if (value) {
      redirectResponse.headers.set(name, value);
    }
  }

  return redirectResponse;
}

/** يبني رابطاً على نفس الأصل من "مسار + استعلام اختياري". */
function buildUrl(request: NextRequest, target: string): URL {
  const url = request.nextUrl.clone();
  const queryStart = target.indexOf("?");
  url.pathname = queryStart === -1 ? target : target.slice(0, queryStart);
  url.search = queryStart === -1 ? "" : target.slice(queryStart);
  return url;
}

function buildLoginUrl(
  request: NextRequest,
  options: { error?: AuthErrorCode; next?: string | null } = {},
): URL {
  const url = request.nextUrl.clone();
  url.pathname = AUTH_ROUTES.login;
  url.search = "";

  if (options.error) {
    url.searchParams.set("error", options.error);
  }
  if (options.next) {
    url.searchParams.set("next", options.next);
  }

  return url;
}

/** المسار المطلوب حالياً بعد إزالة معامل _rsc الداخلي، أو null إن لم يكن آمناً. */
function getRequestedPath(request: NextRequest): string | null {
  const params = new URLSearchParams(request.nextUrl.search);
  params.delete("_rsc");
  const query = params.toString();
  return sanitizeNextPath(`${request.nextUrl.pathname}${query ? `?${query}` : ""}`);
}

async function signOutLocally(supabase: SupabaseClient): Promise<void> {
  // scope: "local" ينهي هذه الجلسة فقط ولا يلغي جلسات المستخدم على أجهزته الأخرى.
  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (error) {
    console.error("[auth] تعذّر إنهاء الجلسة محلياً:", error.message);
  }
}

/**
 * يجدد جلسة Supabase ويطبّق قواعد التوجيه:
 * - غير مسجّل على مسار محمي  → /login?next=...
 * - مسجّل على /login         → الصفحة الرئيسية لدوره (أو next إن كان مسموحاً)
 * - دور لا يطابق المنطقة     → الصفحة الرئيسية لدوره
 * - حساب موقوف أو بلا profile → إنهاء الجلسة ثم /login?error=...
 */
export async function updateSession(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;
  const requiredRole = getRequiredRole(pathname);
  const isGuarded = requiredRole !== null;
  const onLoginPage = isLoginPath(pathname);

  let env: ReturnType<typeof getSupabaseEnv>;
  try {
    env = getSupabaseEnv();
  } catch (error) {
    console.error("[auth] إعدادات Supabase ناقصة في proxy:", error);
    if (isGuarded) {
      return NextResponse.redirect(buildLoginUrl(request, { error: "auth_unavailable" }));
    }
    return NextResponse.next({ request });
  }

  let supabaseResponse = NextResponse.next({ request });

  // عميل جديد في كل طلب، ولا يُخزَّن في متغير عام.
  const supabase = createServerClient(env.url, env.publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers?: Record<string, string>) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));

        supabaseResponse = NextResponse.next({ request });

        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options),
        );

        Object.entries(headers ?? {}).forEach(([key, value]) =>
          supabaseResponse.headers.set(key, value),
        );
      },
    },
  });

  // مهم: لا تضف أي كود بين createServerClient وهذا السطر.
  const { data, error: claimsError } = await supabase.auth.getClaims();
  const userId =
    !claimsError && typeof data?.claims?.sub === "string" ? data.claims.sub : null;

  // 1) غير مسجّل الدخول
  if (!userId) {
    if (isGuarded) {
      return redirectKeepingSession(
        supabaseResponse,
        buildLoginUrl(request, { next: getRequestedPath(request) }),
      );
    }
    return supabaseResponse;
  }

  // 2) صفحة عامة غير صفحة الدخول: لا حاجة لاستعلام profiles
  if (!isGuarded && !onLoginPage) {
    return supabaseResponse;
  }

  const lookup = await fetchAuthProfile(supabase, userId);

  // 3) تعذّر التحقق من الحساب (عطل مؤقت): نمنع المناطق المحمية ولا ننهي الجلسة
  if (lookup.status === "error") {
    if (isGuarded) {
      return redirectKeepingSession(
        supabaseResponse,
        buildLoginUrl(request, { error: "auth_unavailable" }),
      );
    }
    return supabaseResponse;
  }

  // 4) حساب موقوف أو بدون profile: إنهاء الجلسة وإظهار السبب
  if (lookup.status === "missing" || lookup.status === "inactive") {
    const errorCode: AuthErrorCode =
      lookup.status === "missing" ? "profile_missing" : "account_disabled";

    await signOutLocally(supabase);

    // إن كنا أصلاً في /login ومعنا رمز خطأ فلا نعيد التوجيه، لتفادي أي حلقة.
    if (onLoginPage && request.nextUrl.searchParams.has("error")) {
      return supabaseResponse;
    }

    return redirectKeepingSession(supabaseResponse, buildLoginUrl(request, { error: errorCode }));
  }

  const { role } = lookup.profile;

  // 5) مسجّل ومفعّل وعلى /login: نرسله إلى وجهته
  if (onLoginPage) {
    const target = resolvePostLoginPath(role, request.nextUrl.searchParams.get("next"));
    return redirectKeepingSession(supabaseResponse, buildUrl(request, target));
  }

  // 6) دور لا يطابق المنطقة المطلوبة
  if (requiredRole !== role) {
    return redirectKeepingSession(supabaseResponse, buildUrl(request, getRoleHome(role)));
  }

  return supabaseResponse;
}