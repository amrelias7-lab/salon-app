import { Suspense, type ReactNode } from "react";
import { BarberNav } from "@/components/barber/BarberNav";
import {
  DashboardFallback,
  DashboardShell,
} from "@/components/dashboard/DashboardShell";
import { getProfileFullName } from "@/lib/auth/display-name";
import { ROLE_LABELS } from "@/lib/auth/portals";
import { requireBarber } from "@/lib/barber/guard";

export default function BarberLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<DashboardFallback />}>
      <BarberFrame>{children}</BarberFrame>
    </Suspense>
  );
}

async function BarberFrame({ children }: { children: ReactNode }) {
  const { userId } = await requireBarber();
  const fullName = await getProfileFullName(userId);

  return (
    <DashboardShell roleLabel={ROLE_LABELS.barber} fullName={fullName}>
      <div className="mx-auto w-full max-w-3xl">
        <BarberNav />
        <div className="mt-6">{children}</div>
      </div>
    </DashboardShell>
  );
}