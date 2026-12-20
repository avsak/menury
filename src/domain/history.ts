import type { Dish, HistoryEntry } from './types';

export function compareHistory(a: HistoryEntry, b: HistoryEntry): number {
  return a.date.localeCompare(b.date) || a.order - b.order || a.id.localeCompare(b.id);
}

export function latestDate(...dates: (string | undefined)[]): string | undefined {
  return dates.filter((date): date is string => !!date).sort().at(-1);
}

/** Preserve a known date if it cannot be explained by the imported journal. */
export function inferOriginalDate(dish: Dish, history: HistoryEntry[]): string | undefined {
  if (dish.originalCookedAt) return dish.originalCookedAt;
  return history.some((entry) => entry.dishId === dish.id && entry.date === dish.lastCookedAt)
    ? undefined : dish.lastCookedAt;
}

export function reconcileDish(dish: Dish, history: HistoryEntry[], originalCookedAt: string | undefined): Dish {
  return {
    ...dish,
    originalCookedAt,
    lastCookedAt: latestDate(originalCookedAt, ...history.filter((entry) => entry.dishId === dish.id).map((entry) => entry.date)),
  };
}
