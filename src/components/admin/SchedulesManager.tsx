"use client";

import { useCallback, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { AdminFormAlert } from "@/components/admin/AdminFormFields";
import { ScheduleEntryForm } from "@/components/admin/ScheduleEntryForm";
import { deleteScheduleEntryAction } from "@/lib/admin/schedules-actions";
import {
  EMPTY_SCHEDULE_ENTRY_VALUES,
  WEEKLY_ENTRY_ADD_LABELS,
  WEEKLY_ENTRY_EMPTY_LABELS,
  WEEKLY_ENTRY_KINDS,
  WEEKLY_ENTRY_KIND_LABELS,
  WEEKLY_ENTRY_NAMES,
  WEEK_DAYS,
  getEntriesFor,
  scheduleEntryToValues,
  type ScheduleEntry,
  type WeeklyEntryKind,
} from "@/lib/admin/schedules";

type Editor =
  | { type: "create"; dayOfWeek: number; kind: WeeklyEntryKind }
  | { type: "edit"; entryId: string };

type Notice = { status: "success" | "error"; message: string };

type Controller = {
  barberId: string;
  locked: boolean;
  busyId: string | null;
  editor: Editor | null;
  confirmDeleteId: string | null;
  openCreate: (dayOfWeek: number, kind: WeeklyEntryKind) => void;
  openEdit: (entryId: string) => void;
  closeEditor: () => void;
  askDelete: (entryId: string) => void;
  cancelDelete: () => void;
  confirmDelete: (entryId: string) => void;
  onFormDone: (message: string) => void;
};

const secondaryButtonClass =
  "min-h-10 rounded-lg border border-line bg-surface-raised px-3 text-sm font-medium text-ink transition hover:bg-surface disabled:cursor-not-allowed disabled:opacity-50";

const dangerButtonClass =
  "min-h-10 rounded-lg bg-red-700 px-3 text-sm font-medium text-white transition hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-50";

const GENERIC_CLIENT_ERROR = "تعذّر تنفيذ العملية. حاول مرة أخرى.";

type SchedulesManagerProps = {
  barberId: string;
  entries: ScheduleEntry[];
};

export function SchedulesManager({ barberId, entries }: SchedulesManagerProps) {
  const router = useRouter();
  const [isRefreshing, startTransition] = useTransition();
  const [editor, setEditor] = useState<Editor | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  const locked = busyId !== null || isRefreshing;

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

  async function runDelete(entryId: string) {
    setBusyId(entryId);
    setNotice(null);
    try {
      const result = await deleteScheduleEntryAction(entryId);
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

  const controller: Controller = {
    barberId,
    locked,
    busyId,
    editor,
    confirmDeleteId,
    openCreate: (dayOfWeek, kind) => {
      setNotice(null);
      setConfirmDeleteId(null);
      setEditor({ type: "create", dayOfWeek, kind });
    },
    openEdit: (entryId) => {
      setNotice(null);
      setConfirmDeleteId(null);
      setEditor({ type: "edit", entryId });
    },
    closeEditor,
    askDelete: (entryId) => {
      setNotice(null);
      setEditor(null);
      setConfirmDeleteId(entryId);
    },
    cancelDelete: () => setConfirmDeleteId(null),
    confirmDelete: (entryId) => {
      void runDelete(entryId);
    },
    onFormDone,
  };

  return (
    <div className="space-y-4">
      {notice ? <AdminFormAlert status={notice.status} message={notice.message} /> : null}

      {WEEK_DAYS.map((day) => {
        const hasHours = getEntriesFor(entries, day.value, "working_hours").length > 0;
        const headingId = `schedule-day-${day.value}`;

        return (
          <section
            key={day.value}
            aria-labelledby={headingId}
            className="rounded-2xl border border-line bg-surface-raised p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 id={headingId} className="text-base font-bold text-ink">
                {day.label}
              </h3>
              <span
                className={
                  hasHours
                    ? "rounded-full bg-brand-soft px-3 py-1 text-xs font-medium text-brand"
                    : "rounded-full border border-line px-3 py-1 text-xs font-medium text-muted"
                }
              >
                {hasHours ? "دوام" : "لا دوام"}
              </span>
            </div>

            <div className="mt-3 space-y-5">
              {WEEKLY_ENTRY_KINDS.map((kind) => (
                <KindSection
                  key={kind}
                  controller={controller}
                  dayOfWeek={day.value}
                  dayLabel={day.label}
                  kind={kind}
                  entries={getEntriesFor(entries, day.value, kind)}
                />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

type KindSectionProps = {
  controller: Controller;
  dayOfWeek: number;
  dayLabel: string;
  kind: WeeklyEntryKind;
  entries: ScheduleEntry[];
};

function KindSection({ controller, dayOfWeek, dayLabel, kind, entries }: KindSectionProps) {
  const editor = controller.editor;
  const creating =
    editor !== null &&
    editor.type === "create" &&
    editor.dayOfWeek === dayOfWeek &&
    editor.kind === kind;

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-sm font-medium text-muted">{WEEKLY_ENTRY_KIND_LABELS[kind]}</h4>
        <button
          type="button"
          onClick={() => controller.openCreate(dayOfWeek, kind)}
          disabled={controller.locked || creating}
          aria-label={`${WEEKLY_ENTRY_ADD_LABELS[kind]} يوم ${dayLabel}`}
          className={secondaryButtonClass}
        >
          {WEEKLY_ENTRY_ADD_LABELS[kind]}
        </button>
      </div>

      {entries.length === 0 && !creating ? (
        <p className="mt-2 text-sm text-muted">{WEEKLY_ENTRY_EMPTY_LABELS[kind]}</p>
      ) : null}

      {entries.length > 0 ? (
        <ul className="mt-2 space-y-2">
          {entries.map((entry) => (
            <EntryRow key={entry.id} controller={controller} entry={entry} dayLabel={dayLabel} />
          ))}
        </ul>
      ) : null}

      {creating ? (
        <div className="mt-3">
          <ScheduleEntryForm
            mode="create"
            barberId={controller.barberId}
            kind={kind}
            dayOfWeek={dayOfWeek}
            defaultValues={EMPTY_SCHEDULE_ENTRY_VALUES}
            onDone={controller.onFormDone}
            onCancel={controller.closeEditor}
          />
        </div>
      ) : null}
    </div>
  );
}

type EntryRowProps = {
  controller: Controller;
  entry: ScheduleEntry;
  dayLabel: string;
};

function EntryRow({ controller, entry, dayLabel }: EntryRowProps) {
  const editor = controller.editor;
  const isEditing = editor !== null && editor.type === "edit" && editor.entryId === entry.id;

  if (isEditing) {
    return (
      <li>
        <ScheduleEntryForm
          mode="edit"
          barberId={controller.barberId}
          kind={entry.kind}
          dayOfWeek={entry.dayOfWeek}
          entryId={entry.id}
          defaultValues={scheduleEntryToValues(entry)}
          onDone={controller.onFormDone}
          onCancel={controller.closeEditor}
        />
      </li>
    );
  }

  const name = WEEKLY_ENTRY_NAMES[entry.kind];
  const confirming = controller.confirmDeleteId === entry.id;
  const busy = controller.busyId === entry.id;

  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-2">
      <span className="text-sm text-ink">
        من <bdi>{entry.startLabel}</bdi> إلى <bdi>{entry.endLabel}</bdi>
      </span>

      <span className="flex items-center gap-2">
        {confirming ? (
          <>
            <button
              type="button"
              onClick={() => controller.confirmDelete(entry.id)}
              disabled={controller.locked}
              className={dangerButtonClass}
            >
              {busy ? "جارٍ الحذف..." : "تأكيد الحذف"}
            </button>
            <button
              type="button"
              onClick={controller.cancelDelete}
              disabled={controller.locked}
              className={secondaryButtonClass}
            >
              إلغاء
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => controller.openEdit(entry.id)}
              disabled={controller.locked}
              aria-label={`تعديل ${name} يوم ${dayLabel}`}
              className={secondaryButtonClass}
            >
              تعديل
            </button>
            <button
              type="button"
              onClick={() => controller.askDelete(entry.id)}
              disabled={controller.locked}
              aria-label={`حذف ${name} يوم ${dayLabel}`}
              className={secondaryButtonClass}
            >
              حذف
            </button>
          </>
        )}
      </span>
    </li>
  );
}