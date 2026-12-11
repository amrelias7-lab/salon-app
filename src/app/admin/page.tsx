import type { Metadata } from "next";
import { Suspense } from "react";
import { requireAdmin } from "@/lib/admin/guard";

export const metadata: Metadata = {
  title: "نظرة عامة",
};

type CountResult = {
  count: number | null;
  error: { message: string } | null;
};

function readCount(label: string, result: CountResult): number | null {
  if (result.error || result.count === null) {
    console.error(
      `[admin/overview] تعذّر عدّ ${label}:`,
      result.error?.message ?? "count is null",
    );
    return null;
  }
  return result.count;
}

function StatCard({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="rounded-2xl border border-line bg-surface-raised p-5">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-2 text-3xl font-bold tabular-nums text-ink">
        {value === null ? "—" : value}
      </dd>
      {value === null ? (
        <p className="mt-1 text-xs text-muted">تعذّر تحميل العدد.</p>
      ) : null}
    </div>
  );
}

async function OverviewStats() {
  // لا نكتفي بحماية التخطيط (انظر التعليق في layout.tsx)
  const { supabase } = await requireAdmin();

  const [servicesResult, barbersResult] = await Promise.all([
    supabase
      .from("services")
      .select("id", { count: "exact", head: true })
      .eq("is_active", true),
    supabase
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("role", "barber")
      .eq("is_active", true),
  ]);

  const activeServices = readCount("الخدمات الفعّالة", servicesResult);
  const activeBarbers = readCount("الحلاقين الفعّالين", barbersResult);

  return (
    <dl className="grid gap-4 sm:grid-cols-2">
      <StatCard label="الخدمات الفعّالة" value={activeServices} />
      <StatCard label="الحلاقون الفعّالون" value={activeBarbers} />
    </dl>
  );
}

function OverviewStatsSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2" aria-hidden="true">
      <div className="h-28 animate-pulse rounded-2xl bg-line/60" />
      <div className="h-28 animate-pulse rounded-2xl bg-line/60" />
    </div>
  );
}

export default function AdminOverviewPage() {
  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-2xl font-bold text-ink">نظرة عامة</h1>
        <p className="mt-1 text-sm text-muted">ملخص سريع لحالة الصالون.</p>
      </header>

      <Suspense fallback={<OverviewStatsSkeleton />}>
        <OverviewStats />
      </Suspense>
    </div>
  );
}