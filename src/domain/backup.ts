import { addDays } from './dates';
import { COOK_TIMES, DEFAULT_COVER, MEALS, SECTIONS } from './types';
import type { CookTime, Cover, Dish, Meal, Section } from './types';
import { ART_COUNT, COLOR_COUNT } from './palette';

export const BACKUP_VERSION = 1;

export interface Backup {
  app: 'menury';
  version: number;
  exportedAt: string;
  dishes: Dish[];
}

export class BackupError extends Error {}

export function makeBackup(dishes: Dish[], now: Date): Backup {
  return { app: 'menury', version: BACKUP_VERSION, exportedAt: now.toISOString(), dishes };
}

export function backupFileName(today: string): string {
  return `menury-${today}.json`;
}

/**
 * Reads a backup file. Lenient on purpose so a list can be written by hand:
 * accepts a Menury backup, `{ "dishes": [...] }` or a bare array, fills in missing
 * ids, covers and dates, and understands `daysSinceCooked` (as in seed-dishes.json).
 */
export function parseBackup(text: string, today: string, newId: () => string): Dish[] {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new BackupError('Это не файл Menury: не получилось прочитать JSON.');
  }
  const list = Array.isArray(raw) ? raw : isObject(raw) && Array.isArray(raw.dishes) ? raw.dishes : null;
  if (!list) throw new BackupError('В файле нет списка блюд.');

  const dishes: Dish[] = [];
  const seen = new Set<string>();
  for (const item of list) {
    const dish = normalizeDish(item, today, newId);
    if (!dish) continue;
    if (seen.has(dish.id)) dish.id = newId();
    seen.add(dish.id);
    dishes.push(dish);
  }
  if (list.length > 0 && dishes.length === 0) throw new BackupError('Ни одно блюдо в файле не удалось прочитать.');
  return dishes;
}

export interface NoteUpdate {
  id: string;
  note: string;
}

/**
 * «Добавить новые»: dishes that aren't in the app yet are added; for dishes that already
 * exist (same id, or same name within a section) only the note is taken from the file,
 * and only when the file has a non-empty note that differs. Everything else stays as is.
 */
export function mergeIncoming(existing: Dish[], incoming: Dish[]): { fresh: Dish[]; noteUpdates: NoteUpdate[] } {
  const byId = new Map(existing.map((d) => [d.id, d]));
  const byName = new Map(existing.map((d) => [nameKey(d), d]));
  const fresh: Dish[] = [];
  const updates = new Map<string, string>();
  for (const d of incoming) {
    const match = byId.get(d.id) ?? byName.get(nameKey(d));
    if (!match) fresh.push(d);
    else if (d.note && d.note !== match.note) updates.set(match.id, d.note);
  }
  return { fresh, noteUpdates: [...updates].map(([id, note]) => ({ id, note })) };
}

function nameKey(d: Dish): string {
  return `${d.section}:${d.name.trim().toLowerCase().replaceAll('ё', 'е')}`;
}

function normalizeDish(item: unknown, today: string, newId: () => string): Dish | null {
  if (!isObject(item)) return null;
  const name = typeof item.name === 'string' ? item.name.trim() : '';
  if (!name) return null;

  const section: Section = SECTIONS.includes(item.section as Section) ? (item.section as Section) : 'often';
  const hasMeals = section === 'often' || section === 'try';
  const meals = hasMeals && Array.isArray(item.meals)
    ? MEALS.filter((m) => (item.meals as unknown[]).includes(m))
    : ([] as Meal[]);
  const cookTime = section !== 'treats' && COOK_TIMES.includes(item.cookTime as CookTime)
    ? (item.cookTime as CookTime)
    : undefined;

  let lastCookedAt: string | undefined;
  if (typeof item.lastCookedAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.lastCookedAt)) {
    lastCookedAt = item.lastCookedAt;
  } else if (typeof item.daysSinceCooked === 'number' && item.daysSinceCooked >= 0) {
    lastCookedAt = addDays(today, -Math.round(item.daysSinceCooked));
  }

  const dish: Dish = {
    id: typeof item.id === 'string' && item.id ? item.id : newId(),
    name,
    section,
    meals,
    cover: normalizeCover(item.cover),
    createdAt: typeof item.createdAt === 'string' && !Number.isNaN(Date.parse(item.createdAt))
      ? item.createdAt
      : new Date().toISOString(),
  };
  if (cookTime) dish.cookTime = cookTime;
  if (typeof item.note === 'string' && item.note.trim()) dish.note = item.note.trim();
  if (typeof item.link === 'string' && item.link.trim()) dish.link = item.link.trim();
  if (lastCookedAt) dish.lastCookedAt = lastCookedAt;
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
