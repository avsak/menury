import { useEffect, useRef, useState, type ReactNode } from 'react';
import { applyMerge, newId, readCollection, replaceAfterBackup, setMeta } from '../db';
import type { CollectionSnapshot } from '../db';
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
export async function exportBackup(snapshot?: CollectionSnapshot, verifyDownload?: (json: string) => void): Promise<boolean> {
  const now = new Date();
  const { dishes, history } = snapshot ?? await readCollection();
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
    if (verifyDownload) {
      verifyDownload(json);
      return false;
    }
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
  const verificationInput = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<{ file: ParsedBackup; plan: MergePlan; existing: CollectionSnapshot } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const locked = useRef(false);
  const active = useRef(true);
  const [copyToVerify, setCopyToVerify] = useState<string>();
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  const onFile = async (file: File | undefined) => {
    if (!file || locked.current) return;
    setError('');
    setCopyToVerify(undefined);
    try {
      const parsed = parseBackup(await file.text(), toLocalDate(new Date()), newId);
      const existing = await readCollection();
      const plan = mergeIncoming(existing.dishes, parsed.dishes, existing.history, parsed.history);
      setPending({ file: parsed, plan, existing });
    } catch (e) {
      onDone?.(e instanceof BackupError ? e.message : 'Не получилось загрузить файл.');
    }
  };

  const run = async (operation: () => Promise<void>) => {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError('');
    try { await operation(); }
    catch { setError('Не получилось выполнить импорт. Коллекция сохранена. Открой файл ещё раз.'); }
    finally { locked.current = false; setBusy(false); }
  };

  const replace = (verifiedCopy?: File) => run(async () => {
    if (!pending) return;
    const replaced = await replaceAfterBackup(pending.file, pending.existing, async (snapshot) => {
      if (verifiedCopy) {
        if (await verifiedCopy.text() !== copyToVerify) {
          setError('Выбранный файл не совпадает с сохранённой копией. Выбери созданную копию.');
          return false;
        }
        await setMeta(LAST_EXPORT_KEY, new Date().toISOString());
        return true;
      }
      return exportBackup(snapshot, setCopyToVerify);
    }, () => active.current && confirm(pending.existing.dishes.length || pending.existing.history.length
      ? 'Копия сохранена и доступна? Подтверди замену коллекции и журнала.'
      : 'Заменить коллекцию и журнал данными из файла?'));
    if (!replaced) return;
    setPending(null);
    setCopyToVerify(undefined);
    onDone?.(`Загружено: ${fileSummary(pending.file)}`);
  });

  const add = () => run(async () => {
    if (!pending) return;
    const { plan } = pending;
    await applyMerge(plan, pending.existing);
    setPending(null);
    setCopyToVerify(undefined);
    const msg = addHint(plan);
    onDone?.(msg ? `Добавлено: ${msg}` : 'Нового в файле нет');
  });

  const nothingNew = pending && !pending.plan.fresh.length && !pending.plan.noteUpdates.length && !pending.plan.history.length;

  return (
    <>
      <button type="button" className={className} disabled={busy} onClick={() => input.current?.click()}>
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
      <input ref={verificationInput} type="file" accept="application/json,.json" hidden onChange={(event) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (file) void replace(file);
      }} />
      {pending && (
        <div className="sheet-backdrop" onClick={() => { if (!locked.current) { setPending(null); setCopyToVerify(undefined); } }}>
          <div className="sheet" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <h2>В файле {fileSummary(pending.file)}</h2>
            <p className="muted">Сейчас в приложении {dishesWord(pending.existing.dishes.length)} и {entriesWord(pending.existing.history.length)} журнала.</p>
            {error && <p className="notice" role="alert">{error}</p>}
            <p>Пропущено записей: {pending.file.skipped}. Замена удалит текущие блюда и журнал.</p>
            <button type="button" className="btn-accent btn-block" onClick={() => void add()} disabled={busy || !!nothingNew}>
              {nothingNew ? 'Нового в файле нет' : 'Добавить новое'}
            </button>
            {!nothingNew && <p className="sheet__hint">{addHint(pending.plan)}</p>}
            {copyToVerify ? <>
              <p className="sheet__hint">Выбери только что сохранённую копию, чтобы проверить её перед заменой.</p>
              <button type="button" className="btn-secondary btn-block" disabled={busy} onClick={() => verificationInput.current?.click()}>
                Проверить копию и заменить
              </button>
            </> : <button type="button" className="btn-secondary btn-block" onClick={() => void replace()} disabled={busy}>
              Сохранить копию и заменить
            </button>}
            <button type="button" className="btn-text" disabled={busy} onClick={() => { if (!locked.current) { setPending(null); setCopyToVerify(undefined); } }}>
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
