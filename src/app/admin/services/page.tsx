import type { Metadata } from "next";
import { Suspense } from "react";
import { ServicesManager } from "@/components/admin/ServicesManager";
import { requireAdmin } from "@/lib/admin/guard";
import {
  SERVICES_SELECT_COLUMNS,
  parseServiceRow,
  type ServiceItem,
} from "@/lib/admin/services";
import { getSalonBranding } from "@/lib/branding.server";

export const metadata: Metadata = {
  title: "الخدمات",
};

function ServicesSkeleton() {
  return (
    <div aria-busy="true" className="space-y-3">
      <span className="sr-only">جارٍ تحميل الخدمات…</span>
      {[0, 1, 2].map((item) => (
        <div
          key={item}
          className="h-28 animate-pulse rounded-2xl border border-line bg-surface-raised"
        />
      ))}
    </div>
  );
}

function ServicesUnavailable() {
  return (
    <div
      role="alert"
      className="rounded-2xl border border-line bg-surface-raised p-6"
    >
      <p className="text-sm text-ink">
        تعذّر تحميل الخدمات الآن. حدّث الصفحة بعد قليل، وإن استمرت المشكلة
        فراجع سجل الخادم.
      </p>
    </div>
  );
}

async function ServicesContent() {
  const { supabase } = await requireAdmin();

  // الترتيب نفسه المستخدم في moveServiceAction: sort_order ثم created_at ثم id.
  const [servicesResult, branding] = await Promise.all([
    supabase
      .from("services")
      .select(SERVICES_SELECT_COLUMNS)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true })
      .order("id", { ascending: true }),
    getSalonBranding(),
  ]);

  if (servicesResult.error) {
    console.error("[admin/services] read failed:", servicesResult.error);
    return <ServicesUnavailable />;
  }

  const rows: unknown[] = servicesResult.data ?? [];
  const services = rows
    .map((row) => parseServiceRow(row, branding.currency))
    .filter((service): service is ServiceItem => service !== null);

  if (services.length !== rows.length) {
    console.error(
      "[admin/services] skipped malformed rows:",
      rows.length - services.length,
    );
  }

  return <ServicesManager services={services} currency={branding.currency} />;
}

export default function AdminServicesPage() {
  return (
    <div className="mx-auto w-full max-w-3xl">
      <header className="mb-6">
        <h1 className="text-2xl font-bold text-ink">الخدمات</h1>
        <p className="mt-1 text-sm text-muted">
          أضف خدمات الصالون وعدّل أسعارها ومددها، وأوقف ما لا تقدّمه حالياً
          ورتّبها كما تريد أن تظهر للزبائن.
        </p>
      </header>

      <Suspense fallback={<ServicesSkeleton />}>
        <ServicesContent />
      </Suspense>
    </div>
  );
}