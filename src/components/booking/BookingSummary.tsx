import Link from "next/link";

import type { ServiceItem } from "@/lib/admin/services";
import type { BookableBarber, BookingTotals } from "@/lib/booking/catalog";

export type BookingSummaryAppointment = {
  label: string;
  changeHref: string;
};

type BookingSummaryProps = {
  services: ServiceItem[];
  totals: BookingTotals;
  barber: BookableBarber | null;
  appointment?: BookingSummaryAppointment | null;
  editServicesHref: string;
  changeBarberHref: string;
};

const LINK_CLASS = "shrink-0 text-sm font-medium text-brand underline-offset-4 hover:underline";
const ROW_CLASS = "mt-3 flex items-center justify-between gap-3 border-t border-line pt-3 text-sm";

export function BookingSummary({
  services,
  totals,
  barber,
  appointment = null,
  editServicesHref,
  changeBarberHref,
}: BookingSummaryProps) {
  return (
    <section
      aria-labelledby="booking-summary-title"
      className="rounded-2xl border border-line bg-surface-raised p-4 shadow-sm"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id="booking-summary-title" className="font-bold text-ink">
          حجزك
        </h2>
        <Link href={editServicesHref} className={LINK_CLASS}>
          تعديل الخدمات
        </Link>
      </div>

      <ul className="mt-3 divide-y divide-line">
        {services.map((service) => (
          <li key={service.id} className="flex items-baseline justify-between gap-3 py-2 text-sm">
            <span className="min-w-0 text-ink">
              {service.name} <span className="text-muted">· {service.durationLabel}</span>
            </span>
            <span className="shrink-0 font-medium text-ink">{service.priceLabel}</span>
          </li>
        ))}
      </ul>

      <p className="mt-2 flex items-baseline justify-between gap-3 border-t border-line pt-3 text-sm font-bold text-ink">
        <span>المجموع · {totals.durationLabel}</span>
        <span>{totals.priceLabel}</span>
      </p>

      {barber ? (
        <div className={ROW_CLASS}>
          <span className="min-w-0 truncate text-ink">
            الحلاق: <span className="font-medium">{barber.name}</span>
          </span>
          <Link href={changeBarberHref} className={LINK_CLASS}>
            تغيير الحلاق
          </Link>
        </div>
      ) : null}

      {appointment ? (
        <div className={ROW_CLASS}>
          <span className="min-w-0 text-ink">
            الموعد: <span className="font-medium">{appointment.label}</span>
          </span>
          <Link href={appointment.changeHref} className={LINK_CLASS}>
            تغيير الموعد
          </Link>
        </div>
      ) : null}
    </section>
  );
}