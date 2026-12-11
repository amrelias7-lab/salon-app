import { cacheLife } from "next/cache";

/**
 * السنة الحالية للتذييل. مخزَّنة مؤقتاً حتى لا يُستدعى Date خارج Suspense
 * أثناء الـ prerender. تتجدد بعد انتهاء مدة الكاش (نحو ساعة).
 */
export async function getCurrentYear(): Promise<number> {
  "";
  cacheLife("hours");
  return new Date().getFullYear();
}