import {
  SERVICES_SELECT_COLUMNS,
  parseServiceRow,
  type ServiceItem,
} from "@/lib/admin/services";
import {
  BARBERS_PUBLIC_SELECT_COLUMNS,
  parseBookableBarberRow,
  type BookableBarber,
} from "@/lib/booking/catalog";
import { createClient } from "@/lib/supabase/server";

/**
 * بيانات الصفحة العامة (4H): الخدمات المفعّلة والحلاقون الفعّالون.
 * القيمة null تعني فشل قراءة ذلك القسم (فتظهر رسالة في قسمه فقط).
 */
export type PublicCatalog = {
  services: ServiceItem[] | null;
  barbers: BookableBarber[] | null;
};

export async function loadPublicCatalog(currency: string): Promise<PublicCatalog> {
  const supabase = await createClient();

  const [servicesResult, barbersResult] = await Promise.all([
    // الشرط is_active صريح لأن المدير (إن زار الصفحة) يقرأ كل الخدمات بحكم RLS.
    supabase
      .from("services")
      .select(SERVICES_SELECT_COLUMNS)
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true })
      .order("id", { ascending: true }),
    supabase
      .from("barbers_public")
      .select(BARBERS_PUBLIC_SELECT_COLUMNS)
      .order("full_name", { ascending: true })
      .order("id", { ascending: true }),
  ]);

  let services: ServiceItem[] | null = null;
  if (servicesResult.error) {
    console.error(
      "loadPublicCatalog services failed:",
      servicesResult.error.code,
      servicesResult.error.message
    );
  } else {
    const rows: unknown[] = Array.isArray(servicesResult.data)
      ? servicesResult.data
      : [];
    services = [];
    let skipped = 0;
    for (const row of rows) {
      const service = parseServiceRow(row, currency);
      if (service) services.push(service);
      else skipped += 1;
    }
    if (skipped > 0) {
      console.error(`loadPublicCatalog: skipped ${skipped} invalid service row(s)`);
    }
  }

  let barbers: BookableBarber[] | null = null;
  if (barbersResult.error) {
    console.error(
      "loadPublicCatalog barbers failed:",
      barbersResult.error.code,
      barbersResult.error.message
    );
  } else {
    const rows: unknown[] = Array.isArray(barbersResult.data)
      ? barbersResult.data
      : [];
    barbers = [];
    let skipped = 0;
    for (const row of rows) {
      const barber = parseBookableBarberRow(row);
      if (barber) barbers.push(barber);
      else skipped += 1;
    }
    if (skipped > 0) {
      console.error(`loadPublicCatalog: skipped ${skipped} invalid barber row(s)`);
    }
  }

  return { services, barbers };
}