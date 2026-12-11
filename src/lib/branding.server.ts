import { createClient } from "@supabase/supabase-js";
import { cacheLife, cacheTag } from "next/cache";
import { cache } from "react";

import {
  DEFAULT_BRANDING,
  isValidHexColor,
  normalizeSalonSettings,
  type SalonBranding,
} from "@/lib/branding";
import { getSupabaseEnv } from "@/lib/supabase/env";

/**
 * وسم تخزين الهوية مؤقتاً. كل Server Action يغيّر الاسم أو اللون أو اللوجو
 * أو العلامة المائية يستدعي updateTag عليه، فيظهر التغيير فوراً.
 */
export const SALON_BRANDING_CACHE_TAG = "salon-branding";

export type BrandingStatus = "ok" | "missing_row" | "error";

export type BrandingResult = {
  branding: SalonBranding;
  status: BrandingStatus;
};

type CachedBranding = {
  branding: SalonBranding;
  status: "ok" | "missing_row";
};

/** عميل بدون كوكيز (salon_settings مقروءة للزائر). يُستعمل داخل دوال "use cache" فقط. */
function createPublicClient() {
  const { url, publishableKey } = getSupabaseEnv();
  return createClient(url, publishableKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

/**
 * القراءة المخزَّنة مؤقتاً. الخطأ يُرمى ولا يُرجَع حتى لا يُخزَّن في الكاش،
 * ويلتقطه loadSalonBranding ويرجع القيم الافتراضية.
 */
async function readBrandingCached(): Promise<CachedBranding> {
  "use cache";
  cacheLife("minutes");
  cacheTag(SALON_BRANDING_CACHE_TAG);

  const supabase = createPublicClient();
  const { data, error } = await supabase
    .from("salon_settings")
    .select("salon_name, logo_url, watermark_url, primary_color, timezone, currency")
    .eq("id", 1)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  if (!data) {
    console.error(
      "[branding] لا يوجد صف id = 1 في salon_settings. يعمل التطبيق بالقيم الافتراضية.",
    );
    return { branding: DEFAULT_BRANDING, status: "missing_row" };
  }

  return { branding: normalizeSalonSettings(data), status: "ok" };
}

/** الهوية الكاملة مع حالة القراءة. مغلّفة بـ React cache (مرة لكل طلب) فوق الكاش المخزَّن بالوسم. */
export const loadSalonBranding = cache(async (): Promise<BrandingResult> => {
  try {
    return await readBrandingCached();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[branding] فشلت قراءة salon_settings:", message);
    return { branding: DEFAULT_BRANDING, status: "error" };
  }
});

export async function getSalonBranding(): Promise<SalonBranding> {
  const { branding } = await loadSalonBranding();
  return branding;
}

/** لون شريط المتصفح لـ generateViewport() فقط. */
export async function getSalonThemeColor(): Promise<string> {
  "use cache";
  cacheLife("minutes");
  cacheTag(SALON_BRANDING_CACHE_TAG);

  try {
    const supabase = createPublicClient();
    const { data, error } = await supabase
      .from("salon_settings")
      .select("primary_color")
      .eq("id", 1)
      .maybeSingle();

    if (error) {
      console.error("[branding] فشلت قراءة لون الصالون:", error.message);
      return DEFAULT_BRANDING.primaryColor;
    }

    const color = (data as { primary_color?: unknown } | null)?.primary_color;
    return typeof color === "string" && isValidHexColor(color)
      ? color.toUpperCase()
      : DEFAULT_BRANDING.primaryColor;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[branding] فشلت قراءة لون الصالون:", message);
    return DEFAULT_BRANDING.primaryColor;
  }
}