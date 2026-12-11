"use client";

import { useActionState, useEffect, useRef } from "react";
import {
  AdminField,
  AdminFormAlert,
  AdminSubmitButton,
  adminInputClass,
  describedBy,
} from "@/components/admin/AdminFormFields";
import { initialAdminActionState } from "@/lib/admin/action-state";
import {
  createBarberAction,
  updateBarberAction,
} from "@/lib/admin/barbers-actions";
import type {
  BarberActionState,
  BarberCredentials,
  BarberField,
  BarberValues,
} from "@/lib/admin/barbers";

type BarberFormProps = {
  mode: "create" | "edit";
  /** مطلوب في وضع التعديل. */
  barberId?: string;
  /** رقم الهاتف للعرض فقط في وضع التعديل. */
  phoneLabel?: string;
  defaultValues: BarberValues;
  /** يُستدعى مرة واحدة لكل نجاح، ومعه بيانات الدخول إن وُجدت. */
  onDone: (message: string, credentials: BarberCredentials | null) => void;
  onCancel: () => void;
};

const INITIAL_BARBER_STATE: BarberActionState =
  initialAdminActionState<BarberField>();

export function BarberForm({
  mode,
  barberId,
  phoneLabel,
  defaultValues,
  onDone,
  onCancel,
}: BarberFormProps) {
  const action = mode === "create" ? createBarberAction : updateBarberAction;
  const [state, formAction] = useActionState(action, INITIAL_BARBER_STATE);
  const handledStateRef = useRef<BarberActionState | null>(null);

  useEffect(() => {
    if (state.status !== "success") return;
    if (handledStateRef.current === state) return;
    handledStateRef.current = state;
    onDone(state.message ?? "", state.credentials ?? null);
  }, [state, onDone]);

  const values = { ...defaultValues, ...state.values };
  const fieldErrors = state.fieldErrors ?? {};

  const idPrefix = mode === "edit" ? `barber-edit-${barberId}` : "barber-new";
  const nameId = `${idPrefix}-name`;
  const phoneId = `${idPrefix}-phone`;
  const commissionId = `${idPrefix}-commission`;

  const nameError = fieldErrors.fullName;
  const phoneError = fieldErrors.phone;
  const commissionError = fieldErrors.commissionRate;

  return (
    <form action={formAction} noValidate className="space-y-4">
      {mode === "edit" ? (
        <input type="hidden" name="id" value={barberId ?? ""} />
      ) : null}

      <AdminField id={nameId} label="اسم الحلاق" error={nameError}>
        <input
          id={nameId}
          name="fullName"
          type="text"
          autoComplete="off"
          maxLength={60}
          autoFocus
          defaultValue={values.fullName}
          className={adminInputClass(Boolean(nameError))}
          aria-invalid={nameError ? true : undefined}
          aria-describedby={describedBy(nameId, false, Boolean(nameError))}
        />
      </AdminField>

      {mode === "create" ? (
        <AdminField
          id={phoneId}
          label="رقم الهاتف"
          hint="هو رقم دخول الحلاق (مثل 09XXXXXXXX). لا يمكن تغييره بعد الإنشاء."
          error={phoneError}
        >
          <input
            id={phoneId}
            name="phone"
            type="text"
            inputMode="tel"
            dir="ltr"
            autoComplete="off"
            maxLength={30}
            defaultValue={values.phone}
            className={adminInputClass(Boolean(phoneError))}
            aria-invalid={phoneError ? true : undefined}
            aria-describedby={describedBy(phoneId, true, Boolean(phoneError))}
          />
        </AdminField>
      ) : (
        <div>
          <span className="block text-sm font-medium text-ink">رقم الدخول</span>
          <p className="mt-1 text-sm text-muted">
            <span dir="ltr">{phoneLabel ?? "—"}</span> · لا يمكن تغييره لأنه
            معرّف الدخول.
          </p>
        </div>
      )}

      <AdminField
        id={commissionId}
        label="نسبة العمولة (%)"
        hint="من 0 إلى 100. تُحسب على سعر كل خدمة وقت الحجز، وتغييرها لا يؤثر في الحجوزات السابقة."
        error={commissionError}
      >
        <input
          id={commissionId}
          name="commissionRate"
          type="text"
          inputMode="decimal"
          autoComplete="off"
          maxLength={8}
          defaultValue={values.commissionRate}
          className={adminInputClass(Boolean(commissionError))}
          aria-invalid={commissionError ? true : undefined}
          aria-describedby={describedBy(
            commissionId,
            true,
            Boolean(commissionError),
          )}
        />
      </AdminField>

      {mode === "create" ? (
        <p className="rounded-lg bg-brand-soft px-3 py-2 text-sm text-ink">
          ستُولَّد كلمة مرور مؤقتة وتظهر لك مرة واحدة بعد الإنشاء لتسلّمها
          للحلاق.
        </p>
      ) : null}

      {state.status === "error" && state.message ? (
        <AdminFormAlert status="error" message={state.message} />
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <AdminSubmitButton
          pendingLabel={mode === "create" ? "جارٍ الإنشاء…" : "جارٍ الحفظ…"}
        >
          {mode === "create" ? "إنشاء الحساب" : "حفظ التعديلات"}
        </AdminSubmitButton>
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex min-h-11 items-center justify-center rounded-lg border border-line bg-surface-raised px-4 text-sm font-medium text-ink transition hover:bg-surface"
        >
          إلغاء
        </button>
      </div>
    </form>
  );
}