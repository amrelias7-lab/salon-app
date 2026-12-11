"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { updateAdminAppointmentStatusAction } from "@/lib/admin/appointment-status-actions";
import { STATUS_GENERIC_ERROR_MESSAGE } from "@/lib/barber/status-errors";
import {
  getVisibleBarberActions,
  requiresStatusConfirmation,
  type BarberStatusTarget,
} from "@/lib/barber/status-transitions";
import type { MyAppointmentStatus } from "@/lib/booking/my-appointments";

type Notice = { tone: "success" | "error"; text: string };

type ConfirmConfig = {
  question: string;
  warning?: string;
  confirmLabel: string;
};

const ACTION_LABELS: Record<BarberStatusTarget, string> = {
  arrived: "حضر",
  completed: "اكتمل",
  no_show: "لم يحضر",
  cancelled: "إلغاء",
};

const CONFIRM_CONFIG: Partial<Record<BarberStatusTarget, ConfirmConfig>> = {
  no_show: {
    question: "هل تريد تسجيل أن الزبون لم يحضر؟",
    warning:
      "تسجيل عدم الحضور يزيد عدّاد غياب الزبون، وقد يمنعه من الحجز مستقبلاً إذا بلغ حدّ الغياب المحدّد في إعدادات الصالون.",
    confirmLabel: "نعم، لم يحضر",
  },
  cancelled: {
    question:
      "هل تريد إلغاء هذا الموعد؟ لا يمكن التراجع عن الإلغاء، ويعود وقته متاحاً للحجز.",
    confirmLabel: "نعم، ألغِ الموعد",
  },
};

const PRIMARY_BUTTON_CLASS =
  "rounded-xl bg-brand px-4 py-2 text-sm font-medium text-brand-contrast transition-colors hover:bg-brand-strong disabled:cursor-not-allowed disabled:opacity-60";

const SECONDARY_BUTTON_CLASS =
  "rounded-xl border border-line bg-surface-raised px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-surface disabled:cursor-not-allowed disabled:opacity-60";

const DANGER_BUTTON_CLASS =
  "rounded-xl bg-red-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60";

export function AdminAppointmentActions({
  appointmentId,
  status,
  hasStarted,
}: {
  appointmentId: string;
  status: MyAppointmentStatus;
  hasStarted: boolean;
}) {
  const router = useRouter();
  const [isRefreshing, startRefresh] = useTransition();
  const [confirming, setConfirming] = useState<BarberStatusTarget | null>(null);
  const [busyTarget, setBusyTarget] = useState<BarberStatusTarget | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  const actions = getVisibleBarberActions(status, hasStarted);
  const locked = busyTarget !== null || isRefreshing;
  const confirmTarget =
    confirming !== null && actions.includes(confirming) ? confirming : null;
  const confirmConfig = confirmTarget ? CONFIRM_CONFIG[confirmTarget] : undefined;

  async function handleApply(target: BarberStatusTarget) {
    if (locked) return;
    setBusyTarget(target);
    setNotice(null);

    try {
      const result = await updateAdminAppointmentStatusAction(
        appointmentId,
        target,
      );
      setConfirming(null);
      setNotice({
        tone: result.status === "success" ? "success" : "error",
        text: result.message,
      });
      // نحدّث الصفحة في الحالتين: الحالة قد تكون تغيّرت (نجاح أو تعديل من مكان آخر).
      startRefresh(() => router.refresh());
    } catch {
      setNotice({ tone: "error", text: STATUS_GENERIC_ERROR_MESSAGE });
    } finally {
      setBusyTarget(null);
    }
  }

  function handleSelect(target: BarberStatusTarget) {
    if (locked) return;
    setNotice(null);

    if (requiresStatusConfirmation(target)) {
      setConfirming(target);
      return;
    }

    return handleApply(target);
  }

  if (actions.length === 0 && !notice) return null;

  return (
    <div className="mt-4 space-y-3 border-t border-line pt-3">
      {confirmTarget && confirmConfig ? (
        <div className="rounded-xl border border-line bg-surface p-3">
          <p className="text-sm text-ink">{confirmConfig.question}</p>
          {confirmConfig.warning ? (
            <p className="mt-2 rounded-lg bg-brand-soft px-3 py-2 text-sm text-ink">
              {confirmConfig.warning}
            </p>
          ) : null}
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleApply(confirmTarget)}
              disabled={locked}
              className={DANGER_BUTTON_CLASS}
            >
              {locked ? "جارٍ الحفظ…" : confirmConfig.confirmLabel}
            </button>
            <button
              type="button"
              onClick={() => setConfirming(null)}
              disabled={locked}
              className={SECONDARY_BUTTON_CLASS}
            >
              تراجع
            </button>
          </div>
        </div>
      ) : actions.length > 0 ? (
        <div
          role="group"
          aria-label="تغيير حالة الموعد"
          className="flex flex-wrap gap-2"
        >
          {actions.map((target) => (
            <button
              key={target}
              type="button"
              onClick={() => handleSelect(target)}
              disabled={locked}
              className={
                target === "arrived" || target === "completed"
                  ? PRIMARY_BUTTON_CLASS
                  : SECONDARY_BUTTON_CLASS
              }
            >
              {busyTarget === target ? "جارٍ الحفظ…" : ACTION_LABELS[target]}
            </button>
          ))}
        </div>
      ) : null}

      {notice ? (
        <p
          role={notice.tone === "error" ? "alert" : "status"}
          className={
            notice.tone === "error"
              ? "rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
              : "rounded-xl bg-brand-soft px-3 py-2 text-sm text-ink"
          }
        >
          {notice.text}
        </p>
      ) : null}
    </div>
  );
}