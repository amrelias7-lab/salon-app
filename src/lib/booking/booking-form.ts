/**
 * حالة نموذج تأكيد الحجز وقواعد الملاحظة.
 * ملف مستقل لأن ملف "use server" لا يصدّر إلا دوالاً async. نقي: يصلح للخادم والمتصفح.
 */

import type { BookingErrorCode } from "@/lib/booking/errors";

export const BOOKING_FORM_FIELDS = {
  notes: "notes",
} as const;

export const BOOKING_NOTES_MAX_LENGTH = 300;

const RAW_NOTES_MAX_LENGTH = 2000;

export type BookingActionState = {
  status: "idle" | "error";
  message: string | null;
  code: BookingErrorCode | null;
  reloadSlots: boolean;
  notesError: string | null;
  notes: string;
};

export const INITIAL_BOOKING_ACTION_STATE: BookingActionState = {
  status: "idle",
  message: null,
  code: null,
  reloadSlots: false,
  notesError: null,
  notes: "",
};

function stripControlCharacters(value: string): string {
  let result = "";

  for (const char of value) {
    const code = char.codePointAt(0) ?? 0;

    if (char === "\n" || (code >= 0x20 && code !== 0x7f)) {
      result += char;
    }
  }

  return result;
}

/** تنظيف الملاحظة: أسطر موحّدة، بلا محارف تحكم، بلا أسطر فارغة متتالية، ومقصوصة. */
export function cleanBookingNotes(input: unknown): string {
  if (typeof input !== "string") {
    return "";
  }

  const normalized = input
    .slice(0, RAW_NOTES_MAX_LENGTH)
    .replace(/\r\n?/g, "\n")
    .replace(/\t/g, " ");

  return stripControlCharacters(normalized)
    .replace(/[ ]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** رسالة عربية إن تجاوزت الملاحظة الحد، وإلا null. */
export function validateBookingNotes(notes: string): string | null {
  return Array.from(notes).length > BOOKING_NOTES_MAX_LENGTH
    ? `الملاحظة لا تتجاوز ${BOOKING_NOTES_MAX_LENGTH} حرف.`
    : null;
}

export function bookingActionError(
  message: string,
  options: {
    code?: BookingErrorCode | null;
    reloadSlots?: boolean;
    notesError?: string | null;
    notes?: string;
  } = {},
): BookingActionState {
  return {
    status: "error",
    message,
    code: options.code ?? null,
    reloadSlots: options.reloadSlots ?? false,
    notesError: options.notesError ?? null,
    notes: options.notes ?? "",
  };
}