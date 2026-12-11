import type { SupabaseClient } from "@supabase/supabase-js";
import { isUserRole, type AuthProfile } from "./types";

export type ProfileLookup =
  | { status: "ok"; profile: AuthProfile }
  | { status: "inactive"; profile: AuthProfile }
  | { status: "missing" }
  | { status: "error" };

/**
 * تقرأ دور المستخدم وحالة تفعيله من profiles بصلاحيات المستخدم نفسه (RLS تسمح له بقراءة ملفه).
 * أي قيمة غير true في is_active تُعامَل كحساب موقوف (الفشل يغلق الباب لا يفتحه).
 */
export async function fetchAuthProfile(
  supabase: SupabaseClient,
  userId: string,
): Promise<ProfileLookup> {
  const { data, error } = await supabase
    .from("profiles")
    .select("id, role, is_active")
    .eq("id", userId)
    .maybeSingle();

  if (error) {
    console.error("[auth] فشلت قراءة profiles:", error.message);
    return { status: "error" };
  }

  if (!data) {
    return { status: "missing" };
  }

  if (!isUserRole(data.role)) {
    console.error("[auth] قيمة role غير معروفة في profiles.");
    return { status: "error" };
  }

  const profile: AuthProfile = {
    id: String(data.id),
    role: data.role,
    isActive: data.is_active === true,
  };

  return profile.isActive ? { status: "ok", profile } : { status: "inactive", profile };
}