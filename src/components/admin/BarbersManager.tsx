"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AdminFormAlert } from "@/components/admin/AdminFormFields";
import { BarberForm } from "@/components/admin/BarberForm";
import {
  resetBarberPasswordAction,
  setBarberActiveAction,
} from "@/lib/admin/barbers-actions";
import {
  barberItemToValues,
  EMPTY_BARBER_VALUES,
  type BarberActionState,
  type BarberCredentials,
  type BarberItem,
} from "@/lib/admin/barbers";

type Notice = { status: "success" | "error"; message: string };
type ConfirmKind = "deactivate" | "reset";
type PendingConfirm = { id: string; kind: ConfirmKind };

const UNEXPECTED_ERROR_MESSAGE =
  "حدث خطأ غير متوقع. حدّث الصفحة وحاول مرة أخرى.";

const primaryButton =
  "inline-flex min-h-11 items-center justify-center rounded-lg bg-brand px-4 text-sm font-bold text-brand-contrast transition hover:bg-brand-strong disabled:cursor-not-allowed disabled:opacity-60";
const secondaryButton =
  "inline-flex min-h-11 items-center justify-center rounded-lg border border-line bg-surface-raised px-4 text-sm font-medium text-ink transition hover:bg-surface disabled:cursor-not-allowed disabled:opacity-60";
const dangerButton =
  "inline-flex min-h-11 items-center justify-center rounded-lg border border-red-300 bg-surface-raised px-4 text-sm font-medium text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60";

export function BarbersManager({ barbers }: { barbers: BarberItem[] }) {
  const router = useRouter();
  const [isRefreshing, startRefresh] = useTransition();
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<PendingConfirm | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [credentials, setCredentials] = useState<BarberCredentials | null>(
    null,
  );

  const locked = busyId !== null || isRefreshing;
  const activeCount = barbers.filter((barber) => barber.isActive).length;

  function refresh() {
    startRefresh(() => {
      router.refresh();
    });
  }

  function openAdd() {
    setAdding(true);
    setEditingId(null);
    setConfirm(null);
    setNotice(null);
  }

  function toggleEdit(id: string) {
    setEditingId((current) => (current === id ? null : id));
    setAdding(false);
    setConfirm(null);
    setNotice(null);
  }

  function handleFormDone(
    message: string,
    newCredentials: BarberCredentials | null,
  ) {
    setAdding(false);
    setEditingId(null);
    if (newCredentials) {
      setCredentials(newCredentials);
      setNotice(null);
    } else {
      setNotice({ status: "success", message });
    }
    refresh();
  }

  async function runRowAction(
    id: string,
    task: () => Promise<BarberActionState>,
  ) {
    setBusyId(id);
    setNotice(null);
    setConfirm(null);
    try {
      const result = await task();
      if (result.status === "success") {
        if (result.credentials) {
          setCredentials(result.credentials);
        } else {
          setNotice({ status: "success", message: result.message ?? "" });
        }
        refresh();
      } else {
        setNotice({
          status: "error",
          message: result.message || UNEXPECTED_ERROR_MESSAGE,
        });
      }
    } catch {
      setNotice({ status: "error", message: UNEXPECTED_ERROR_MESSAGE });
    } finally {
      setBusyId(null);
    }
  }

  function handleConfirm(barber: BarberItem, kind: ConfirmKind) {
    if (kind === "deactivate") {
      void runRowAction(barber.id, () =>
        setBarberActiveAction(barber.id, false),
      );
    } else {
      void runRowAction(barber.id, () => resetBarberPasswordAction(barber.id));
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          {barbers.length} حلاق · {activeCount} فعّال
        </p>
        <button
          type="button"
          onClick={openAdd}
          disabled={locked || adding}
          className={primaryButton}
        >
          إضافة حلاق
        </button>
      </div>

      {credentials ? (
        <CredentialsCard
          credentials={credentials}
          onDismiss={() => setCredentials(null)}
        />
      ) : null}

      {notice ? (
        <AdminFormAlert status={notice.status} message={notice.message} />
      ) : null}

      {adding ? (
        <section
          aria-label="إضافة حلاق"
          className="rounded-xl border border-line bg-surface-raised p-4"
        >
          <h2 className="mb-4 text-base font-bold text-ink">حلاق جديد</h2>
          <BarberForm
            mode="create"
            defaultValues={EMPTY_BARBER_VALUES}
            onDone={handleFormDone}
            onCancel={() => setAdding(false)}
          />
        </section>
      ) : null}

      {barbers.length === 0 ? (
        <p className="rounded-xl border border-line bg-surface-raised p-4 text-sm text-muted">
          لا يوجد حلاقون بعد. أضف أول حلاق ليتمكن الزبائن من الحجز.
        </p>
      ) : (
        <ul className="space-y-3">
          {barbers.map((barber) => (
            <BarberRow
              key={barber.id}
              barber={barber}
              isEditing={editingId === barber.id}
              isBusy={busyId === barber.id}
              locked={locked}
              confirmKind={
                confirm && confirm.id === barber.id ? confirm.kind : null
              }
              onToggleEdit={() => toggleEdit(barber.id)}
              onAskConfirm={(kind) => {
                setConfirm({ id: barber.id, kind });
                setNotice(null);
              }}
              onCancelConfirm={() => setConfirm(null)}
              onConfirm={(kind) => handleConfirm(barber, kind)}
              onActivate={() =>
                void runRowAction(barber.id, () =>
                  setBarberActiveAction(barber.id, true),
                )
              }
              onFormDone={handleFormDone}
            />
          ))}
        </ul>
      )}

      <p className="text-xs text-muted">
        الحلاق الموقوف لا يستطيع الدخول ولا يظهر للزبائن، ولا يُحذف حتى تبقى
        حجوزاته السابقة سليمة. تغيير نسبة العمولة يسري على الحجوزات الجديدة
        فقط.
      </p>
    </div>
  );
}

type BarberRowProps = {
  barber: BarberItem;
  isEditing: boolean;
  isBusy: boolean;
  locked: boolean;
  confirmKind: ConfirmKind | null;
  onToggleEdit: () => void;
  onAskConfirm: (kind: ConfirmKind) => void;
  onCancelConfirm: () => void;
  onConfirm: (kind: ConfirmKind) => void;
  onActivate: () => void;
  onFormDone: (
    message: string,
    credentials: BarberCredentials | null,
  ) => void;
};

function BarberRow({
  barber,
  isEditing,
  isBusy,
  locked,
  confirmKind,
  onToggleEdit,
  onAskConfirm,
  onCancelConfirm,
  onConfirm,
  onActivate,
  onFormDone,
}: BarberRowProps) {
  return (
    <li
      aria-busy={isBusy}
      className="rounded-xl border border-line bg-surface-raised p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3
              className={`text-base font-bold ${
                barber.isActive ? "text-ink" : "text-muted"
              }`}
            >
              {barber.displayName}
            </h3>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                barber.isActive
                  ? "bg-brand-soft text-ink"
                  : "border border-line bg-surface text-muted"
              }`}
            >
              {barber.isActive ? "فعّال" : "موقوف"}
            </span>
          </div>
          <p className="mt-1 text-sm text-muted">
            <span dir="ltr">{barber.phoneLabel}</span> · العمولة{" "}
            <span dir="ltr">{barber.commissionLabel}</span>
          </p>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onToggleEdit}
          disabled={locked}
          aria-expanded={isEditing}
          className={secondaryButton}
        >
          {isEditing ? "إغلاق التعديل" : "تعديل"}
        </button>
        <button
          type="button"
          onClick={() => onAskConfirm("reset")}
          disabled={locked}
          className={secondaryButton}
        >
          كلمة مرور جديدة
        </button>
        {barber.isActive ? (
          <button
            type="button"
            onClick={() => onAskConfirm("deactivate")}
            disabled={locked}
            className={dangerButton}
          >
            إيقاف
          </button>
        ) : (
          <button
            type="button"
            onClick={onActivate}
            disabled={locked}
            className={secondaryButton}
          >
            تفعيل
          </button>
        )}
      </div>

      {confirmKind ? (
        <div
          role="group"
          aria-label="تأكيد العملية"
          className="mt-3 rounded-lg border border-line bg-surface p-3"
        >
          <p className="text-sm text-ink">
            {confirmKind === "deactivate"
              ? "سيُمنع الحلاق من الدخول ولن يظهر للزبائن. حجوزاته القائمة تبقى كما هي، فتابعها يدوياً. هل تريد المتابعة؟"
              : "ستُولَّد كلمة مرور مؤقتة جديدة تعمل فوراً وتتوقف القديمة عن العمل، وتظهر لك مرة واحدة فقط. هل تريد المتابعة؟"}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onConfirm(confirmKind)}
              disabled={locked}
              className={confirmKind === "deactivate" ? dangerButton : primaryButton}
            >
              تأكيد
            </button>
            <button
              type="button"
              onClick={onCancelConfirm}
              disabled={locked}
              className={secondaryButton}
            >
              إلغاء
            </button>
          </div>
        </div>
      ) : null}

      {isEditing ? (
        <div className="mt-4 border-t border-line pt-4">
          <BarberForm
            mode="edit"
            barberId={barber.id}
            phoneLabel={barber.phoneLabel}
            defaultValues={barberItemToValues(barber)}
            onDone={onFormDone}
            onCancel={onToggleEdit}
          />
        </div>
      ) : null}
    </li>
  );
}

function CredentialsCard({
  credentials,
  onDismiss,
}: {
  credentials: BarberCredentials;
  onDismiss: () => void;
}) {
  const [copyState, setCopyState] = useState<"idle" | "done" | "failed">(
    "idle",
  );

  async function copyPassword() {
    try {
      await navigator.clipboard.writeText(credentials.password);
      setCopyState("done");
    } catch {
      setCopyState("failed");
    }
  }

  return (
    <section
      role="status"
      aria-label="بيانات دخول الحلاق"
      className="rounded-xl border-2 border-brand bg-surface-raised p-4"
    >
      <h2 className="text-base font-bold text-ink">
        {credentials.kind === "created"
          ? "تم إنشاء حساب الحلاق"
          : "كلمة مرور مؤقتة جديدة"}
      </h2>

      <dl className="mt-3 space-y-2 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <dt className="text-muted">الحلاق:</dt>
          <dd className="font-medium text-ink">{credentials.barberName}</dd>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <dt className="text-muted">رقم الدخول:</dt>
          <dd dir="ltr" className="font-medium text-ink">
            {credentials.phoneLabel}
          </dd>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <dt className="text-muted">كلمة المرور المؤقتة:</dt>
          <dd>
            <code
              dir="ltr"
              className="select-all rounded-md bg-brand-soft px-3 py-1.5 font-mono text-lg font-bold tracking-wider text-ink"
            >
              {credentials.password}
            </code>
          </dd>
        </div>
      </dl>

      <p className="mt-3 text-sm text-ink">
        تظهر هذه الكلمة مرة واحدة فقط. انسخها وسلّمها للحلاق الآن؛ لن تستطيع
        رؤيتها لاحقاً. إن فُقدت فاستخدم «كلمة مرور جديدة».
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" onClick={copyPassword} className={primaryButton}>
          نسخ كلمة المرور
        </button>
        <button type="button" onClick={onDismiss} className={secondaryButton}>
          تم التسليم، أخفِ البيانات
        </button>
        <span aria-live="polite" className="text-sm text-muted">
          {copyState === "done" ? "تم النسخ." : null}
          {copyState === "failed"
            ? "تعذّر النسخ تلقائياً، انسخها يدوياً."
            : null}
        </span>
      </div>
    </section>
  );
}