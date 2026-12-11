"use server";

// Server Actions إدارة الحلاقين (3D). كلها تمر عبر runAdminAction.
// عميل service_role يُنشأ داخل الـ handler فقط (بعد التحقق أن المستدعي مدير)
// ويُستخدم لعمليتين على Auth فقط: إنشاء المستخدم وتغيير كلمة مروره.
// باقي العمليات بجلسة المدير وتحت RLS.
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ADMIN_GENERIC_ERROR_MESSAGE,
  adminActionError,
  adminActionSuccess,
} from "@/lib/admin/action-state";
import { runAdminAction } from "@/lib/admin/guard";
import {
  EMPTY_BARBER_VALUES,
  barberEditDataToValues,
  formatBarberPhone,
  isValidBarberId,
  readBarberFormValues,
  validateBarberEditValues,
  validateNewBarberValues,
  type BarberActionState,
  type BarberFieldErrors,
  type BarberValues,
} from "@/lib/admin/barbers";
import { generateTemporaryPassword } from "@/lib/admin/temp-password";
import { phoneToInternalEmail } from "@/lib/auth/credentials";
import { createAdminClient } from "@/lib/supabase/admin";

const INVALID_REQUEST_MESSAGE = "طلب غير صالح.";
const NOT_FOUND_MESSAGE =
  "الحلاق غير موجود أو لا تملك صلاحية تعديله. حدّث الصفحة وحاول مرة أخرى.";
const SERVER_KEY_MESSAGE =
  "إنشاء الحسابات غير مهيّأ على الخادم: تأكد من ضبط SUPABASE_SERVICE_ROLE_KEY في ملف .env.local ثم أعد تشغيل خادم التطوير.";
const PHONE_TAKEN_MESSAGE =
  "هذا الرقم مسجّل مسبقاً (حساب زبون أو حلاق). استخدم رقماً آخر.";
const RATE_LIMIT_MESSAGE = "محاولات كثيرة. انتظر قليلاً ثم حاول مرة أخرى.";
const WEAK_PASSWORD_MESSAGE =
  "رفض Supabase كلمة المرور المولّدة. راجع إعدادات كلمات المرور في Supabase Auth.";
const ROLE_SETUP_FAILED_MESSAGE =
  "تعذّر ضبط دور الحلاق. لم يُنشأ أي حساب، حاول مرة أخرى.";

type ErrorLike = { code?: string; message?: string; status?: number };

function barberSuccess(
  message: string,
  values: BarberValues = EMPTY_BARBER_VALUES,
): BarberActionState {
  // القيم لا تُستخدم في عمليات الصف، وتُمرَّر لتوافق توقيع adminActionSuccess.
  return adminActionSuccess(message, values);
}

function barberFailure(
  message: string,
  options?: { fieldErrors?: BarberFieldErrors; values?: BarberValues },
): BarberActionState {
  return adminActionError(message, options ?? {});
}

function describePostgresError(error: ErrorLike): string {
  if (error.code === "42501") return "ليست لديك صلاحية لتعديل الحلاقين.";
  if (error.code === "23514") {
    return "إحدى القيم لا تطابق القيود في قاعدة البيانات.";
  }
  return ADMIN_GENERIC_ERROR_MESSAGE;
}

function logPostgresError(scope: string, error: ErrorLike): void {
  console.error(`[admin/barbers] ${scope}`, {
    code: error.code,
    message: error.message,
  });
}

function logAuthAdminError(scope: string, error: ErrorLike | null): void {
  // لا نسجّل كلمات المرور ولا أرقام الهواتف.
  console.error(`[admin/barbers] ${scope}`, {
    code: error?.code,
    status: error?.status,
  });
}

function isPhoneTaken(error: ErrorLike | null): boolean {
  return (
    error?.code === "email_exists" ||
    error?.code === "user_already_exists" ||
    error?.code === "phone_exists"
  );
}

function describeAuthAdminError(error: ErrorLike | null): string {
  if (isPhoneTaken(error)) return PHONE_TAKEN_MESSAGE;
  if (error?.code === "weak_password") return WEAK_PASSWORD_MESSAGE;
  if (error?.code === "over_request_rate_limit" || error?.status === 429) {
    return RATE_LIMIT_MESSAGE;
  }
  return ADMIN_GENERIC_ERROR_MESSAGE;
}

function getAdminClient():
  | { ok: true; client: SupabaseClient }
  | { ok: false; message: string } {
  try {
    return { ok: true, client: createAdminClient() };
  } catch (error) {
    console.error(
      "[admin/barbers] تعذّر إنشاء عميل الخادم الإداري:",
      error instanceof Error ? error.message : "خطأ غير معروف",
    );
    return { ok: false, message: SERVER_KEY_MESSAGE };
  }
}

/** يحذف حساب Auth الذي أُنشئ للتو إن فشل إكمال الإعداد (يحذف profile بالـ cascade). */
async function rollbackCreatedUser(
  admin: SupabaseClient,
  userId: string,
): Promise<void> {
  try {
    const { error } = await admin.auth.admin.deleteUser(userId);
    if (error) {
      console.error(
        `[admin/barbers] تعذّر حذف الحساب اليتيم ${userId}، احذفه يدوياً من لوحة Supabase.`,
        { code: error.code, status: error.status },
      );
    }
  } catch (error) {
    console.error(
      `[admin/barbers] استثناء أثناء حذف الحساب اليتيم ${userId}، احذفه يدوياً من لوحة Supabase.`,
      error instanceof Error ? error.message : "خطأ غير معروف",
    );
  }
}

/** إنشاء حساب حلاق (للنموذج: useActionState). */
export async function createBarberAction(
  _prevState: BarberActionState,
  formData: FormData,
): Promise<BarberActionState> {
  return runAdminAction(async ({ supabase }) => {
    const values = readBarberFormValues(formData);
    const validation = validateNewBarberValues(values);
    if (!validation.ok) {
      return barberFailure("راجع الحقول المظلّلة وحاول مرة أخرى.", {
        fieldErrors: validation.errors,
        values,
      });
    }
    const { data } = validation;

    const adminResult = getAdminClient();
    if (!adminResult.ok) return barberFailure(adminResult.message, { values });
    const admin = adminResult.client;

    // 1) حساب Auth: بريد داخلي من الهاتف + كلمة مرور مؤقتة، بدون تأكيد بريد.
    const password = generateTemporaryPassword();
    const { data: created, error: createError } =
      await admin.auth.admin.createUser({
        email: phoneToInternalEmail(data.phone),
        password,
        email_confirm: true,
        user_metadata: { full_name: data.fullName, phone: data.phone },
      });

    if (createError || !created?.user) {
      logAuthAdminError("createUser", createError);
      if (isPhoneTaken(createError)) {
        return barberFailure(PHONE_TAKEN_MESSAGE, {
          fieldErrors: { phone: PHONE_TAKEN_MESSAGE },
          values,
        });
      }
      return barberFailure(describeAuthAdminError(createError), { values });
    }

    const userId = created.user.id;

    // 2) الترقية إلى حلاق وضبط العمولة بجلسة المدير (RLS). الـ trigger أنشأ
    //    profile بدور client، ونتحقق أن صفاً واحداً تعدّل فعلاً.
    const { data: updated, error: updateError } = await supabase
      .from("profiles")
      .update({
        role: "barber",
        commission_rate: data.commissionRate,
        updated_at: new Date().toISOString(),
      })
      .eq("id", userId)
      .select("id");

    if (updateError || !Array.isArray(updated) || updated.length !== 1) {
      if (updateError) logPostgresError("promote profile", updateError);
      else console.error("[admin/barbers] لم يتعدّل صف profile عند الترقية.");
      await rollbackCreatedUser(admin, userId);
      return barberFailure(
        updateError
          ? describePostgresError(updateError)
          : ROLE_SETUP_FAILED_MESSAGE,
        { values },
      );
    }

    const result: BarberActionState = {
      ...barberSuccess("تم إنشاء حساب الحلاق."),
      credentials: {
        kind: "created",
        barberName: data.fullName,
        phoneLabel: formatBarberPhone(data.phone),
        password,
      },
    };
    return result;
  });
}

/** تعديل الاسم والعمولة (للنموذج: useActionState). الهاتف لا يُعدَّل. */
export async function updateBarberAction(
  _prevState: BarberActionState,
  formData: FormData,
): Promise<BarberActionState> {
  return runAdminAction(async ({ supabase }) => {
    const values = readBarberFormValues(formData);
    const rawId = formData.get("id");

    if (!isValidBarberId(rawId)) {
      return barberFailure(INVALID_REQUEST_MESSAGE, { values });
    }

    const validation = validateBarberEditValues(values);
    if (!validation.ok) {
      return barberFailure("راجع الحقول المظلّلة وحاول مرة أخرى.", {
        fieldErrors: validation.errors,
        values,
      });
    }
    const { data } = validation;

    const { data: updated, error } = await supabase
      .from("profiles")
      .update({
        full_name: data.fullName,
        commission_rate: data.commissionRate,
        updated_at: new Date().toISOString(),
      })
      .eq("id", rawId)
      .eq("role", "barber")
      .select("id");

    if (error) {
      logPostgresError("update barber", error);
      return barberFailure(describePostgresError(error), { values });
    }
    if (!Array.isArray(updated) || updated.length !== 1) {
      return barberFailure(NOT_FOUND_MESSAGE, { values });
    }

    return barberSuccess("تم حفظ التعديلات.", barberEditDataToValues(data));
  });
}

/** إيقاف الحلاق أو تفعيله (تُستدعى مباشرة من Client Component). */
export async function setBarberActiveAction(
  barberId: string,
  isActive: boolean,
): Promise<BarberActionState> {
  return runAdminAction(async ({ supabase }) => {
    if (!isValidBarberId(barberId) || typeof isActive !== "boolean") {
      return barberFailure(INVALID_REQUEST_MESSAGE);
    }

    const { data: updated, error } = await supabase
      .from("profiles")
      .update({ is_active: isActive, updated_at: new Date().toISOString() })
      .eq("id", barberId)
      .eq("role", "barber")
      .select("id");

    if (error) {
      logPostgresError("set barber active", error);
      return barberFailure(describePostgresError(error));
    }
    if (!Array.isArray(updated) || updated.length !== 1) {
      return barberFailure(NOT_FOUND_MESSAGE);
    }

    return barberSuccess(
      isActive
        ? "تم تفعيل الحلاق."
        : "تم إيقاف الحلاق. لن يستطيع الدخول ولن يظهر للزبائن، وتبقى حجوزاته السابقة كما هي.",
    );
  });
}

/** إعادة تعيين كلمة المرور بكلمة مؤقتة جديدة (تُستدعى مباشرة من Client Component). */
export async function resetBarberPasswordAction(
  barberId: string,
): Promise<BarberActionState> {
  return runAdminAction(async ({ supabase }) => {
    if (!isValidBarberId(barberId)) {
      return barberFailure(INVALID_REQUEST_MESSAGE);
    }

    // نتأكد بجلسة المدير أن الهدف حلاق فعلاً: لا نعيد تعيين كلمة مرور مدير أو زبون.
    const { data: target, error: readError } = await supabase
      .from("profiles")
      .select("id, full_name, phone, role")
      .eq("id", barberId)
      .maybeSingle();

    if (readError) {
      logPostgresError("read barber for reset", readError);
      return barberFailure(describePostgresError(readError));
    }

    const row = target as Record<string, unknown> | null;
    if (!row || row.role !== "barber") {
      return barberFailure(NOT_FOUND_MESSAGE);
    }

    const adminResult = getAdminClient();
    if (!adminResult.ok) return barberFailure(adminResult.message);

    const password = generateTemporaryPassword();
    const { error: resetError } = await adminResult.client.auth.admin.updateUserById(
      barberId,
      { password },
    );

    if (resetError) {
      logAuthAdminError("updateUserById", resetError);
      return barberFailure(describeAuthAdminError(resetError));
    }

    const barberName =
      typeof row.full_name === "string" && row.full_name.trim() !== ""
        ? row.full_name.trim()
        : "الحلاق";

    const result: BarberActionState = {
      ...barberSuccess("تم تعيين كلمة مرور مؤقتة جديدة."),
      credentials: {
        kind: "reset",
        barberName,
        phoneLabel: formatBarberPhone(
          typeof row.phone === "string" ? row.phone : null,
        ),
        password,
      },
    };
    return result;
  });
}