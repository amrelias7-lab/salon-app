import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { AuthErrorCode } from "./errors";
import { fetchAuthProfile } from "./profile";
import { AUTH_ROUTES, getRoleHome } from "./routes";
import type { AuthProfile, UserRole } from "./types";

export type ActiveAuthContext = {
  status: "active";
  userId: string;
  email: string | null;
  profile: AuthProfile;
};

export type AuthContext =
  | { status: "anonymous" }
  | { status: "blocked"; error: AuthErrorCode }
  | ActiveAuthContext;

/**
 * سياق المستخدم الحالي (مرة واحدة لكل طلب).
 * الهوية تُتحقق عبر getClaims()، والدور وحالة التفعيل تُقرآن من profiles.
 */
export const getAuthContext = cache(async (): Promise<AuthContext> => {
  try {
    const supabase = await createClient();

    const { data, error } = await supabase.auth.getClaims();
    const claims = error ? null : (data?.claims ?? null);
    const userId = typeof claims?.sub === "string" ? claims.sub : null;

    if (!userId) {
      return { status: "anonymous" };
    }

    const lookup = await fetchAuthProfile(supabase, userId);

    switch (lookup.status) {
      case "missing":
        return { status: "blocked", error: "profile_missing" };
      case "inactive":
        return { status: "blocked", error: "account_disabled" };
      case "error":
        return { status: "blocked", error: "auth_unavailable" };
      case "ok":
        return {
          status: "active",
          userId,
          email: typeof claims?.email === "string" ? claims.email : null,
          profile: lookup.profile,
        };
    }
  } catch (error) {
    console.error("[auth] تعذّر قراءة سياق المصادقة:", error);
    return { status: "blocked", error: "auth_unavailable" };
  }
});

/** تتطلب مستخدماً مسجّلاً ومفعّلاً، وإلا توجّه إلى /login. */
export async function requireAuth(): Promise<ActiveAuthContext> {
  const context = await getAuthContext();

  if (context.status === "anonymous") {
    redirect(AUTH_ROUTES.login);
  }

  if (context.status === "blocked") {
    redirect(`${AUTH_ROUTES.login}?error=${context.error}`);
  }

  return context;
}

/** تتطلب دوراً (أو أحد أدوار) محدداً، وإلا توجّه إلى الصفحة الرئيسية لدور المستخدم. */
export async function requireRole(
  allowed: UserRole | readonly UserRole[],
): Promise<ActiveAuthContext> {
  const context = await requireAuth();
  const allowedRoles: readonly UserRole[] = typeof allowed === "string" ? [allowed] : allowed;

  if (!allowedRoles.includes(context.profile.role)) {
    redirect(getRoleHome(context.profile.role));
  }

  return context;
}