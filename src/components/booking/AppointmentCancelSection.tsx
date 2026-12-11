import { Suspense } from "react";
import { CancelAppointmentButton } from "@/components/booking/CancelAppointmentButton";
import { CANCEL_WINDOW_CLOSED_MESSAGE } from "@/lib/booking/cancel-errors";
import { loadCancellationSection } from "@/lib/booking/my-appointments.server";
import { requireClient } from "@/lib/client/guard";
import { getRequestNowMs } from "@/lib/request-time";

/**
 * قسم الإلغاء في صفحة تفاصيل الحجز. يقرأ ما يحتاجه بنفسه (حالة الحجز ومهلة الإلغاء)،
 * فلا يعتمد على متغيرات الصفحة. لا يظهر إلا للحجز `booked` الذي لم يبدأ.
 */
export function AppointmentCancelSection({
  appointmentId,
}: {
  appointmentId: string;
}) {
  return (
    <Suspense fallback={<CancelSectionSkeleton />}>
      <AppointmentCancelContent appointmentId={appointmentId} />
    </Suspense>
  );
}

async function AppointmentCancelContent({
  appointmentId,
}: {
  appointmentId: string;
}) {
  const { userId, supabase } = await requireClient();
  const nowMs = await getRequestNowMs();
  const state = await loadCancellationSection(
    supabase,
    userId,
    appointmentId,
    nowMs
  );

  if (state.kind === "hidden") return null;

  if (state.kind === "unavailable") {
    return (
      <p role="alert" className="mt-6 text-sm text-muted">
        تعذّر التحقق من إمكانية إلغاء الحجز الآن. حدّث الصفحة وحاول مرة أخرى.
      </p>
    );
  }

  if (state.kind === "closed") {
    return (
      <section className="mt-6 rounded-2xl border border-line bg-surface-raised p-4">
        <h2 className="text-base font-bold text-ink">إلغاء الحجز</h2>
        <p className="mt-1 text-sm text-muted">{CANCEL_WINDOW_CLOSED_MESSAGE}</p>
      </section>
    );
  }

  return (
    <section className="mt-6 rounded-2xl border border-line bg-surface-raised p-4">
      <h2 className="text-base font-bold text-ink">إلغاء الحجز</h2>
      <p className="mt-1 text-sm text-muted">
        يمكنك إلغاء هذا الحجز حتى {state.deadlineLabel}.
      </p>
      <div className="mt-3">
        <CancelAppointmentButton appointmentId={appointmentId} />
      </div>
    </section>
  );
}

function CancelSectionSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="mt-6 h-24 animate-pulse rounded-2xl border border-line bg-surface-raised"
    />
  );
}