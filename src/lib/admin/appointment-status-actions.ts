"use server";

import { runAdminAction, type AdminSupabaseClient } from "@/lib/admin/guard";
import {
  STATUS_ALREADY_MESSAGE,
  STATUS_CHANGED_MESSAGE,
  STATUS_ERROR_MESSAGES,
  STATUS_GENERIC_ERROR_MESSAGE,
  STATUS_INVALID_REQUEST_MESSAGE,
  STATUS_NOT_FOUND_MESSAGE,
  STATUS_SILENT_DENIAL_MESSAGE,
  STATUS_SUCCESS_MESSAGES,
  getStatusErrorCode,
  getStatusErrorMessage,
  statusError,
  statusSuccess,
  type BarberStatusResult,
} from "@/lib/barber/status-errors";
import {
  isAllowedBarberTransition,
  isBarberStatusTarget,
  isFinalAppointmentStatus,
} from "@/lib/barber/status-transitions";
import {
  isMyAppointmentStatus,
  type MyAppointmentStatus,
} from "@/lib/booking/my-appointments";
import { isBookingId } from "@/lib/booking/selection";

/** رسالة status-errors.ts لهذه الحالة تذكر «لوحة الحلاق»، وهذا بديلها للمدير. */
const ADMIN_STATUS_FINALIZED_MESSAGE =
  "هذا الموعد وصل إلى حالة نهائية ولا يمكن تغييرها من التطبيق.";

type StatusLookup =
  | { kind: "found"; status: MyAppointmentStatus }
  | { kind: "missing" }
  | { kind: "error" };

function getAdminStatusErrorMessage(error: unknown): string {
  return getStatusErrorCode(error) === "appointment_finalized"
    ? ADMIN_STATUS_FINALIZED_MESSAGE
    : getStatusErrorMessage(error);
}

/** يقرأ حالة الموعد الحالية بجلسة المدير وتحت RLS (لأي حلاق). */
async function lookupAppointmentStatus(
  supabase: AdminSupabaseClient,
  appointmentId: string,
): Promise<StatusLookup> {
  const { data, error } = await supabase
    .from("appointments")
    .select("id, status")
    .eq("id", appointmentId)
    .maybeSingle();

  if (error) {
    console.error("[admin/appointment-status] تعذّرت قراءة الموعد", {
      appointmentId,
      code: error.code,
      message: error.message,
    });
    return { kind: "error" };
  }

  if (!data) return { kind: "missing" };

  const row = data as unknown as { status?: unknown };
  if (!isMyAppointmentStatus(row.status)) {
    console.error("[admin/appointment-status] حالة موعد غير معروفة", {
      appointmentId,
      status: row.status,
    });
    return { kind: "error" };
  }

  return { kind: "found", status: row.status };
}

/**
 * يغيّر حالة موعد من لوحة المدير (6B). القاعدة تسمح للمدير بتغيير الحالات
 * النهائية، لذلك يقوم المنع هنا على فحص الانتقال وعلى شرط الحالة الحالية
 * في التحديث. تُكتب `status` وحدها، وعدّاد الغياب تتولاه القاعدة.
 */
export async function updateAdminAppointmentStatusAction(
  appointmentId: string,
  nextStatus: string,
): Promise<BarberStatusResult> {
  return runAdminAction(async ({ supabase }) => {
    if (
      typeof appointmentId !== "string" ||
      !isBookingId(appointmentId) ||
      !isBarberStatusTarget(nextStatus)
    ) {
      return statusError(STATUS_INVALID_REQUEST_MESSAGE);
    }

    const current = await lookupAppointmentStatus(supabase, appointmentId);
    if (current.kind === "error") {
      return statusError(STATUS_GENERIC_ERROR_MESSAGE);
    }
    if (current.kind === "missing") {
      return statusError(STATUS_NOT_FOUND_MESSAGE);
    }

    const from = current.status;
    if (from === nextStatus) return statusSuccess(STATUS_ALREADY_MESSAGE);

    if (!isAllowedBarberTransition(from, nextStatus)) {
      return statusError(
        isFinalAppointmentStatus(from)
          ? ADMIN_STATUS_FINALIZED_MESSAGE
          : STATUS_ERROR_MESSAGES.invalid_status_transition,
      );
    }

    const { data: updated, error } = await supabase
      .from("appointments")
      .update({ status: nextStatus })
      .eq("id", appointmentId)
      .eq("status", from)
      .select("id");

    if (error) {
      console.error("[admin/appointment-status] تعذّر تحديث الحالة", {
        appointmentId,
        from,
        to: nextStatus,
        code: error.code,
        message: error.message,
      });
      return statusError(getAdminStatusErrorMessage(error));
    }

    const updatedCount = Array.isArray(updated) ? updated.length : 0;

    if (updatedCount === 1) {
      return statusSuccess(STATUS_SUCCESS_MESSAGES[nextStatus]);
    }

    if (updatedCount > 1) {
      console.error("[admin/appointment-status] تعدّل أكثر من صف", {
        appointmentId,
        updatedCount,
      });
      return statusError(STATUS_GENERIC_ERROR_MESSAGE);
    }

    // لم يتعدّل أي صف: إما تغيّرت الحالة بين القراءة والكتابة، أو رفضت RLS التعديل بصمت.
    const after = await lookupAppointmentStatus(supabase, appointmentId);
    if (after.kind === "error") {
      return statusError(STATUS_GENERIC_ERROR_MESSAGE);
    }
    if (after.kind === "missing") {
      return statusError(STATUS_NOT_FOUND_MESSAGE);
    }
    if (after.status === nextStatus) {
      return statusSuccess(STATUS_ALREADY_MESSAGE);
    }
    if (after.status !== from) {
      return statusError(STATUS_CHANGED_MESSAGE);
    }

    console.error(
      "[admin/appointment-status] لم يتعدّل أي صف رغم أن الحالة لم تتغيّر (يُرجَّح رفض RLS بصمت)",
      { appointmentId, from, to: nextStatus },
    );
    return statusError(STATUS_SILENT_DENIAL_MESSAGE);
  });
}