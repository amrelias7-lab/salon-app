import type { Metadata } from "next";
import { Suspense } from "react";
import { BrandingAssetsSection } from "@/components/admin/BrandingAssetsSection";
import { SettingsForm } from "@/components/admin/SettingsForm";
import { requireAdmin } from "@/lib/admin/guard";
import {
  SALON_SETTINGS_ROW_ID,
  SETTINGS_SELECT_COLUMNS,
  settingsRowToValues,
} from "@/lib/admin/settings";

export const metadata: Metadata = {
  title: "الإعدادات",
};

function SettingsUnavailable({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="rounded-2xl border border-line bg-surface-raised p-5 text-sm text-ink"
    >
      {message}
    </div>
  );
}

function SettingsSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden="true">
      <div className="h-44 animate-pulse rounded-2xl bg-line/60" />
      <div className="h-44 animate-pulse rounded-2xl bg-line/60" />
      <div className="h-72 animate-pulse rounded-2xl bg-line/60" />
    </div>
  );
}

async function SettingsContent() {
  // لا نكتفي بحماية التخطيط (انظر التعليق في layout.tsx)
  const { supabase } = await requireAdmin();

  const { data, error } = await supabase
    .from("salon_settings")
    .select(SETTINGS_SELECT_COLUMNS)
    .eq("id", SALON_SETTINGS_ROW_ID)
    .maybeSingle();

  if (error) {
    console.error("[admin/settings] تعذّرت قراءة الإعدادات:", error.message);
    return (
      <SettingsUnavailable message="تعذّر تحميل الإعدادات الآن. حدّث الصفحة وحاول مرة أخرى." />
    );
  }

  const values = settingsRowToValues(data);

  if (!values) {
    console.error("[admin/settings] لا يوجد صف إعدادات (id = 1).");
    return (
      <SettingsUnavailable message="لم يُعثر على صف إعدادات الصالون في قاعدة البيانات." />
    );
  }

  return <SettingsForm defaultValues={values} />;
}

export default function AdminSettingsPage() {
  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-2xl font-bold text-ink">إعدادات الصالون</h1>
        <p className="mt-1 text-sm text-muted">
          الهوية والمنطقة الزمنية والعملة وقواعد الحجز.
        </p>
      </header>

      <Suspense fallback={<SettingsSkeleton />}>
        <SettingsContent />
      </Suspense>

      <BrandingAssetsSection />
    </div>
  );
}