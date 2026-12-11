import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import { BarberTimeOffManager } from "@/components/barber/BarberTimeOffManager";
import { isValidTimeZone } from "@/lib/admin/settings";
import { TIME_OFF_SELECT_COLUMNS, buildTimeOffView } from "@/lib/admin/time-off";
import { requireBarber } from "@/lib/barber/guard";
import { loadSalonBranding } from "@/lib/branding.server";

export const metadata: Metadata = {
  title: "إجازاتي",
};

export default function BarberTimeOffPage() {
  return (
    <section aria-labelledby="barber-time-off-title">
      <h1 id="barber-time-off-title" className="text-2xl font-bold text-ink">
        إجازاتي
      </h1>
      <p className="mt-1 text-sm text-muted">
        سجّل الفترات التي لا تريد استقبال حجوزات فيها، فتختفي أوقاتها من الحجز.
      </p>

      <Suspense fallback={<TimeOffSkeleton />}>
        <BarberTimeOffContent />
      </Suspense>
    </section>
  );
}

async function BarberTimeOffContent() {
  const { userId, supabase } = await requireBarber();
  // أي استدعاء لـ Date.now() بعد هذا السطر يُحسب وقت الطلب (داخل Suspense)
  await connection();

  const [timeOffResult, brandingResult] = await Promise.all([
    supabase
      .from("barber_schedules")
      .select(TIME_OFF_SELECT_COLUMNS)
      .eq("barber_id", userId)
      .eq("kind", "time_off")
      .order("off_starts_at", { ascending: true }),
    loadSalonBranding(),
  ]);

  // المنطقة الزمنية تُعتمد فقط إن قُرئت الإعدادات فعلاً (وليس من القيم الافتراضية)
  const timeZone =
    brandingResult.status === "ok" && isValidTimeZone(brandingResult.branding.timezone)
      ? brandingResult.branding.timezone
      : null;

  if (timeZone === null) {
    return (
      <TimeOffUnavailable message="تعذّرت قراءة المنطقة الزمنية للصالون، فلا يمكن عرض الإجازات الآن. حدّث الصفحة بعد قليل." />
    );
  }

  if (timeOffResult.error) {
    console.error("[barber/time-off] تعذّرت قراءة الإجازات", timeOffResult.error);
    return <TimeOffUnavailable message="تعذّر تحميل الإجازات الآن. حدّث الصفحة بعد قليل." />;
  }

  const view = buildTimeOffView(timeOffResult.data ?? [], timeZone);

  if (view.skippedCount > 0) {
    console.error(`[barber/time-off] تم تخطي ${view.skippedCount} صف إجازة غير سليم`);
  }

  return (
    <div className="mt-6">
      <p className="text-sm text-muted">
        كل الأوقات بتوقيت الصالون (<bdi dir="ltr">{timeZone}</bdi>). الإجازة تمنع الحجوزات
        الجديدة فقط ولا تلغي الحجوزات القائمة.
      </p>

      <BarberTimeOffManager
        active={view.active}
        past={view.past}
        hiddenPastCount={view.hiddenPastCount}
      />
    </div>
  );
}

function TimeOffUnavailable({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="mt-6 rounded-2xl border border-line bg-surface-raised p-6 text-center text-sm text-ink"
    >
      {message}
    </div>
  );
}

function TimeOffSkeleton() {
  return (
    <div aria-hidden="true" className="mt-6 space-y-3">
      <div className="h-10 w-2/3 animate-pulse rounded-lg bg-line" />
      <div className="h-20 animate-pulse rounded-2xl border border-line bg-surface-raised" />
      <div className="h-20 animate-pulse rounded-2xl border border-line bg-surface-raised" />
    </div>
  );
}