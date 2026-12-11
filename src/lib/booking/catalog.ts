/**
 * بيانات الحجز المعروضة للزبون: الحلاقون من barbers_public، والخدمات المختارة ومجموعها.
 * نقي. computeBookingTotals تُستدعى على الخادم فقط لأنها تنسّق السعر بـ formatServicePrice.
 * المجموع للعرض فقط، والقاعدة تحسب الفعلي عند الحجز.
 */

import {
  formatServiceDuration,
  formatServicePrice,
  type ServiceItem,
} from "@/lib/admin/services";
import { isBookingId } from "@/lib/booking/selection";

export const BARBERS_PUBLIC_SELECT_COLUMNS = "id, full_name, avatar_url";

export const BARBER_NAME_FALLBACK = "حلاق";

export type BookableBarber = {
  id: string;
  name: string;
  avatarUrl: string | null;
};

export type BookingTotals = {
  count: number;
  durationMinutes: number;
  price: number;
  durationLabel: string;
  priceLabel: string;
};

export type BookingServiceSelection = {
  selected: ServiceItem[];
  missingCount: number;
};

function readHttpUrl(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();

  if (trimmed === "") {
    return null;
  }

  try {
    const url = new URL(trimmed);

    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

/** صف من barbers_public إلى BookableBarber، أو null إن كان غير سليم. */
export function parseBookableBarberRow(row: unknown): BookableBarber | null {
  if (typeof row !== "object" || row === null) {
    return null;
  }

  const record = row as Record<string, unknown>;
  const id = typeof record.id === "string" ? record.id.toLowerCase() : null;

  if (!isBookingId(id)) {
    return null;
  }

  const name =
    typeof record.full_name === "string" ? record.full_name.replace(/\s+/g, " ").trim() : "";

  return {
    id,
    name: name === "" ? BARBER_NAME_FALLBACK : name,
    avatarUrl: readHttpUrl(record.avatar_url),
  };
}

/** أول حرف من الاسم لدائرة الصورة البديلة. */
export function getBarberInitial(name: string): string {
  const first = Array.from(name.trim())[0];

  return first ?? "؟";
}

/** الخدمات المختارة بترتيب القائمة، وعدد المعرّفات التي لم تعد متاحة. */
export function selectBookingServices(
  catalog: readonly ServiceItem[],
  serviceIds: readonly string[],
): BookingServiceSelection {
  const wanted = new Set(serviceIds);
  const selected = catalog.filter((service) => wanted.has(service.id));

  return { selected, missingCount: wanted.size - selected.length };
}

/** مجموع المدة والسعر للعرض (خادم فقط). */
export function computeBookingTotals(
  services: readonly ServiceItem[],
  currency: string,
): BookingTotals {
  let durationMinutes = 0;
  let priceCents = 0;

  for (const service of services) {
    durationMinutes += service.durationMinutes;
    priceCents += Math.round(service.price * 100);
  }

  const price = priceCents / 100;

  return {
    count: services.length,
    durationMinutes,
    price,
    durationLabel: formatServiceDuration(durationMinutes),
    priceLabel: formatServicePrice(price, currency),
  };
}