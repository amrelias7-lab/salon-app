/**
 * قراءة متغيرات Supabase من البيئة مع رسالة خطأ واضحة عند نقصها.
 *
 * مهم: يجب كتابة process.env.NEXT_PUBLIC_... حرفياً كما هي أدناه
 * (بدون destructuring وبدون مفاتيح ديناميكية)، لأن Next.js يستبدلها
 * بقيمها وقت البناء داخل كود المتصفح، ولا يفعل ذلك مع أي صيغة أخرى.
 */

export type SupabaseEnv = {
  url: string;
  publishableKey: string;
};

function isHttpUrl(value: string): boolean {
  try {
    const protocol = new URL(value).protocol;
    return protocol === "https:" || protocol === "http:";
  } catch {
    return false;
  }
}

export function getSupabaseEnv(): SupabaseEnv {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !publishableKey) {
    throw new Error(
      "متغيرات Supabase ناقصة. أنشئ ملف .env.local من .env.example وضع فيه " +
        "NEXT_PUBLIC_SUPABASE_URL و NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ثم أعد تشغيل خادم التطوير.",
    );
  }

  if (!isHttpUrl(url) || url.includes("YOUR-PROJECT-REF")) {
    throw new Error(
      "قيمة NEXT_PUBLIC_SUPABASE_URL غير صالحة. انسخ Project URL الحقيقي من لوحة Supabase.",
    );
  }

  if (publishableKey.includes("YOUR_KEY_HERE")) {
    throw new Error(
      "قيمة NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ما زالت نص المثال. انسخ المفتاح الحقيقي من لوحة Supabase.",
    );
  }

  return { url, publishableKey };
}
