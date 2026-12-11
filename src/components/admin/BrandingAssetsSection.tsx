import { Suspense } from "react";
import { BrandingAssetsForm } from "@/components/admin/BrandingAssetsForm";
import { requireAdmin } from "@/lib/admin/guard";
import { SALON_SETTINGS_ROW_ID } from "@/lib/admin/settings";

const FALLBACK_SALON_NAME = "صالوني";

function asHttpUrl(value: unknown): string | null {
  return typeof value === "string" && /^https?:\/\//i.test(value) ? value : null;
}

function BrandingAssetsSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="h-48 animate-pulse rounded-2xl border border-line bg-surface-raised"
    />
  );
}

async function BrandingAssetsContent() {
  const { supabase } = await requireAdmin();

  const { data, error } = await supabase
    .from("salon_settings")
    .select("salon_name, logo_url, watermark_url")
    .eq("id", SALON_SETTINGS_ROW_ID)
    .maybeSingle();

  if (error) {
    console.error("[branding-assets] تعذّرت قراءة الصور الحالية:", error.message);
  }

  if (error || !data) {
    return (
      <div
        role="alert"
        className="rounded-2xl border border-line bg-surface-raised p-4 text-sm text-ink"
      >
        تعذّر تحميل اللوجو والعلامة المائية الآن. حدّث الصفحة وحاول مرة أخرى.
      </div>
    );
  }

  const row = data as unknown as {
    salon_name: string | null;
    logo_url: string | null;
    watermark_url: string | null;
  };

  const salonName =
    typeof row.salon_name === "string" && row.salon_name.trim()
      ? row.salon_name
      : FALLBACK_SALON_NAME;

  return (
    <BrandingAssetsForm
      salonName={salonName}
      logoUrl={asHttpUrl(row.logo_url)}
      watermarkUrl={asHttpUrl(row.watermark_url)}
    />
  );
}

export function BrandingAssetsSection() {
  return (
    <section aria-labelledby="branding-assets-heading" className="mt-8">
      <h2 id="branding-assets-heading" className="text-lg font-bold text-ink">
        اللوجو والعلامة المائية
      </h2>
      <p className="mt-1 text-sm text-muted">
        ارفع الصورة فتظهر مباشرة في الترويسة وخلف الصفحات.
      </p>
      <div className="mt-4">
        <Suspense fallback={<BrandingAssetsSkeleton />}>
          <BrandingAssetsContent />
        </Suspense>
      </div>
    </section>
  );
}