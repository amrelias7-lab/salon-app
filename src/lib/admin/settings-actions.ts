"use server";

import { updateTag } from "next/cache";
import {
  ADMIN_GENERIC_ERROR_MESSAGE,
  adminActionError,
  adminActionSuccess,
  type AdminActionState,
} from "@/lib/admin/action-state";
import { runAdminAction } from "@/lib/admin/guard";
import {
  SALON_SETTINGS_ROW_ID,
  readSettingsFormValues,
  settingsDataToValues,
  validateSettingsValues,
  type SettingsField,
} from "@/lib/admin/settings";
import { SALON_BRANDING_CACHE_TAG } from "@/lib/branding.server";

// ملف "use server": لا يصدّر إلا دوالاً async. الثوابت والأنواع في settings.ts.

function describeSaveError(error: { code?: string }): string {
  if (error.code === "42501") {
    return "ليست لديك صلاحية تعديل الإعدادات.";
  }
  if (error.code === "23514") {
    return "إحدى القيم لا تطابق القيود في قاعدة البيانات. راجع الحقول وحاول مرة أخرى.";
  }
  return ADMIN_GENERIC_ERROR_MESSAGE;
}

export async function saveSettingsAction(
  _prevState: AdminActionState<SettingsField>,
  formData: FormData,
): Promise<AdminActionState<SettingsField>> {
  return runAdminAction(async ({ supabase }) => {
    const values = readSettingsFormValues(formData);
    const validation = validateSettingsValues(values);

    if (!validation.ok) {
      return adminActionError<SettingsField>(
        "تحقق من الحقول المظلّلة ثم أعد المحاولة.",
        { fieldErrors: validation.fieldErrors, values },
      );
    }

    const { data } = validation;

    const { data: updatedRows, error } = await supabase
      .from("salon_settings")
      .update({
        salon_name: data.salonName,
        primary_color: data.primaryColor,
        timezone: data.timezone,
        currency: data.currency,
        slot_interval_minutes: data.slotIntervalMinutes,
        min_notice_minutes: data.minNoticeMinutes,
        max_advance_days: data.maxAdvanceDays,
        cancel_before_minutes: data.cancelBeforeMinutes,
        no_show_block_threshold: data.noShowBlockThreshold,
        updated_at: new Date().toISOString(),
      })
      .eq("id", SALON_SETTINGS_ROW_ID)
      .select("id");

    if (error) {
      console.error(
        "[admin/settings] تعذّر حفظ الإعدادات:",
        error.code,
        error.message,
      );
      return adminActionError<SettingsField>(describeSaveError(error), {
        values,
      });
    }

    // RLS قد تمنع التعديل بصمت (0 صفوف) بدون error، فنتحقق من أن الصف تعدّل فعلاً
    if (!updatedRows || updatedRows.length !== 1) {
      console.error(
        "[admin/settings] لم يتعدّل أي صف في salon_settings (صلاحيات أو صف ناقص).",
      );
      return adminActionError<SettingsField>(
        "تعذّر حفظ الإعدادات. تأكد أن حسابك مدير وأن صف إعدادات الصالون موجود.",
        { values },
      );
    }

    // يُظهر لون شريط المتصفح الجديد فوراً (getSalonThemeColor مخزَّنة مؤقتاً بهذا الوسم)
    updateTag(SALON_BRANDING_CACHE_TAG);

    return adminActionSuccess<SettingsField>(
      "تم حفظ الإعدادات.",
      settingsDataToValues(data),
    );
  });
}