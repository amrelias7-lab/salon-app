"use client";

import { useState } from "react";

import {
  AdminField,
  adminInputClass,
  describedBy,
} from "@/components/admin/AdminFormFields";
import { toLatinDigits } from "@/lib/auth/credentials";

const DAY_VALUES = Array.from({ length: 31 }, (_, index) => String(index + 1));
const MONTH_VALUES = Array.from({ length: 12 }, (_, index) => String(index + 1));

type DateParts = { day: string; month: string; year: string };

/** من "YYYY-MM-DD" إلى أجزاء الحقل. أي قيمة غير صالحة تعطي حقولاً فارغة. */
function splitDate(value: string): DateParts {
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(value.trim());
  if (!match) return { day: "", month: "", year: "" };
  return {
    year: match[1],
    month: String(Number(match[2])),
    day: String(Number(match[3])),
  };
}

/**
 * من الأجزاء إلى القيمة المرسلة للخادم.
 * - كلها فارغة: "" (يقبلها الخادم لتاريخ نهاية «يوم كامل»).
 * - ناقصة: تُرسل ناقصة ليرفضها الخادم برسالة «أدخل تاريخاً صالحاً».
 */
function joinDate(parts: DateParts): string {
  if (parts.day === "" && parts.month === "" && parts.year === "") return "";
  return `${parts.year}-${parts.month}-${parts.day}`;
}

type DateSelectFieldProps = {
  id: string;
  /** اسم الحقل المرسل في النموذج (مثل startDate) */
  name: string;
  label: string;
  hint?: string;
  error?: string;
  /** "YYYY-MM-DD" أو "" */
  defaultValue: string;
};

export function DateSelectField({
  id,
  name,
  label,
  hint,
  error,
  defaultValue,
}: DateSelectFieldProps) {
  // حالة محلية: لا يعيد React 19 تعيينها بعد إرسال النموذج، فتبقى قيم المستخدم عند الخطأ
  const [parts, setParts] = useState<DateParts>(() => splitDate(defaultValue));

  const hasError = Boolean(error);
  const controlClass = `${adminInputClass(hasError)} w-full min-w-0`;

  return (
    <AdminField id={id} label={label} hint={hint} error={error}>
      <div
        role="group"
        aria-label={label}
        aria-describedby={describedBy(id, Boolean(hint), hasError)}
        className="grid grid-cols-3 gap-2"
      >
        <select
          id={id}
          aria-label={`${label}: اليوم`}
          aria-invalid={hasError ? true : undefined}
          value={parts.day}
          onChange={(event) =>
            setParts((previous) => ({ ...previous, day: event.target.value }))
          }
          className={controlClass}
        >
          <option value="">اليوم</option>
          {DAY_VALUES.map((day) => (
            <option key={day} value={day}>
              {day}
            </option>
          ))}
        </select>

        <select
          aria-label={`${label}: الشهر`}
          aria-invalid={hasError ? true : undefined}
          value={parts.month}
          onChange={(event) =>
            setParts((previous) => ({ ...previous, month: event.target.value }))
          }
          className={controlClass}
        >
          <option value="">الشهر</option>
          {MONTH_VALUES.map((month) => (
            <option key={month} value={month}>
              {month}
            </option>
          ))}
        </select>

        <input
          type="text"
          inputMode="numeric"
          autoComplete="off"
          maxLength={4}
          placeholder="السنة"
          aria-label={`${label}: السنة`}
          aria-invalid={hasError ? true : undefined}
          value={parts.year}
          onChange={(event) =>
            setParts((previous) => ({
              ...previous,
              // تُقبل الأرقام العربية وتُحوَّل إلى لاتينية
              year: toLatinDigits(event.target.value).replace(/\D/g, "").slice(0, 4),
            }))
          }
          className={controlClass}
        />
      </div>

      <input type="hidden" name={name} value={joinDate(parts)} />
    </AdminField>
  );
}