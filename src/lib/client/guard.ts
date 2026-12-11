import { requireAuth, requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export type ClientSupabaseClient = Awaited<ReturnType<typeof createClient>>;

/** سياق صفحات الزبون وأفعاله: معرّفه وعميل Supabase بجلسته (يخضع لـ RLS). */
export type ClientAreaContext = {
  userId: string;
  supabase: ClientSupabaseClient;
};

/**
 * حماية صفحات منطقة الزبون (/client وما تحته).
 * تُستدعى في التخطيط وفي كل صفحة بنفسها، لأن التخطيط لا يُعاد تشغيله عند التنقل.
 * توجّه ولا ترجع إن لم يكن المستخدم زبوناً مفعّلاً، وتُستدعى داخل Suspense لأنها تقرأ الكوكيز.
 */
export async function requireClient(): Promise<ClientAreaContext> {
  await requireRole("client");
  const { userId } = await requireAuth();
  const supabase = await createClient();

  return { userId, supabase };
}

/**
 * غلاف كل Server Action للزبون. الـ Server Actions نقاط POST عامة، فيُتحقق من الدور أولاً،
 * وغير الزبون يُوجَّه كما في الصفحات. الـ handler يرجع نتيجته ولا يستدعي redirect بنفسه،
 * والتوجيه بعد النجاح يتم في الـ Action خارج الغلاف. الحماية الفعلية تبقى RLS ودوال القاعدة.
 */
export async function runClientAction<T>(
  handler: (context: ClientAreaContext) => Promise<T>,
): Promise<T> {
  const context = await requireClient();

  return handler(context);
}