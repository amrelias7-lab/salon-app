import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";

import { BarberPicker } from "@/components/booking/BarberPicker";
import { BookingConfirmForm } from "@/components/booking/BookingConfirmForm";
import { BookingSteps } from "@/components/booking/BookingSteps";
import { BookingSummary } from "@/components/booking/BookingSummary";
import { DayPicker } from "@/components/booking/DayPicker";
import { ServicePicker } from "@/components/booking/ServicePicker";
import { TimeSlotPicker } from "@/components/booking/TimeSlotPicker";
import { parseServiceRow, SERVICES_SELECT_COLUMNS, type ServiceItem } from "@/lib/admin/services";
import { loadBookingAvailability } from "@/lib/booking/availability.server";
import {
  BARBERS_PUBLIC_SELECT_COLUMNS,
  computeBookingTotals,
  parseBookableBarberRow,
  selectBookingServices,
  type BookableBarber,
} from "@/lib/booking/catalog";
import { buildBookingDays, describeSlotRange, type BookingDay } from "@/lib/booking/days";
import {
  buildBookingHref,
  parseBookingParams,
  type BookingSearchParams,
  type BookingStepKey,
} from "@/lib/booking/selection";
import type { AvailableSlot } from "@/lib/booking/slots";
import { getSalonBranding } from "@/lib/branding.server";
import { requireClient } from "@/lib/client/guard";
import { getRequestNowMs } from "@/lib/request-time";

export const metadata: Metadata = {
  title: "حجز موعد",
};

type ClientBookingPageProps = {
  searchParams: Promise<BookingSearchParams>;
};

export default function ClientBookingPage({ searchParams }: ClientBookingPageProps) {
  return (
    <section aria-labelledby="client-booking-title">
      <h1 id="client-booking-title" className="text-2xl font-bold text-ink">
        حجز موعد
      </h1>
      <p className="mt-1 text-sm text-muted">اختر الخدمة، ثم الحلاق، ثم اليوم والوقت المناسب.</p>

      <Suspense fallback={<BookingSkeleton />}>
        <BookingContent searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function BookingContent({ searchParams }: ClientBookingPageProps) {
  const { supabase } = await requireClient();
  const params = parseBookingParams(await searchParams);

  const [servicesResult, barbersResult, hoursResult, branding] = await Promise.all([
    supabase
      .from("services")
      .select(SERVICES_SELECT_COLUMNS)
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true })
      .order("id", { ascending: true }),
    supabase
      .from("barbers_public")
      .select(BARBERS_PUBLIC_SELECT_COLUMNS)
      .order("full_name", { ascending: true })
      .order("id", { ascending: true }),
    supabase.from("barber_schedules").select("barber_id").eq("kind", "working_hours"),
    getSalonBranding(),
  ]);

  if (servicesResult.error || barbersResult.error || hoursResult.error) {
    console.error("[client/booking] تعذّرت قراءة بيانات الحجز", {
      services: servicesResult.error?.code ?? null,
      barbers: barbersResult.error?.code ?? null,
      schedules: hoursResult.error?.code ?? null,
    });

    return <BookingUnavailable />;
  }

  const currency = branding.currency;
  const catalog: ServiceItem[] = [];
  let skippedRows = 0;

  for (const row of servicesResult.data ?? []) {
    const item = parseServiceRow(row, currency);

    if (item && item.isActive) {
      catalog.push(item);
    } else {
      skippedRows += 1;
    }
  }

  const barbersWithHours = new Set<string>();

  for (const row of hoursResult.data ?? []) {
    const barberId = (row as { barber_id?: unknown }).barber_id;

    if (typeof barberId === "string") {
      barbersWithHours.add(barberId.toLowerCase());
    }
  }

  const barbers: BookableBarber[] = [];

  for (const row of barbersResult.data ?? []) {
    const barber = parseBookableBarberRow(row);

    if (!barber) {
      skippedRows += 1;
      continue;
    }

    if (barbersWithHours.has(barber.id)) {
      barbers.push(barber);
    }
  }

  if (skippedRows > 0) {
    console.warn("[client/booking] تُخطّيت صفوف غير سليمة", { count: skippedRows });
  }

  const { selected, missingCount } = selectBookingServices(catalog, params.serviceIds);
  const selectedIds = selected.map((service) => service.id);
  const selectedBarber =
    params.barberId === null
      ? null
      : (barbers.find((barber) => barber.id === params.barberId) ?? null);

  const notices: string[] = [];

  if (params.hasInvalidServiceParam || missingCount > 0) {
    notices.push("بعض الخدمات في الرابط لم تعد متاحة، فأُزيلت من اختيارك.");
  }

  if (params.hasInvalidBarberParam || (params.barberId !== null && selectedBarber === null)) {
    notices.push("الحلاق المختار غير متاح للحجز حالياً. اختر حلاقاً آخر.");
  }

  const keptBarberId = selectedBarber?.id ?? null;
  const totals = computeBookingTotals(selected, currency);
  const editServicesHref = buildBookingHref({
    serviceIds: selectedIds,
    barberId: keptBarberId,
    step: "services",
  });
  const changeBarberHref = buildBookingHref({
    serviceIds: selectedIds,
    barberId: keptBarberId,
    step: "barber",
  });

  if (selected.length === 0 || params.step === "services") {
    return (
      <BookingFrame step="services" notices={notices}>
        <ServicePicker
          key={selectedIds.join(",")}
          services={catalog}
          initialSelectedIds={selectedIds}
          barberId={keptBarberId}
        />
      </BookingFrame>
    );
  }

  if (selectedBarber === null || params.step === "barber") {
    return (
      <BookingFrame step="barber" notices={notices}>
        <BookingSummary
          services={selected}
          totals={totals}
          barber={null}
          editServicesHref={editServicesHref}
          changeBarberHref={changeBarberHref}
        />
        <BarberPicker barbers={barbers} serviceIds={selectedIds} selectedBarberId={keptBarberId} />
      </BookingFrame>
    );
  }

  const nowMs = await getRequestNowMs();
  const loaded = await loadBookingAvailability(supabase, selectedBarber.id, nowMs);

  if (!loaded.ok) {
    return (
      <BookingFrame step="datetime" notices={notices}>
        <BookingSummary
          services={selected}
          totals={totals}
          barber={selectedBarber}
          editServicesHref={editServicesHref}
          changeBarberHref={changeBarberHref}
        />
        <SectionAlert
          title="تعذّر تحميل المواعيد المتاحة الآن."
          body="حدّث الصفحة بعد قليل، وإن تكرر الأمر فتواصل مع الصالون."
        />
      </BookingFrame>
    );
  }

  const days = buildBookingDays(
    loaded.dates,
    totals.durationMinutes,
    loaded.rules,
    loaded.availability,
    nowMs,
  );

  const dayFromUrl: BookingDay | null =
    params.date === null ? null : (days.find((day) => day.key === params.date) ?? null);

  if (params.hasInvalidDateParam || (params.date !== null && dayFromUrl === null)) {
    notices.push("اليوم المختار غير متاح للحجز. اختر يوماً آخر.");
  }

  const selectedDay: BookingDay | null =
    dayFromUrl ?? days.find((day) => day.slots.length > 0) ?? null;

  const selectedSlot: AvailableSlot | null =
    dayFromUrl !== null && params.time !== null
      ? (dayFromUrl.slots.find((slot) => slot.startMinutes === params.time) ?? null)
      : null;

  if (
    params.hasInvalidTimeParam ||
    (dayFromUrl !== null && params.time !== null && selectedSlot === null)
  ) {
    notices.push("الوقت المختار لم يعد متاحاً. اختر وقتاً آخر.");
  }

  if (dayFromUrl !== null && selectedSlot !== null) {
    const chooseTimeHref = buildBookingHref({
      serviceIds: selectedIds,
      barberId: selectedBarber.id,
      date: dayFromUrl.key,
    });

    return (
      <BookingFrame step="confirm" notices={notices}>
        <BookingSummary
          services={selected}
          totals={totals}
          barber={selectedBarber}
          appointment={{
            label: `${dayFromUrl.fullLabel} · ${describeSlotRange(selectedSlot)}`,
            changeHref: chooseTimeHref,
          }}
          editServicesHref={editServicesHref}
          changeBarberHref={changeBarberHref}
        />
        <BookingConfirmForm
          serviceIds={selectedIds}
          barberId={selectedBarber.id}
          date={dayFromUrl.key}
          time={selectedSlot.startMinutes}
          chooseTimeHref={chooseTimeHref}
          editServicesHref={editServicesHref}
          changeBarberHref={changeBarberHref}
        />
      </BookingFrame>
    );
  }

  const hasAnySlot = days.some((day) => day.slots.length > 0);

  return (
    <BookingFrame step="datetime" notices={notices}>
      <BookingSummary
        services={selected}
        totals={totals}
        barber={selectedBarber}
        editServicesHref={editServicesHref}
        changeBarberHref={changeBarberHref}
      />

      {hasAnySlot ? (
        <>
          <DayPicker
            days={days}
            selectedKey={selectedDay?.key ?? null}
            serviceIds={selectedIds}
            barberId={selectedBarber.id}
          />
          <TimeSlotPicker day={selectedDay} serviceIds={selectedIds} barberId={selectedBarber.id} />
        </>
      ) : (
        <NoAvailability editServicesHref={editServicesHref} changeBarberHref={changeBarberHref} />
      )}
    </BookingFrame>
  );
}

function BookingFrame({
  step,
  notices,
  children,
}: {
  step: BookingStepKey;
  notices: string[];
  children: ReactNode;
}) {
  return (
    <div className="mt-6 space-y-6">
      <BookingSteps current={step} />

      {notices.length > 0 ? (
        <div role="status" className="rounded-2xl border border-line bg-brand-soft p-4 text-sm text-ink">
          {notices.map((notice) => (
            <p key={notice}>{notice}</p>
          ))}
        </div>
      ) : null}

      {children}
    </div>
  );
}

function NoAvailability({
  editServicesHref,
  changeBarberHref,
}: {
  editServicesHref: string;
  changeBarberHref: string;
}) {
  return (
    <section className="rounded-2xl border border-line bg-surface-raised p-5 shadow-sm">
      <p className="font-medium text-ink">لا توجد مواعيد متاحة مع هذا الحلاق خلال فترة الحجز.</p>
      <p className="mt-1 text-sm text-muted">جرّب حلاقاً آخر، أو قلّل الخدمات المختارة.</p>
      <div className="mt-3 flex flex-wrap gap-4 text-sm font-medium">
        <a href={changeBarberHref} className="text-brand underline-offset-4 hover:underline">
          تغيير الحلاق
        </a>
        <a href={editServicesHref} className="text-brand underline-offset-4 hover:underline">
          تعديل الخدمات
        </a>
      </div>
    </section>
  );
}

function SectionAlert({ title, body }: { title: string; body: string }) {
  return (
    <div role="alert" className="rounded-2xl border border-line bg-surface-raised p-5 shadow-sm">
      <p className="font-medium text-ink">{title}</p>
      <p className="mt-1 text-sm text-muted">{body}</p>
    </div>
  );
}

function BookingUnavailable() {
  return (
    <div className="mt-6">
      <SectionAlert
        title="تعذّر تحميل بيانات الحجز الآن."
        body="حدّث الصفحة بعد قليل، وإن تكرر الأمر فتواصل مع الصالون."
      />
    </div>
  );
}

function BookingSkeleton() {
  return (
    <div aria-hidden="true" className="mt-6 space-y-3">
      <div className="h-14 animate-pulse rounded-2xl border border-line bg-surface-raised" />
      <div className="h-24 animate-pulse rounded-2xl border border-line bg-surface-raised" />
      <div className="h-24 animate-pulse rounded-2xl border border-line bg-surface-raised" />
    </div>
  );
}