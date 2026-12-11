"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { cancelAppointmentAction } from "@/lib/booking/cancel-actions";
import { CANCEL_GENERIC_ERROR_MESSAGE } from "@/lib/booking/cancel-errors";

type Notice = { tone: "success" | "error"; text: string };

export function CancelAppointmentButton({
  appointmentId,
}: {
  appointmentId: string;
}) {
  const router = useRouter();
  const [isRefreshing, startRefresh] = useTransition();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  const locked = busy || isRefreshing;

  async function handleConfirm() {
    if (locked) return;
    setBusy(true);
    setNotice(null);

    try {
      const result = await cancelAppointmentAction(appointmentId);
      setConfirming(false);
      setNotice({
        tone: result.status === "success" ? "success" : "error",
        text: result.message,
      });
      // نحدّث الصفحة في الحالتين: الحالة قد تكون تغيّرت (إلغاء ناجح أو انتهاء المهلة).
      startRefresh(() => router.refresh());
    } catch {
      setNotice({ tone: "error", text: CANCEL_GENERIC_ERROR_MESSAGE });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      {confirming ? (
        <div className="rounded-xl border border-line bg-surface p-3">
          <p className="text-sm text-ink">
            هل تريد إلغاء هذا الحجز؟ لا يمكن التراجع عن الإلغاء.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleConfirm}
              disabled={locked}
              className="rounded-xl bg-red-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {locked ? "جارٍ الإلغاء…" : "نعم، ألغِ الحجز"}
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              disabled={locked}
              className="rounded-xl border border-line bg-surface-raised px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-surface disabled:cursor-not-allowed disabled:opacity-60"
            >
              تراجع
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => {
            setNotice(null);
            setConfirming(true);
          }}
          disabled={locked}
          aria-expanded={confirming}
          className="rounded-xl border border-line bg-surface-raised px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-surface disabled:cursor-not-allowed disabled:opacity-60"
        >
          إلغاء الحجز
        </button>
      )}

      {notice ? (
        <p
          role={notice.tone === "error" ? "alert" : "status"}
          className={
            notice.tone === "error"
              ? "mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
              : "mt-3 rounded-xl bg-brand-soft px-3 py-2 text-sm text-ink"
          }
        >
          {notice.text}
        </p>
      ) : null}
    </div>
  );
}