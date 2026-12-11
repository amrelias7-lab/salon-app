import type { Metadata } from "next";
import { Suspense } from "react";
import { BarbersManager } from "@/components/admin/BarbersManager";
import {
  BARBERS_SELECT_COLUMNS,
  parseBarberRow,
  type BarberItem,
} from "@/lib/admin/barbers";
import { requireAdmin } from "@/lib/admin/guard";

export const metadata: Metadata = {
  title: "الحلاقون",
};

export default function AdminBarbersPage() {
  return (
    <div className="mx-auto w-full max-w-3xl">
      <header className="mb-6">
        <h1 className="text-2xl font-bold text-ink">الحلاقون</h1>
        <p className="mt-1 text-sm text-muted">
          أنشئ حسابات الحلاقين وأدِر عمولاتهم وحالتهم وكلمات مرورهم.
        </p>
      </header>

      <Suspense fallback={<BarbersSkeleton />}>
        <BarbersContent />
      </Suspense>
    </div>
  );
}

async function BarbersContent() {
  const { supabase } = await requireAdmin();

  const { data, error } = await supabase
    .from("profiles")
    .select(BARBERS_SELECT_COLUMNS)
    .eq("role", "barber")
    .order("is_active", { ascending: false })
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });

  if (error) {
    console.error("[admin/barbers] تعذّرت قراءة الحلاقين:", {
      code: error.code,
      message: error.message,
    });
    return <BarbersUnavailable />;
  }

  const rows: unknown[] = Array.isArray(data) ? data : [];
  const barbers: BarberItem[] = [];
  let skipped = 0;

  for (const row of rows) {
    const parsed = parseBarberRow(row);
    if (parsed) barbers.push(parsed);
    else skipped += 1;
  }

  if (skipped > 0) {
    console.error(`[admin/barbers] تم تخطي ${skipped} صفاً غير سليم.`);
  }

  return <BarbersManager barbers={barbers} />;
}

function BarbersUnavailable() {
  return (
    <div
      role="alert"
      className="rounded-xl border border-red-300 bg-surface-raised p-4 text-sm text-red-700"
    >
      تعذّر تحميل قائمة الحلاقين الآن. حدّث الصفحة وحاول مرة أخرى.
    </div>
  );
}

function BarbersSkeleton() {
  return (
    <div className="space-y-3" aria-hidden="true">
      {[0, 1, 2].map((item) => (
        <div
          key={item}
          className="h-24 animate-pulse rounded-xl border border-line bg-surface-raised"
        />
      ))}
    </div>
  );
}