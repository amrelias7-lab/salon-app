"use server";

import { redirect } from "next/navigation";

import { isValidTimeZone, SALON_SETTINGS_ROW_ID } from "@/lib/admin/settings";
import { buildAppointmentHref } from "@/lib/booking/appointment-view";
import {
  BOOKING_FORM_FIELDS,
  bookingActionError,
  cleanBookingNotes,
  validateBookingNotes,
  type BookingActionState,
} from "@/lib/booking/booking-form";
import {
  BOOKING_ERROR_MESSAGES,
  BOOKING_GENERIC_ERROR_MESSAGE,
  getBookingErrorCode,
  shouldReloadSlots,
} from "@/lib/booking/errors";
import {
  BOOKING_PARAMS,
  isBookingId,
  parseBookingParams,
  type BookingSearchParams,
} from "@/lib/booking/selection";
import { runClientAction } from "@/lib/client/guard";
import { formatDateParts, utcToZonedParts, zonedPartsToUtc } from "@/lib/time-zone";

type BookingOutcome =
  | { kind: "booked"; appointmentId: string }
  | { kind: "error"; state: BookingActionState };

function readFormValues(formData: FormData, name: string): string[] {
  return formData.getAll(name).filter((value): value is string => typeof value === "string");
}

function readBookingFormParams(formData: FormData): BookingSearchParams {
  return {
    [BOOKING_PARAMS.service]: readFormValues(formData, BOOKING_PARAMS.service),
    [BOOKING_PARAMS.barber]: readFormValues(formData, BOOKING_PARAMS.barber)[0],
    [BOOKING_PARAMS.date]: readFormValues(formData, BOOKING_PARAMS.date)[0],
    [BOOKING_PARAMS.time]: readFormValues(formData, BOOKING_PARAMS.time)[0],
  };
}

/** التاريخ والوقت بتوقيت الصالون إلى لحظة UTC، مع فحص ذهاب وإياب يرفض الوقت غير الموجود أو المزاح. */
function resolveStartMs(date: string, minutes: number, timeZone: string): number | null {
  const parts = date.split("-").map(Number);
  const year = parts[0];
  const month = parts[1];
  const day = parts[2];

  if (
    year === undefined ||
    month === undefined ||
    day === undefined ||
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day)
  ) {
    return null;
  }

  const resolved = zonedPartsToUtc(
    { year, month, day, hour: Math.floor(minutes / 60), minute: minutes % 60 },
    timeZone,
  );

  if (!resolved.exists) {
    return null;
  }

  const local = utcToZonedParts(resolved.ms, timeZone);
  const sameDate =
    formatDateParts({ year: local.year, month: local.month, day: local.day }) === date;
  const sameTime = local.hour * 60 + local.minute === minutes;

  return sameDate && sameTime ? resolved.ms : null;
}

export async function bookAppointmentAction(
  _previousState: BookingActionState,
  formData: FormData,
): Promise<BookingActionState> {
  const outcome = await runClientAction<BookingOutcome>(async ({ supabase }) => {
    const notes = cleanBookingNotes(formData.get(BOOKING_FORM_FIELDS.notes));
    const notesError = validateBookingNotes(notes);

    if (notesError) {
      return { kind: "error", state: bookingActionError(notesError, { notesError, notes }) };
    }

    const params = parseBookingParams(readBookingFormParams(formData));

    if (
      params.hasInvalidServiceParam ||
      params.hasInvalidBarberParam ||
      params.hasInvalidDateParam ||
      params.hasInvalidTimeParam ||
      params.serviceIds.length === 0 ||
      params.barberId === null ||
      params.date === null ||
      params.time === null
    ) {
      return {
        kind: "error",
        state: bookingActionError("بيانات الحجز غير مكتملة. ابدأ الحجز من جديد.", { notes }),
      };
    }

    const settingsResult = await supabase
      .from("salon_settings")
      .select("timezone")
      .eq("id", SALON_SETTINGS_ROW_ID)
      .maybeSingle();

    const rawTimeZone: unknown = settingsResult.data?.timezone;
    const timeZone =
      typeof rawTimeZone === "string" && isValidTimeZone(rawTimeZone) ? rawTimeZone : null;

    if (settingsResult.error || timeZone === null) {
      console.error("[client/booking] تعذّرت قراءة المنطقة الزمنية قبل الحجز", {
        code: settingsResult.error?.code ?? null,
      });

      return {
        kind: "error",
        state: bookingActionError(BOOKING_GENERIC_ERROR_MESSAGE, { notes }),
      };
    }

    const startMs = resolveStartMs(params.date, params.time, timeZone);

    if (startMs === null) {
      return {
        kind: "error",
        state: bookingActionError(BOOKING_ERROR_MESSAGES.invalid_slot, {
          code: "invalid_slot",
          reloadSlots: true,
          notes,
        }),
      };
    }

    const { data, error } = await supabase.rpc("book_appointment", {
      p_barber_id: params.barberId,
      p_starts_at: new Date(startMs).toISOString(),
      p_service_ids: params.serviceIds,
      p_notes: notes === "" ? null : notes,
    });

    if (error) {
      const code = getBookingErrorCode(error);

      if (code === null) {
        console.error("[client/booking] فشل الحجز برمز غير معروف", {
          code: error.code,
          message: error.message,
        });
      }

      return {
        kind: "error",
        state: bookingActionError(
          code === null ? BOOKING_GENERIC_ERROR_MESSAGE : BOOKING_ERROR_MESSAGES[code],
          { code, reloadSlots: code !== null && shouldReloadSlots(code), notes },
        ),
      };
    }

    const appointmentId = typeof data === "string" ? data.toLowerCase() : null;

    if (!isBookingId(appointmentId)) {
      console.error("[client/booking] نجح الحجز لكن المعرّف المرجَع غير متوقع");

      return {
        kind: "error",
        state: bookingActionError(
          "أُرسل الحجز لكن تعذّر عرض تفاصيله. لا تكرر الحجز، وتواصل مع الصالون للتأكد.",
          { notes },
        ),
      };
    }

    return { kind: "booked", appointmentId };
  });

  if (outcome.kind === "error") {
    return outcome.state;
  }

  redirect(buildAppointmentHref(outcome.appointmentId, { isNew: true }));
}