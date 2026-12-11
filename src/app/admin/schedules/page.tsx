import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";

import { SchedulesManager } from "@/components/admin/SchedulesManager";
import { TimeOffManager } from "@/components/admin/TimeOffManager";
import { requireAdmin } from "@/lib/admin/guard";
import {
  SCHEDULE_SELECT_COLUMNS,
  WEEKLY_ENTRY_KINDS,
  isValidScheduleId,
  parseBarberOptionRow,
  parseScheduleRow,
  type BarberOption,
  type ScheduleEntry,
} from "@/lib/admin/schedules";
import { isValidTimeZone } from "@/lib/admin/settings";
import { TIME_OFF_SELECT_COLUMNS, buildTimeOffView } from "@/lib/admin/time-off";
import { loadSalonBranding } from "@/lib/branding.server";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "جداول الحلاقين",
};

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default function AdminSchedulesPage({ searchParams }: PageProps) {
  return (
    <div className="mx-auto w-full max-w-3xl">
      <header className="mb-6">
        <h1 className="text-xl font-bold text-ink">جداول الحلاقين</h1>
        <p className="mt-1 text-sm text-muted">
          حدّد ساعات دوام كل حلاق في أيام الأسبوع وفترات استراحته وإجازاته.
        </p>
      </header>

      <Suspense fallback={<SchedulesSkeleton />}>
        <SchedulesContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function SchedulesContent({ searchParams }: PageProps) {
  await requireAdmin();
  // أي استدعاء لـ Date.now() بعد هذا السطر يُحسب وقت الطلب (داخل Suspense)
  await connection();

  const params = await searchParams;
  const supabase = await createClient();

  const [barbersResult, brandingResult] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name, is_active")
      .eq("role", "barber")
      .order("created_at", { ascending: true })
      .order("id", { ascending: true }),
    loadSalonBranding(),
  ]);

  if (barbersResult.error) {
    console.error("[admin/schedules] تعذّرت قراءة الحلاقين", barbersResult.error);
    return <SchedulesUnavailable />;
  }

  // المنطقة الزمنية تُعتمد فقط إن قُرئت الإعدادات فعلاً (وليس من القيم الافتراضية)
  const timeZone =
    brandingResult.status === "ok" && isValidTimeZone(brandingResult.branding.timezone)
      ? brandingResult.branding.timezone
      : null;

  const barberRows: unknown[] = barbersResult.data ?? [];
  const barbers = barberRows
    .map((row) => parseBarberOptionRow(row))
    .filter((barber): barber is BarberOption => barber !== null);

  if (barbers.length !== barberRows.length) {
    console.error(
      `[admin/schedules] تم تخطي ${barberRows.length - barbers.length} صف حلاق غير سليم`,
    );
  }

  if (barbers.length === 0) {
    return (
      <div className="rounded-2xl border border-line bg-surface-raised p-6 text-center text-sm text-muted">
        لا يوجد حلاقون بعد. أضف حلاقاً من قسم «الحلاقون» أولاً.
      </div>
    );
  }

  const requestedId = typeof params.barber === "string" ? params.barber : null;
  const requested =
    requestedId !== null && isValidScheduleId(requestedId)
      ? barbers.find((barber) => barber.id === requestedId)
      : undefined;
  const selected = requested ?? barbers.find((barber) => barber.isActive) ?? barbers[0];

  const [scheduleResult, timeOffResult] = await Promise.all([
    supabase
      .from("barber_schedules")
      .select(SCHEDULE_SELECT_COLUMNS)
      .eq("barber_id", selected.id)
      .in("kind", [...WEEKLY_ENTRY_KINDS])
      .order("day_of_week", { ascending: true })
      .order("start_time", { ascending: true }),
    supabase
      .from("barber_schedules")
      .select(TIME_OFF_SELECT_COLUMNS)
      .eq("barber_id", selected.id)
      .eq("kind", "time_off")
      .order("off_starts_at", { ascending: true }),
  ]);

  if (scheduleResult.error) {
    console.error("[admin/schedules] تعذّرت قراءة الجدول", scheduleResult.error);
    return <SchedulesUnavailable />;
  }

  const scheduleRows: unknown[] = scheduleResult.data ?? [];
  const entries = scheduleRows
    .map((row) => parseScheduleRow(row))
    .filter((entry): entry is ScheduleEntry => entry !== null);

  if (entries.length !== scheduleRows.length) {
    console.error(
      `[admin/schedules] تم تخطي ${scheduleRows.length - entries.length} صف جدول غير سليم`,
    );
  }

  let timeOffSection: ReactNode;
  if (timeZone === null) {
    timeOffSection = (
      <TimeOffUnavailable message="تعذّرت قراءة المنطقة الزمنية للصالون، فلا يمكن عرض الإجازات الآن. حدّث الصفحة بعد قليل." />
    );
  } else if (timeOffResult.error) {
    console.error("[admin/schedules] تعذّرت قراءة الإجازات", timeOffResult.error);
    timeOffSection = (
      <TimeOffUnavailable message="تعذّر تحميل الإجازات الآن. حدّث الصفحة بعد قليل." />
    );
  } else {
    const view = buildTimeOffView(timeOffResult.data ?? [], timeZone);
    if (view.skippedCount > 0) {
      console.error(`[admin/schedules] تم تخطي ${view.skippedCount} صف إجازة غير سليم`);
    }
    timeOffSection = (
      <TimeOffManager
        key={`time-off-${selected.id}`}
        barberId={selected.id}
        active={view.active}
        past={view.past}
        hiddenPastCount={view.hiddenPastCount}
      />
    );
  }

  return (
    <>
      {timeZone !== null ? (
        <p className="mb-4 text-sm text-muted">
          كل الأوقات بتوقيت الصالون (<bdi dir="ltr">{timeZone}</bdi>).
        </p>
      ) : null}

      <nav aria-label="اختيار الحلاق" className="mb-6 flex flex-wrap gap-2">
        {barbers.map((barber) => {
          const active = barber.id === selected.id;
          return (
            <Link
              key={barber.id}
              href={`/admin/schedules?barber=${barber.id}`}
              aria-current={active ? "page" : undefined}
              className={
                active
                  ? "min-h-10 rounded-full bg-brand px-4 py-2 text-sm font-medium text-brand-contrast"
                  : "min-h-10 rounded-full border border-line bg-surface-raised px-4 py-2 text-sm font-medium text-ink transition hover:bg-surface"
              }
            >
              {barber.name}
              {barber.isActive ? "" : " (موقوف)"}
            </Link>
          );
        })}
      </nav>

      {selected.isActive ? null : (
        <p className="mb-4 rounded-xl border border-line bg-surface-raised p-3 text-sm text-muted">
          هذا الحلاق موقوف حالياً ولا يظهر للزبائن. يمكنك تجهيز جدوله قبل إعادة تفعيله.
        </p>
      )}

      <SchedulesManager
        key={`weekly-${selected.id}`}
        barberId={selected.id}
        entries={entries}
      />

      {timeOffSection}
    </>
  );
}

function SchedulesUnavailable() {
  return (
    <div
      role="alert"
      className="rounded-2xl border border-line bg-surface-raised p-6 text-center text-sm text-ink"
    >
      تعذّر تحميل جداول الحلاقين الآن. حدّث الصفحة بعد قليل.
    </div>
  );
}

function TimeOffUnavailable({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="mt-8 rounded-2xl border border-line bg-surface-raised p-6 text-center text-sm text-ink"
    >
      {message}
    </div>
  );
}

function SchedulesSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-4">
      <div className="h-10 w-2/3 animate-pulse rounded-lg bg-line" />
      {[0, 1, 2].map((index) => (
        <div
          key={index}
          className="h-32 animate-pulse rounded-2xl border border-line bg-surface-raised"
        />
      ))}
    </div>
  );
}