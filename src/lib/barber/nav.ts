import { ROLE_HOME } from "@/lib/auth/routes";

/**
 * عناصر تبويبات منطقة الحلاق (نقي، يصلح للخادم والمتصفح).
 * كل العناصر الثلاثة مفعّلة بعد اكتمال 5D (حجز مباشر) و5E (إجازاتي).
 */

export type BarberNavIconName = "appointments" | "walkin" | "timeoff";

export type BarberNavItem = {
  href: string;
  label: string;
  icon: BarberNavIconName;
  exact: boolean;
  enabled: boolean;
};

export const BARBER_NAV_ITEMS: readonly BarberNavItem[] = [
  {
    href: ROLE_HOME.barber,
    label: "مواعيدي",
    icon: "appointments",
    exact: true,
    enabled: true,
  },
  {
    href: `${ROLE_HOME.barber}/walk-in`,
    label: "حجز مباشر",
    icon: "walkin",
    exact: false,
    enabled: true,
  },
  {
    href: `${ROLE_HOME.barber}/time-off`,
    label: "إجازاتي",
    icon: "timeoff",
    exact: false,
    enabled: true,
  },
];

export function isBarberNavItemActive(
  pathname: string,
  item: BarberNavItem
): boolean {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}