import { compareHistory, inferOriginalDate, reconcileDish } from './history';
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

export interface LegacyHistoryEntry {
  id: string;
  date: string;
  tab: string;
  dishId: string;
  dishName: string;
  order?: number;
  updatedAt?: unknown;
}

export function migrateHistory(entries: LegacyHistoryEntry[]): HistoryEntry[] {
  const oldOrder = ['breakfast', 'lunch', 'dinner', 'treats'];
  return [...entries].sort((a, b) => a.date.localeCompare(b.date)
    || (typeof a.updatedAt === 'string' && typeof b.updatedAt === 'string' ? a.updatedAt.localeCompare(b.updatedAt) : 0)
    || oldOrder.indexOf(a.tab) - oldOrder.indexOf(b.tab)
    || a.id.localeCompare(b.id))
    .flatMap((entry, index) => {
      const tab = categoryFor(entry.tab);
      if (!tab) return [];
      return [{
        id: entry.id, date: entry.date, tab, dishId: entry.dishId, dishName: entry.dishName,
        order: Number.isSafeInteger(entry.order) ? entry.order! : index + 1,
      }];
    }).sort(compareHistory);
}

interface LegacyDecision extends Omit<LegacyHistoryEntry, 'dishName'> {
  prevCookedAt?: string;
}

export function migrateCollection(rows: Record<string, unknown>[], entries: LegacyHistoryEntry[], decisions: LegacyDecision[]) {
  const dishes = rows.map(migrateDish);
  const known = new Set(entries.map((entry) => entry.id));
  const recovered = decisions.filter((decision) => !known.has(decision.id)).map((decision) => ({
    ...decision,
    dishName: dishes.find((dish) => dish.id === decision.dishId)?.name ?? '',
  })).filter((entry) => !!entry.dishName);
  const history = migrateHistory([...entries, ...recovered]);
  return {
    history,
    dishes: dishes.map((dish) => {
      const first = history.filter((entry) => entry.dishId === dish.id).sort(compareHistory)[0];
      const previous = decisions.find((decision) => decision.id === first?.id)?.prevCookedAt;
      const original = typeof previous === 'string' ? previous : inferOriginalDate(dish, history);
      return reconcileDish(dish, history, original);
    }),
  };
}

const SOUP_NAMES = new Set(['суп', 'борщ', 'щи', 'уха', 'рассольник', 'солянка', 'окрошка', 'харчо', 'свекольник', 'холодник', 'гаспачо', 'бульон']);

function isSoupName(name: string): boolean {
  return name.toLowerCase().replaceAll('ё', 'е').split(/[^\p{L}]+/u).some((word) => SOUP_NAMES.has(word));
}

/** Promote recognizable soups from the old main category while keeping stable IDs and dates. */
export function migrateSoups(dishes: Dish[], history: HistoryEntry[]) {
  return {
    dishes: dishes.map((dish) => {
      if (!dish.categories.includes('main') || dish.categories.includes('soups') || !isSoupName(dish.name)) return dish;
      return { ...dish, categories: dish.categories.map((category): Category => category === 'main' ? 'soups' : category) };
    }),
    history: history.map((entry): HistoryEntry => entry.tab === 'main' && isSoupName(entry.dishName)
      ? { ...entry, tab: 'soups' } : entry),
  };
}
