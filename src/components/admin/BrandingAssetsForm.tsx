"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import { AdminFormAlert } from "@/components/admin/AdminFormFields";
import  SalonLogo  from "@/components/brand/SalonLogo";
import type { AdminActionStatus } from "@/lib/admin/action-state";
import {
  BRANDING_ASSET_ACCEPT,
  BRANDING_ASSET_BUCKET,
  BRANDING_ASSET_LABELS,
  BRANDING_ASSET_MAX_LABEL,
  buildBrandingAssetPath,
  validateBrandingAssetFile,
  type BrandingAssetKind,
} from "@/lib/admin/branding-assets";
import {
  removeBrandingAssetAction,
  saveBrandingAssetAction,
} from "@/lib/admin/branding-assets-actions";
import { createClient } from "@/lib/supabase/client";

type BrandingAssetsFormProps = {
  salonName: string;
  logoUrl: string | null;
  watermarkUrl: string | null;
};

const COPY: Record<BrandingAssetKind, { title: string; hint: string }> = {
  logo: {
    title: "اللوجو",
    hint: "يظهر في ترويسة كل الصفحات. يُفضَّل PNG بخلفية شفافة وبشكل مربع تقريباً.",
  },
  watermark: {
    title: "العلامة المائية",
    hint: "تظهر خلف الصفحات بشفافية خفيفة (6%). يُفضَّل PNG بخلفية شفافة وبألوان واضحة.",
  },
};

const GENERIC_ERROR = "حدث خطأ غير متوقع. حاول مرة أخرى.";

function describeUploadError(error: unknown): string {
  const info = error as {
    message?: string;
    statusCode?: string | number;
    status?: number;
  };
  const text = (info.message ?? "").toLowerCase();
  const code = String(info.statusCode ?? info.status ?? "");

  if (text.includes("row-level security") || code === "403") {
    return "ليست لديك صلاحية رفع الملفات إلى مساحة التخزين.";
  }
  if (text.includes("exceeded") || text.includes("too large") || code === "413") {
    return "حجم الملف أكبر من الحد المسموح في مساحة التخزين.";
  }
  if (text.includes("mime") || code === "415") {
    return "نوع الملف غير مدعوم في مساحة التخزين.";
  }
  if (text.includes("bucket not found") || code === "404") {
    return "تعذّر العثور على مساحة التخزين salon-assets.";
  }
  if (text.includes("failed to fetch") || text.includes("network")) {
    return "تعذّر الاتصال بالخادم. تحقق من الإنترنت وحاول مجدداً.";
  }
  return "تعذّر رفع الملف. حاول مرة أخرى.";
}

function WatermarkPreview({ url }: { url: string | null }) {
  if (!url) {
    return <span className="text-sm text-muted">لا توجد علامة مائية</span>;
  }
  return (
    // وسم img عادي عمداً (قرار 2A): لا next/image ولا حاجة لتعديل next.config.ts
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt="معاينة العلامة المائية"
      className="max-h-full max-w-full object-contain"
    />
  );
}

type AssetCardProps = {
  kind: BrandingAssetKind;
  url: string | null;
  salonName: string;
};

function AssetCard({ kind, url, salonName }: AssetCardProps) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<"upload" | "remove" | null>(null);
  const [status, setStatus] = useState<AdminActionStatus>("idle");
  const [message, setMessage] = useState("");
  const [confirmingRemove, setConfirmingRemove] = useState(false);

  const { title, hint } = COPY[kind];
  const label = BRANDING_ASSET_LABELS[kind];
  const isBusy = busy !== null;

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    // تفريغ الحقل ليمكن اختيار الملف نفسه مرة ثانية
    input.value = "";
    if (!file) return;

    setConfirmingRemove(false);

    const problem = validateBrandingAssetFile(file);
    if (problem) {
      setStatus("error");
      setMessage(problem);
      return;
    }

    const path = buildBrandingAssetPath(kind, file.type);
    if (!path) {
      setStatus("error");
      setMessage("نوع الملف غير مدعوم. الأنواع المسموحة: PNG أو JPEG أو WebP.");
      return;
    }

    setBusy("upload");
    setStatus("idle");
    setMessage("");

    try {
      const supabase = createClient();
      const { error: uploadError } = await supabase.storage
        .from(BRANDING_ASSET_BUCKET)
        .upload(path, file, {
          contentType: file.type,
          cacheControl: "31536000",
          upsert: false,
        });

      if (uploadError) {
        console.error("[branding-assets] فشل الرفع:", uploadError);
        setStatus("error");
        setMessage(describeUploadError(uploadError));
        return;
      }

      const result = await saveBrandingAssetAction(kind, path);
      setStatus(result.status);
      setMessage(result.message ?? "");
      if (result.status === "success") router.refresh();
    } catch (error) {
      console.error("[branding-assets] استثناء أثناء الرفع:", error);
      setStatus("error");
      setMessage(GENERIC_ERROR);
    } finally {
      setBusy(null);
    }
  }

  async function handleRemove() {
    setConfirmingRemove(false);
    setBusy("remove");
    setStatus("idle");
    setMessage("");

    try {
      const result = await removeBrandingAssetAction(kind);
      setStatus(result.status);
      setMessage(result.message ?? "");
      if (result.status === "success") router.refresh();
    } catch (error) {
      console.error("[branding-assets] استثناء أثناء الإزالة:", error);
      setStatus("error");
      setMessage(GENERIC_ERROR);
    } finally {
      setBusy(null);
    }
  }

  const titleId = `branding-asset-${kind}-title`;

  return (
    <section
      aria-labelledby={titleId}
      className="rounded-2xl border border-line bg-surface-raised p-4 sm:p-5"
    >
      <h3 id={titleId} className="text-base font-bold text-ink">
        {title}
      </h3>
      <p className="mt-1 text-sm text-muted">{hint}</p>

      <div className="mt-4 flex h-32 items-center justify-center rounded-xl border border-dashed border-line bg-surface p-3">
        {kind === "logo" ? (
          <SalonLogo logoUrl={url} salonName={salonName} size="lg" />
        ) : (
          <WatermarkPreview url={url} />
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={isBusy}
          className="inline-flex min-h-11 items-center justify-center rounded-xl bg-brand px-4 text-sm font-bold text-brand-contrast transition hover:bg-brand-strong disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busy === "upload"
            ? "جارٍ الرفع…"
            : url
              ? "استبدال الصورة"
              : "رفع صورة"}
        </button>

        <input
          ref={inputRef}
          type="file"
          accept={BRANDING_ASSET_ACCEPT}
          onChange={handleFileChange}
          className="hidden"
          tabIndex={-1}
          aria-label={`اختيار ملف ${label}`}
        />

        {url && !confirmingRemove ? (
          <button
            type="button"
            onClick={() => setConfirmingRemove(true)}
            disabled={isBusy}
            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-line bg-surface-raised px-4 text-sm font-medium text-ink transition hover:bg-surface disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy === "remove" ? "جارٍ الإزالة…" : "إزالة"}
          </button>
        ) : null}

        {confirmingRemove ? (
          <>
            <span className="text-sm text-ink">هل تريد إزالة {label}؟</span>
            <button
              type="button"
              onClick={handleRemove}
              disabled={isBusy}
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-red-600 px-4 text-sm font-bold text-white transition hover:bg-red-700 disabled:opacity-60"
            >
              تأكيد الإزالة
            </button>
            <button
              type="button"
              onClick={() => setConfirmingRemove(false)}
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-line bg-surface-raised px-4 text-sm font-medium text-ink transition hover:bg-surface"
            >
              إلغاء
            </button>
          </>
        ) : null}
      </div>

      <p className="mt-2 text-xs text-muted">
        PNG أو JPEG أو WebP، حتى {BRANDING_ASSET_MAX_LABEL}.
      </p>

      {status !== "idle" ? (
        <div className="mt-3">
          <AdminFormAlert status={status} message={message} />
        </div>
      ) : null}
    </section>
  );
}

export function BrandingAssetsForm({
  salonName,
  logoUrl,
  watermarkUrl,
}: BrandingAssetsFormProps) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <AssetCard kind="logo" url={logoUrl} salonName={salonName} />
      <AssetCard kind="watermark" url={watermarkUrl} salonName={salonName} />
    </div>
  );
}