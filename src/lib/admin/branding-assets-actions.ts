"use server";

import { updateTag } from "next/cache";
import {
  ADMIN_GENERIC_ERROR_MESSAGE,
  adminActionError,
  adminActionSuccess,
  type AdminActionState,
} from "@/lib/admin/action-state";
import {
  BRANDING_ASSET_BUCKET,
  BRANDING_ASSET_COLUMNS,
  BRANDING_ASSET_LABELS,
  BRANDING_ASSET_MAX_BYTES,
  BRANDING_ASSET_MAX_LABEL,
  getBrandingAssetPathFromUrl,
  isAllowedBrandingAssetMime,
  isBrandingAssetKind,
  parseBrandingAssetPath,
  type BrandingAssetKind,
  type ParsedBrandingAssetPath,
} from "@/lib/admin/branding-assets";
import { runAdminAction, type AdminSupabaseClient } from "@/lib/admin/guard";
import { SALON_SETTINGS_ROW_ID } from "@/lib/admin/settings";
import { SALON_BRANDING_CACHE_TAG } from "@/lib/branding.server";

type BrandingAssetActionState = AdminActionState<BrandingAssetKind>;

function failure(message: string): BrandingAssetActionState {
  return adminActionError(message, {});
}

function success(message: string): BrandingAssetActionState {
  return adminActionSuccess(message, {});
}

function dbErrorMessage(error: { code?: string }): string {
  if (error.code === "42501") {
    return "ليست لديك صلاحية لتعديل إعدادات الصالون.";
  }
  if (error.code === "23514") {
    return "إحدى القيم لا تطابق القيود في قاعدة البيانات.";
  }
  return ADMIN_GENERIC_ERROR_MESSAGE;
}

/** حذف ملف من الـ Bucket بدون إفشال العملية: الفشل يُسجَّل في سجل الخادم فقط. */
async function removeObjectQuietly(
  supabase: AdminSupabaseClient,
  path: string | null,
): Promise<void> {
  if (!path) return;
  try {
    const { error } = await supabase.storage
      .from(BRANDING_ASSET_BUCKET)
      .remove([path]);
    if (error) {
      console.error("[branding-assets] تعذّر حذف الملف:", path, error.message);
    }
  } catch (error) {
    console.error("[branding-assets] استثناء أثناء حذف الملف:", path, error);
  }
}

/** الرابط المحفوظ حالياً في salon_settings (لنحذف الملف القديم بعد النجاح). */
async function readCurrentUrl(
  supabase: AdminSupabaseClient,
  kind: BrandingAssetKind,
): Promise<string | null> {
  const column = BRANDING_ASSET_COLUMNS[kind];
  const { data, error } = await supabase
    .from("salon_settings")
    .select(column)
    .eq("id", SALON_SETTINGS_ROW_ID)
    .maybeSingle();

  if (error) {
    console.error("[branding-assets] تعذّرت قراءة الرابط الحالي:", error.message);
    return null;
  }

  const row = data as unknown as Record<string, unknown> | null;
  const value = row?.[column];
  return typeof value === "string" ? value : null;
}

type UploadProblem = { message: string; removeObject: boolean };

/** تتحقق من وجود الملف المرفوع فعلاً ومن حجمه ونوعه كما سجّلهما Storage. */
async function verifyUploadedObject(
  supabase: AdminSupabaseClient,
  parsed: ParsedBrandingAssetPath,
): Promise<UploadProblem | null> {
  const { data, error } = await supabase.storage
    .from(BRANDING_ASSET_BUCKET)
    .list(parsed.folder, { limit: 5, search: parsed.fileName });

  if (error) {
    console.error("[branding-assets] تعذّر التحقق من الملف:", error.message);
    return { message: ADMIN_GENERIC_ERROR_MESSAGE, removeObject: false };
  }

  const file = data?.find((item) => item.name === parsed.fileName);
  if (!file) {
    return {
      message: "تعذّر العثور على الملف المرفوع. أعد المحاولة.",
      removeObject: false,
    };
  }

  const metadata = (file.metadata ?? {}) as Record<string, unknown>;
  const size = metadata.size;
  const mimetype = metadata.mimetype;

  if (typeof size === "number" && (size <= 0 || size > BRANDING_ASSET_MAX_BYTES)) {
    return {
      message: `حجم الملف أكبر من الحد المسموح (${BRANDING_ASSET_MAX_LABEL}).`,
      removeObject: true,
    };
  }

  if (typeof mimetype === "string" && !isAllowedBrandingAssetMime(mimetype)) {
    return {
      message: "نوع الملف غير مدعوم. الأنواع المسموحة: PNG أو JPEG أو WebP.",
      removeObject: true,
    };
  }

  return null;
}

/**
 * تثبّت ملفاً رفعه المتصفح إلى salon-assets: تتحقق منه ثم تحفظ رابطه العام
 * في salon_settings وتحذف الملف السابق.
 */
export async function saveBrandingAssetAction(
  kind: string,
  path: string,
): Promise<BrandingAssetActionState> {
  return runAdminAction(
    async ({ supabase }): Promise<BrandingAssetActionState> => {
      if (!isBrandingAssetKind(kind)) {
        return failure("نوع الملف المطلوب غير معروف.");
      }

      const parsed = parseBrandingAssetPath(kind, path);
      if (!parsed) {
        return failure("بيانات الملف غير صالحة. أعد المحاولة.");
      }

      const problem = await verifyUploadedObject(supabase, parsed);
      if (problem) {
        if (problem.removeObject) await removeObjectQuietly(supabase, path);
        return failure(problem.message);
      }

      const { data: urlData } = supabase.storage
        .from(BRANDING_ASSET_BUCKET)
        .getPublicUrl(path);
      const publicUrl = urlData.publicUrl;

      const previousUrl = await readCurrentUrl(supabase, kind);
      const column = BRANDING_ASSET_COLUMNS[kind];

      const { data: updated, error: updateError } = await supabase
        .from("salon_settings")
        .update({ [column]: publicUrl, updated_at: new Date().toISOString() })
        .eq("id", SALON_SETTINGS_ROW_ID)
        .select("id");

      if (updateError) {
        console.error("[branding-assets] فشل حفظ الرابط:", updateError);
        await removeObjectQuietly(supabase, path);
        return failure(dbErrorMessage(updateError));
      }

      // RLS قد تمنع التعديل بصمت بدون خطأ، فنتأكد أن صفاً واحداً تعدّل فعلاً.
      if (!updated || updated.length !== 1) {
        await removeObjectQuietly(supabase, path);
        return failure("لم يُحفظ التغيير. تأكد من صلاحياتك وأعد المحاولة.");
      }

      updateTag(SALON_BRANDING_CACHE_TAG);

      const previousPath = getBrandingAssetPathFromUrl(previousUrl);
      if (previousPath && previousPath !== path) {
        await removeObjectQuietly(supabase, previousPath);
      }

      return success(`تم تحديث ${BRANDING_ASSET_LABELS[kind]}.`);
    },
  );
}

/** تزيل اللوجو أو العلامة المائية: تفرّغ العمود وتحذف الملف من الـ Bucket. */
export async function removeBrandingAssetAction(
  kind: string,
): Promise<BrandingAssetActionState> {
  return runAdminAction(
    async ({ supabase }): Promise<BrandingAssetActionState> => {
      if (!isBrandingAssetKind(kind)) {
        return failure("نوع الملف المطلوب غير معروف.");
      }

      const previousUrl = await readCurrentUrl(supabase, kind);
      const column = BRANDING_ASSET_COLUMNS[kind];

      const { data: updated, error: updateError } = await supabase
        .from("salon_settings")
        .update({ [column]: null, updated_at: new Date().toISOString() })
        .eq("id", SALON_SETTINGS_ROW_ID)
        .select("id");

      if (updateError) {
        console.error("[branding-assets] فشلت الإزالة:", updateError);
        return failure(dbErrorMessage(updateError));
      }

      if (!updated || updated.length !== 1) {
        return failure("لم تُنفَّذ الإزالة. تأكد من صلاحياتك وأعد المحاولة.");
      }

      updateTag(SALON_BRANDING_CACHE_TAG);

      await removeObjectQuietly(supabase, getBrandingAssetPathFromUrl(previousUrl));

      return success(`تمت إزالة ${BRANDING_ASSET_LABELS[kind]}.`);
    },
  );
}