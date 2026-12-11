import Link from "next/link";

import { buildWalkInHref } from "@/lib/barber/walk-in";
import { groupSlotsByPeriod } from "@/lib/booking/days";
import type { AvailableSlot } from "@/lib/booking/slots";

type WalkInTimePickerProps = {
  dayLabel: string;
  slots: AvailableSlot[];
  serviceIds: string[];
  editServicesHref: string;
};

export function WalkInTimePicker({
  dayLabel,
  slots,
  serviceIds,
  editServicesHref,
}: WalkInTimePickerProps) {
  return (
    <section aria-labelledby="walk-in-time-title">
      <h2 id="walk-in-time-title" className="text-lg font-bold text-ink">
        اختر الوقت
        <span className="text-sm font-normal text-muted"> · {dayLabel}</span>
      </h2>
      <p className="mt-1 text-sm text-muted">
        كل الأوقات بتوقيت الصالون، وتبدأ من أقرب وقت متاح بعد الآن.
      </p>

      {slots.length === 0 ? (
        <div className="mt-3 rounded-2xl border border-line bg-surface-raised p-5 shadow-sm">
          <p className="font-medium text-ink">لا توجد أوقات متاحة اليوم لهذه المدة.</p>
          <p className="mt-1 text-sm text-muted">
            قد يكون دوامك انتهى أو لا دوام لك اليوم أو الجدول ممتلئ. جرّب تقليل الخدمات.
          </p>
          <div className="mt-3 text-sm font-medium">
            <Link href={editServicesHref} className="text-brand underline-offset-4 hover:underline">
              تعديل الخدمات
            </Link>
          </div>
        </div>
      ) : (
        <div className="mt-3 space-y-4">
          {groupSlotsByPeriod(slots).map((group) => (
            <div key={group.key}>
              <h3 className="text-sm font-medium text-muted">{group.label}</h3>
              <ul className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
                {group.slots.map((slot) => (
                  <li key={slot.startMs}>
                    <Link
                      href={buildWalkInHref({ serviceIds, time: slot.startMinutes })}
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