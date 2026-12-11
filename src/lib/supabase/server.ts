import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

import { getSupabaseEnv } from "@/lib/supabase/env";

/**
 * عميل Supabase للخادم.
 * يُستخدم داخل Server Components وServer Actions وRoute Handlers.
 *
 * أنشئ نسخة جديدة في كل طلب ولا تخزّنها في متغير عام (global)،
 * لأنها مرتبطة بكوكيز المستخدم الحالي.
 *
 * ملاحظة: cookies() في Next.js 15 و16 دالة غير متزامنة، ولذلك الدالة async
 * ويجب استدعاؤها هكذا: const supabase = await createClient();
 */
export async function createClient() {
  const { url, publishableKey } = getSupabaseEnv();
  const cookieStore = await cookies();

  return createServerClient(url, publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Server Components لا تستطيع كتابة الكوكيز، فيُتجاهل الخطأ هنا.
          // تحديث الجلسة سيتولاه ملف proxy.ts الذي نضيفه في خطوة المصادقة (2B).
        }
      },
    },
  });
}
