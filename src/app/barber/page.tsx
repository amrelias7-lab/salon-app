import type { Metadata } from "next";
import { Suspense } from "react";
import { BarberAppointmentCard } from "@/components/barber/BarberAppointmentCard";
import { requireBarber } from "@/lib/barber/guard";
import { BARBER_SCHEDULE_READ_LIMIT } from "@/lib/barber/my-schedule";
import { loadBarberSchedule } from "@/lib/barber/my-schedule.server";
import { getRequestNowMs } from "@/lib/request-time";

export const metadata: Metadata = {
  title: "مواعيدي",
};

export default function BarberHomePage() {
  return (
    <div>
      <h1 className="text-xl font-bold text-ink">مواعيدي</h1>
      <p className="mt-1 text-sm text-muted">
        مواعيدك اليوم والأيام القادمة بتوقيت الصالون.
      </p>

      <div className="mt-6">
        <Suspense fallback={<BarberHomeSkeleton />}>
          <BarberHomeContent />
        </Suspense>
      </div>
    </div>
  );
}

async function BarberHomeContent() {
  // الحماية في الصفحة نفسها لأن التخطيط لا يُعاد تشغيله عند التنقل.
  const { userId, supabase } = await requireBarber();
  const nowMs = await getRequestNowMs();
  const result = await loadBarberSchedule(supabase, userId, nowMs);

  if (!result.ok) return <BarberScheduleUnavailable />;

  const { view } = result;

  return (
    <div className="space-y-8">
      {view.days.map((day) => (
        <section key={day.key} aria-labelledby={`day-${day.key}`}>
          <div className="flex items-baseline justify-between gap-3">
            <h2 id={`day-${day.key}`} className="text-base font-bold text-ink">
              {day.label}
            </h2>
            {day.count > 0 ? (
              <span className="text-xs text-muted">{day.countLabel}</span>
            ) : null}
          </div>

          {day.items.length === 0 ? (
            <p className="mt-3 rounded-2xl border border-line bg-surface-raised p-4 text-sm text-muted">
              لا توجد مواعيد اليوم.
            </p>
          ) : (
            <ul className="mt-3 space-y-3">
              {day.items.map((item) => (
                <BarberAppointmentCard key={item.id} item={item} />
              ))}
            </ul>
          )}
        </section>
      ))}

      {!view.hasUpcoming ? (
        <p className="text-center text-sm text-muted">
          لا توجد مواعيد قادمة بعد اليوم.
        </p>
      ) : null}

      {view.hasMore ? (
        <p className="text-center text-xs text-muted">
          يُعرض أقرب {BARBER_SCHEDULE_READ_LIMIT} موعد فقط.
        </p>
      ) : null}
    </div>
  );
}

function BarberScheduleUnavailable() {
  return (
    <div
      role="alert"
      className="rounded-2xl border border-line bg-surface-raised p-4 text-sm text-ink"
    >
      تعذّر تحميل مواعيدك الآن. حدّث الصفحة وحاول مرة أخرى.
    </div>
  );
}

function BarberHomeSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-3">
      {[0, 1, 2].map((index) => (
        <div
          key={index}
          className="h-32 animate-pulse rounded-2xl border border-line bg-surface-raised"
        />
      ))}
    </div>
  );
}