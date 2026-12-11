"use client";

import Form from "next/form";
import { useState } from "react";

import { formatServiceDuration, type ServiceItem } from "@/lib/admin/services";
import { BOOKING_PARAMS, BOOKING_PATH, MAX_BOOKING_SERVICES } from "@/lib/booking/selection";

type ServicePickerProps = {
  services: ServiceItem[];
  initialSelectedIds: string[];
  barberId: string | null;
};

export function ServicePicker({ services, initialSelectedIds, barberId }: ServicePickerProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>(initialSelectedIds);

  if (services.length === 0) {
    return (
      <div className="rounded-2xl border border-line bg-surface-raised p-5 shadow-sm">
        <p className="font-medium text-ink">لا توجد خدمات متاحة للحجز حالياً.</p>
        <p className="mt-1 text-sm text-muted">حاول لاحقاً أو تواصل مع الصالون.</p>
      </div>
    );
  }

  const selectedSet = new Set(selectedIds);
  const totalMinutes = services.reduce(
    (sum, service) => (selectedSet.has(service.id) ? sum + service.durationMinutes : sum),
    0,
  );
  const atLimit = selectedIds.length >= MAX_BOOKING_SERVICES;

  function toggle(serviceId: string, checked: boolean) {
    setSelectedIds((current) => {
      if (checked) {
        return current.includes(serviceId) ? current : [...current, serviceId];
      }

      return current.filter((id) => id !== serviceId);
    });
  }

  return (
    <Form action={BOOKING_PATH} className="space-y-4">
      {barberId ? <input type="hidden" name={BOOKING_PARAMS.barber} value={barberId} /> : null}

      <fieldset>
        <legend className="text-lg font-bold text-ink">اختر الخدمات</legend>
        <p className="mt-1 text-sm text-muted">
          يمكنك اختيار أكثر من خدمة، وتُنفَّذ متتالية مع الحلاق نفسه.
        </p>

        <ul className="mt-3 space-y-2">
          {services.map((service) => {
            const checked = selectedSet.has(service.id);
            const disabled = !checked && atLimit;
            const inputId = `service-${service.id}`;

            return (
              <li key={service.id}>
                <label
                  htmlFor={inputId}
                  className={`flex items-start gap-3 rounded-2xl border p-4 transition-colors ${
                    checked
                      ? "border-brand bg-brand-soft"
                      : "border-line bg-surface-raised hover:border-brand"
                  } ${disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"}`}
                >
                  <input
                    id={inputId}
                    type="checkbox"
                    name={BOOKING_PARAMS.service}
                    value={service.id}
                    checked={checked}
                    disabled={disabled}
                    onChange={(event) => toggle(service.id, event.target.checked)}
                    className="mt-1 size-5 shrink-0 accent-brand"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                      <span className="font-medium text-ink">{service.name}</span>
                      <span className="text-sm font-medium text-ink">{service.priceLabel}</span>
                    </span>
                    {service.description ? (
                      <span className="mt-1 block whitespace-pre-line text-sm text-muted">
                        {service.description}
                      </span>
                    ) : null}
                    <span className="mt-1 block text-sm text-muted">{service.durationLabel}</span>
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      </fieldset>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface-raised p-4 shadow-sm">
        <p aria-live="polite" className="text-sm text-ink">
          {selectedIds.length === 0
            ? "لم تختر أي خدمة بعد."
            : `المختار: ${selectedIds.length} · المدة: ${formatServiceDuration(totalMinutes)}`}
        </p>
        <button
          type="submit"
          disabled={selectedIds.length === 0}
          className="min-h-11 rounded-xl bg-brand px-6 text-sm font-bold text-brand-contrast transition-opacity disabled:cursor-not-allowed disabled:opacity-50"
        >
          متابعة
        </button>
      </div>

      {atLimit ? (
        <p className="text-sm text-muted">
          الحد الأقصى {MAX_BOOKING_SERVICES} خدمات في الحجز الواحد.
        </p>
      ) : null}
    </Form>
  );
}