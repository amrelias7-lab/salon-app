// عميل Supabase بصلاحيات service_role.
// للخادم فقط: يُستورد من Server Actions الإدارية حصراً، وبعد أن يتحقق
// runAdminAction أن المستدعي مدير. لا يُستورد من أي Client Component.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseEnv } from "@/lib/supabase/env";

const SECRET_KEY_PREFIX = "sb_secret_";
const PUBLISHABLE_KEY_PREFIX = "sb_publishable_";
const LEGACY_JWT_PREFIX = "eyJ";

/** يقرأ حقل role من مفتاح JWT القديم دون التحقق من توقيعه (لكشف الخطأ فقط). */
function readLegacyKeyRole(key: string): string | null {
  const parts = key.split(".");
  if (parts.length !== 3) return null;
  try {
    const payload = JSON.parse(
      Buffer.from(parts[1], "base64url").toString("utf8"),
    ) as { role?: unknown };
    return typeof payload.role === "string" ? payload.role : null;
  } catch {
    return null;
  }
}

export function createAdminClient(): SupabaseClient {
  if (typeof window !== "undefined") {
    throw new Error("createAdminClient يُستدعى على الخادم فقط.");
  }

  const { url, publishableKey } = getSupabaseEnv();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!key) {
    throw new Error(
      "المتغير SUPABASE_SERVICE_ROLE_KEY غير موجود في .env.local. أضِفه (للخادم فقط) وأعد تشغيل الخادم.",
    );
  }

  if (key === publishableKey || key.startsWith(PUBLISHABLE_KEY_PREFIX)) {
    throw new Error(
      "قيمة SUPABASE_SERVICE_ROLE_KEY هي المفتاح العام (publishable/anon). ضع المفتاح السري (secret أو service_role).",
    );
  }

  if (key.startsWith(LEGACY_JWT_PREFIX)) {
    if (readLegacyKeyRole(key) !== "service_role") {
      throw new Error(
        "قيمة SUPABASE_SERVICE_ROLE_KEY ليست مفتاح service_role.",
      );
    }
  } else if (!key.startsWith(SECRET_KEY_PREFIX)) {
    throw new Error(
      "قيمة SUPABASE_SERVICE_ROLE_KEY لا تبدو مفتاحاً سرياً صالحاً (يبدأ بـ sb_secret_ أو هو مفتاح service_role القديم).",
    );
  }

  return createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });
}