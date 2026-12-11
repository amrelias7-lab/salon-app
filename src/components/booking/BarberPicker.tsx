import Link from "next/link";

import { getBarberInitial, type BookableBarber } from "@/lib/booking/catalog";
import { buildBookingHref } from "@/lib/booking/selection";

type BarberPickerProps = {
  barbers: BookableBarber[];
  serviceIds: string[];
  selectedBarberId: string | null;
};

export function BarberPicker({ barbers, serviceIds, selectedBarberId }: BarberPickerProps) {
  return (
    <section aria-labelledby="barber-picker-title">
      <h2 id="barber-picker-title" className="text-lg font-bold text-ink">
        اختر الحلاق
      </h2>

      {barbers.length === 0 ? (
        <div className="mt-3 rounded-2xl border border-line bg-surface-raised p-5 shadow-sm">
          <p className="font-medium text-ink">لا يوجد حلاقون متاحون للحجز حالياً.</p>
          <p className="mt-1 text-sm text-muted">حاول لاحقاً أو تواصل مع الصالون.</p>
        </div>
      ) : (
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {barbers.map((barber) => {
            const isSelected = barber.id === selectedBarberId;

            return (
              <li key={barber.id}>
                <Link
                  href={buildBookingHref({ serviceIds, barberId: barber.id })}
                  aria-current={isSelected ? "true" : undefined}
                  className={`flex min-h-16 items-center gap-3 rounded-2xl border p-3 transition-colors ${
                    isSelected
                      ? "border-brand bg-brand-soft"
                      : "border-line bg-surface-raised hover:border-brand"
                  }`}
                >
                  <BarberAvatar barber={barber} />
                  <span className="min-w-0 flex-1 truncate font-medium text-ink">
                    {barber.name}
                  </span>
                  <span className="shrink-0 text-sm font-medium text-brand">
                    {isSelected ? "مختار" : "اختيار"}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function BarberAvatar({ barber }: { barber: BookableBarber }) {
  if (barber.avatarUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={barber.avatarUrl}
        alt=""
        className="size-11 shrink-0 rounded-full border border-line object-cover"
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className="flex size-11 shrink-0 items-center justify-center rounded-full bg-brand text-lg font-bold text-brand-contrast"
    >
      {getBarberInitial(barber.name)}
    </span>
  );
}