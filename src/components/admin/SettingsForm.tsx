"use client";

import { useActionState, useState } from "react";
import {
  AdminField,
  AdminFormAlert,
  AdminSubmitButton,
  adminInputClass,
  describedBy,
} from "@/components/admin/AdminFormFields";
import {
  initialAdminActionState,
  type AdminActionState,
} from "@/lib/admin/action-state";
import { saveSettingsAction } from "@/lib/admin/settings-actions";
import {
  CURRENCY_OPTIONS,
  MAX_ADVANCE_DAYS_MAX,
  SLOT_INTERVAL_OPTIONS,
  TIMEZONE_OPTIONS,
  normalizeHexColorInput,
  withCurrentOption,
  type SettingsField,
  type SettingsOption,
  type SettingsValues,
} from "@/lib/admin/settings";
import { DEFAULT_BRANDING, getReadableTextColor } from "@/lib/branding";

type FieldErrors = AdminActionState<SettingsField>["fieldErrors"];

function SectionCard({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-line bg-surface-raised p-5">
      <h2 className="mb-4 text-lg font-bold text-ink">{title}</h2>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}

function TextField({
  field,
  label,
  hint,
  defaultValue,
  error,
}: {
  field: SettingsField;
  label: string;
  hint?: string;
  defaultValue: string;
  error?: string;
}) {
  const id = `settings-${field}`;

  return (
    <AdminField id={id} label={label} hint={hint} error={error}>
      <input
        id={id}
        name={field}
        type="text"
        autoComplete="off"
        defaultValue={defaultValue}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, Boolean(hint), Boolean(error))}
        className={adminInputClass(Boolean(error))}
      />
    </AdminField>
  );
}

// حقل رقمي بنص عادي (inputMode numeric) ليقبل الأرقام العربية أيضاً،
// والخادم يحوّلها إلى لاتينية قبل التحقق.
function NumberField({
  field,
  label,
  hint,
  defaultValue,
  error,
}: {
  field: SettingsField;
  label: string;
  hint?: string;
  defaultValue: string;
  error?: string;
}) {
  const id = `settings-${field}`;

  return (
    <AdminField id={id} label={label} hint={hint} error={error}>
      <input
        id={id}
        name={field}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        defaultValue={defaultValue}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, Boolean(hint), Boolean(error))}
        className={adminInputClass(Boolean(error))}
      />
    </AdminField>
  );
}

function SelectField({
  field,
  label,
  hint,
  defaultValue,
  error,
  options,
}: {
  field: SettingsField;
  label: string;
  hint?: string;
  defaultValue: string;
  error?: string;
  options: readonly SettingsOption[];
}) {
  const id = `settings-${field}`;

  return (
    <AdminField id={id} label={label} hint={hint} error={error}>
      <select
        id={id}
        name={field}
        defaultValue={defaultValue}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, Boolean(hint), Boolean(error))}
        className={adminInputClass(Boolean(error))}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </AdminField>
  );
}

// يُعاد إنشاؤه بـ key عند تغيّر القيمة القادمة من الخادم (بعد حفظ أو خطأ)،
// فلا نحتاج إلى مزامنة الحالة بـ effect.
function ColorField({
  defaultValue,
  error,
}: {
  defaultValue: string;
  error?: string;
}) {
  const [text, setText] = useState(defaultValue);
  const id = "settings-primaryColor";
  const hint = "اضغط على المربع لاختيار لون، أو اكتب الرمز مثل #B4472A.";
  const normalized = normalizeHexColorInput(text);
  const pickerValue = (normalized ?? DEFAULT_BRANDING.primaryColor).toLowerCase();

  return (
    <AdminField id={id} label="اللون الرئيسي" hint={hint} error={error}>
      <div className="flex items-center gap-3">
        <input
          type="color"
          aria-label="اختيار اللون من لوحة الألوان"
          value={pickerValue}
          onChange={(event) => setText(event.target.value.toUpperCase())}
          className="h-11 w-14 shrink-0 cursor-pointer rounded-xl border border-line bg-surface-raised p-1"
        />
        <input
          id={id}
          name="primaryColor"
          type="text"
          dir="ltr"
          autoComplete="off"
          spellCheck={false}
          value={text}
          onChange={(event) => setText(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, true, Boolean(error))}
          className={`${adminInputClass(Boolean(error))} text-left font-mono`}
        />
      </div>
      <div className="flex items-center gap-3 rounded-xl border border-line px-3 py-2 text-sm">
        <span className="text-muted">معاينة:</span>
        {normalized ? (
          <span
            className="rounded-lg px-4 py-1.5 font-bold"
            style={{
              backgroundColor: normalized,
              color: getReadableTextColor(normalized),
            }}
          >
            حجز موعد
          </span>
        ) : (
          <span className="text-muted">أدخل لوناً صالحاً لتظهر المعاينة.</span>
        )}
      </div>
    </AdminField>
  );
}

export function SettingsForm({
  defaultValues,
}: {
  defaultValues: SettingsValues;
}) {
  const [state, formAction] = useActionState(
    saveSettingsAction,
    initialAdminActionState<SettingsField>(),
  );

  // بعد خطأ: قيم المستخدم المُدخلة. بعد نجاح: القيم المحفوظة. قبل ذلك: قيم القاعدة.
  const current: SettingsValues = { ...defaultValues, ...state.values };
  const errors: FieldErrors = state.fieldErrors;

  return (
    <form action={formAction} className="flex flex-col gap-6">
      <SectionCard title="هوية الصالون">
        <TextField
          field="salonName"
          label="اسم الصالون"
          defaultValue={current.salonName}
          error={errors.salonName}
        />
        <ColorField
          key={current.primaryColor}
          defaultValue={current.primaryColor}
          error={errors.primaryColor}
        />
      </SectionCard>

      <SectionCard title="المنطقة الزمنية والعملة">
        <SelectField
          field="timezone"
          label="المنطقة الزمنية"
          hint="تُحسب بها أوقات الدوام والحجوزات. اضبطها قبل أي حجز حقيقي."
          defaultValue={current.timezone}
          error={errors.timezone}
          options={withCurrentOption(TIMEZONE_OPTIONS, current.timezone)}
        />
        <SelectField
          field="currency"
          label="العملة"
          hint="رمز العملة المعروض مع الأسعار. بعد تغييرها راجع أسعار الخدمات."
          defaultValue={current.currency}
          error={errors.currency}
          options={withCurrentOption(CURRENCY_OPTIONS, current.currency)}
        />
      </SectionCard>

      <SectionCard title="قواعد الحجز">
        <SelectField
          field="slotIntervalMinutes"
          label="فاصل المواعيد"
          hint="الفاصل بين بدايات المواعيد المتاحة للحجز."
          defaultValue={current.slotIntervalMinutes}
          error={errors.slotIntervalMinutes}
          options={SLOT_INTERVAL_OPTIONS}
        />
        <NumberField
          field="minNoticeMinutes"
          label="أقل مهلة قبل الموعد (بالدقائق)"
          hint="أقل وقت يُسمح بالحجز قبله. مثال: 60 = ساعة، 1440 = يوم."
          defaultValue={current.minNoticeMinutes}
          error={errors.minNoticeMinutes}
        />
        <NumberField
          field="maxAdvanceDays"
          label="أبعد يوم للحجز (بالأيام)"
          hint={`أبعد يوم يمكن الحجز إليه من اليوم، حتى ${MAX_ADVANCE_DAYS_MAX} يوماً.`}
          defaultValue={current.maxAdvanceDays}
          error={errors.maxAdvanceDays}
        />
        <NumberField
          field="cancelBeforeMinutes"
          label="مهلة إلغاء الزبون (بالدقائق)"
          hint="آخر وقت يستطيع الزبون فيه إلغاء حجزه قبل الموعد. مثال: 120 = ساعتان."
          defaultValue={current.cancelBeforeMinutes}
          error={errors.cancelBeforeMinutes}
        />
        <NumberField
          field="noShowBlockThreshold"
          label="حد الغياب للحظر"
          hint="عدد مرات عدم الحضور الذي يُمنع الزبون بعده من الحجز الإلكتروني. 0 = بدون حظر."
          defaultValue={current.noShowBlockThreshold}
          error={errors.noShowBlockThreshold}
        />
      </SectionCard>

      <div className="flex flex-col gap-3">
        <AdminFormAlert status={state.status} message={state.message} />
        <div>
          <AdminSubmitButton pendingLabel="جارٍ الحفظ...">
            حفظ الإعدادات
          </AdminSubmitButton>
        </div>
      </div>
    </form>
  );
}