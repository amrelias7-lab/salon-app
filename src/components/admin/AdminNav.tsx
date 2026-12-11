"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import {
  ADMIN_NAV_ITEMS,
  isAdminNavItemActive,
  type AdminNavIconName,
  type AdminNavItem,
} from "@/lib/admin/nav";

// على الجوال الشريط ثابت أسفل الشاشة، فنضيف حشوة أسفل الصفحة
// حتى لا يغطي حقوق المطوّر عند التمرير لآخر الصفحة.
const MOBILE_BOTTOM_PADDING_CSS = `
@media (max-width: 47.99rem) {
  body:has([data-admin-nav]) {
    padding-bottom: calc(5rem + env(safe-area-inset-bottom, 0px));
  }
}
`;

const ITEM_BASE_CLASS =
  "flex min-h-14 w-full flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-xs md:min-h-11 md:flex-row md:justify-start md:gap-3 md:px-3 md:py-2 md:text-sm";

const ICONS: Record<AdminNavIconName, ReactNode> = {
  overview: (
    <>
      <rect width="7" height="9" x="3" y="3" rx="1" />
      <rect width="7" height="5" x="14" y="3" rx="1" />
      <rect width="7" height="9" x="14" y="12" rx="1" />
      <rect width="7" height="5" x="3" y="16" rx="1" />
    </>
  ),
  appointments: (
    <>
      <rect width="18" height="18" x="3" y="4" rx="2" />
      <path d="M16 2v4" />
      <path d="M8 2v4" />
      <path d="M3 10h18" />
    </>
  ),
  services: (
    <>
      <circle cx="6" cy="6" r="3" />
      <path d="M8.12 8.12 12 12" />
      <path d="M20 4 8.12 15.88" />
      <circle cx="6" cy="18" r="3" />
      <path d="M14.8 14.8 20 20" />
    </>
  ),
  barbers: (
    <>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </>
  ),
  schedules: (
    <>
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </>
  ),
  settings: (
    <>
      <line x1="21" x2="14" y1="4" y2="4" />
      <line x1="10" x2="3" y1="4" y2="4" />
      <line x1="21" x2="12" y1="12" y2="12" />
      <line x1="8" x2="3" y1="12" y2="12" />
      <line x1="21" x2="16" y1="20" y2="20" />
      <line x1="12" x2="3" y1="20" y2="20" />
      <line x1="14" x2="14" y1="2" y2="6" />
      <line x1="8" x2="8" y1="10" y2="14" />
      <line x1="16" x2="16" y1="18" y2="22" />
    </>
  ),
};

function NavIcon({
  name,
  className,
}: {
  name: AdminNavIconName;
  className?: string;
}) {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={`shrink-0 ${className ?? ""}`}
    >
      {ICONS[name]}
    </svg>
  );
}

function NavItemBody({
  item,
  active,
  disabled,
}: {
  item: AdminNavItem;
  active: boolean;
  disabled: boolean;
}) {
  const iconClass = disabled
    ? "opacity-60"
    : active
      ? "text-brand-strong"
      : undefined;

  return (
    <>
      <NavIcon name={item.icon} className={iconClass} />
      <span className="flex flex-col items-center gap-0.5 md:flex-row md:gap-2">
        <span>{item.label}</span>
        {disabled ? (
          <span className="rounded-full bg-surface px-1.5 text-[11px] leading-4 text-muted md:text-xs">
            قريباً
          </span>
        ) : null}
      </span>
    </>
  );
}

export function AdminNav() {
  const pathname = usePathname();

  return (
    <>
      <style>{MOBILE_BOTTOM_PADDING_CSS}</style>
      <nav
        data-admin-nav
        aria-label="أقسام لوحة الإدارة"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface-raised pb-[env(safe-area-inset-bottom,0px)] md:sticky md:inset-x-auto md:bottom-auto md:top-4 md:w-56 md:shrink-0 md:self-start md:rounded-2xl md:border md:p-2 md:pb-2"
      >
        <ul className="grid grid-flow-col auto-cols-fr gap-1 p-1 md:flex md:flex-col md:gap-1 md:p-0">
          {ADMIN_NAV_ITEMS.map((item) => {
            const disabled = !item.enabled;
            const active = !disabled && isAdminNavItemActive(pathname, item);

            return (
              <li key={item.href} className="flex">
                {disabled ? (
                  <span className={`${ITEM_BASE_CLASS} cursor-not-allowed text-muted`}>
                    <NavItemBody item={item} active={false} disabled />
                  </span>
                ) : (
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`${ITEM_BASE_CLASS} ${
                      active
                        ? "bg-brand-soft font-bold text-ink"
                        : "text-muted hover:bg-brand-soft hover:text-ink"
                    }`}
                  >
                    <NavItemBody item={item} active={active} disabled={false} />
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}