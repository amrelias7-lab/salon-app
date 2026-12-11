import type { ReactNode } from "react";
import { Suspense } from "react";
import { AdminNav } from "@/components/admin/AdminNav";
import {
  DashboardFallback,
  DashboardShell,
} from "@/components/dashboard/DashboardShell";
import { requireAdmin } from "@/lib/admin/guard";
import { getProfileFullName } from "@/lib/auth/display-name";
import { ROLE_LABELS } from "@/lib/auth/portals";

// تنبيه: هذا التخطيط لا يُعاد تشغيله عند التنقل بين صفحات /admin/*،
// لذلك كل صفحة إدارية تستدعي requireAdmin() بنفسها أيضاً،
// وكل Server Action يمر عبر runAdminAction().

async function AdminFrame({ children }: { children: ReactNode }) {
  const { userId } = await requireAdmin();
  const fullName = await getProfileFullName(userId);

  return (
    <DashboardShell roleLabel={ROLE_LABELS.admin} fullName={fullName}>
      <div className="flex flex-col gap-6 md:flex-row md:items-start">
        <AdminNav />
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </DashboardShell>
  );
}

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<DashboardFallback />}>
      <AdminFrame>{children}</AdminFrame>
    </Suspense>
  );
}