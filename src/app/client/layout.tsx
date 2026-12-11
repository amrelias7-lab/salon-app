import { Suspense, type ReactNode } from "react";

import { ClientNav } from "@/components/client/ClientNav";
import { DashboardFallback, DashboardShell } from "@/components/dashboard/DashboardShell";
import { getProfileFullName } from "@/lib/auth/display-name";
import { ROLE_LABELS } from "@/lib/auth/portals";
import { requireClient } from "@/lib/client/guard";

export default function ClientLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<DashboardFallback />}>
      <ClientFrame>{children}</ClientFrame>
    </Suspense>
  );
}

async function ClientFrame({ children }: { children: ReactNode }) {
  const { userId } = await requireClient();
  const fullName = await getProfileFullName(userId);

  return (
    <DashboardShell roleLabel={ROLE_LABELS.client} fullName={fullName}>
      <div className="mx-auto w-full max-w-3xl">
        <ClientNav />
        <div className="mt-6">{children}</div>
      </div>
    </DashboardShell>
  );
}