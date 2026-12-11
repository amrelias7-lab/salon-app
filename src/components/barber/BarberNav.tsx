"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import {
  BARBER_NAV_ITEMS,
  isBarberNavItemActive,
  type BarberNavIconName,
} from "@/lib/barber/nav";

function IconFrame({ children }: { children: ReactNode }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0"
    >
      {children}
    </svg>
  );
}

const ICONS: Record<BarberNavIconName, ReactNode> = {
  appointments: (
    <IconFrame>
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18" />
    </IconFrame>
  ),
  walkin: (
    <IconFrame>
      <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="8.5" cy="7" r="4" />
      <path d="M20 8v6M23 11h-6" />
    </IconFrame>
  ),
  timeoff: (
    <IconFrame>
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
    </IconFrame>
  ),
};

const ITEM_BASE_CLASS =
  "inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition-colors";

export function BarberNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="أقسام لوحة الحلاق">
      <ul className="flex gap-2 overflow-x-auto pb-1">
        {BARBER_NAV_ITEMS.map((item) => {
          if (!item.enabled) {
            return (
              <li key={item.href}>
                <span
                  aria-disabled="true"
                  className={`${ITEM_BASE_CLASS} cursor-not-allowed border border-line bg-surface-raised text-muted opacity-60`}
                >
                  {ICONS[item.icon]}
                  {item.label}
                  <span className="rounded-full bg-surface px-2 py-0.5 text-xs">
                    قريباً
                  </span>
                </span>
              </li>
            );
          }

          const active = isBarberNavItemActive(pathname, item);

          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`${ITEM_BASE_CLASS} ${
                  active
                    ? "bg-brand text-brand-contrast"
                    : "border border-line bg-surface-raised text-ink hover:bg-surface"
                }`}
              >
                {ICONS[item.icon]}
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}