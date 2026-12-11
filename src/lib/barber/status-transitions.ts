import type { MyAppointmentStatus } from "@/lib/booking/my-appointments";

/**
 * انتقالات حالة الموعد المسموحة للحلاق (5C، القسم 1 من المرجع):
 * booked ← arrived أو no_show أو cancelled، وarrived ← completed أو cancelled.
 * الحالات النهائية (completed وno_show وcancelled) لا يغيّرها إلا المدير.
 * نقي: تستعمله الواجهة والـ Server Action معاً.
 */

export const BARBER_STATUS_TARGETS = [
  "arrived",
  "completed",
  "no_show",
  "cancelled",
] as const;

export type BarberStatusTarget = (typeof BARBER_STATUS_TARGETS)[number];

/** الترتيب داخل كل مصفوفة هو ترتيب ظهور الأزرار. */
const BARBER_STATUS_TRANSITIONS: Record<
  MyAppointmentStatus,
  readonly BarberStatusTarget[]
> = {
  booked: ["arrived", "no_show", "cancelled"],
  arrived: ["completed", "cancelled"],
  completed: [],
  no_show: [],
  cancelled: [],
};

/** الإجراءات التي تحتاج تأكيداً داخل البطاقة (قرار 3). */
const CONFIRMATION_TARGETS: readonly BarberStatusTarget[] = [
  "no_show",
  "cancelled",
];

export function isBarberStatusTarget(
  value: unknown,
): value is BarberStatusTarget {
  return (
    typeof value === "string" &&
    (BARBER_STATUS_TARGETS as readonly string[]).includes(value)
  );
}

export function getAllowedBarberTransitions(
  from: MyAppointmentStatus,
): readonly BarberStatusTarget[] {
  return BARBER_STATUS_TRANSITIONS[from];
}

export function isAllowedBarberTransition(
  from: MyAppointmentStatus,
  to: BarberStatusTarget,
): boolean {
  return BARBER_STATUS_TRANSITIONS[from].includes(to);
}

/** الحالة النهائية: لا انتقال منها للحلاق. */
export function isFinalAppointmentStatus(status: MyAppointmentStatus): boolean {
  return BARBER_STATUS_TRANSITIONS[status].length === 0;
}

export function requiresStatusConfirmation(target: BarberStatusTarget): boolean {
  return CONFIRMATION_TARGETS.includes(target);
}

/**
 * الأزرار الظاهرة على البطاقة (قرار 4): كل الانتقالات المسموحة،
 * ما عدا «لم يحضر» فلا يظهر قبل بدء الموعد. لا قيد زمني على غيره،
 * فأزرار الموعد المنتهي (booked أو arrived الذي مضى وقته) تبقى ظاهرة.
 */
export function getVisibleBarberActions(
  status: MyAppointmentStatus,
  hasStarted: boolean,
): BarberStatusTarget[] {
  return BARBER_STATUS_TRANSITIONS[status].filter(
    (target) => target !== "no_show" || hasStarted,
  );
}