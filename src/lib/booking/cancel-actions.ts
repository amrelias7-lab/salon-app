"use server";

import {
  CANCEL_ALREADY_MESSAGE,
  CANCEL_INVALID_REQUEST_MESSAGE,
  CANCEL_NOT_CANCELLABLE_MESSAGE,
  CANCEL_NOT_CONFIRMED_MESSAGE,
  CANCEL_NOT_FOUND_MESSAGE,
  CANCEL_SUCCESS_MESSAGE,
  cancelError,
  cancelSuccess,
  getCancelErrorMessage,
  type CancelAppointmentResult,
} from "@/lib/booking/cancel-errors";
import { isBookingId } from "@/lib/booking/selection";
import { runClientAction } from "@/lib/client/guard";

/**
 * يلغي حجزاً للزبون الحالي (يُستدعى مباشرة من Client Component).
 * يحدّث `status = 'cancelled'` فقط. مهلة الإلغاء وانتقالات الحالة
 * تفرضها القاعدة (triggers الحماية وRLS)، والرفض يُترجم برسالة عربية.
 */
export async function cancelAppointmentAction(
  appointmentId: string
): Promise<CancelAppointmentResult> {
  return runClientAction(
    async ({ userId, supabase }): Promise<CancelAppointmentResult> => {
      if (typeof appointmentId !== "string" || !isBookingId(appointmentId)) {
        return cancelError(CANCEL_INVALID_REQUEST_MESSAGE);
      }

      // قراءة مسبقة للتمييز بين: غير موجود، وملغى، وغير قابل للإلغاء.
      const { data: current, error: readError } = await supabase
        .from("appointments")
        .select("id, status")
        .eq("id", appointmentId)
        .eq("client_id", userId)
        .maybeSingle();

      if (readError) {
        console.error(
          "cancelAppointmentAction read failed:",
          readError.code,
          readError.message
        );
        return cancelError(getCancelErrorMessage(readError));
      }

      if (!current) return cancelError(CANCEL_NOT_FOUND_MESSAGE);
      if (current.status === "cancelled") {
        return cancelSuccess(CANCEL_ALREADY_MESSAGE);
      }
      if (current.status !== "booked") {
        return cancelError(CANCEL_NOT_CANCELLABLE_MESSAGE);
      }

      const { data: updated, error: updateError } = await supabase
        .from("appointments")
        .update({ status: "cancelled" })
        .eq("id", appointmentId)
        .eq("client_id", userId)
        .eq("status", "booked")
        .select("id");

      if (updateError) {
        console.error(
          "cancelAppointmentAction update failed:",
          updateError.code,
          updateError.message
        );
        return cancelError(getCancelErrorMessage(updateError));
      }

      // RLS قد تمنع التعديل بصمت (بدون خطأ)، فنتحقق أن صفاً واحداً تعدّل.
      if (!updated || updated.length !== 1) {
        return cancelError(CANCEL_NOT_CONFIRMED_MESSAGE);
      }

      return cancelSuccess(CANCEL_SUCCESS_MESSAGE);
    }
  );
}