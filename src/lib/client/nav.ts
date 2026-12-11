/**
 * عناصر تنقل منطقة الزبون (/client). نقي: يصلح للخادم والمتصفح.
 * تفعيل قسم جديد: enabled: true لعنصره فقط (مع إضافة أيقونته إلى
 * ClientNavIconName وإلى ICONS في ClientNav.tsx إن كان النوع جديداً).
 */

import { ROLE_HOME } from "@/lib/auth/routes";

export type ClientNavIconName = "book" | "appointments";

export type ClientNavItem = {
  href: string;
  label: string;
  icon: ClientNavIconName;
  exact: boolean;
  enabled: boolean;
};

export const CLIENT_NAV_ITEMS: readonly ClientNavItem[] = [
  {
    href: ROLE_HOME.client,
    label: "حجز موعد",
    icon: "book",
    exact: true,
    enabled: true,
  },
  {
    href: `${ROLE_HOME.client}/appointments`,
    label: "حجوزاتي",
    icon: "appointments",
    exact: false,
    enabled: true,
  },
];

export function isClientNavItemActive(pathname: string, item: ClientNavItem): boolean {
  if (item.exact) {
    return pathname === item.href;
  }

  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}