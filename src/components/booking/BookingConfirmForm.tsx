"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";

import { bookAppointmentAction } from "@/lib/booking/booking-actions";
import {
  BOOKING_FORM_FIELDS,
  BOOKING_NOTES_MAX_LENGTH,
  INITIAL_BOOKING_ACTION_STATE,
  type BookingActionState,
} from "@/lib/booking/booking-form";
import { BOOKING_PARAMS, formatTimeParam } from "@/lib/booking/selection";

type BookingConfirmFormProps = {
  serviceIds: string[];
  barberId: string;
  date: string;
  time: number;
  chooseTimeHref: string;
  editServicesHref: string;
  changeBarberHref: string;
};

type RecoveryLink = {
  href: string;
  label: string;
};

function getRecoveryLink(
  state: BookingActionState,
  hrefs: Pick<BookingConfirmFormProps, "chooseTimeHref" | "editServicesHref" | "changeBarberHref">,
): RecoveryLink | null {
  if (state.status !== "error" || state.code === null) {
    return null;
  }

  if (state.reloadSlots) {
    return { href: hrefs.chooseTimeHref, label: "اختيار وقت آخر" };
  }

  if (state.code === "service_not_available" || state.code === "no_services_selected") {
    return { href: hrefs.editServicesHref, label: "تعديل الخدمات" };
  }

  if (state.code === "barber_not_found") {
    return { href: hrefs.changeBarberHref, label: "اختيار حلاق آخر" };
  }

  return null;
}

export function BookingConfirmForm({
  serviceIds,
  barberId,
  date,
  time,
  chooseTimeHref,
  editServicesHref,
  changeBarberHref,
}: BookingConfirmFormProps) {
  const [state, formAction] = useActionState(bookAppointmentAction, INITIAL_BOOKING_ACTION_STATE);
  const recovery = getRecoveryLink(state, { chooseTimeHref, editServicesHref, changeBarberHref });
  const notesHintId = "booking-notes-hint";
  const notesErrorId = "booking-notes-error";

  return (
    <section
      aria-labelledby="booking-confirm-title"
      className="rounded-2xl border border-line bg-surface-raised p-5 shadow-sm"
    >
      <h2 id="booking-confirm-title" className="text-lg font-bold text-ink">
        تأكيد الحجز
      </h2>
      <p className="mt-1 text-sm text-muted">راجع التفاصيل أعلاه، ثم اضغط «تأكيد الحجز».</p>

      {state.status === "error" && state.message ? (
        <div role="alert" className="mt-4 rounded-xl border border-line bg-brand-soft p-3 text-sm text-ink">
          <p>{state.message}</p>
          {recovery ? (
            <Link
              href={recovery.href}
              className="mt-2 inline-block font-medium text-brand underline-offset-4 hover:underline"
            >
              {recovery.label}
            </Link>
          ) : null}
        </div>
      ) : null}

      <form action={formAction} noValidate className="mt-4 space-y-4">
        {serviceIds.map((serviceId) => (
          <input key={serviceId} type="hidden" name={BOOKING_PARAMS.service} value={serviceId} />
        ))}
        <input type="hidden" name={BOOKING_PARAMS.barber} value={barberId} />
        <input type="hidden" name={BOOKING_PARAMS.date} value={date} />
        <input type="hidden" name={BOOKING_PARAMS.time} value={formatTimeParam(time)} />

        <div>
          <label htmlFor="booking-notes" className="text-sm font-medium text-ink">
            ملاحظة للحلاق (اختياري)
          </label>
          <textarea
            id="booking-notes"
            name={BOOKING_FORM_FIELDS.notes}
            rows={3}
            maxLength={BOOKING_NOTES_MAX_LENGTH}
            defaultValue={state.notes}
            aria-invalid={state.notesError ? true : undefined}
            aria-describedby={state.notesError ? `${notesHintId} ${notesErrorId}` : notesHintId}
            className={`mt-1 w-full rounded-xl border bg-surface-raised px-3 py-2 text-sm text-ink ${
              state.notesError ? "border-red-600" : "border-line"
            }`}
          />
          <p id={notesHintId} className="mt-1 text-xs text-muted">
            يراها الحلاق وإدارة الصالون. حتى {BOOKING_NOTES_MAX_LENGTH} حرف.
          </p>
          {state.notesError ? (
            <p id={notesErrorId} className="mt-1 text-sm text-red-700">
              {state.notesError}
            </p>
          ) : null}
        </div>

        <ConfirmButton />
      </form>
    </section>
  );
}

function ConfirmButton() {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      className="min-h-12 w-full rounded-xl bg-brand px-6 text-base font-bold text-brand-contrast transition-opacity disabled:cursor-not-allowed disabled:opacity-60"
    >
      {pending ? "جارٍ تأكيد الحجز…" : "تأكيد الحجز"}
    </button>
  );
}