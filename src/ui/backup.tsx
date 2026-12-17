import { useRef, useState, type ReactNode } from 'react';
import { addDishes, db, newId, replaceAll, setMeta } from '../db';
import { BackupError, backupFileName, makeBackup, mergeIncoming, parseBackup } from '../domain/backup';
import type { NoteUpdate } from '../domain/backup';
import { toLocalDate } from '../domain/dates';
import { plural } from '../domain/format';
import type { Dish } from '../domain/types';

export const LAST_EXPORT_KEY = 'lastExportAt';

/**
 * Saves all dishes to a JSON file. On iPhone this opens the share sheet
 * («Сохранить в Файлы», AirDrop, мессенджер); elsewhere it downloads the file.
 * Returns false if the user cancelled.
 */
export async function exportBackup(): Promise<boolean> {
  const now = new Date();
  const dishes = await db.dishes.toArray();
  const json = JSON.stringify(makeBackup(dishes, now), null, 2);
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
  const [pending, setPending] = useState<{ incoming: Dish[]; fresh: Dish[]; noteUpdates: NoteUpdate[]; existing: number } | null>(null);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const incoming = parseBackup(await file.text(), toLocalDate(new Date()), newId);
      const existing = await db.dishes.toArray();
      if (existing.length === 0) {
        await replaceAll(incoming);
        onDone?.(`Загружено: ${dishesWord(incoming.length)}`);
      } else {
        setPending({ incoming, ...mergeIncoming(existing, incoming), existing: existing.length });
      }
    } catch (e) {
      onDone?.(e instanceof BackupError ? e.message : 'Не получилось загрузить файл.');
    }
  };

  const replace = async () => {
    if (!pending) return;
    await replaceAll(pending.incoming);
    setPending(null);
    onDone?.(`Загружено: ${dishesWord(pending.incoming.length)}`);
  };

  const add = async () => {
    if (!pending) return;
    const { fresh, noteUpdates } = pending;
    await addDishes(fresh, noteUpdates);
    setPending(null);
    const parts = [];
    if (fresh.length) parts.push(`Добавлено: ${dishesWord(fresh.length)}`);
    if (noteUpdates.length) parts.push(`обновлены заметки: ${noteUpdates.length}`);
    const msg = parts.join(', ');
    onDone?.(msg ? msg[0].toUpperCase() + msg.slice(1) : 'Нового в файле нет');
  };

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
            <h2>В файле {dishesWord(pending.incoming.length)}</h2>
            <p className="muted">Сейчас в приложении {dishesWord(pending.existing)}.</p>
            <button type="button" className="btn-accent btn-block" onClick={() => void add()} disabled={!pending.fresh.length && !pending.noteUpdates.length}>
              {addLabel(pending.fresh.length, pending.noteUpdates.length)}
            </button>
            <button type="button" className="btn-secondary btn-block" onClick={() => void replace()}>
              Заменить всё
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

function addLabel(fresh: number, notes: number): string {
  if (fresh && notes) return `Добавить новые (${fresh}) и обновить заметки (${notes})`;
  if (fresh) return `Добавить новые (${fresh})`;
  if (notes) return `Обновить заметки (${notes})`;
  return 'Нового в файле нет';
}
