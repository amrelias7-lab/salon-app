import Link from "next/link";
import type {
  MyAppointmentItem,
  MyAppointmentTone,
} from "@/lib/booking/my-appointments";

const TONE_CLASSES: Record<MyAppointmentTone, string> = {
  active: "bg-brand-soft text-ink",
  neutral: "border border-line bg-surface text-ink",
  muted: "bg-surface text-muted",
};

function getCancelLine(item: MyAppointmentItem): string | null {
  if (item.cancelState === "allowed" && item.cancelDeadlineLabel) {
    return `يمكن الإلغاء حتى ${item.cancelDeadlineLabel}`;
  }
  if (item.cancelState === "closed") return "انتهت مهلة الإلغاء";
  return null;
}

export function MyAppointmentCard({ item }: { item: MyAppointmentItem }) {
  const cancelLine = getCancelLine(item);

  return (
    <li>
      <Link
        href={item.href}
        className="block rounded-2xl border border-line bg-surface-raised p-4 transition-colors hover:border-brand"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-bold text-ink">{item.dateLabel}</p>
            <p className="mt-0.5 text-sm text-muted">{item.timeLabel}</p>
          </div>
          <span
            className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${TONE_CLASSES[item.tone]}`}
          >
            {item.statusLabel}
          </span>
        </div>

        <p className="mt-3 text-sm text-ink">{item.barberName}</p>
        {item.serviceNames.length > 0 ? (
          <p className="mt-0.5 text-sm text-muted">
            {item.serviceNames.join("، ")}
          </p>
        ) : null}

        <div className="mt-3 flex items-center justify-between gap-3 text-sm">
          <span className="font-medium text-ink">{item.priceLabel}</span>
          <span className="text-brand">عرض التفاصيل</span>
        </div>

        {cancelLine ? (
          <p className="mt-2 text-xs text-muted">{cancelLine}</p>
        ) : null}
      </Link>
    </li>
  );
}