"use client";

import { useCallback, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { AdminFormAlert } from "@/components/admin/AdminFormFields";
import { TimeOffForm } from "@/components/admin/TimeOffForm";
import { deleteTimeOffAction } from "@/lib/admin/time-off-actions";
import { EMPTY_TIME_OFF_VALUES, type TimeOffEntry } from "@/lib/admin/time-off";

type Editor = { type: "create" } | { type: "edit"; entryId: string };

type Notice = { status: "success" | "error"; message: string };

const secondaryButtonClass =
  "min-h-10 rounded-lg border border-line bg-surface-raised px-3 text-sm font-medium text-ink transition hover:bg-surface disabled:cursor-not-allowed disabled:opacity-50";

const primaryButtonClass =
  "min-h-10 rounded-lg bg-brand px-4 text-sm font-medium text-brand-contrast transition hover:bg-brand-strong disabled:cursor-not-allowed disabled:opacity-50";

const dangerButtonClass =
  "min-h-10 rounded-lg bg-red-700 px-3 text-sm font-medium text-white transition hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-50";

const GENERIC_CLIENT_ERROR = "تعذّر تنفيذ العملية. حاول مرة أخرى.";

type TimeOffManagerProps = {
  barberId: string;
  active: TimeOffEntry[];
  past: TimeOffEntry[];
  hiddenPastCount: number;
};

export function TimeOffManager({
  barberId,
  active,
  past,
  hiddenPastCount,
}: TimeOffManagerProps) {
  const router = useRouter();
  const [isRefreshing, startTransition] = useTransition();
  const [editor, setEditor] = useState<Editor | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  const locked = busyId !== null || isRefreshing;
  const creating = editor !== null && editor.type === "create";

  const refresh = useCallback(() => {
    startTransition(() => {
      router.refresh();
    });
  }, [router]);

  const onFormDone = useCallback(
    (message: string) => {
      setEditor(null);
      setNotice({ status: "success", message });
      refresh();
    },
    [refresh],
  );

  const closeEditor = useCallback(() => setEditor(null), []);

  function openCreate() {
    setNotice(null);
    setConfirmDeleteId(null);
    setEditor({ type: "create" });
  }

  function openEdit(entryId: string) {
    setNotice(null);
    setConfirmDeleteId(null);
    setEditor({ type: "edit", entryId });
  }

  function askDelete(entryId: string) {
    setNotice(null);
    setEditor(null);
    setConfirmDeleteId(entryId);
  }

  async function runDelete(entryId: string) {
    setBusyId(entryId);
    setNotice(null);
    try {
      const result = await deleteTimeOffAction(entryId);
      if (result.status === "success") {
        setNotice({ status: "success", message: result.message ?? "تم الحذف." });
        refresh();
      } else {
        setNotice({ status: "error", message: result.message ?? GENERIC_CLIENT_ERROR });
      }
    } catch {
      setNotice({ status: "error", message: GENERIC_CLIENT_ERROR });
    } finally {
      setBusyId(null);
      setConfirmDeleteId(null);
    }
  }

  function renderRow(entry: TimeOffEntry, canEdit: boolean) {
    return (
      <TimeOffRow
        key={entry.id}
        entry={entry}
        barberId={barberId}
        canEdit={canEdit}
        editing={editor !== null && editor.type === "edit" && editor.entryId === entry.id}
        confirming={confirmDeleteId === entry.id}
        busy={busyId === entry.id}
        locked={locked}
        onEdit={() => openEdit(entry.id)}
        onCloseEdit={closeEditor}
        onFormDone={onFormDone}
        onAskDelete={() => askDelete(entry.id)}
        onCancelDelete={() => setConfirmDeleteId(null)}
        onConfirmDelete={() => {
          void runDelete(entry.id);
        }}
      />
    );
  }

  return (
    <section aria-labelledby="time-off-heading" className="mt-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="time-off-heading" className="text-lg font-bold text-ink">
            الإجازات
          </h2>
          <p className="mt-1 text-sm text-muted">
            فترات لا يمكن الحجز فيها عند هذا الحلاق (إجازة أو سفر أو ظرف طارئ).
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          disabled={locked || creating}
          className={primaryButtonClass}
        >
          إضافة إجازة
        </button>
      </div>

      <div className="mt-4 space-y-3">
        {notice ? <AdminFormAlert status={notice.status} message={notice.message} /> : null}

        {creating ? (
          <TimeOffForm
            mode="create"
            barberId={barberId}
            defaultValues={EMPTY_TIME_OFF_VALUES}
            onDone={onFormDone}
            onCancel={closeEditor}
          />
        ) : null}

        {active.length === 0 ? (
          <p className="rounded-2xl border border-line bg-surface-raised p-4 text-sm text-muted">
            لا توجد إجازات جارية أو قادمة.
          </p>
        ) : (
          <ul className="space-y-2">{active.map((entry) => renderRow(entry, true))}</ul>
        )}

        {past.length > 0 ? (
          <details className="rounded-2xl border border-line bg-surface-raised p-4">
            <summary className="cursor-pointer text-sm font-medium text-ink">
              الإجازات المنتهية ({past.length})
            </summary>
            <ul className="mt-3 space-y-2">{past.map((entry) => renderRow(entry, false))}</ul>
            {hiddenPastCount > 0 ? (
              <p className="mt-3 text-xs text-muted">
                تُعرض آخر {past.length} إجازات منتهية فقط.
              </p>
            ) : null}
          </details>
        ) : null}
      </div>
    </section>
  );
}

type TimeOffRowProps = {
  entry: TimeOffEntry;
  barberId: string;
  canEdit: boolean;
  editing: boolean;
  confirming: boolean;
  busy: boolean;
  locked: boolean;
  onEdit: () => void;
  onCloseEdit: () => void;
  onFormDone: (message: string) => void;
  onAskDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
};

function TimeOffRow({
  entry,
  barberId,
  canEdit,
  editing,
  confirming,
  busy,
  locked,
  onEdit,
  onCloseEdit,
  onFormDone,
  onAskDelete,
  onCancelDelete,
  onConfirmDelete,
}: TimeOffRowProps) {
  if (editing) {
    return (
      <li>
        <TimeOffForm
          mode="edit"
          barberId={barberId}
          entryId={entry.id}
          defaultValues={entry.values}
          onDone={onFormDone}
          onCancel={onCloseEdit}
        />
      </li>
    );
  }

  return (
    <li className="rounded-xl border border-line bg-surface px-3 py-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm text-ink">
            <bdi>{entry.summary}</bdi>
          </p>
          {entry.reason ? <p className="mt-0.5 text-xs text-muted">{entry.reason}</p> : null}
        </div>

        <span className="flex flex-wrap items-center gap-2">
          {entry.phase === "current" ? (
            <span className="rounded-full bg-brand-soft px-3 py-1 text-xs font-medium text-brand">
              جارية الآن
            </span>
          ) : null}

          {confirming ? (
            <>
              <button
                type="button"
                onClick={onConfirmDelete}
                disabled={locked}
                className={dangerButtonClass}
              >
                {busy ? "جارٍ الحذف..." : "تأكيد الحذف"}
              </button>
              <button
                type="button"
                onClick={onCancelDelete}
                disabled={locked}
                className={secondaryButtonClass}
              >
                إلغاء
              </button>
            </>
          ) : (
            <>
              {canEdit ? (
                <button
                  type="button"
                  onClick={onEdit}
                  disabled={locked}
                  aria-label={`تعديل الإجازة: ${entry.summary}`}
                  className={secondaryButtonClass}
                >
                  تعديل
                </button>
              ) : null}
              <button
                type="button"
                onClick={onAskDelete}
                disabled={locked}
                aria-label={`حذف الإجازة: ${entry.summary}`}
                className={secondaryButtonClass}
              >
                حذف
              </button>
            </>
          )}
        </span>
      </div>
    </li>
  );
}