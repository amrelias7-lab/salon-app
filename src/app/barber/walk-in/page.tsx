import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { WalkInConfirmForm } from "@/components/barber/WalkInConfirmForm";
import { WalkInServicePicker } from "@/components/barber/WalkInServicePicker";
import { WalkInSteps } from "@/components/barber/WalkInSteps";
import { WalkInTimePicker } from "@/components/barber/WalkInTimePicker";
import { parseServiceRow, SERVICES_SELECT_COLUMNS, type ServiceItem } from "@/lib/admin/services";
import { requireBarber } from "@/lib/barber/guard";
import { buildWalkInHref, describeWalkInDay, type WalkInStepKey } from "@/lib/barber/walk-in";
import { loadWalkInAvailability } from "@/lib/barber/walk-in.server";
import {
  computeBookingTotals,
  selectBookingServices,
  type BookingTotals,
} from "@/lib/booking/catalog";
import { describeSlotRange } from "@/lib/booking/days";
import { parseBookingParams, type BookingSearchParams } from "@/lib/booking/selection";
import { computeAvailableSlots } from "@/lib/booking/slots";
import { getSalonBranding } from "@/lib/branding.server";
import { getRequestNowMs } from "@/lib/request-time";

export const metadata: Metadata = {
  title: "حجز مباشر",
};

type BarberWalkInPageProps = {
  searchParams: Promise<BookingSearchParams>;
};

export default function BarberWalkInPage({ searchParams }: BarberWalkInPageProps) {
  return (
    <section aria-labelledby="walk-in-title">
      <h1 id="walk-in-title" className="text-2xl font-bold text-ink">
        حجز مباشر
      </h1>
      <p className="mt-1 text-sm text-muted">
        سجّل زبوناً حاضراً الآن في أقرب وقت متاح اليوم.
      </p>

      <Suspense fallback={<WalkInSkeleton />}>
        <WalkInContent searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function WalkInContent({ searchParams }: BarberWalkInPageProps) {
  const { userId, supabase } = await requireBarber();
  const params = parseBookingParams(await searchParams);

  const [servicesResult, branding] = await Promise.all([
    supabase
      .from("services")
      .select(SERVICES_SELECT_COLUMNS)
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true })
      .order("id", { ascending: true }),
    getSalonBranding(),
  ]);

  if (servicesResult.error) {
    console.error("[barber/walk-in] تعذّرت قراءة الخدمات", {
      code: servicesResult.error.code,
    });

    return (
      <div className="mt-6">
        <SectionAlert
          title="تعذّر تحميل الخدمات الآن."
          body="حدّث الصفحة بعد قليل، وإن تكرر الأمر فتواصل مع مدير الصالون."
        />
      </div>
    );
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

  if (skippedRows > 0) {
    console.warn("[barber/walk-in] تُخطّيت صفوف خدمات غير سليمة", { count: skippedRows });
  }

  const { selected, missingCount } = selectBookingServices(catalog, params.serviceIds);
  const selectedIds = selected.map((service) => service.id);
  const notices: string[] = [];

  if (params.hasInvalidServiceParam || missingCount > 0) {
    notices.push("بعض الخدمات في الرابط لم تعد متاحة، فأُزيلت من اختيارك.");
  }

  if (selected.length === 0 || params.step === "services") {
    return (
      <WalkInFrame step="services" notices={notices}>
        <WalkInServicePicker
          key={selectedIds.join(",")}
          services={catalog}
          initialSelectedIds={selectedIds}
        />
      </WalkInFrame>
    );
  }

  const totals = computeBookingTotals(selected, currency);
  const editServicesHref = buildWalkInHref({ serviceIds: selectedIds, step: "services" });
  const chooseTimeHref = buildWalkInHref({ serviceIds: selectedIds });

  const nowMs = await getRequestNowMs();
  const loaded = await loadWalkInAvailability(supabase, userId, nowMs);

  if (!loaded.ok) {
    return (
      <WalkInFrame step="time" notices={notices}>
        <WalkInSummary services={selected} totals={totals} editServicesHref={editServicesHref} />
        <SectionAlert
          title="تعذّر تحميل الأوقات المتاحة الآن."
          body="حدّث الصفحة بعد قليل، وإن تكرر الأمر فتواصل مع مدير الصالون."
        />
      </WalkInFrame>
    );
  }

  const dayLabel = describeWalkInDay(loaded.today);
  const slots = computeAvailableSlots(
    loaded.today,
    totals.durationMinutes,
    loaded.rules,
    loaded.availability,
    nowMs,
  );

  const selectedSlot =
    params.time === null ? null : (slots.find((slot) => slot.startMinutes === params.time) ?? null);

  if (params.hasInvalidTimeParam || (params.time !== null && selectedSlot === null)) {
    notices.push("الوقت المختار لم يعد متاحاً. اختر وقتاً آخر.");
  }

  if (selectedSlot !== null) {
    return (
      <WalkInFrame step="confirm" notices={notices}>
        <WalkInSummary
          services={selected}
          totals={totals}
          editServicesHref={editServicesHref}
          appointment={{
            label: `${dayLabel} · ${describeSlotRange(selectedSlot)}`,
            changeHref: chooseTimeHref,
          }}
        />
        <WalkInConfirmForm
          serviceIds={selectedIds}
          time={selectedSlot.startMinutes}
          chooseTimeHref={chooseTimeHref}
          editServicesHref={editServicesHref}
        />
      </WalkInFrame>
    );
  }

  return (
    <WalkInFrame step="time" notices={notices}>
      <WalkInSummary services={selected} totals={totals} editServicesHref={editServicesHref} />
      <WalkInTimePicker
        dayLabel={dayLabel}
        slots={slots}
        serviceIds={selectedIds}
        editServicesHref={editServicesHref}
      />
    </WalkInFrame>
  );
}

function WalkInFrame({
  step,
  notices,
  children,
}: {
  step: WalkInStepKey;
  notices: string[];
  children: ReactNode;
}) {
  return (
    <div className="mt-6 space-y-6">
      <WalkInSteps current={step} />

      {notices.length > 0 ? (
        <div
          role="status"
          className="rounded-2xl border border-line bg-brand-soft p-4 text-sm text-ink"
        >
          {notices.map((notice) => (
            <p key={notice}>{notice}</p>
          ))}
        </div>
      ) : null}

      {children}
    </div>
  );
}

function WalkInSummary({
  services,
  totals,
  editServicesHref,
  appointment,
}: {
  services: ServiceItem[];
  totals: BookingTotals;
  editServicesHref: string;
  appointment?: { label: string; changeHref: string };
}) {
  return (
    <section
      aria-labelledby="walk-in-summary-title"
      className="rounded-2xl border border-line bg-surface-raised p-4 shadow-sm"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id="walk-in-summary-title" className="text-base font-bold text-ink">
          ملخص الحجز
        </h2>
        <Link
          href={editServicesHref}
          className="text-sm font-medium text-brand underline-offset-4 hover:underline"
        >
          تعديل الخدمات
        </Link>
      </div>

      <ul className="mt-3 divide-y divide-line">
        {services.map((service) => (
          <li
            key={service.id}
            className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-2 text-sm"
          >
            <span className="text-ink">{service.name}</span>
            <span className="text-muted">
              {service.durationLabel} · {service.priceLabel}
            </span>
          </li>
        ))}
      </ul>

      <dl className="mt-3 space-y-1 border-t border-line pt-3 text-sm">
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-muted">المدة الإجمالية</dt>
          <dd className="font-medium text-ink">{totals.durationLabel}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-muted">المجموع</dt>
          <dd className="font-medium text-ink">{totals.priceLabel}</dd>
        </div>
        {appointment ? (
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <dt className="text-muted">الموعد</dt>
            <dd className="font-medium text-ink">
              {appointment.label}
              <Link
                href={appointment.changeHref}
                className="ms-3 text-sm font-medium text-brand underline-offset-4 hover:underline"
              >
                تغيير
              </Link>
            </dd>
          </div>
        ) : null}
      </dl>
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

function WalkInSkeleton() {
  return (
    <div aria-hidden="true" className="mt-6 space-y-3">
      <div className="h-11 animate-pulse rounded-xl border border-line bg-surface-raised" />
      <div className="h-24 animate-pulse rounded-2xl border border-line bg-surface-raised" />
      <div className="h-24 animate-pulse rounded-2xl border border-line bg-surface-raised" />
    </div>
  );
}