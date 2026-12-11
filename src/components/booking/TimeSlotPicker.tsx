import Link from "next/link";

import { groupSlotsByPeriod, type BookingDay } from "@/lib/booking/days";
import { buildBookingHref } from "@/lib/booking/selection";

type TimeSlotPickerProps = {
  day: BookingDay | null;
  serviceIds: string[];
  barberId: string;
};

export function TimeSlotPicker({ day, serviceIds, barberId }: TimeSlotPickerProps) {
  return (
    <section aria-labelledby="time-picker-title">
      <h2 id="time-picker-title" className="text-lg font-bold text-ink">
        اختر الوقت
        {day ? <span className="text-sm font-normal text-muted"> · {day.fullLabel}</span> : null}
      </h2>
      <p className="mt-1 text-sm text-muted">كل الأوقات بتوقيت الصالون.</p>

      {!day || day.slots.length === 0 ? (
        <div className="mt-3 rounded-2xl border border-line bg-surface-raised p-5 shadow-sm">
          <p className="font-medium text-ink">لا توجد مواعيد متاحة في هذا اليوم.</p>
          <p className="mt-1 text-sm text-muted">اختر يوماً آخر من القائمة.</p>
        </div>
      ) : (
        <div className="mt-3 space-y-4">
          {groupSlotsByPeriod(day.slots).map((group) => (
            <div key={group.key}>
              <h3 className="text-sm font-medium text-muted">{group.label}</h3>
              <ul className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
                {group.slots.map((slot) => (
                  <li key={slot.startMs}>
                    <Link
                      href={buildBookingHref({
                        serviceIds,
                        barberId,
                        date: day.key,
                        time: slot.startMinutes,
                      })}
                      className="flex min-h-11 items-center justify-center rounded-xl border border-line bg-surface-raised px-2 text-sm font-medium text-ink transition-colors hover:border-brand hover:bg-brand-soft"
                    >
                      {slot.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}