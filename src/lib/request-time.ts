import { connection } from "next/server";

/**
 * اللحظة الحالية للطلب بالمللي ثانية (خادم فقط).
 *
 * تستدعي connection() أولاً، فتُعلم Next.js أن ما بعدها يتبع الطلب ولا يدخل القشرة الثابتة.
 * والقراءة هنا لا في جسم المكوّن، لأن قاعدة react-hooks/purity ترفض Date.now() داخل المكوّنات.
 * تُستدعى داخل Suspense وبعد بيانات الطلب (الكوكيز وsearchParams).
 */
export async function getRequestNowMs(): Promise<number> {
  await connection();

  return Date.now();
}