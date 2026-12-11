"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";

import {
  AdminField,
  AdminFormAlert,
  AdminSubmitButton,
  adminInputClass,
  describedBy,
} from "@/components/admin/AdminFormFields";
import { DateSelectField } from "@/components/admin/DateSelectField";
import { initialAdminActionState } from "@/lib/admin/action-state";
import {
  createTimeOffAction,
  updateTimeOffAction,
} from "@/lib/admin/time-off-actions";
import {
  ALL_DAY_ON,
  TIME_OFF_REASON_MAX_LENGTH,
  type TimeOffField,
  type TimeOffValues,
} from "@/lib/admin/time-off";

type TimeOffFormProps = {
  mode: "create" | "edit";
  barberId: string;
  /** مطلوب في وضع التعديل. */
  entryId?: string;
  defaultValues: TimeOffValues;
  onDone: (message: string) => void;
  onCancel: () => void;
};

export function TimeOffForm({
  mode,
  barberId,
  entryId,
  defaultValues,
  onDone,
  onCancel,
}: TimeOffFormProps) {
  const [state, formAction] = useActionState(
    mode === "create" ? createTimeOffAction : updateTimeOffAction,
    initialAdminActionState<TimeOffField>(),
  );

  // حالة «يوم كامل» في React: تتحكم في إخفاء حقلي الوقت وفي نص الشرح.
  // (لا نستعمل :checked في CSS لأنه يطابق أيضاً الخيار المحدد داخل القوائم المنسدلة)
  const [allDay, setAllDay] = useState<boolean>(
    () => defaultValues.allDay === ALL_DAY_ON,
  );

  const baseId = useId();
  const startDateId = `${baseId}-start-date`;
  const startTimeId = `${baseId}-start-time`;
  const endDateId = `${baseId}-end-date`;
  const endTimeId = `${baseId}-end-time`;
  const reasonId = `${baseId}-reason`;

  // نداء onDone مرة واحدة لكل حالة نجاح
  const handledStateRef = useRef<typeof state | null>(null);
  useEffect(() => {
    if (state.status !== "success" || handledStateRef.current === state) return;
    handledStateRef.current = state;
    onDone(state.message ?? "");
  }, [state, onDone]);

  const values = { ...defaultValues, ...state.values };
  const errors = state.fieldErrors ?? {};

  return (
    <form
      action={formAction}
      noValidate
      aria-label={mode === "create" ? "إضافة إجازة" : "تعديل إجازة"}
      className="space-y-3 rounded-xl border border-line bg-surface p-3"
    >
      <input type="hidden" name="barberId" value={barberId} />
      {mode === "edit" && entryId ? (
        <input type="hidden" name="id" value={entryId} />
      ) : null}

      <div className="rounded-lg border border-line bg-surface-raised p-3">
        <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm font-bold text-ink">
          <input
            type="checkbox"
            name="allDay"
            value={ALL_DAY_ON}
            checked={allDay}
            onChange={(event) => setAllDay(event.target.checked)}
            className="h-5 w-5 accent-brand"
          />
          يوم كامل
        </label>
        <p className="mt-1 text-xs text-muted">
          {allDay
            ? "الإجازة تشمل اليوم كاملاً. ألغِ تحديد هذه الخانة لتحديد ساعات البداية والنهاية."
            : "الإجازة بساعات محددة: اختر تاريخ ووقت البداية، ثم تاريخ ووقت النهاية."}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <DateSelectField
          id={startDateId}
          name="startDate"
          label="تاريخ البداية"
          error={errors.startDate}
          defaultValue={values.startDate}
        />

        <div className={allDay ? "hidden" : undefined}>
          <AdminField id={startTimeId} label="وقت البداية" error={errors.startTime}>
            <input
              id={startTimeId}
              name="startTime"
              type="time"
              dir="ltr"
              defaultValue={values.startTime}
              aria-invalid={errors.startTime ? true : undefined}
              aria-describedby={describedBy(startTimeId, false, Boolean(errors.startTime))}
              className={adminInputClass(Boolean(errors.startTime))}
            />
          </AdminField>
        </div>

        <DateSelectField
          id={endDateId}
          name="endDate"
          label="تاريخ النهاية"
          hint="في «يوم كامل» اتركه فارغاً لإجازة يوم واحد، والتاريخ شامل."
          error={errors.endDate}
          defaultValue={values.endDate}
        />

        <div className={allDay ? "hidden" : undefined}>
          <AdminField id={endTimeId} label="وقت النهاية" error={errors.endTime}>
            <input
              id={endTimeId}
              name="endTime"
              type="time"
              dir="ltr"
              defaultValue={values.endTime}
              aria-invalid={errors.endTime ? true : undefined}
              aria-describedby={describedBy(endTimeId, false, Boolean(errors.endTime))}
              className={adminInputClass(Boolean(errors.endTime))}
            />
          </AdminField>
        </div>
      </div>

      <AdminField
        id={reasonId}
        label="السبب (اختياري)"
        hint="يظهر لكل المستخدمين المسجّلين، فلا تكتب معلومات خاصة."
        error={errors.reason}
      >
        <input
          id={reasonId}
          name="reason"
          type="text"
          dir="auto"
          maxLength={TIME_OFF_REASON_MAX_LENGTH}
          defaultValue={values.reason}
          aria-invalid={errors.reason ? true : undefined}
          aria-describedby={describedBy(reasonId, true, Boolean(errors.reason))}
          className={adminInputClass(Boolean(errors.reason))}
        />
      </AdminField>

      {state.status === "error" && state.message ? (
        <AdminFormAlert status="error" message={state.message} />
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <AdminSubmitButton
          pendingLabel={mode === "create" ? "جارٍ الإضافة..." : "جارٍ الحفظ..."}
        >
          {mode === "create" ? "إضافة" : "حفظ"}
        </AdminSubmitButton>
        <button
          type="button"
          onClick={onCancel}
          className="min-h-10 rounded-lg border border-line bg-surface-raised px-4 text-sm font-medium text-ink transition hover:bg-surface"
        >
          إلغاء
        </button>
      </div>
    </form>
  );
}