"use server";

import { redirect } from "next/navigation";

import { ROLE_HOME } from "@/lib/auth/routes";
import { runBarberAction } from "@/lib/barber/guard";
import {
  WALK_IN_CUSTOMER_NAME,
  WALK_IN_INVALID_REQUEST_MESSAGE,
  WALK_IN_SLOT_GONE_MESSAGE,
  walkInActionError,
  type WalkInActionState,
} from "@/lib/barber/walk-in";
import { loadWalkInAvailability } from "@/lib/barber/walk-in.server";
import {
  BOOKING_ERROR_MESSAGES,
  BOOKING_GENERIC_ERROR_MESSAGE,
  getBookingErrorCode,
} from "@/lib/booking/errors";
import {
  BOOKING_PARAMS,
  parseBookingParams,
  type BookingSearchParams,
} from "@/lib/booking/selection";
import { computeAvailableSlots } from "@/lib/booking/slots";

type WalkInOutcome = { kind: "booked" } | { kind: "error"; state: WalkInActionState };

function readFormValues(formData: FormData, name: string): string[] {
  return formData.getAll(name).filter((value): value is string => typeof value === "string");
}

function readWalkInFormParams(formData: FormData): BookingSearchParams {
  return {
    [BOOKING_PARAMS.service]: readFormValues(formData, BOOKING_PARAMS.service),
    [BOOKING_PARAMS.time]: readFormValues(formData, BOOKING_PARAMS.time)[0],
  };
}

/** مجموع مدد الخدمات المقروءة، أو null إن اختلف عددها عن المطلوب أو كان صف غير سليم. */
function sumServiceDurations(rows: unknown, expectedCount: number): number | null {
  if (!Array.isArray(rows) || rows.length !== expectedCount) {
    return null;
  }

  let total = 0;

  for (const row of rows) {
    if (typeof row !== "object" || row === null) {
      return null;
    }

    const minutes = (row as { duration_minutes?: unknown }).duration_minutes;

    if (typeof minutes !== "number" || !Number.isInteger(minutes) || minutes <= 0) {
      return null;
    }

    total += minutes;
  }

  return total;
}

export async function createWalkInAppointmentAction(
  _previousState: WalkInActionState,
  formData: FormData,
): Promise<WalkInActionState> {
  const outcome = await runBarberAction<WalkInOutcome>(async ({ userId, supabase }) => {
    const params = parseBookingParams(readWalkInFormParams(formData));

    if (
      params.hasInvalidServiceParam ||
      params.hasInvalidTimeParam ||
      params.serviceIds.length === 0 ||
      params.time === null
    ) {
      return { kind: "error", state: walkInActionError(WALK_IN_INVALID_REQUEST_MESSAGE) };
    }

    const servicesResult = await supabase
      .from("services")
      .select("id, duration_minutes")
      .in("id", params.serviceIds)
      .eq("is_active", true);

    if (servicesResult.error) {
      console.error("[barber/walk-in] تعذّرت قراءة الخدمات قبل الحجز", {
        code: servicesResult.error.code,
      });

      return { kind: "error", state: walkInActionError(BOOKING_GENERIC_ERROR_MESSAGE) };
    }

    const durationMinutes = sumServiceDurations(servicesResult.data, params.serviceIds.length);

    if (durationMinutes === null) {
      return {
        kind: "error",
        state: walkInActionError(BOOKING_ERROR_MESSAGES.service_not_available),
      };
    }

    // Server Action: يعمل وقت الطلب، فقراءة الوقت الحالي مباشرة سليمة هنا.
    const nowMs = Date.now();
    const loaded = await loadWalkInAvailability(supabase, userId, nowMs);

    if (!loaded.ok) {
      return { kind: "error", state: walkInActionError(BOOKING_GENERIC_ERROR_MESSAGE) };
    }

    // القاعدة لا تفحص الوقت في الحجز المباشر، فالتحقق هنا: لا يُحجز إلا وقت موجود في قائمة اليوم.
    const slot = computeAvailableSlots(
      loaded.today,
      durationMinutes,
      loaded.rules,
      loaded.availability,
      nowMs,
    ).find((candidate) => candidate.startMinutes === params.time);

    if (slot === undefined) {
      return { kind: "error", state: walkInActionError(WALK_IN_SLOT_GONE_MESSAGE) };
    }

    // p_client_id وp_customer_phone وp_notes تبقى على قيمها الافتراضية (null): حجز باسم ثابت فقط.
    const { error } = await supabase.rpc("book_appointment", {
      p_barber_id: userId,
      p_starts_at: slot.startIso,
      p_service_ids: params.serviceIds,
      p_customer_name: WALK_IN_CUSTOMER_NAME,
    });

    if (error) {
      const code = getBookingErrorCode(error);

      if (code === null) {
        console.error("[barber/walk-in] فشل الحجز برمز غير معروف", {
          code: error.code,
          message: error.message,
        });
      }

      return {
        kind: "error",
        state: walkInActionError(
          code === null ? BOOKING_GENERIC_ERROR_MESSAGE : BOOKING_ERROR_MESSAGES[code],
        ),
      };
    }

    return { kind: "booked" };
  });

  if (outcome.kind === "error") {
    return outcome.state;
  }

  redirect(ROLE_HOME.barber);
}