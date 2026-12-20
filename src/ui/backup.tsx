import { useRef, useState, type ReactNode } from 'react';
import { applyMerge, db, newId, replaceAll, setMeta } from '../db';
import { BackupError, backupFileName, makeBackup, mergeIncoming, parseBackup } from '../domain/backup';
import type { MergePlan, ParsedBackup } from '../domain/backup';
import { toLocalDate } from '../domain/dates';
import { plural } from '../domain/format';

export const LAST_EXPORT_KEY = 'lastExportAt';

/**
 * Saves all dishes and the cooking journal to a JSON file. On iPhone this opens the share sheet
 * («Сохранить в Файлы», AirDrop, мессенджер); elsewhere it downloads the file.
 * Returns false if the user cancelled.
 */
export async function exportBackup(): Promise<boolean> {
  const now = new Date();
  const [dishes, history] = await Promise.all([db.dishes.toArray(), db.history.toArray()]);
  const json = JSON.stringify(makeBackup(dishes, history, now), null, 2);
  const name = backupFileName(toLocalDate(now));
  const file = new File([json], name, { type: 'application/json' });

  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return false;
      throw e;
    }
  } else {
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  await setMeta(LAST_EXPORT_KEY, now.toISOString());
  return true;
}

const dishesWord = (n: number) => `${n} ${plural(n, ['блюдо', 'блюда', 'блюд'])}`;
const entriesWord = (n: number) => `${n} ${plural(n, ['запись', 'записи', 'записей'])}`;

/** «В файле 21 блюдо и 40 записей журнала». */
function fileSummary({ dishes, history }: ParsedBackup): string {
  return `${dishesWord(dishes.length)} и ${entriesWord(history.length)} журнала`;
}

/** Button that picks a file and loads dishes from it, asking how to merge when the list isn't empty. */
export function ImportButton({
  className,
  children,
  onDone,
}: {
  className?: string;
  children: ReactNode;
  onDone?: (message: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<{ file: ParsedBackup; plan: MergePlan; existing: number; existingHistory: number } | null>(null);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const parsed = parseBackup(await file.text(), toLocalDate(new Date()), newId);
      const [existing, history] = await Promise.all([db.dishes.toArray(), db.history.toArray()]);
      const plan = mergeIncoming(existing, parsed.dishes, history, parsed.history);
      setPending({ file: parsed, plan, existing: existing.length, existingHistory: history.length });
    } catch (e) {
      onDone?.(e instanceof BackupError ? e.message : 'Не получилось загрузить файл.');
    }
  };

  const replace = async () => {
    if (!pending) return;
    try {
      if ((pending.existing || pending.existingHistory) && !await exportBackup()) return;
      if (!confirm('Заменить коллекцию и журнал данными из файла?')) return;
      await replaceAll(pending.file.dishes, pending.file.history);
    } catch {
      onDone?.('Не получилось сохранить копию или заменить коллекцию.');
      return;
    }
    setPending(null);
    onDone?.(`Загружено: ${fileSummary(pending.file)}`);
  };

  const add = async () => {
    if (!pending) return;
    const { plan } = pending;
    try { await applyMerge(plan); } catch { onDone?.('Не получилось добавить данные'); return; }
    setPending(null);
    const parts = [];
    if (plan.fresh.length) parts.push(`добавлено: ${dishesWord(plan.fresh.length)}`);
    if (plan.noteUpdates.length) parts.push(`обновлены заметки: ${plan.noteUpdates.length}`);
    if (plan.history.length) parts.push(`в журнал добавлено: ${entriesWord(plan.history.length)}`);
    const msg = parts.join(', ');
    onDone?.(msg ? msg[0].toUpperCase() + msg.slice(1) : 'Нового в файле нет');
  };

  const nothingNew = pending && !pending.plan.fresh.length && !pending.plan.noteUpdates.length && !pending.plan.history.length;

  return (
    <>
      <button type="button" className={className} onClick={() => input.current?.click()}>
        {children}
      </button>
      <input
        ref={input}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(e) => {
          void onFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      {pending && (
        <div className="sheet-backdrop" onClick={() => setPending(null)}>
          <div className="sheet" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <h2>В файле {fileSummary(pending.file)}</h2>
            <p className="muted">Сейчас в приложении {dishesWord(pending.existing)} и {entriesWord(pending.existingHistory)} журнала.</p>
            <p>Пропущено записей: {pending.file.skipped}. Замена удалит текущие блюда и журнал.</p>
            <button type="button" className="btn-accent btn-block" onClick={() => void add()} disabled={!!nothingNew}>
              {nothingNew ? 'Нового в файле нет' : 'Добавить новое'}
            </button>
            {!nothingNew && <p className="sheet__hint">{addHint(pending.plan)}</p>}
            <button type="button" className="btn-secondary btn-block" onClick={() => void replace()}>
              Сохранить копию и заменить
            </button>
            <button type="button" className="btn-text" onClick={() => setPending(null)}>
              Отмена
            </button>
          </div>
        </div>
      )}
    </>
  );
}

/** What «Добавить новое» will do: «3 блюда, 5 заметок, 12 записей журнала». */
function addHint(plan: MergePlan): string {
  const parts = [];
  if (plan.fresh.length) parts.push(dishesWord(plan.fresh.length));
  if (plan.noteUpdates.length) parts.push(`${plan.noteUpdates.length} ${plural(plan.noteUpdates.length, ['заметка', 'заметки', 'заметок'])}`);
  if (plan.history.length) parts.push(`${entriesWord(plan.history.length)} журнала`);
  return parts.join(', ');
}
