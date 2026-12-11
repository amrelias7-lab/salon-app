import Link from "next/link";

import type { BookingDay } from "@/lib/booking/days";
import { buildBookingHref } from "@/lib/booking/selection";

type DayPickerProps = {
  days: BookingDay[];
  selectedKey: string | null;
  serviceIds: string[];
  barberId: string;
};

const CHIP_CLASS =
  "flex min-h-16 min-w-20 flex-col items-center justify-center gap-0.5 rounded-2xl border px-3 py-2";

export function DayPicker({ days, selectedKey, serviceIds, barberId }: DayPickerProps) {
  return (
    <section aria-labelledby="day-picker-title">
      <h2 id="day-picker-title" className="text-lg font-bold text-ink">
        اختر اليوم
      </h2>

      <ul className="mt-3 flex snap-x gap-2 overflow-x-auto pb-2">
        {days.map((day) => {
          const isSelected = day.key === selectedKey;

          return (
            <li key={day.key} className="shrink-0 snap-start">
              {day.slots.length > 0 ? (
                <Link
                  href={buildBookingHref({ serviceIds, barberId, date: day.key })}
                  scroll={false}
                  aria-current={isSelected ? "date" : undefined}
                  className={`${CHIP_CLASS} transition-colors ${
                    isSelected
                      ? "border-brand bg-brand text-brand-contrast"
                      : "border-line bg-surface-raised text-ink hover:border-brand"
                  }`}
                >
                  <span className="text-sm font-bold">{day.weekday}</span>
                  <span className="text-xs">{day.dateLabel}</span>
                </Link>
              ) : (
                <span
                  aria-disabled="true"
                  className={`${CHIP_CLASS} border-dashed border-line text-muted opacity-60`}
                >
                  <span className="text-sm font-bold">{day.weekday}</span>
                  <span className="text-xs">{day.dateLabel}</span>
                  <span className="text-[0.7rem]">لا مواعيد</span>
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}