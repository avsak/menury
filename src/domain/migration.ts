import { CATEGORIES, FEATURES } from './types';
import type { Category, Dish, HistoryEntry } from './types';

export function categoryFor(value: unknown): Category | undefined {
  if (value === 'lunch' || value === 'dinner') return 'main';
  return CATEGORIES.find((category) => category === value);
}

export function migrateDish(dish: Record<string, unknown>): Dish {
  const { section, meals, updatedAt, ...fields } = dish;
  const legacyCategories = section === 'snacks' || section === 'treats' ? [section] : Array.isArray(meals) ? meals : [];
  const categories = [...new Set((Array.isArray(fields.categories) ? fields.categories : legacyCategories)
    .map(categoryFor).filter((value): value is Category => !!value))];
  return {
    ...fields,
    categories,
    features: FEATURES.filter((feature) => Array.isArray(fields.features) && fields.features.includes(feature)),
    wantToTry: typeof fields.wantToTry === 'boolean' ? fields.wantToTry : section === 'try',
  } as Dish;
}

export function compareHistory(a: HistoryEntry, b: HistoryEntry): number {
  return a.date.localeCompare(b.date) || a.order - b.order || a.id.localeCompare(b.id);
}

export function migrateHistory(entries: Record<string, unknown>[]): HistoryEntry[] {
  const oldOrder = ['breakfast', 'lunch', 'dinner', 'treats'];
  return [...entries].sort((a, b) => String(a.date).localeCompare(String(b.date))
    || String(a.updatedAt ?? '').localeCompare(String(b.updatedAt ?? ''))
    || oldOrder.indexOf(String(a.tab)) - oldOrder.indexOf(String(b.tab))
    || String(a.id).localeCompare(String(b.id)))
    .map(({ updatedAt, ...entry }, index) => ({
      ...entry,
      tab: categoryFor(entry.tab),
      order: typeof entry.order === 'number' ? entry.order : index + 1,
    } as HistoryEntry));
}
