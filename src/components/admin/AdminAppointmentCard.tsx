import { AdminAppointmentActions } from "@/components/admin/AdminAppointmentActions";
import type { AdminAppointmentItem } from "@/lib/admin/appointments";
import type { MyAppointmentTone } from "@/lib/booking/my-appointments";

const TONE_CLASSES: Record<MyAppointmentTone, string> = {
  active: "bg-brand-soft text-ink",
  neutral: "border border-line bg-surface text-ink",
  muted: "bg-surface text-muted",
};

const BADGE_BASE_CLASS = "rounded-full px-3 py-1 text-xs font-medium";

/** بطاقة موعد للمدير: كبطاقة الحلاق مع اسم الحلاق وأزرار تغيير الحالة. */
export function AdminAppointmentCard({ item }: { item: AdminAppointmentItem }) {
  return (
    <li
      className={`rounded-2xl border bg-surface-raised p-4 ${
        item.isOngoing ? "border-brand" : "border-line"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="font-bold text-ink">{item.timeLabel}</p>
        <div className="flex shrink-0 flex-wrap justify-end gap-2">
          {item.isOngoing ? (
            <span className={`${BADGE_BASE_CLASS} bg-brand text-brand-contrast`}>
              جارٍ الآن
            </span>
          ) : null}
          {item.source === "walk_in" ? (
            <span
              className={`${BADGE_BASE_CLASS} border border-line bg-surface text-muted`}
            >
              حجز مباشر
            </span>
          ) : null}
          <span className={`${BADGE_BASE_CLASS} ${TONE_CLASSES[item.tone]}`}>
            {item.statusLabel}
          </span>
        </div>
      </div>

      <p className="mt-3 text-sm text-ink">
        <span className="text-muted">الحلاق: </span>
        <span className="font-medium">{item.barberName}</span>
      </p>

      <p className="mt-2 text-sm font-medium text-ink">{item.customerName}</p>

      {item.customerPhone ? (
        <p className="mt-0.5 text-sm">
          {item.customerPhoneHref ? (
            <a
              href={item.customerPhoneHref}
              dir="ltr"
              className="inline-block text-brand underline"
            >
              {item.customerPhone}
            </a>
          ) : (
            <span dir="ltr" className="inline-block text-muted">
              {item.customerPhone}
            </span>
          )}
        </p>
      ) : null}

      {item.serviceNames.length > 0 ? (
        <p className="mt-2 text-sm text-muted">{item.serviceNames.join("، ")}</p>
      ) : null}

      {item.notes ? (
        <p className="mt-2 whitespace-pre-line rounded-xl bg-surface px-3 py-2 text-sm text-ink">
          <span className="font-medium">ملاحظة: </span>
          {item.notes}
        </p>
      ) : null}

      <p className="mt-3 text-sm font-medium text-ink">{item.priceLabel}</p>

      <AdminAppointmentActions
        appointmentId={item.id}
        status={item.status}
        hasStarted={item.hasStarted}
      />
    </li>
  );
}