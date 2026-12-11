"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import {
  CLIENT_NAV_ITEMS,
  isClientNavItemActive,
  type ClientNavIconName,
} from "@/lib/client/nav";

const ICON_CLASS = "size-5 shrink-0";

const ICONS: Record<ClientNavIconName, ReactNode> = {
  book: (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={ICON_CLASS}
      aria-hidden="true"
    >
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
      <path d="M8 3v4M16 3v4M3.5 10h17M12 13v5M9.5 15.5h5" />
    </svg>
  ),
  appointments: (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={ICON_CLASS}
      aria-hidden="true"
    >
      <rect x="5" y="4" width="14" height="17" rx="2.5" />
      <path d="M9 4V2.75h6V4M8.5 10h7M8.5 13.5h7M8.5 17h4.5" />
    </svg>
  ),
};

const ITEM_BASE_CLASS =
  "flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-sm font-medium";

export function ClientNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="أقسام حسابي">
      <ul className="flex gap-1 rounded-2xl border border-line bg-surface-raised p-1 shadow-sm">
        {CLIENT_NAV_ITEMS.map((item) => {
          if (!item.enabled) {
            return (
              <li key={item.href} className="flex-1">
                <span aria-disabled="true" className={`${ITEM_BASE_CLASS} text-muted opacity-60`}>
                  {ICONS[item.icon]}
                  <span className="truncate">{item.label}</span>
                  <span className="rounded-full bg-surface px-2 py-0.5 text-xs">قريباً</span>
                </span>
              </li>
            );
          }

          const active = isClientNavItemActive(pathname, item);

          return (
            <li key={item.href} className="flex-1">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`${ITEM_BASE_CLASS} transition-colors ${
                  active ? "bg-brand text-brand-contrast" : "text-ink hover:bg-brand-soft"
                }`}
              >
                {ICONS[item.icon]}
                <span className="truncate">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}