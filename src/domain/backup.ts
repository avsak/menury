import { addDays, toLocalDate } from './dates';
import { COOK_TIMES, DEFAULT_COVER } from './types';
import type { CookTime, Cover, Dish, HistoryEntry } from './types';
import type { LegacyHistoryEntry } from './migration';
import { categoryFor, migrateDish, migrateHistory, migrateSoups } from './migration';
import { compareHistory } from './history';
import { ART_COUNT, COLOR_COUNT } from './palette';

/** Version 4: separate soup category; version 3 introduced stable decision IDs. */
export const BACKUP_VERSION = 4;

export interface Backup {
  app: 'menury';
  version: number;
  exportedAt: string;
  dishes: Dish[];
  history: HistoryEntry[];
}

export interface ParsedBackup {
  dishes: Dish[];
  history: HistoryEntry[];
  skipped: number;
}

export class BackupError extends Error {}

export function makeBackup(dishes: Dish[], history: HistoryEntry[], now: Date): Backup {
  const sorted = [...history].sort(compareHistory);
  return { app: 'menury', version: BACKUP_VERSION, exportedAt: now.toISOString(), dishes, history: sorted };
}

export function backupFileName(today: string): string {
  return `menury-${today}.json`;
}

/**
 * Reads a backup file. Lenient on purpose so a list can be written by hand:
 * accepts a Menury backup, `{ "dishes": [...] }` or a bare array, fills in missing
 * ids, covers and dates, and understands `daysSinceCooked` (as in seed-dishes.json).
 * The journal (`history`) is optional; broken entries are skipped.
 */
export function parseBackup(text: string, today: string, newId: () => string): ParsedBackup {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new BackupError('Это не файл Menury: не получилось прочитать JSON.');
  }
  if (isObject(raw)) {
    if ('version' in raw && ![1, 2, 3, BACKUP_VERSION].includes(raw.version as number)) {
      throw new BackupError('Версия файла Menury не поддерживается.');
    }
    if (('history' in raw || raw.version === 3 || raw.version === BACKUP_VERSION) && !Array.isArray(raw.history)) {
      throw new BackupError('Не удалось прочитать журнал в файле.');
    }
  }
  const list = Array.isArray(raw) ? raw : isObject(raw) && Array.isArray(raw.dishes) ? raw.dishes : null;
  if (!list) throw new BackupError('В файле нет списка блюд.');

  const dishes: Dish[] = [];
  const seen = new Set<string>();
  for (const item of list) {
    const dish = normalizeDish(item, today, newId);
    if (!dish) continue;
    if (seen.has(dish.id)) continue;
    seen.add(dish.id);
    dishes.push(dish);
  }
  if (list.length > 0 && dishes.length === 0) throw new BackupError('Ни одно блюдо в файле не удалось прочитать.');

  const names = new Map(dishes.map((d) => [d.id, d.name]));
  const rawHistory = isObject(raw) && Array.isArray(raw.history) ? raw.history : [];
  const history = new Map<string, LegacyHistoryEntry>();
  for (const item of rawHistory) {
    const entry = normalizeEntry(item, names, isObject(raw) && (raw.version === 3 || raw.version === BACKUP_VERSION));
    if (entry && !history.has(entry.id)) history.set(entry.id, entry);
  }
  const collection = { dishes, history: migrateHistory([...history.values()]) };
  const migrated = isObject(raw) && raw.version === BACKUP_VERSION ? collection : migrateSoups(collection.dishes, collection.history);
  return { ...migrated, skipped: list.length - dishes.length + rawHistory.length - history.size };
}

function normalizeEntry(item: unknown, names: Map<string, string>, requiresStableId: boolean): LegacyHistoryEntry | null {
  if (!isObject(item)) return null;
  const { date, tab, dishId } = item;
  const validId = typeof item.id === 'string' && !!item.id.trim();
  const validOrder = typeof item.order === 'number' && Number.isSafeInteger(item.order) && item.order >= 0;
  if (requiresStableId && (!validId || !validOrder)) return null;
  if (!isLocalDate(date)) return null;
  if (typeof tab !== 'string' || !categoryFor(tab)) return null;
  if (typeof dishId !== 'string' || !dishId) return null;
  const dishName = (typeof item.dishName === 'string' ? item.dishName.trim() : '') || names.get(dishId);
  if (!dishName) return null;
  return { id: validId ? item.id as string : `${date}:${tab}`, date,
    tab, dishId, dishName, order: validOrder ? item.order as number : undefined,
    updatedAt: item.updatedAt };
}

export interface NoteUpdate {
  id: string;
  note: string;
}

export interface MergePlan {
  /** Dishes to add. */
  fresh: Dish[];
  /** New notes for dishes already in the app. */
  noteUpdates: NoteUpdate[];
  /** Journal entries with previously unseen identifiers. */
  history: HistoryEntry[];
}

/**
 * «Добавить новые»: dishes that aren't in the app yet are added; for dishes that already
 * exist (same id, or same name and categories) only the note is taken from the file,
 * and only when the file has a non-empty note that differs. Everything else stays as is.
 *
 * Journal entries are added for IDs that have no entry in the app yet (the app's
 * own entry wins). Their dish ids are pointed at the matching dish in the app.
 */
export function mergeIncoming(
  existing: Dish[],
  incoming: Dish[],
  existingHistory: HistoryEntry[] = [],
  incomingHistory: HistoryEntry[] = [],
): MergePlan {
  const byId = new Map(existing.map((d) => [d.id, d]));
  const byName = new Map(existing.map((d) => [nameKey(d), d]));
  const fresh: Dish[] = [];
  const notes = new Map<string, string>();
  const idMap = new Map<string, string>();
  for (const d of incoming) {
    const match = byId.get(d.id) ?? byName.get(nameKey(d));
    if (!match) {
      fresh.push(d);
      byId.set(d.id, d);
      byName.set(nameKey(d), d);
      continue;
    }
    idMap.set(d.id, match.id);
    if (d.note && d.note !== match.note) notes.set(match.id, d.note);
  }

  const taken = new Set(existingHistory.map((e) => e.id));
  const history: HistoryEntry[] = [];
  for (const e of incomingHistory) {
    if (taken.has(e.id)) continue;
    taken.add(e.id);
    const dishId = idMap.get(e.dishId) ?? e.dishId;
    history.push({ ...e, dishId });
  }

  return {
    fresh,
    noteUpdates: [...notes].map(([id, note]) => ({ id, note })),
    history,
  };
}

function nameKey(d: Dish): string {
  return JSON.stringify([d.name.trim().toLowerCase().replaceAll('ё', 'е'), [...d.categories].sort()]);
}

function normalizeDish(item: unknown, today: string, newId: () => string): Dish | null {
  if (!isObject(item)) return null;
  const name = typeof item.name === 'string' ? item.name.trim() : '';
  if (!name) return null;

  const cookTime = COOK_TIMES.includes(item.cookTime as CookTime) ? item.cookTime as CookTime : undefined;

  let lastCookedAt: string | undefined;
  if (isLocalDate(item.lastCookedAt)) {
    lastCookedAt = item.lastCookedAt;
  } else if (typeof item.daysSinceCooked === 'number' && Number.isFinite(item.daysSinceCooked) && item.daysSinceCooked >= 0) {
    lastCookedAt = addDays(today, -Math.round(item.daysSinceCooked));
  }

  const dish = migrateDish({
    id: typeof item.id === 'string' && item.id ? item.id : newId(),
    name,
    categories: item.categories, features: item.features, wantToTry: item.wantToTry, section: item.section, meals: item.meals,
    cover: normalizeCover(item.cover),
    createdAt: typeof item.createdAt === 'string' && !Number.isNaN(Date.parse(item.createdAt))
      ? item.createdAt
      : new Date().toISOString(),
  });
  if (cookTime) dish.cookTime = cookTime;
  if (typeof item.note === 'string' && item.note.trim()) dish.note = item.note.trim();
  if (typeof item.link === 'string' && item.link.trim()) dish.link = item.link.trim();
  if (lastCookedAt) dish.lastCookedAt = lastCookedAt;
  if (isLocalDate(item.originalCookedAt)) dish.originalCookedAt = item.originalCookedAt;
  return dish;
}

function normalizeCover(raw: unknown): Cover {
  if (!isObject(raw)) return { ...DEFAULT_COVER };
  const art = raw.art === null
    ? null
    : isIndex(raw.art, ART_COUNT) ? raw.art : DEFAULT_COVER.art;
  const color = isIndex(raw.color, COLOR_COUNT) ? raw.color : DEFAULT_COVER.color;
  return { art, color };
}

function isIndex(v: unknown, count: number): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < count;
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isLocalDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  return toLocalDate(new Date(year, month - 1, day)) === value;
}
