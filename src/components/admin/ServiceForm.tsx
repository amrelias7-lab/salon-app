"use client";

import { useActionState, useEffect, useId, useRef } from "react";
import {
  AdminField,
  AdminFormAlert,
  AdminSubmitButton,
  adminInputClass,
  describedBy,
} from "@/components/admin/AdminFormFields";
import { initialAdminActionState } from "@/lib/admin/action-state";
import {
  SERVICE_DESCRIPTION_MAX_LENGTH,
  SERVICE_DURATION_MAX,
  SERVICE_DURATION_MIN,
  SERVICE_NAME_MAX_LENGTH,
  SERVICE_NAME_MIN_LENGTH,
  type ServiceField,
  type ServiceFieldErrors,
  type ServiceValues,
} from "@/lib/admin/services";
import {
  createServiceAction,
  updateServiceAction,
} from "@/lib/admin/services-actions";

type ServiceFormProps = {
  mode: "create" | "edit";
  /** مطلوب في وضع التعديل. */
  serviceId?: string;
  defaultValues: ServiceValues;
  /** رمز عملة الصالون (مثل SYP) لعرضه في عنوان حقل السعر. */
  currency: string;
  /** يُستدعى مرة واحدة بعد نجاح الحفظ. */
  onDone: (message: string) => void;
  onCancel: () => void;
};

export function ServiceForm({
  mode,
  serviceId,
  defaultValues,
  currency,
  onDone,
  onCancel,
}: ServiceFormProps) {
  const isEdit = mode === "edit";
  const [state, formAction] = useActionState(
    isEdit ? updateServiceAction : createServiceAction,
    initialAdminActionState<ServiceField>(),
  );

  const uid = useId();
  const nameId = `${uid}-name`;
  const descriptionId = `${uid}-description`;
  const priceId = `${uid}-price`;
  const durationId = `${uid}-duration`;

  // نستدعي onDone مرة واحدة لكل حالة نجاح حتى لو أُعيد رسم المكوّن الأب.
  const handledState = useRef<object | null>(null);
  useEffect(() => {
    if (state.status === "success" && handledState.current !== state) {
      handledState.current = state;
      onDone(state.message || (isEdit ? "تم حفظ التعديلات." : "تمت إضافة الخدمة."));
    }
  }, [state, onDone, isEdit]);

  // بعد خطأ تعود قيم المستخدم، وإلا القيم الابتدائية.
  const values: ServiceValues = { ...defaultValues, ...state.values };
  const errors: ServiceFieldErrors = state.fieldErrors ?? {};

  const nameHint = `من ${SERVICE_NAME_MIN_LENGTH} إلى ${SERVICE_NAME_MAX_LENGTH} حرفاً`;
  const descriptionHint = `اختياري، حتى ${SERVICE_DESCRIPTION_MAX_LENGTH} حرف`;
  const priceHint = "مثال: 100 أو 100.50";
  const durationHint = `من ${SERVICE_DURATION_MIN} إلى ${SERVICE_DURATION_MAX} دقيقة`;

  return (
    <form action={formAction} noValidate className="space-y-4">
      {isEdit && serviceId ? (
        <input type="hidden" name="id" value={serviceId} />
      ) : null}

      {state.status === "error" && state.message ? (
        <AdminFormAlert status={state.status} message={state.message} />
      ) : null}

      <AdminField
        id={nameId}
        label="اسم الخدمة"
        hint={nameHint}
        error={errors.name}
      >
        <input
          id={nameId}
          name="name"
          type="text"
          autoComplete="off"
          autoFocus
          maxLength={SERVICE_NAME_MAX_LENGTH}
          defaultValue={values.name}
          aria-required="true"
          aria-invalid={Boolean(errors.name)}
          aria-describedby={describedBy(nameId, true, Boolean(errors.name))}
          className={adminInputClass(Boolean(errors.name))}
        />
      </AdminField>

      <AdminField
        id={descriptionId}
        label="الوصف"
        hint={descriptionHint}
        error={errors.description}
      >
        <textarea
          id={descriptionId}
          name="description"
          rows={3}
          maxLength={SERVICE_DESCRIPTION_MAX_LENGTH}
          defaultValue={values.description}
          aria-invalid={Boolean(errors.description)}
          aria-describedby={describedBy(
            descriptionId,
            true,
            Boolean(errors.description),
          )}
          className={`${adminInputClass(Boolean(errors.description))} min-h-24 resize-y`}
        />
      </AdminField>

      <div className="grid gap-4 sm:grid-cols-2">
        <AdminField
          id={priceId}
          label={`السعر (${currency})`}
          hint={priceHint}
          error={errors.price}
        >
          <input
            id={priceId}
            name="price"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            defaultValue={values.price}
            aria-required="true"
            aria-invalid={Boolean(errors.price)}
            aria-describedby={describedBy(priceId, true, Boolean(errors.price))}
            className={adminInputClass(Boolean(errors.price))}
          />
        </AdminField>

        <AdminField
          id={durationId}
          label="المدة (بالدقائق)"
          hint={durationHint}
          error={errors.durationMinutes}
        >
          <input
            id={durationId}
            name="durationMinutes"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            defaultValue={values.durationMinutes}
            aria-required="true"
            aria-invalid={Boolean(errors.durationMinutes)}
            aria-describedby={describedBy(
              durationId,
              true,
              Boolean(errors.durationMinutes),
            )}
            className={adminInputClass(Boolean(errors.durationMinutes))}
          />
        </AdminField>
      </div>

      <div className="flex flex-wrap items-center gap-3 pt-1">
        <AdminSubmitButton
          pendingLabel={isEdit ? "جارٍ الحفظ…" : "جارٍ الإضافة…"}
        >
          {isEdit ? "حفظ التعديلات" : "إضافة الخدمة"}
        </AdminSubmitButton>
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex min-h-11 items-center justify-center rounded-lg border border-line bg-surface-raised px-4 text-sm font-medium text-ink transition hover:bg-brand-soft"
        >
          إلغاء
        </button>
      </div>
    </form>
  );
}