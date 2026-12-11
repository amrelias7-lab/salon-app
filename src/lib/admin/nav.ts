import { ROLE_HOME } from "@/lib/auth/routes";

// عناصر التنقل في لوحة الإدارة. ملف نقي يصلح للخادم والمتصفح.
// عند بناء كل قسم غيّر enabled إلى true لعنصره فقط.

export type AdminNavIconName =
  | "overview"
  | "appointments"
  | "services"
  | "barbers"
  | "schedules"
  | "settings";

export type AdminNavItem = {
  href: string;
  label: string;
  icon: AdminNavIconName;
  /** true: يُعتبر العنصر نشطاً عند تطابق المسار تماماً فقط */
  exact: boolean;
  /** false: يظهر معطّلاً بعلامة «قريباً» ولا يمكن فتحه */
  enabled: boolean;
};

const ADMIN_HOME = ROLE_HOME.admin;

export const ADMIN_NAV_ITEMS: readonly AdminNavItem[] = [
  {
    href: ADMIN_HOME,
    label: "نظرة عامة",
    icon: "overview",
    exact: true,
    enabled: true,
  },
  {
    href: `${ADMIN_HOME}/appointments`,
    label: "المواعيد",
    icon: "appointments",
    exact: false,
    enabled: true,
  },
  {
    href: `${ADMIN_HOME}/services`,
    label: "الخدمات",
    icon: "services",
    exact: false,
    enabled: true,
  },
  {
    href: `${ADMIN_HOME}/barbers`,
    label: "الحلاقون",
    icon: "barbers",
    exact: false,
    enabled: true,
  },
  {
    href: `${ADMIN_HOME}/schedules`,
    label: "الدوام",
    icon: "schedules",
    exact: false,
    enabled: true,
  },
  {
    href: `${ADMIN_HOME}/settings`,
    label: "الإعدادات",
    icon: "settings",
    exact: false,
    enabled: true,
  },
];

export function isAdminNavItemActive(
  pathname: string,
  item: AdminNavItem,
): boolean {
  if (item.exact) {
    return pathname === item.href;
  }
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}