"use server";

import {
  ADMIN_GENERIC_ERROR_MESSAGE,
  adminActionError,
  adminActionSuccess,
  type AdminActionState,
} from "@/lib/admin/action-state";
import { runAdminAction } from "@/lib/admin/guard";
import {
  isServiceMoveDirection,
  isValidServiceId,
  readServiceFormValues,
  serviceDataToValues,
  validateServiceValues,
  type ServiceField,
  type ServiceFieldErrors,
  type ServiceValues,
} from "@/lib/admin/services";

type ServiceActionState = AdminActionState<ServiceField>;

const PERMISSION_MESSAGE = "ليست لديك صلاحية لتعديل الخدمات.";
const CONSTRAINT_MESSAGE = "إحدى القيم لا تطابق القيود في قاعدة البيانات.";
const NOT_FOUND_MESSAGE =
  "الخدمة غير موجودة أو لا تملك صلاحية تعديلها. حدّث الصفحة وحاول مرة أخرى.";

/** ترجمة أخطاء Postgres إلى رسائل عربية، والتفاصيل التقنية في سجل الخادم فقط. */
function describeServiceDbError(error: { code?: string | null }): string {
  if (error.code === "42501") return PERMISSION_MESSAGE;
  if (error.code === "23514") return CONSTRAINT_MESSAGE;
  return ADMIN_GENERIC_ERROR_MESSAGE;
}

/** خطأ مع إعادة قيم المستخدم وأخطاء الحقول لإعادة ملء النموذج. */
function failWithValues(
  message: string,
  values: ServiceValues,
  fieldErrors: ServiceFieldErrors = {},
): ServiceActionState {
  return adminActionError(message, { fieldErrors, values });
}

/** إضافة خدمة جديدة في آخر القائمة. */
export async function createServiceAction(
  _prevState: ServiceActionState,
  formData: FormData,
): Promise<ServiceActionState> {
  return runAdminAction(async ({ supabase }): Promise<ServiceActionState> => {
    const values = readServiceFormValues(formData);
    const validation = validateServiceValues(values);
    if (!validation.ok) {
      return failWithValues(
        "راجع الحقول المعلَّمة ثم أعد المحاولة.",
        values,
        validation.errors,
      );
    }
    const { data } = validation;

    // ترتيب الخدمة الجديدة: بعد أكبر sort_order موجود.
    const { data: lastRows, error: orderError } = await supabase
      .from("services")
      .select("sort_order")
      .order("sort_order", { ascending: false })
      .limit(1);

    if (orderError) {
      console.error("[services] read last sort_order failed:", orderError);
      return failWithValues(describeServiceDbError(orderError), values);
    }

    const lastOrder = Number(lastRows?.[0]?.sort_order ?? 0);
    const nextOrder = Number.isFinite(lastOrder) ? lastOrder + 1 : 1;

    const { data: inserted, error } = await supabase
      .from("services")
      .insert({
        name: data.name,
        description: data.description,
        price: data.price,
        duration_minutes: data.durationMinutes,
        is_active: true,
        sort_order: nextOrder,
      })
      .select("id");

    if (error) {
      console.error("[services] insert failed:", error);
      return failWithValues(describeServiceDbError(error), values);
    }
    if (!inserted || inserted.length !== 1) {
      console.error("[services] insert returned unexpected rows:", inserted);
      return failWithValues(ADMIN_GENERIC_ERROR_MESSAGE, values);
    }

    return adminActionSuccess("تمت إضافة الخدمة.", serviceDataToValues(data));
  });
}

/** تعديل الاسم والوصف والسعر والمدة (المعرّف يصل في حقل مخفي باسم id). */
export async function updateServiceAction(
  _prevState: ServiceActionState,
  formData: FormData,
): Promise<ServiceActionState> {
  return runAdminAction(async ({ supabase }): Promise<ServiceActionState> => {
    const values = readServiceFormValues(formData);

    const serviceId = formData.get("id");
    if (!isValidServiceId(serviceId)) {
      return failWithValues("تعذّر تحديد الخدمة المراد تعديلها.", values);
    }

    const validation = validateServiceValues(values);
    if (!validation.ok) {
      return failWithValues(
        "راجع الحقول المعلَّمة ثم أعد المحاولة.",
        values,
        validation.errors,
      );
    }
    const { data } = validation;

    const { data: updated, error } = await supabase
      .from("services")
      .update({
        name: data.name,
        description: data.description,
        price: data.price,
        duration_minutes: data.durationMinutes,
        updated_at: new Date().toISOString(),
      })
      .eq("id", serviceId)
      .select("id");

    if (error) {
      console.error("[services] update failed:", error);
      return failWithValues(describeServiceDbError(error), values);
    }
    // RLS قد تمنع التعديل بصمت بدون خطأ، فنتحقق أن صفاً واحداً تعدّل فعلاً.
    if (!updated || updated.length !== 1) {
      console.error("[services] update affected unexpected rows:", updated);
      return failWithValues(NOT_FOUND_MESSAGE, values);
    }

    return adminActionSuccess("تم حفظ التعديلات.", serviceDataToValues(data));
  });
}

/** إيقاف الخدمة أو تفعيلها (بدون حذف). تُستدعى مباشرة من Client Component. */
export async function setServiceActiveAction(
  serviceId: string,
  isActive: boolean,
): Promise<ServiceActionState> {
  return runAdminAction(async ({ supabase }): Promise<ServiceActionState> => {
    if (!isValidServiceId(serviceId) || typeof isActive !== "boolean") {
      return adminActionError("طلب غير صالح.");
    }

    const { data: updated, error } = await supabase
      .from("services")
      .update({ is_active: isActive, updated_at: new Date().toISOString() })
      .eq("id", serviceId)
      .select("id");

    if (error) {
      console.error("[services] set active failed:", error);
      return adminActionError(describeServiceDbError(error));
    }
    if (!updated || updated.length !== 1) {
      console.error("[services] set active affected unexpected rows:", updated);
      return adminActionError(NOT_FOUND_MESSAGE);
    }

    return adminActionSuccess(
      isActive
        ? "تم تفعيل الخدمة."
        : "تم إيقاف الخدمة. لن تظهر للزبائن، وتبقى حجوزاتها السابقة كما هي.",
    );
  });
}

/**
 * نقل الخدمة خطوة واحدة لأعلى أو لأسفل. تُستدعى مباشرة من Client Component.
 * نقرأ القائمة بالترتيب نفسه الذي تعرضه الصفحة (sort_order ثم created_at ثم id)
 * ثم نبدّل الموضع ونعيد ترقيم الكل من 1 إلى n، ولا نكتب إلا الصفوف التي تغيّر رقمها.
 */
export async function moveServiceAction(
  serviceId: string,
  direction: string,
): Promise<ServiceActionState> {
  return runAdminAction(async ({ supabase }): Promise<ServiceActionState> => {
    if (!isValidServiceId(serviceId) || !isServiceMoveDirection(direction)) {
      return adminActionError("طلب غير صالح.");
    }

    const { data, error } = await supabase
      .from("services")
      .select("id, sort_order")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true })
      .order("id", { ascending: true });

    if (error) {
      console.error("[services] read order failed:", error);
      return adminActionError(describeServiceDbError(error));
    }

    const rows = (data ?? []).map((row) => ({
      id: String(row.id),
      sortOrder: Number(row.sort_order),
    }));

    const index = rows.findIndex((row) => row.id === serviceId);
    if (index === -1) {
      return adminActionError(NOT_FOUND_MESSAGE);
    }

    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= rows.length) {
      return adminActionSuccess("الخدمة في موضعها الأخير.");
    }

    const reordered = [...rows];
    [reordered[index], reordered[targetIndex]] = [
      reordered[targetIndex],
      reordered[index],
    ];

    const changes = reordered
      .map((row, position) => ({
        id: row.id,
        current: row.sortOrder,
        next: position + 1,
      }))
      .filter((change) => change.current !== change.next);

    const now = new Date().toISOString();
    const results = await Promise.all(
      changes.map((change) =>
        supabase
          .from("services")
          .update({ sort_order: change.next, updated_at: now })
          .eq("id", change.id)
          .select("id"),
      ),
    );

    for (const result of results) {
      if (result.error) {
        console.error("[services] reorder failed:", result.error);
        return adminActionError(describeServiceDbError(result.error));
      }
      if (!result.data || result.data.length !== 1) {
        console.error("[services] reorder affected unexpected rows:", result.data);
        return adminActionError(
          "تعذّر حفظ الترتيب بالكامل. حدّث الصفحة وتحقق من الترتيب.",
        );
      }
    }

    return adminActionSuccess("تم تغيير ترتيب الخدمة.");
  });
}