"use server";

import {
  ADMIN_GENERIC_ERROR_MESSAGE,
  adminActionError,
  adminActionSuccess,
  type AdminActionState,
} from "@/lib/admin/action-state";
import { runAdminAction, type AdminSupabaseClient } from "@/lib/admin/guard";
import { isValidScheduleId } from "@/lib/admin/schedules";
import { SALON_SETTINGS_ROW_ID, isValidTimeZone } from "@/lib/admin/settings";
import {
  describeTimeOffRange,
  readTimeOffFormText,
  readTimeOffFormValues,
  validateTimeOffValues,
  type TimeOffData,
  type TimeOffField,
  type TimeOffFieldErrors,
  type TimeOffValues,
} from "@/lib/admin/time-off";

const INVALID_REQUEST_MESSAGE = "طلب غير صالح.";
const VALIDATION_MESSAGE = "راجع الحقول وصحّح الأخطاء.";
const BARBER_NOT_FOUND_MESSAGE = "الحلاق غير موجود. حدّث الصفحة وحاول مرة أخرى.";
const ENTRY_NOT_FOUND_MESSAGE =
  "الإجازة غير موجودة أو لا تملك صلاحية تعديلها. حدّث الصفحة وحاول مرة أخرى.";
const SAVE_NOT_CONFIRMED_MESSAGE = "تعذّر تأكيد الحفظ. حدّث الصفحة وتحقق من الإجازات.";
const TIME_ZONE_UNAVAILABLE_MESSAGE =
  "تعذّرت قراءة المنطقة الزمنية للصالون. حاول مرة أخرى بعد قليل.";
const PAST_END_MESSAGE = "نهاية الإجازة مضت بالفعل. اختر فترة مستقبلية.";

type DbError = { code?: string; message?: string };

/** ترجمة أخطاء Postgres إلى رسائل عربية. التفاصيل التقنية في سجل الخادم فقط. */
function describeTimeOffDbError(error: DbError): string {
  if (error.code === "42501") return "ليست لديك صلاحية لتعديل إجازات الحلاقين.";
  if (error.code === "23514") return "إحدى القيم لا تطابق القيود في قاعدة البيانات.";
  if (error.code === "23503") return "الحلاق غير موجود.";
  if (error.message?.includes("barber_id_must_reference_a_barber")) {
    return "الحساب المختار ليس حلاقاً.";
  }
  return ADMIN_GENERIC_ERROR_MESSAGE;
}

function failure(
  message: string,
  values: TimeOffValues,
  fieldErrors: TimeOffFieldErrors = {},
) {
  return adminActionError(message, { fieldErrors, values });
}

/** المنطقة الزمنية الحالية للصالون من salon_settings، أو null عند الفشل. */
async function readSalonTimeZone(supabase: AdminSupabaseClient): Promise<string | null> {
  const { data, error } = await supabase
    .from("salon_settings")
    .select("timezone")
    .eq("id", SALON_SETTINGS_ROW_ID)
    .maybeSingle();

  if (error) {
    console.error("[admin/time-off] تعذّرت قراءة المنطقة الزمنية", error);
    return null;
  }

  const timeZone = (data as { timezone?: unknown } | null)?.timezone;
  return typeof timeZone === "string" && isValidTimeZone(timeZone) ? timeZone : null;
}

type OverlapResult =
  | { ok: true; overlap: { startMs: number; endMs: number } | null }
  | { ok: false; error: DbError };

/** أول إجازة أخرى للحلاق نفسه تتداخل مع الفترة (التلامس عند الطرف مسموح). */
async function findOverlappingTimeOff(
  supabase: AdminSupabaseClient,
  barberId: string,
  startsAt: string,
  endsAt: string,
  excludeId?: string,
): Promise<OverlapResult> {
  let query = supabase
    .from("barber_schedules")
    .select("id, off_starts_at, off_ends_at")
    .eq("barber_id", barberId)
    .eq("kind", "time_off")
    .lt("off_starts_at", endsAt)
    .gt("off_ends_at", startsAt);

  if (excludeId !== undefined) {
    query = query.neq("id", excludeId);
  }

  const { data, error } = await query.limit(1);
  if (error) return { ok: false, error };

  const first = Array.isArray(data)
    ? (data[0] as { off_starts_at?: unknown; off_ends_at?: unknown } | undefined)
    : undefined;
  if (!first) return { ok: true, overlap: null };

  const startMs =
    typeof first.off_starts_at === "string" ? Date.parse(first.off_starts_at) : Number.NaN;
  const endMs =
    typeof first.off_ends_at === "string" ? Date.parse(first.off_ends_at) : Number.NaN;

  if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
    return { ok: true, overlap: null };
  }
  return { ok: true, overlap: { startMs, endMs } };
}

/** عدد الحجوزات القائمة (booked أو arrived) التي تتقاطع مع الإجازة. الفشل يرجع 0 ويُسجَّل. */
async function countAffectedAppointments(
  supabase: AdminSupabaseClient,
  barberId: string,
  startsAt: string,
  endsAt: string,
): Promise<number> {
  const { count, error } = await supabase
    .from("appointments")
    .select("id", { count: "exact", head: true })
    .eq("barber_id", barberId)
    .in("status", ["booked", "arrived"])
    .lt("starts_at", endsAt)
    .gt("ends_at", startsAt);

  if (error) {
    console.error("[admin/time-off] تعذّر عدّ الحجوزات المتقاطعة", error);
    return 0;
  }
  return typeof count === "number" ? count : 0;
}

async function buildSuccessMessage(
  base: string,
  supabase: AdminSupabaseClient,
  barberId: string,
  data: TimeOffData,
): Promise<string> {
  const affected = await countAffectedAppointments(
    supabase,
    barberId,
    data.startsAt,
    data.endsAt,
  );
  if (affected === 0) return base;
  return `${base} تنبيه: عدد الحجوزات القائمة التي تتقاطع مع هذه الفترة: ${affected}. لم تُلغَ تلقائياً، فعالجها يدوياً.`;
}

/* ------------------------------------------------------------------ */
/* إضافة إجازة (للنموذج: useActionState)                                */
/* ------------------------------------------------------------------ */

export async function createTimeOffAction(
  _prevState: AdminActionState<TimeOffField>,
  formData: FormData,
): Promise<AdminActionState<TimeOffField>> {
  return runAdminAction(async ({ supabase }) => {
    const values = readTimeOffFormValues(formData);
    const barberId = readTimeOffFormText(formData, "barberId");

    if (!isValidScheduleId(barberId)) {
      return failure(INVALID_REQUEST_MESSAGE, values);
    }

    const timeZone = await readSalonTimeZone(supabase);
    if (timeZone === null) {
      return failure(TIME_ZONE_UNAVAILABLE_MESSAGE, values);
    }

    const validation = validateTimeOffValues(values, timeZone);
    if (!validation.ok) {
      return failure(VALIDATION_MESSAGE, values, validation.errors);
    }
    const data = validation.data;

    if (data.endMs <= Date.now()) {
      return failure(VALIDATION_MESSAGE, values, { endDate: PAST_END_MESSAGE });
    }

    // الحلاق موجود ودوره barber
    const { data: barber, error: barberError } = await supabase
      .from("profiles")
      .select("id")
      .eq("id", barberId)
      .eq("role", "barber")
      .maybeSingle();

    if (barberError) {
      console.error("[admin/time-off] تعذّرت قراءة الحلاق", barberError);
      return failure(describeTimeOffDbError(barberError), values);
    }
    if (!barber) {
      return failure(BARBER_NOT_FOUND_MESSAGE, values);
    }

    // منع تداخل الإجازات (قيد من التطبيق فقط، لا قيد مماثل في القاعدة)
    const overlapResult = await findOverlappingTimeOff(
      supabase,
      barberId,
      data.startsAt,
      data.endsAt,
    );
    if (!overlapResult.ok) {
      console.error("[admin/time-off] تعذّرت قراءة الإجازات الحالية", overlapResult.error);
      return failure(describeTimeOffDbError(overlapResult.error), values);
    }
    if (overlapResult.overlap) {
      return failure(
        `تتداخل هذه الإجازة مع إجازة أخرى لهذا الحلاق (${describeTimeOffRange(
          overlapResult.overlap.startMs,
          overlapResult.overlap.endMs,
          timeZone,
        )}).`,
        values,
      );
    }

    const { data: inserted, error: insertError } = await supabase
      .from("barber_schedules")
      .insert({
        barber_id: barberId,
        kind: "time_off",
        off_starts_at: data.startsAt,
        off_ends_at: data.endsAt,
        reason: data.reason,
      })
      .select("id");

    if (insertError) {
      console.error("[admin/time-off] تعذّر إدراج الإجازة", insertError);
      return failure(describeTimeOffDbError(insertError), values);
    }
    if (!Array.isArray(inserted) || inserted.length !== 1) {
      return failure(SAVE_NOT_CONFIRMED_MESSAGE, values);
    }

    return adminActionSuccess(
      await buildSuccessMessage("تمت إضافة الإجازة.", supabase, barberId, data),
      data.values,
    );
  });
}

/* ------------------------------------------------------------------ */
/* تعديل إجازة (للنموذج: useActionState)                                */
/* ------------------------------------------------------------------ */

export async function updateTimeOffAction(
  _prevState: AdminActionState<TimeOffField>,
  formData: FormData,
): Promise<AdminActionState<TimeOffField>> {
  return runAdminAction(async ({ supabase }) => {
    const values = readTimeOffFormValues(formData);
    const entryId = readTimeOffFormText(formData, "id");

    if (!isValidScheduleId(entryId)) {
      return failure(INVALID_REQUEST_MESSAGE, values);
    }

    const timeZone = await readSalonTimeZone(supabase);
    if (timeZone === null) {
      return failure(TIME_ZONE_UNAVAILABLE_MESSAGE, values);
    }

    const validation = validateTimeOffValues(values, timeZone);
    if (!validation.ok) {
      return failure(VALIDATION_MESSAGE, values, validation.errors);
    }
    const data = validation.data;

    if (data.endMs <= Date.now()) {
      return failure(VALIDATION_MESSAGE, values, { endDate: PAST_END_MESSAGE });
    }

    // الحلاق يُقرأ من القاعدة ولا يُؤخذ من النموذج
    const { data: currentRow, error: currentError } = await supabase
      .from("barber_schedules")
      .select("id, barber_id")
      .eq("id", entryId)
      .eq("kind", "time_off")
      .maybeSingle();

    if (currentError) {
      console.error("[admin/time-off] تعذّرت قراءة الإجازة", currentError);
      return failure(describeTimeOffDbError(currentError), values);
    }

    const barberId = (currentRow as { barber_id?: unknown } | null)?.barber_id;
    if (!isValidScheduleId(barberId)) {
      return failure(ENTRY_NOT_FOUND_MESSAGE, values);
    }

    const overlapResult = await findOverlappingTimeOff(
      supabase,
      barberId,
      data.startsAt,
      data.endsAt,
      entryId,
    );
    if (!overlapResult.ok) {
      console.error("[admin/time-off] تعذّرت قراءة الإجازات الحالية", overlapResult.error);
      return failure(describeTimeOffDbError(overlapResult.error), values);
    }
    if (overlapResult.overlap) {
      return failure(
        `تتداخل هذه الإجازة مع إجازة أخرى لهذا الحلاق (${describeTimeOffRange(
          overlapResult.overlap.startMs,
          overlapResult.overlap.endMs,
          timeZone,
        )}).`,
        values,
      );
    }

    const { data: updated, error: updateError } = await supabase
      .from("barber_schedules")
      .update({
        off_starts_at: data.startsAt,
        off_ends_at: data.endsAt,
        reason: data.reason,
        updated_at: new Date().toISOString(),
      })
      .eq("id", entryId)
      .eq("kind", "time_off")
      .select("id");

    if (updateError) {
      console.error("[admin/time-off] تعذّر تعديل الإجازة", updateError);
      return failure(describeTimeOffDbError(updateError), values);
    }
    // RLS قد تمنع التعديل بصمت بدون خطأ، فنتأكد أن صفاً واحداً تعدّل فعلاً
    if (!Array.isArray(updated) || updated.length !== 1) {
      return failure(ENTRY_NOT_FOUND_MESSAGE, values);
    }

    return adminActionSuccess(
      await buildSuccessMessage("تم حفظ التعديلات.", supabase, barberId, data),
      data.values,
    );
  });
}

/* ------------------------------------------------------------------ */
/* حذف إجازة (استدعاء مباشر من Client Component)                         */
/* ------------------------------------------------------------------ */

export async function deleteTimeOffAction(
  entryId: string,
): Promise<AdminActionState<TimeOffField>> {
  return runAdminAction(async ({ supabase }) => {
    if (!isValidScheduleId(entryId)) {
      return adminActionError(INVALID_REQUEST_MESSAGE);
    }

    const { data, error } = await supabase
      .from("barber_schedules")
      .delete()
      .eq("id", entryId)
      .eq("kind", "time_off")
      .select("id");

    if (error) {
      console.error("[admin/time-off] تعذّر حذف الإجازة", error);
      return adminActionError(describeTimeOffDbError(error));
    }

    if (!Array.isArray(data) || data.length !== 1) {
      return adminActionError(ENTRY_NOT_FOUND_MESSAGE);
    }

    return adminActionSuccess("تم حذف الإجازة.");
  });
}