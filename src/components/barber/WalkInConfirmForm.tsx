"use client";

import Link from "next/link";
import { useActionState } from "react";

import {
  INITIAL_WALK_IN_ACTION_STATE,
  WALK_IN_CUSTOMER_NAME,
  type WalkInActionState,
} from "@/lib/barber/walk-in";
import { createWalkInAppointmentAction } from "@/lib/barber/walk-in-actions";
import { BOOKING_PARAMS, formatTimeParam } from "@/lib/booking/selection";

type WalkInConfirmFormProps = {
  serviceIds: string[];
  time: number;
  chooseTimeHref: string;
  editServicesHref: string;
};

export function WalkInConfirmForm({
  serviceIds,
  time,
  chooseTimeHref,
  editServicesHref,
}: WalkInConfirmFormProps) {
  const [state, formAction, isPending] = useActionState<WalkInActionState, FormData>(
    createWalkInAppointmentAction,
    INITIAL_WALK_IN_ACTION_STATE,
  );

  return (
    <form action={formAction} className="space-y-4">
      {serviceIds.map((id) => (
        <input key={id} type="hidden" name={BOOKING_PARAMS.service} value={id} />
      ))}
      <input type="hidden" name={BOOKING_PARAMS.time} value={formatTimeParam(time)} />

      <p className="rounded-2xl border border-line bg-surface-raised p-4 text-sm text-muted shadow-sm">
        سيُسجَّل الموعد باسم «{WALK_IN_CUSTOMER_NAME}» بلا اسم أو هاتف، حتى لو كان الزبون مسجّلاً
        عندنا.
      </p>

      {state.status === "error" && state.message ? (
        <div
          role="alert"
          className="rounded-2xl border border-red-300 bg-red-50 p-4 text-sm text-red-800"
        >
          {state.message}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <button
          type="submit"
          disabled={isPending}
          className="min-h-11 rounded-xl bg-brand px-6 text-sm font-bold text-brand-contrast transition-opacity disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isPending ? "جارٍ الحجز…" : "تأكيد الحجز المباشر"}
        </button>
        <Link
          href={chooseTimeHref}
          className="text-sm font-medium text-brand underline-offset-4 hover:underline"
        >
          تغيير الوقت
        </Link>
        <Link
          href={editServicesHref}
          className="text-sm font-medium text-brand underline-offset-4 hover:underline"
        >
          تعديل الخدمات
        </Link>
      </div>
    </form>
  );
}