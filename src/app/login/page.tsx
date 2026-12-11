// src/app/login/page.tsx
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/LoginForm";
import { SignupForm } from "@/components/auth/SignupForm";
import  SalonLogo  from "@/components/brand/SalonLogo";
import { getAuthErrorMessage, isAuthErrorCode } from "@/lib/auth/errors";
import {
  LOGIN_PORTALS,
  PORTAL_INFO,
  buildLoginHref,
  isLoginPortal,
} from "@/lib/auth/portals";
import { sanitizeNextPath } from "@/lib/auth/routes";
import { getSalonBranding } from "@/lib/branding.server";

export const metadata: Metadata = {
  title: "تسجيل الدخول",
};

type LoginSearchParams = Promise<
  Record<string, string | string[] | undefined>
>;

function firstValue(value: string | string[] | undefined): string | null {
  const first = Array.isArray(value) ? value[0] : value;
  return typeof first === "string" && first.length > 0 ? first : null;
}

async function LoginContent({
  searchParams,
}: {
  searchParams: LoginSearchParams;
}) {
  const params = await searchParams;

  const portalParam = firstValue(params.portal);
  const portal = isLoginPortal(portalParam) ? portalParam : null;
  const next = sanitizeNextPath(firstValue(params.next));
  const errorParam = firstValue(params.error);
  const errorMessage =
    errorParam !== null && isAuthErrorCode(errorParam)
      ? getAuthErrorMessage(errorParam)
      : null;

  const info = portal ? PORTAL_INFO[portal] : null;
  const isSignup =
    info !== null && info.canSignUp && firstValue(params.mode) === "signup";

  const branding = await getSalonBranding();

  return (
    <div className="mx-auto w-full max-w-md space-y-6 px-4 pb-10 pt-[max(2.5rem,env(safe-area-inset-top))]">
      <header className="flex flex-col items-center gap-3 text-center">
        <SalonLogo
          logoUrl={branding.logoUrl}
          salonName={branding.salonName}
          size="lg"
        />
        <h1 className="text-2xl font-bold text-ink">{branding.salonName}</h1>
        <p className="text-sm text-muted">
          {info === null
            ? "اختر طريقة الدخول"
            : isSignup
              ? "أنشئ حسابك في أقل من دقيقة"
              : "سجّل الدخول للمتابعة"}
        </p>
      </header>

      {errorMessage ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {errorMessage}
        </div>
      ) : null}

      {portal === null || info === null ? (
        <ul className="space-y-3">
          {LOGIN_PORTALS.map((item) => (
            <li key={item}>
              <Link
                href={buildLoginHref({ portal: item, next })}
                className="block rounded-2xl border border-line bg-surface-raised p-4 hover:border-brand hover:bg-brand-soft"
              >
                <span className="block text-lg font-bold text-ink">
                  {PORTAL_INFO[item].title}
                </span>
                <span className="mt-1 block text-sm text-muted">
                  {PORTAL_INFO[item].description}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="space-y-5 rounded-2xl border border-line bg-surface-raised p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-ink">{info.title}</h2>
            <Link
              href={buildLoginHref({ next })}
              className="text-sm font-medium text-brand"
            >
              تغيير
            </Link>
          </div>

          {info.canSignUp ? (
            <nav
              aria-label="الدخول أو إنشاء حساب"
              className="grid grid-cols-2 gap-1 rounded-xl bg-brand-soft p-1"
            >
              <Link
                href={buildLoginHref({ portal, next })}
                aria-current={isSignup ? undefined : "page"}
                className={`rounded-lg px-3 py-2 text-center text-sm font-medium ${
                  isSignup ? "text-ink" : "bg-brand text-brand-contrast"
                }`}
              >
                تسجيل الدخول
              </Link>
              <Link
                href={buildLoginHref({ portal, mode: "signup", next })}
                aria-current={isSignup ? "page" : undefined}
                className={`rounded-lg px-3 py-2 text-center text-sm font-medium ${
                  isSignup ? "bg-brand text-brand-contrast" : "text-ink"
                }`}
              >
                حساب جديد
              </Link>
            </nav>
          ) : null}

          {isSignup ? <SignupForm next={next} /> : <LoginForm next={next} />}

          {!info.canSignUp ? (
            <p className="text-sm text-muted">
              حسابات الإدارة والحلاقين يُنشئها مدير الصالون ويسلّمك بيانات
              الدخول.
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: LoginSearchParams;
}) {
  return (
    <Suspense
      fallback={<p className="py-16 text-center text-muted">جارٍ التحميل…</p>}
    >
      <LoginContent searchParams={searchParams} />
    </Suspense>
  );
}