"use server";

import {
  runBarberAction,
  type BarberSupabaseClient,
} from "@/lib/barber/guard";
import {
  STATUS_ALREADY_MESSAGE,
  STATUS_CHANGED_MESSAGE,
  STATUS_ERROR_MESSAGES,
  STATUS_GENERIC_ERROR_MESSAGE,
  STATUS_INVALID_REQUEST_MESSAGE,
  STATUS_NOT_FOUND_MESSAGE,
  STATUS_SILENT_DENIAL_MESSAGE,
  STATUS_SUCCESS_MESSAGES,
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

type StatusLookup =
  | { kind: "found"; status: MyAppointmentStatus }
  | { kind: "missing" }
  | { kind: "error" };

/** يقرأ حالة موعد الحلاق الحالية (barber_id = المستخدم) بجلسته وتحت RLS. */
async function lookupAppointmentStatus(
  supabase: BarberSupabaseClient,
  appointmentId: string,
  barberId: string,
): Promise<StatusLookup> {
  const { data, error } = await supabase
    .from("appointments")
    .select("id, status")
    .eq("id", appointmentId)
    .eq("barber_id", barberId)
    .maybeSingle();

  if (error) {
    console.error("[barber-status] تعذّرت قراءة الموعد", {
      appointmentId,
      code: error.code,
      message: error.message,
    });
    return { kind: "error" };
  }

  if (!data) return { kind: "missing" };

  const row = data as unknown as { status?: unknown };
  if (!isMyAppointmentStatus(row.status)) {
    console.error("[barber-status] حالة موعد غير معروفة", {
      appointmentId,
      status: row.status,
    });
    return { kind: "error" };
  }

  return { kind: "found", status: row.status };
}

/**
 * يغيّر حالة موعد للحلاق (5C). الانتقالات المسموحة فقط، وتُكتب `status` وحدها
 * بشرط أن تكون الحالة ما زالت كما قُرئت، ويُتحقق من تعدّل صف واحد
 * (لأن RLS قد تمنع التعديل بصمت). القاعدة الحكم النهائي.
 */
export async function updateAppointmentStatusAction(
  appointmentId: string,
  nextStatus: string,
): Promise<BarberStatusResult> {
  return runBarberAction(async ({ userId, supabase }) => {
    if (
      typeof appointmentId !== "string" ||
      !isBookingId(appointmentId) ||
      !isBarberStatusTarget(nextStatus)
    ) {
      return statusError(STATUS_INVALID_REQUEST_MESSAGE);
    }

    const current = await lookupAppointmentStatus(
      supabase,
      appointmentId,
      userId,
    );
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
          ? STATUS_ERROR_MESSAGES.appointment_finalized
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
      console.error("[barber-status] تعذّر تحديث الحالة", {
        appointmentId,
        from,
        to: nextStatus,
        code: error.code,
        message: error.message,
      });
      return statusError(getStatusErrorMessage(error));
    }

    const updatedCount = Array.isArray(updated) ? updated.length : 0;

    if (updatedCount === 1) {
      return statusSuccess(STATUS_SUCCESS_MESSAGES[nextStatus]);
    }

    if (updatedCount > 1) {
      console.error("[barber-status] تعدّل أكثر من صف", {
        appointmentId,
        updatedCount,
      });
      return statusError(STATUS_GENERIC_ERROR_MESSAGE);
    }

    // لم يتعدّل أي صف: إما تغيّرت الحالة بين القراءة والكتابة، أو رفضت RLS التعديل بصمت.
    const after = await lookupAppointmentStatus(supabase, appointmentId, userId);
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
      "[barber-status] لم يتعدّل أي صف رغم أن الحالة لم تتغيّر (يُرجَّح رفض RLS بصمت)",
      { appointmentId, from, to: nextStatus },
    );
    return statusError(STATUS_SILENT_DENIAL_MESSAGE);
  });
}