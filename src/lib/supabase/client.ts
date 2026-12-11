import { createBrowserClient } from "@supabase/ssr";

import { getSupabaseEnv } from "@/lib/supabase/env";

/**
 * عميل Supabase للمتصفح.
 * يُستخدم داخل Client Components فقط (الملفات التي تبدأ بـ "use client"):
 * مثل نماذج الدخول والأزرار التفاعلية.
 *
 * داخل المتصفح تُعيد المكتبة نفس النسخة في كل استدعاء، فلا مشكلة من استدعائه أكثر من مرة.
 */
export function createClient() {
  const { url, publishableKey } = getSupabaseEnv();
  return createBrowserClient(url, publishableKey);
}
