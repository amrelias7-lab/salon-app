"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { AdminFormAlert } from "@/components/admin/AdminFormFields";
import { ServiceForm } from "@/components/admin/ServiceForm";
import {
  ADMIN_GENERIC_ERROR_MESSAGE,
  type AdminActionState,
  type AdminActionStatus,
} from "@/lib/admin/action-state";
import {
  EMPTY_SERVICE_VALUES,
  serviceDataToValues,
  type ServiceField,
  type ServiceItem,
  type ServiceMoveDirection,
} from "@/lib/admin/services";
import {
  moveServiceAction,
  setServiceActiveAction,
} from "@/lib/admin/services-actions";

type Notice = { status: AdminActionStatus; message: string };

const primaryButtonClass =
  "inline-flex min-h-11 items-center justify-center rounded-lg bg-brand px-4 text-sm font-bold text-brand-contrast transition hover:bg-brand-strong disabled:cursor-not-allowed disabled:opacity-50";

const secondaryButtonClass =
  "inline-flex min-h-11 items-center justify-center rounded-lg border border-line bg-surface-raised px-4 text-sm font-medium text-ink transition hover:bg-brand-soft disabled:cursor-not-allowed disabled:opacity-50";

const iconButtonClass =
  "inline-flex size-11 items-center justify-center rounded-lg border border-line bg-surface-raised text-ink transition hover:bg-brand-soft disabled:cursor-not-allowed disabled:opacity-40";

function ChevronIcon({ direction }: { direction: ServiceMoveDirection }) {
  return (
    <svg
      viewBox="0 0 20 20"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={direction === "up" ? "M5 12l5-5 5 5" : "M5 8l5 5 5-5"} />
    </svg>
  );
}

type ServiceRowProps = {
  service: ServiceItem;
  index: number;
  total: number;
  currency: string;
  isEditing: boolean;
  locked: boolean;
  busy: boolean;
  onToggleEdit: () => void;
  onCancelEdit: () => void;
  onMove: (direction: ServiceMoveDirection) => void;
  onToggleActive: () => void;
  onFormDone: (message: string) => void;
};

function ServiceRow({
  service,
  index,
  total,
  currency,
  isEditing,
  locked,
  busy,
  onToggleEdit,
  onCancelEdit,
  onMove,
  onToggleActive,
  onFormDone,
}: ServiceRowProps) {
  return (
    <li className="rounded-2xl border border-line bg-surface-raised p-4 sm:p-5">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h3
            className={`break-words text-base font-bold ${
              service.isActive ? "text-ink" : "text-muted"
            }`}
          >
            {service.name}
          </h3>
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
              service.isActive
                ? "bg-brand-soft text-ink"
                : "border border-line bg-surface text-muted"
            }`}
          >
            {service.isActive ? "فعّالة" : "موقوفة"}
          </span>
        </div>

        {service.description ? (
          <p className="mt-1 whitespace-pre-line break-words text-sm text-muted">
            {service.description}
          </p>
        ) : null}

        <dl className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink">
          <div className="flex gap-1">
            <dt className="text-muted">السعر:</dt>
            <dd className="font-medium">{service.priceLabel}</dd>
          </div>
          <div className="flex gap-1">
            <dt className="text-muted">المدة:</dt>
            <dd className="font-medium">{service.durationLabel}</dd>
          </div>
        </dl>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3">
        <button
          type="button"
          onClick={() => onMove("up")}
          disabled={locked || index === 0}
          aria-label={`نقل «${service.name}» لأعلى`}
          className={iconButtonClass}
        >
          <ChevronIcon direction="up" />
        </button>
        <button
          type="button"
          onClick={() => onMove("down")}
          disabled={locked || index === total - 1}
          aria-label={`نقل «${service.name}» لأسفل`}
          className={iconButtonClass}
        >
          <ChevronIcon direction="down" />
        </button>

        <button
          type="button"
          onClick={onToggleEdit}
          disabled={locked}
          aria-expanded={isEditing}
          className={secondaryButtonClass}
        >
          {isEditing ? "إغلاق التعديل" : "تعديل"}
        </button>

        <button
          type="button"
          onClick={onToggleActive}
          disabled={locked}
          aria-label={`${service.isActive ? "إيقاف" : "تفعيل"} الخدمة «${service.name}»`}
          className={`${secondaryButtonClass} ms-auto`}
        >
          {busy ? "جارٍ التنفيذ…" : service.isActive ? "إيقاف" : "تفعيل"}
        </button>
      </div>

      {isEditing ? (
        <div className="mt-4 border-t border-line pt-4">
          <ServiceForm
            mode="edit"
            serviceId={service.id}
            defaultValues={serviceDataToValues(service)}
            currency={currency}
            onDone={onFormDone}
            onCancel={onCancelEdit}
          />
        </div>
      ) : null}
    </li>
  );
}

type ServicesManagerProps = {
  services: ServiceItem[];
  /** رمز عملة الصالون (مثل SYP). */
  currency: string;
};

export function ServicesManager({ services, currency }: ServicesManagerProps) {
  const router = useRouter();
  const [isRefreshing, startRefresh] = useTransition();
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  const locked = busyId !== null || isRefreshing;
  const activeCount = services.filter((service) => service.isActive).length;

  function refresh() {
    startRefresh(() => {
      router.refresh();
    });
  }

  function handleFormDone(message: string) {
    setAdding(false);
    setEditingId(null);
    setNotice({ status: "success", message });
    refresh();
  }

  function openAddForm() {
    setEditingId(null);
    setNotice(null);
    setAdding(true);
  }

  function toggleEdit(serviceId: string) {
    setAdding(false);
    setEditingId((current) => (current === serviceId ? null : serviceId));
  }

  async function runRowAction(
    serviceId: string,
    task: () => Promise<AdminActionState<ServiceField>>,
  ) {
    setBusyId(serviceId);
    setNotice(null);
    try {
      const result = await task();
      const isSuccess = result.status === "success";
      setNotice({
        status: isSuccess ? "success" : "error",
        message: result.message || ADMIN_GENERIC_ERROR_MESSAGE,
      });
      if (isSuccess) refresh();
    } catch (error) {
      console.error("[services] row action failed:", error);
      setNotice({ status: "error", message: ADMIN_GENERIC_ERROR_MESSAGE });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          {services.length} خدمة · {activeCount} فعّالة
        </p>
        {!adding ? (
          <button
            type="button"
            onClick={openAddForm}
            disabled={locked}
            className={primaryButtonClass}
          >
            إضافة خدمة
          </button>
        ) : null}
      </div>

      {notice ? (
        <div className="mb-4">
          <AdminFormAlert status={notice.status} message={notice.message} />
        </div>
      ) : null}

      {adding ? (
        <section
          aria-label="إضافة خدمة جديدة"
          className="mb-4 rounded-2xl border border-line bg-surface-raised p-4 sm:p-5"
        >
          <h2 className="mb-4 text-base font-bold text-ink">خدمة جديدة</h2>
          <ServiceForm
            mode="create"
            defaultValues={EMPTY_SERVICE_VALUES}
            currency={currency}
            onDone={handleFormDone}
            onCancel={() => setAdding(false)}
          />
        </section>
      ) : null}

      {services.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface-raised p-6 text-center">
          <p className="text-sm text-muted">
            لا توجد خدمات بعد. أضف أول خدمة ليتمكن الزبائن من الحجز.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {services.map((service, index) => (
            <ServiceRow
              key={service.id}
              service={service}
              index={index}
              total={services.length}
              currency={currency}
              isEditing={editingId === service.id}
              locked={locked}
              busy={busyId === service.id}
              onToggleEdit={() => toggleEdit(service.id)}
              onCancelEdit={() => setEditingId(null)}
              onMove={(direction) =>
                runRowAction(service.id, () =>
                  moveServiceAction(service.id, direction),
                )
              }
              onToggleActive={() =>
                runRowAction(service.id, () =>
                  setServiceActiveAction(service.id, !service.isActive),
                )
              }
              onFormDone={handleFormDone}
            />
          ))}
        </ul>
      )}

      <p className="mt-4 text-xs text-muted">
        الخدمة الموقوفة لا تظهر للزبائن ولا تُحذف، وتبقى حجوزاتها السابقة كما
        هي. الترتيب أعلاه هو ترتيب ظهور الخدمات.
      </p>
    </div>
  );
}