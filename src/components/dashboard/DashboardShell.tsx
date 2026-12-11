// src/components/dashboard/DashboardShell.tsx
import type { ReactNode } from "react";
import { LogoutButton } from "@/components/auth/LogoutButton";
import  SalonLogo  from "@/components/brand/SalonLogo";
import { getSalonBranding } from "@/lib/branding.server";

type DashboardShellProps = {
  roleLabel: string;
  fullName: string | null;
  children: ReactNode;
};

export async function DashboardShell({
  roleLabel,
  fullName,
  children,
}: DashboardShellProps) {
  const branding = await getSalonBranding();

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-10 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface-raised p-4">
        <div className="flex items-center gap-3">
          <SalonLogo
            logoUrl={branding.logoUrl}
            salonName={branding.salonName}
            size="sm"
          />
          <div>
            <p className="font-bold text-ink">{branding.salonName}</p>
            <p className="text-sm text-muted">
              {roleLabel}
              {fullName ? ` · ${fullName}` : ""}
            </p>
          </div>
        </div>
        <LogoutButton />
      </header>
      <main className="mt-6">{children}</main>
    </div>
  );
}

export function DashboardFallback() {
  return <p className="py-16 text-center text-muted">جارٍ التحميل…</p>;
}