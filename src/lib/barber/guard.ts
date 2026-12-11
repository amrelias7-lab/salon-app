import { requireAuth, requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

/** عميل Supabase بجلسة الحلاق (يخضع لـ RLS). */
export type BarberSupabaseClient = Awaited<ReturnType<typeof createClient>>;

export type BarberAreaContext = {
  userId: string;
  supabase: BarberSupabaseClient;
};

/**
 * حماية صفحات منطقة الحلاق. يستدعيها التخطيط وكل صفحة بنفسها
 * (لأن التخطيط لا يُعاد تشغيله عند التنقل بين الصفحات).
 * غير الحلاق يُوجَّه إلى صفحة دوره، وغير المسجّل إلى /login.
 * تُستدعى داخل Suspense لأنها تقرأ الكوكيز.
 */
export async function requireBarber(): Promise<BarberAreaContext> {
  await requireRole("barber");
  const { userId } = await requireAuth();
  const supabase = await createClient();
  return { userId, supabase };
}

/**
 * غلاف كل Server Action للحلاق. الـ Server Actions نقاط POST عامة، فيُتحقق من الدور أولاً،
 * وغير الحلاق يُوجَّه كما في الصفحات. الـ handler يرجع نتيجته ولا يستدعي redirect بنفسه.
 * الحماية الفعلية تبقى RLS ودوال القاعدة.
 */
export async function runBarberAction<T>(
  handler: (context: BarberAreaContext) => Promise<T>,
): Promise<T> {
  const context = await requireBarber();

  return handler(context);
}