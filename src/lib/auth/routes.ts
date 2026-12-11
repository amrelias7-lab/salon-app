import type { UserRole } from "./types";

export const AUTH_ROUTES = {
  login: "/login",
  callback: "/auth/callback",
} as const;

/**
 * الصفحة الرئيسية لكل دور. كل ما يقع تحت هذه المسارات محمي لصاحب الدور فقط.
 * عدّل الأسماء هنا فقط إن أردت مسارات مختلفة.
 */
export const ROLE_HOME: Record<UserRole, string> = {
  admin: "/admin",
  barber: "/barber",
  client: "/client",
};

export function getRoleHome(role: UserRole): string {
  return ROLE_HOME[role];
}

function matchesPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/** الدور المطلوب للمسار، أو null إن كان المسار عاماً. */
export function getRequiredRole(pathname: string): UserRole | null {
  for (const role of Object.keys(ROLE_HOME) as UserRole[]) {
    if (matchesPrefix(pathname, ROLE_HOME[role])) {
      return role;
    }
  }
  return null;
}

export function isLoginPath(pathname: string): boolean {
  return pathname === AUTH_ROUTES.login || pathname === `${AUTH_ROUTES.login}/`;
}

export function isPathAllowedForRole(pathname: string, role: UserRole): boolean {
  const required = getRequiredRole(pathname);
  return required === null || required === role;
}

/**
 * يقبل مساراً داخلياً فقط (يبدأ بـ / ولا يخرج من نفس الموقع) لمنع إعادة التوجيه المفتوحة.
 * يرجع "المسار + الاستعلام" أو null إن كانت القيمة غير آمنة.
 */
export function sanitizeNextPath(value: string | null | undefined): string | null {
  if (!value) return null;

  const candidate = value.trim();

  if (!candidate.startsWith("/")) return null;
  if (candidate.startsWith("//")) return null;
  if (candidate.includes("\\")) return null;
  if (/[\u0000-\u001F\u007F]/.test(candidate)) return null;

  try {
    const base = "http://internal.invalid";
    const url = new URL(candidate, base);
    if (url.origin !== base) return null;
    return `${url.pathname}${url.search}`;
  } catch {
    return null;
  }
}

/**
 * الوجهة بعد نجاح الدخول: المسار المطلوب إن كان آمناً ومسموحاً لدور المستخدم،
 * وإلا الصفحة الرئيسية لدوره.
 */
export function resolvePostLoginPath(role: UserRole, next: string | null | undefined): string {
  const safe = sanitizeNextPath(next);
  if (!safe) return getRoleHome(role);

  const pathname = safe.split("?")[0];

  if (isLoginPath(pathname) || matchesPrefix(pathname, "/auth")) {
    return getRoleHome(role);
  }

  if (!isPathAllowedForRole(pathname, role)) {
    return getRoleHome(role);
  }

  return safe;
}