import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { MyAppointmentCard } from "@/components/booking/MyAppointmentCard";
import {
  PAST_APPOINTMENTS_DISPLAY_LIMIT,
  formatCancelWindow,
} from "@/lib/booking/my-appointments";
import { loadMyAppointments } from "@/lib/booking/my-appointments.server";
import { BOOKING_PATH } from "@/lib/booking/selection";
import { requireClient } from "@/lib/client/guard";
import { getRequestNowMs } from "@/lib/request-time";

export const metadata: Metadata = {
  title: "حجوزاتي",
};

export default function MyAppointmentsPage() {
  return (
    <div>
      <h1 className="text-xl font-bold text-ink">حجوزاتي</h1>
      <p className="mt-1 text-sm text-muted">
        تابع مواعيدك القادمة وسجلّ مواعيدك السابقة.
      </p>

      <div className="mt-6">
        <Suspense fallback={<MyAppointmentsSkeleton />}>
          <MyAppointmentsContent />
        </Suspense>
      </div>
    </div>
  );
}

async function MyAppointmentsContent() {
  const { userId, supabase } = await requireClient();
  const nowMs = await getRequestNowMs();
  const result = await loadMyAppointments(supabase, userId, nowMs);

  if (!result.ok) return <MyAppointmentsUnavailable />;

  const { view, cancelBeforeMinutes } = result;

  if (view.upcoming.length === 0 && view.past.length === 0) {
    return (
      <div className="rounded-2xl border border-line bg-surface-raised p-6 text-center">
        <p className="text-sm text-muted">لا توجد حجوزات بعد.</p>
        <Link
          href={BOOKING_PATH}
          className="mt-4 inline-flex rounded-xl bg-brand px-4 py-2 text-sm font-medium text-brand-contrast"
        >
          احجز موعداً
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <section aria-labelledby="upcoming-heading">
        <h2 id="upcoming-heading" className="text-base font-bold text-ink">
          القادمة ({view.upcoming.length})
        </h2>

        {view.upcoming.length === 0 ? (
          <div className="mt-3 rounded-2xl border border-line bg-surface-raised p-4 text-sm text-muted">
            لا توجد حجوزات قادمة.{" "}
            <Link href={BOOKING_PATH} className="text-brand underline">
              احجز موعداً
            </Link>
          </div>
        ) : (
          <>
            <ul className="mt-3 space-y-3">
              {view.upcoming.map((item) => (
                <MyAppointmentCard key={item.id} item={item} />
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted">
              {formatCancelWindow(cancelBeforeMinutes)} ويتم الإلغاء من صفحة
              تفاصيل الحجز.
            </p>
          </>
        )}
      </section>

      {view.past.length > 0 ? (
        <section aria-labelledby="past-heading">
          <h2 id="past-heading" className="text-base font-bold text-ink">
            السابقة
          </h2>
          <ul className="mt-3 space-y-3">
            {view.past.map((item) => (
              <MyAppointmentCard key={item.id} item={item} />
            ))}
          </ul>
          {view.hasMorePast ? (
            <p className="mt-3 text-xs text-muted">
              يُعرض آخر {PAST_APPOINTMENTS_DISPLAY_LIMIT} حجوزات سابقة فقط.
            </p>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}

function MyAppointmentsUnavailable() {
  return (
    <div
      role="alert"
      className="rounded-2xl border border-line bg-surface-raised p-4 text-sm text-ink"
    >
      تعذّر تحميل حجوزاتك الآن. حدّث الصفحة وحاول مرة أخرى.
    </div>
  );
}

function MyAppointmentsSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-3">
      {[0, 1, 2].map((index) => (
        <div
          key={index}
          className="h-28 animate-pulse rounded-2xl border border-line bg-surface-raised"
        />
      ))}
    </div>
  );
}