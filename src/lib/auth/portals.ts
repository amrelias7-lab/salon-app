// src/lib/auth/portals.ts
// بوابات شاشة الدخول وتسميات الأدوار. البوابة للعرض فقط، والدور الفعلي من profiles.role.

import { AUTH_ROUTES } from "@/lib/auth/routes";
import type { UserRole } from "@/lib/auth/types";

export const LOGIN_PORTALS = ["admin", "barber", "client"] as const;
export type LoginPortal = (typeof LOGIN_PORTALS)[number];

export function isLoginPortal(value: unknown): value is LoginPortal {
  return (
    typeof value === "string" &&
    (LOGIN_PORTALS as readonly string[]).includes(value)
  );
}

export type PortalInfo = {
  title: string;
  description: string;
  canSignUp: boolean;
};

export const PORTAL_INFO: Record<LoginPortal, PortalInfo> = {
  admin: {
    title: "دخول كمدير",
    description: "إدارة الحجوزات والحلاقين والخدمات وإعدادات الصالون.",
    canSignUp: false,
  },
  barber: {
    title: "دخول كحلاق (موظف)",
    description: "مواعيدك اليومية وجدول دوامك وإجازاتك.",
    canSignUp: false,
  },
  client: {
    title: "دخول كزبون",
    description: "احجز موعدك وتابع حجوزاتك.",
    canSignUp: true,
  },
};

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: "مدير",
  barber: "حلاق",
  client: "زبون",
};

type LoginHrefParams = {
  portal?: LoginPortal;
  mode?: "signup";
  next?: string | null;
};

/** يبني رابط /login مع الحفاظ على next. */
export function buildLoginHref(params: LoginHrefParams): string {
  const query = new URLSearchParams();
  if (params.portal) query.set("portal", params.portal);
  if (params.mode === "signup") query.set("mode", "signup");
  if (params.next) query.set("next", params.next);
  const queryString = query.toString();
  return queryString
    ? `${AUTH_ROUTES.login}?${queryString}`
    : AUTH_ROUTES.login;
}