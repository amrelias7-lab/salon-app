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
  createScheduleEntryAction,
  updateScheduleEntryAction,
} from "@/lib/admin/schedules-actions";
import {
  WEEKLY_ENTRY_NAMES,
  type ScheduleEntryField,
  type ScheduleEntryValues,
  type WeeklyEntryKind,
} from "@/lib/admin/schedules";

type ScheduleEntryFormProps = {
  mode: "create" | "edit";
  barberId: string;
  kind: WeeklyEntryKind;
  dayOfWeek: number;
  /** مطلوب في وضع التعديل. */
  entryId?: string;
  defaultValues: ScheduleEntryValues;
  onDone: (message: string) => void;
  onCancel: () => void;
};

export function ScheduleEntryForm({
  mode,
  barberId,
  kind,
  dayOfWeek,
  entryId,
  defaultValues,
  onDone,
  onCancel,
}: ScheduleEntryFormProps) {
  const [state, formAction] = useActionState(
    mode === "create" ? createScheduleEntryAction : updateScheduleEntryAction,
    initialAdminActionState<ScheduleEntryField>(),
  );

  const baseId = useId();
  const startId = `${baseId}-start`;
  const endId = `${baseId}-end`;

  // نداء onDone مرة واحدة لكل حالة نجاح
  const handledStateRef = useRef<typeof state | null>(null);
  useEffect(() => {
    if (state.status !== "success" || handledStateRef.current === state) return;
    handledStateRef.current = state;
    onDone(state.message ?? "");
  }, [state, onDone]);

  const values = { ...defaultValues, ...state.values };
  const startError = state.fieldErrors?.startTime;
  const endError = state.fieldErrors?.endTime;

  return (
    <form
      action={formAction}
      noValidate
      aria-label={mode === "create" ? `إضافة ${WEEKLY_ENTRY_NAMES[kind]}` : `تعديل ${WEEKLY_ENTRY_NAMES[kind]}`}
      className="space-y-3 rounded-xl border border-line bg-surface p-3"
    >
      <input type="hidden" name="barberId" value={barberId} />
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="dayOfWeek" value={String(dayOfWeek)} />
      {mode === "edit" && entryId ? (
        <input type="hidden" name="id" value={entryId} />
      ) : null}

      <div className="grid grid-cols-2 gap-3">
        <AdminField id={startId} label="من" error={startError}>
          <input
            id={startId}
            name="startTime"
            type="time"
            dir="ltr"
            defaultValue={values.startTime}
            aria-invalid={startError ? true : undefined}
            aria-describedby={describedBy(startId, false, Boolean(startError))}
            className={adminInputClass(Boolean(startError))}
          />
        </AdminField>

        <AdminField id={endId} label="إلى" error={endError}>
          <input
            id={endId}
            name="endTime"
            type="time"
            dir="ltr"
            defaultValue={values.endTime}
            aria-invalid={endError ? true : undefined}
            aria-describedby={describedBy(endId, false, Boolean(endError))}
            className={adminInputClass(Boolean(endError))}
          />
        </AdminField>
      </div>

      {state.status === "error" && state.message ? (
        <AdminFormAlert status="error" message={state.message} />
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <AdminSubmitButton pendingLabel={mode === "create" ? "جارٍ الإضافة..." : "جارٍ الحفظ..."}>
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