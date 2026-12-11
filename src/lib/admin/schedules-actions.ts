"use server";

import {
  ADMIN_GENERIC_ERROR_MESSAGE,
  adminActionError,
  adminActionSuccess,
  type AdminActionState,
} from "@/lib/admin/action-state";
import { runAdminAction } from "@/lib/admin/guard";
import {
  WEEKLY_ENTRY_KINDS,
  WEEKLY_ENTRY_NAMES,
  findOverlappingRange,
  formatTimeLabel,
  isValidScheduleId,
  isWeeklyEntryKind,
  parseDayOfWeek,
  parseScheduleOwnerRow,
  parseTimeRangeRows,
  readScheduleEntryFormValues,
  readScheduleFormText,
  scheduleEntryDataToValues,
  validateScheduleEntryValues,
  type ScheduleEntryField,
  type ScheduleEntryFieldErrors,
  type ScheduleEntryValues,
  type TimeRange,
  type WeeklyEntryKind,
} from "@/lib/admin/schedules";

const INVALID_REQUEST_MESSAGE = "طلب غير صالح.";
const VALIDATION_MESSAGE = "راجع الحقول وصحّح الأخطاء.";
const BARBER_NOT_FOUND_MESSAGE = "الحلاق غير موجود. حدّث الصفحة وحاول مرة أخرى.";
const ENTRY_NOT_FOUND_MESSAGE =
  "الفترة غير موجودة أو لا تملك صلاحية تعديلها. حدّث الصفحة وحاول مرة أخرى.";
const SAVE_NOT_CONFIRMED_MESSAGE = "تعذّر تأكيد الحفظ. حدّث الصفحة وتحقق من الجدول.";

type DbError = { code?: string; message?: string };

/** ترجمة أخطاء Postgres إلى رسائل عربية. التفاصيل التقنية في سجل الخادم فقط. */
function describeScheduleDbError(error: DbError): string {
  if (error.code === "42501") return "ليست لديك صلاحية لتعديل جداول الحلاقين.";
  if (error.code === "23514") return "إحدى القيم لا تطابق القيود في قاعدة البيانات.";
  if (error.code === "23503") return "الحلاق غير موجود.";
  if (error.message?.includes("barber_id_must_reference_a_barber")) {
    return "الحساب المختار ليس حلاقاً.";
  }
  return ADMIN_GENERIC_ERROR_MESSAGE;
}

function failure(
  message: string,
  values: ScheduleEntryValues,
  fieldErrors: ScheduleEntryFieldErrors = {},
) {
  return adminActionError(message, { fieldErrors, values });
}

function describeOverlap(kind: WeeklyEntryKind, range: TimeRange): string {
  return `تتداخل هذه الفترة مع ${WEEKLY_ENTRY_NAMES[kind]} موجود في اليوم نفسه (من ${formatTimeLabel(
    range.startTime,
  )} إلى ${formatTimeLabel(range.endTime)}).`;
}

/* ------------------------------------------------------------------ */
/* إضافة دوام أو استراحة (للنموذج: useActionState)                       */
/* ------------------------------------------------------------------ */

export async function createScheduleEntryAction(
  _prevState: AdminActionState<ScheduleEntryField>,
  formData: FormData,
): Promise<AdminActionState<ScheduleEntryField>> {
  return runAdminAction(async ({ supabase }) => {
    const values = readScheduleEntryFormValues(formData);
    const barberId = readScheduleFormText(formData, "barberId");
    const kind = readScheduleFormText(formData, "kind");
    const dayOfWeek = parseDayOfWeek(readScheduleFormText(formData, "dayOfWeek"));

    if (!isValidScheduleId(barberId) || !isWeeklyEntryKind(kind) || dayOfWeek === null) {
      return failure(INVALID_REQUEST_MESSAGE, values);
    }

    const validation = validateScheduleEntryValues(values);
    if (!validation.ok) {
      return failure(VALIDATION_MESSAGE, values, validation.errors);
    }

    // الحلاق موجود ودوره barber
    const { data: barber, error: barberError } = await supabase
      .from("profiles")
      .select("id")
      .eq("id", barberId)
      .eq("role", "barber")
      .maybeSingle();

    if (barberError) {
      console.error("[admin/schedules] تعذّرت قراءة الحلاق", barberError);
      return failure(describeScheduleDbError(barberError), values);
    }
    if (!barber) {
      return failure(BARBER_NOT_FOUND_MESSAGE, values);
    }

    // منع التداخل (قيد من التطبيق فقط، لا قيد مماثل في القاعدة)
    const { data: existingRows, error: existingError } = await supabase
      .from("barber_schedules")
      .select("id, start_time, end_time")
      .eq("barber_id", barberId)
      .eq("kind", kind)
      .eq("day_of_week", dayOfWeek);

    if (existingError) {
      console.error("[admin/schedules] تعذّرت قراءة الفترات الحالية", existingError);
      return failure(describeScheduleDbError(existingError), values);
    }

    const overlap = findOverlappingRange(parseTimeRangeRows(existingRows), validation.data);
    if (overlap) {
      return failure(describeOverlap(kind, overlap), values);
    }

    const { data, error } = await supabase
      .from("barber_schedules")
      .insert({
        barber_id: barberId,
        kind,
        day_of_week: dayOfWeek,
        start_time: validation.data.startTime,
        end_time: validation.data.endTime,
      })
      .select("id");

    if (error) {
      console.error("[admin/schedules] تعذّر إدراج الفترة", error);
      return failure(describeScheduleDbError(error), values);
    }
    if (!Array.isArray(data) || data.length !== 1) {
      return failure(SAVE_NOT_CONFIRMED_MESSAGE, values);
    }

    return adminActionSuccess(
      kind === "working_hours" ? "تمت إضافة الدوام." : "تمت إضافة الاستراحة.",
      scheduleEntryDataToValues(validation.data),
    );
  });
}

/* ------------------------------------------------------------------ */
/* تعديل فترة (للنموذج: useActionState)                                 */
/* ------------------------------------------------------------------ */

export async function updateScheduleEntryAction(
  _prevState: AdminActionState<ScheduleEntryField>,
  formData: FormData,
): Promise<AdminActionState<ScheduleEntryField>> {
  return runAdminAction(async ({ supabase }) => {
    const values = readScheduleEntryFormValues(formData);
    const entryId = readScheduleFormText(formData, "id");

    if (!isValidScheduleId(entryId)) {
      return failure(INVALID_REQUEST_MESSAGE, values);
    }

    const validation = validateScheduleEntryValues(values);
    if (!validation.ok) {
      return failure(VALIDATION_MESSAGE, values, validation.errors);
    }

    // الحلاق واليوم والنوع تُقرأ من القاعدة ولا تُؤخذ من النموذج
    const { data: currentRow, error: currentError } = await supabase
      .from("barber_schedules")
      .select("id, barber_id, kind, day_of_week")
      .eq("id", entryId)
      .in("kind", [...WEEKLY_ENTRY_KINDS])
      .maybeSingle();

    if (currentError) {
      console.error("[admin/schedules] تعذّرت قراءة الفترة", currentError);
      return failure(describeScheduleDbError(currentError), values);
    }

    const current = parseScheduleOwnerRow(currentRow);
    if (!current) {
      return failure(ENTRY_NOT_FOUND_MESSAGE, values);
    }

    const { data: siblingRows, error: siblingError } = await supabase
      .from("barber_schedules")
      .select("id, start_time, end_time")
      .eq("barber_id", current.barberId)
      .eq("kind", current.kind)
      .eq("day_of_week", current.dayOfWeek);

    if (siblingError) {
      console.error("[admin/schedules] تعذّرت قراءة الفترات الحالية", siblingError);
      return failure(describeScheduleDbError(siblingError), values);
    }

    const overlap = findOverlappingRange(
      parseTimeRangeRows(siblingRows),
      validation.data,
      current.id,
    );
    if (overlap) {
      return failure(describeOverlap(current.kind, overlap), values);
    }

    const { data, error } = await supabase
      .from("barber_schedules")
      .update({
        start_time: validation.data.startTime,
        end_time: validation.data.endTime,
        updated_at: new Date().toISOString(),
      })
      .eq("id", current.id)
      .in("kind", [...WEEKLY_ENTRY_KINDS])
      .select("id");

    if (error) {
      console.error("[admin/schedules] تعذّر تعديل الفترة", error);
      return failure(describeScheduleDbError(error), values);
    }
    // RLS قد تمنع التعديل بصمت بدون خطأ، فنتأكد أن صفاً واحداً تعدّل فعلاً
    if (!Array.isArray(data) || data.length !== 1) {
      return failure(ENTRY_NOT_FOUND_MESSAGE, values);
    }

    return adminActionSuccess(
      "تم حفظ التعديلات.",
      scheduleEntryDataToValues(validation.data),
    );
  });
}

/* ------------------------------------------------------------------ */
/* حذف فترة (استدعاء مباشر من Client Component)                          */
/* ------------------------------------------------------------------ */

export async function deleteScheduleEntryAction(
  entryId: string,
): Promise<AdminActionState<ScheduleEntryField>> {
  return runAdminAction(async ({ supabase }) => {
    if (!isValidScheduleId(entryId)) {
      return adminActionError(INVALID_REQUEST_MESSAGE);
    }

    const { data, error } = await supabase
      .from("barber_schedules")
      .delete()
      .eq("id", entryId)
      .in("kind", [...WEEKLY_ENTRY_KINDS])
      .select("id, kind");

    if (error) {
      console.error("[admin/schedules] تعذّر حذف الفترة", error);
      return adminActionError(describeScheduleDbError(error));
    }

    const deleted: unknown[] = Array.isArray(data) ? data : [];
    if (deleted.length !== 1) {
      return adminActionError(ENTRY_NOT_FOUND_MESSAGE);
    }

    const first = deleted[0] as { kind?: unknown } | undefined;
    return adminActionSuccess(
      first?.kind === "break" ? "تم حذف الاستراحة." : "تم حذف فترة الدوام.",
    );
  });
}