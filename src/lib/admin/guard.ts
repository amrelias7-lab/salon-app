import { requireAuth, requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

// حماية موحّدة للمدير: للتخطيط والصفحات والـ Server Actions.
//
// - requireAdmin(): للتخطيط وللصفحات (Server Components).
//   عند عدم كون المستخدم مديراً يوجّه (redirect) ولا يرجع.
// - runAdminAction(handler): لكل Server Action إداري. لا تكتب action إدارياً
//   بدونه، لأن الـ Server Actions نقاط POST عامة يمكن استدعاؤها مباشرة.
//
// الـ handler يرجع حالة (AdminActionState) ولا يستدعي redirect() لتجنّب
// التباس التدفق. أخطاء Supabase (error في النتيجة) يترجمها الـ handler نفسه
// إلى رسائل عربية، وأي استثناء غير متوقع يصل إلى حدّ الخطأ في Next.js.
// الحماية الفعلية للبيانات تبقى RLS في القاعدة.
//
// مثال للاستخدام لاحقاً (3B-1 وما بعده):
//
//   "use server";
//   export async function saveSettingsAction(
//     prevState: AdminActionState<"salonName">,
//     formData: FormData,
//   ) {
//     return runAdminAction(async ({ supabase }) => {
//       // ... تحقق ثم update ...
//       return adminActionSuccess("تم الحفظ");
//     });
//   }

export type AdminSupabaseClient = Awaited<ReturnType<typeof createClient>>;

export type AdminContext = {
  userId: string;
  /** عميل Supabase بجلسة المدير الحالي (يخضع لـ RLS) */
  supabase: AdminSupabaseClient;
};

export async function requireAdmin(): Promise<AdminContext> {
  // الدالتان مغلّفتان بـ React cache داخلياً، فتكرار الاستدعاء في نفس الطلب رخيص
  await requireRole("admin");
  const { userId } = await requireAuth();
  const supabase = await createClient();
  return { userId, supabase };
}

export async function runAdminAction<TState>(
  handler: (context: AdminContext) => Promise<TState>,
): Promise<TState> {
  const context = await requireAdmin();
  return handler(context);
}