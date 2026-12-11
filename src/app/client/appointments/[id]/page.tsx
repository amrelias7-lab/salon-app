import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { isValidCurrencyCode, isValidTimeZone, SALON_SETTINGS_ROW_ID } from "@/lib/admin/settings";
import {
  CLIENT_APPOINTMENT_SELECT_COLUMNS,
  NEW_APPOINTMENT_PARAM,
  parseClientAppointmentRow,
} from "@/lib/booking/appointment-view";
import {
  BARBER_NAME_FALLBACK,
  BARBERS_PUBLIC_SELECT_COLUMNS,
  parseBookableBarberRow,
} from "@/lib/booking/catalog";
import { BOOKING_PATH, isBookingId, type BookingSearchParams } from "@/lib/booking/selection";
import { requireClient } from "@/lib/client/guard";
import { AppointmentCancelSection } from "@/components/booking/AppointmentCancelSection";

export const metadata: Metadata = {
  title: "تفاصيل الحجز",
};

type ClientAppointmentPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<BookingSearchParams>;
};

export default function ClientAppointmentPage({ params, searchParams }: ClientAppointmentPageProps) {
  return (
    <section>
      <Suspense fallback={<AppointmentSkeleton />}>
        <AppointmentContent params={params} searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function AppointmentContent({ params, searchParams }: ClientAppointmentPageProps) {
  const { supabase } = await requireClient();
  const [{ id: rawId }, query] = await Promise.all([params, searchParams]);
  const appointmentId = rawId.trim().toLowerCase();

  if (!isBookingId(appointmentId)) {
    notFound();
  }

  const [appointmentResult, settingsResult] = await Promise.all([
    supabase
      .from("appointments")
      .select(CLIENT_APPOINTMENT_SELECT_COLUMNS)
      .eq("id", appointmentId)
      .maybeSingle(),
    supabase
      .from("salon_settings")
      .select("timezone, currency")
      .eq("id", SALON_SETTINGS_ROW_ID)
      .maybeSingle(),
  ]);

  if (appointmentResult.error || settingsResult.error) {
    console.error("[client/appointment] تعذّرت قراءة الحجز", {
      appointment: appointmentResult.error?.code ?? null,
      settings: settingsResult.error?.code ?? null,
    });

    return <AppointmentUnavailable />;
  }

  if (!appointmentResult.data) {
    notFound();
  }

  const rawTimeZone: unknown = settingsResult.data?.timezone;
  const rawCurrency: unknown = settingsResult.data?.currency;
  const timeZone =
    typeof rawTimeZone === "string" && isValidTimeZone(rawTimeZone) ? rawTimeZone : null;
  const currency =
    typeof rawCurrency === "string" && isValidCurrencyCode(rawCurrency) ? rawCurrency : null;

  if (timeZone === null || currency === null) {
    console.error("[client/appointment] المنطقة الزمنية أو العملة غير صالحة");

    return <AppointmentUnavailable />;
  }

  const appointment = parseClientAppointmentRow(appointmentResult.data, timeZone, currency);

  if (!appointment) {
    console.error("[client/appointment] صف حجز غير سليم", { id: appointmentId });

    return <AppointmentUnavailable />;
  }

  const barberResult = await supabase
    .from("barbers_public")
    .select(BARBERS_PUBLIC_SELECT_COLUMNS)
    .eq("id", appointment.barberId)
    .maybeSingle();

  const barber = barberResult.data ? parseBookableBarberRow(barberResult.data) : null;
  const barberName = barber?.name ?? BARBER_NAME_FALLBACK;
  const isNew = query[NEW_APPOINTMENT_PARAM] === "1";

  return (
    <div className="space-y-6">
      {isNew ? (
        <div role="status" className="flex items-start gap-3 rounded-2xl border border-brand bg-brand-soft p-4">
          <span
            aria-hidden="true"
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand text-lg font-bold text-brand-contrast"
          >
            ✓
          </span>
          <div>
            <h1 className="text-xl font-bold text-ink">تم الحجز بنجاح</h1>
            <p className="mt-1 text-sm text-ink">ننتظرك في موعدك، ويُفضّل الحضور قبله بدقائق.</p>
          </div>
        </div>
      ) : (
        <h1 className="text-2xl font-bold text-ink">تفاصيل الحجز</h1>
      )}

      <section
        aria-label="تفاصيل الموعد"
        className="rounded-2xl border border-line bg-surface-raised p-4 shadow-sm"
      >
        <dl className="space-y-3 text-sm">
          <DetailRow label="الموعد" value={`${appointment.dateLabel} · ${appointment.timeLabel}`} />
          <DetailRow label="الحلاق" value={barberName} />
          <DetailRow label="الحالة" value={appointment.statusLabel} />
        </dl>

        <h2 className="mt-4 border-t border-line pt-3 font-bold text-ink">الخدمات</h2>
        <ul className="mt-2 divide-y divide-line">
          {appointment.services.map((service, index) => (
            <li
              key={`${service.name}-${index}`}
              className="flex items-baseline justify-between gap-3 py-2 text-sm"
            >
              <span className="min-w-0 text-ink">
                {service.name} <span className="text-muted">· {service.durationLabel}</span>
              </span>
              <span className="shrink-0 font-medium text-ink">{service.priceLabel}</span>
            </li>
          ))}
        </ul>

        <p className="mt-2 flex items-baseline justify-between gap-3 border-t border-line pt-3 text-sm font-bold text-ink">
          <span>المجموع</span>
          <span>{appointment.totalPriceLabel}</span>
        </p>

        {appointment.notes ? (
          <div className="mt-3 border-t border-line pt-3 text-sm">
            <p className="font-medium text-ink">ملاحظتك</p>
            <p className="mt-1 whitespace-pre-line text-muted">{appointment.notes}</p>
          </div>
        ) : null}
      </section>
  <AppointmentCancelSection appointmentId={appointmentId} />

      <Link
        href={BOOKING_PATH}
        className="inline-flex min-h-11 items-center justify-center rounded-xl border border-brand px-5 text-sm font-bold text-brand transition-colors hover:bg-brand-soft"
      >
        حجز موعد آخر
      </Link>
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 text-end font-medium text-ink">{value}</dd>
    </div>
  );
}

function AppointmentUnavailable() {
  return (
    <div role="alert" className="rounded-2xl border border-line bg-surface-raised p-5 shadow-sm">
      <p className="font-medium text-ink">تعذّر عرض تفاصيل الحجز الآن.</p>
      <p className="mt-1 text-sm text-muted">حدّث الصفحة بعد قليل، وإن تكرر الأمر فتواصل مع الصالون.</p>
    </div>
  );
}

function AppointmentSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-3">
      <div className="h-16 animate-pulse rounded-2xl border border-line bg-surface-raised" />
      <div className="h-48 animate-pulse rounded-2xl border border-line bg-surface-raised" />
    </div>
  );
}