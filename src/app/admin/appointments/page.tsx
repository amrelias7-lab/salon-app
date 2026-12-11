import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { AdminAppointmentCard } from "@/components/admin/AdminAppointmentCard";
import { DateSelectField } from "@/components/admin/DateSelectField";
import {
  ADMIN_APPOINTMENTS_PATH,
  ADMIN_APPOINTMENTS_READ_LIMIT,
  ADMIN_APPOINTMENTS_SELECT_COLUMNS,
  buildAdminAppointmentsHref,
  buildAdminAppointmentsView,
  describeAdminAppointmentsDay,
  parseAdminAppointmentsParams,
  type AdminAppointmentsSearchParams,
} from "@/lib/admin/appointments";
import { requireAdmin } from "@/lib/admin/guard";
import { parseBarberOptionRow, type BarberOption } from "@/lib/admin/schedules";
import { isValidTimeZone } from "@/lib/admin/settings";
import { getLocalDayRange } from "@/lib/booking/slots";
import { loadSalonBranding } from "@/lib/branding.server";
import { getRequestNowMs } from "@/lib/request-time";
import { createClient } from "@/lib/supabase/server";
import {
  addDaysToDate,
  formatDateParts,
  utcToZonedParts,
  type DateParts,
} from "@/lib/time-zone";

export const metadata: Metadata = {
  title: "المواعيد",
};

type PageProps = {
  searchParams: Promise<AdminAppointmentsSearchParams>;
};

const PILL_CLASS =
  "inline-flex min-h-10 items-center rounded-full border border-line bg-surface-raised px-4 py-2 text-sm font-medium text-ink transition hover:bg-surface";

const ACTIVE_PILL_CLASS =
  "inline-flex min-h-10 items-center rounded-full bg-brand px-4 py-2 text-sm font-medium text-brand-contrast";

export default function AdminAppointmentsPage({ searchParams }: PageProps) {
  return (
    <div className="mx-auto w-full max-w-3xl">
      <header className="mb-6">
        <h1 className="text-xl font-bold text-ink">المواعيد</h1>
        <p className="mt-1 text-sm text-muted">
          مواعيد الصالون ليوم واحد بتوقيت الصالون، لكل الحلاقين أو لحلاق محدد.
        </p>
      </header>

      <Suspense fallback={<AppointmentsSkeleton />}>
        <AppointmentsContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function AppointmentsContent({ searchParams }: PageProps) {
  await requireAdmin();
  const params = parseAdminAppointmentsParams(await searchParams);
  const nowMs = await getRequestNowMs();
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
    console.error("[admin/appointments] تعذّرت قراءة الحلاقين", barbersResult.error);
    return (
      <AppointmentsUnavailable message="تعذّر تحميل المواعيد الآن. حدّث الصفحة بعد قليل." />
    );
  }

  // المنطقة الزمنية والعملة تُعتمدان فقط إن قُرئت الإعدادات فعلاً (وليس من القيم الافتراضية)
  const timeZone =
    brandingResult.status === "ok" && isValidTimeZone(brandingResult.branding.timezone)
      ? brandingResult.branding.timezone
      : null;

  if (timeZone === null) {
    return (
      <AppointmentsUnavailable message="تعذّرت قراءة المنطقة الزمنية للصالون، فلا يمكن عرض المواعيد الآن. حدّث الصفحة بعد قليل." />
    );
  }

  const currency = brandingResult.branding.currency;

  const barberRows: unknown[] = barbersResult.data ?? [];
  const barbers = barberRows
    .map((row) => parseBarberOptionRow(row))
    .filter((barber): barber is BarberOption => barber !== null);

  if (barbers.length !== barberRows.length) {
    console.error(
      `[admin/appointments] تم تخطي ${barberRows.length - barbers.length} صف حلاق غير سليم`,
    );
  }

  if (barbers.length === 0) {
    return (
      <div className="rounded-2xl border border-line bg-surface-raised p-6 text-center text-sm text-muted">
        لا يوجد حلاقون بعد. أضف حلاقاً من قسم «الحلاقون» أولاً.
      </div>
    );
  }

  const selectedBarber =
    params.barberId === null
      ? null
      : (barbers.find((barber) => barber.id === params.barberId) ?? null);

  const notices: string[] = [];

  if (params.hasInvalidDateParam) {
    notices.push("التاريخ في الرابط غير صالح، فعُرض اليوم الحالي.");
  }

  if (params.hasInvalidBarberParam || (params.barberId !== null && selectedBarber === null)) {
    notices.push("الحلاق المختار غير موجود، فعُرض كل الحلاقين.");
  }

  const local = utcToZonedParts(nowMs, timeZone);
  const today: DateParts = { year: local.year, month: local.month, day: local.day };
  const selectedDate: DateParts = params.date ?? today;
  const selectedKey = formatDateParts(selectedDate);
  // بقاء «اليوم» بلا تاريخ في الروابط إن لم يُحدَّد تاريخ صراحةً
  const dateParamKey = params.date === null ? null : selectedKey;
  const selectedBarberId = selectedBarber === null ? null : selectedBarber.id;
  const dayLabel = describeAdminAppointmentsDay(selectedDate, today);
  const dayRange = getLocalDayRange(selectedDate, timeZone);

  let appointmentsQuery = supabase
    .from("appointments")
    .select(ADMIN_APPOINTMENTS_SELECT_COLUMNS)
    .gte("starts_at", dayRange.startIso)
    .lt("starts_at", dayRange.endIso);

  if (selectedBarberId !== null) {
    appointmentsQuery = appointmentsQuery.eq("barber_id", selectedBarberId);
  }

  const appointmentsResult = await appointmentsQuery
    .order("starts_at", { ascending: true })
    .order("id", { ascending: true })
    .limit(ADMIN_APPOINTMENTS_READ_LIMIT);

  let listSection: ReactNode;

  if (appointmentsResult.error) {
    console.error("[admin/appointments] تعذّرت قراءة المواعيد", appointmentsResult.error);
    listSection = (
      <div
        role="alert"
        className="mt-4 rounded-2xl border border-line bg-surface-raised p-6 text-center text-sm text-ink"
      >
        تعذّر تحميل مواعيد هذا اليوم. حدّث الصفحة بعد قليل.
      </div>
    );
  } else {
    const rows: unknown[] = appointmentsResult.data ?? [];
    const barberNames = new Map<string, string>(
      barbers.map((barber): [string, string] => [barber.id, barber.name]),
    );
    const view = buildAdminAppointmentsView(
      rows,
      { timeZone, currency, nowMs },
      barberNames,
    );

    if (view.skippedCount > 0) {
      console.error(`[admin/appointments] تم تخطي ${view.skippedCount} صف موعد غير سليم`);
    }

    listSection =
      view.total === 0 ? (
        <p className="mt-4 rounded-2xl border border-line bg-surface-raised p-5 text-sm text-muted">
          {selectedBarber === null
            ? "لا توجد مواعيد في هذا اليوم."
            : "لا توجد مواعيد لهذا الحلاق في هذا اليوم."}
        </p>
      ) : (
        <>
          <ul aria-label="ملخص المواعيد" className="mt-4 flex flex-wrap gap-2">
            <li className="rounded-full border border-line bg-surface-raised px-3 py-1 text-sm font-medium text-ink">
              الإجمالي: {view.total}
            </li>
            {view.counts.map((entry) => (
              <li
                key={entry.key}
                className="rounded-full border border-line bg-surface px-3 py-1 text-sm text-muted"
              >
                {entry.label}: {entry.count}
              </li>
            ))}
          </ul>

          <ul className="mt-4 space-y-3">
            {view.items.map((item) => (
              <AdminAppointmentCard key={item.id} item={item} />
            ))}
          </ul>

          {view.hasMore ? (
            <p className="mt-3 text-xs text-muted">
              يُعرض أول {ADMIN_APPOINTMENTS_READ_LIMIT} موعد فقط في هذا اليوم.
            </p>
          ) : null}
        </>
      );
  }

  const previousHref = buildAdminAppointmentsHref({
    date: formatDateParts(addDaysToDate(selectedDate, -1)),
    barberId: selectedBarberId,
  });
  const nextHref = buildAdminAppointmentsHref({
    date: formatDateParts(addDaysToDate(selectedDate, 1)),
    barberId: selectedBarberId,
  });
  const todayHref = buildAdminAppointmentsHref({ barberId: selectedBarberId });

  return (
    <>
      {notices.length > 0 ? (
        <div
          role="status"
          className="mb-4 rounded-2xl border border-line bg-brand-soft p-4 text-sm text-ink"
        >
          {notices.map((notice) => (
            <p key={notice}>{notice}</p>
          ))}
        </div>
      ) : null}

      <nav aria-label="اختيار الحلاق" className="mb-4 flex flex-wrap gap-2">
        <Link
          href={buildAdminAppointmentsHref({ date: dateParamKey })}
          aria-current={selectedBarber === null ? "page" : undefined}
          className={selectedBarber === null ? ACTIVE_PILL_CLASS : PILL_CLASS}
        >
          كل الحلاقين
        </Link>
        {barbers.map((barber) => {
          const active = selectedBarber !== null && barber.id === selectedBarber.id;

          return (
            <Link
              key={barber.id}
              href={buildAdminAppointmentsHref({ date: dateParamKey, barberId: barber.id })}
              aria-current={active ? "page" : undefined}
              className={active ? ACTIVE_PILL_CLASS : PILL_CLASS}
            >
              {barber.name}
              {barber.isActive ? "" : " (موقوف)"}
            </Link>
          );
        })}
      </nav>

      <nav aria-label="التنقل بين الأيام" className="mb-4 flex flex-wrap items-center gap-2">
        <Link href={previousHref} className={PILL_CLASS}>
          اليوم السابق
        </Link>
        <Link href={todayHref} className={PILL_CLASS}>
          اليوم
        </Link>
        <Link href={nextHref} className={PILL_CLASS}>
          اليوم التالي
        </Link>
      </nav>

      {/* key: DateSelectField يحفظ حالته الداخلية، فيُعاد تركيبه عند تغيّر اليوم */}
      <Form
        key={selectedKey}
        action={ADMIN_APPOINTMENTS_PATH}
        className="mb-6 rounded-2xl border border-line bg-surface-raised p-4"
      >
        {selectedBarberId !== null ? (
          <input type="hidden" name="barber" value={selectedBarberId} />
        ) : null}
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-0 flex-1 basis-64">
            <DateSelectField
              id="appointments-date"
              name="date"
              label="الانتقال إلى تاريخ"
              defaultValue={selectedKey}
            />
          </div>
          <button
            type="submit"
            className="min-h-10 rounded-lg bg-brand px-5 text-sm font-medium text-brand-contrast transition hover:bg-brand-strong"
          >
            عرض
          </button>
        </div>
      </Form>

      <section aria-labelledby="appointments-day-title">
        <h2 id="appointments-day-title" className="text-lg font-bold text-ink">
          {dayLabel}
        </h2>
        <p className="mt-1 text-sm text-muted">
          كل الأوقات بتوقيت الصالون (<bdi dir="ltr">{timeZone}</bdi>)
          {selectedBarber === null ? "" : ` · الحلاق: ${selectedBarber.name}`}.
        </p>

        {listSection}
      </section>
    </>
  );
}

function AppointmentsUnavailable({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="rounded-2xl border border-line bg-surface-raised p-6 text-center text-sm text-ink"
    >
      {message}
    </div>
  );
}

function AppointmentsSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-4">
      <div className="h-10 w-2/3 animate-pulse rounded-lg bg-line" />
      {[0, 1, 2].map((index) => (
        <div
          key={index}
          className="h-28 animate-pulse rounded-2xl border border-line bg-surface-raised"
        />
      ))}
    </div>
  );
}