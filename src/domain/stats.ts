import { FORGOTTEN_DAYS } from './ideas';
import { compareHistory } from './history';
import { addDays } from './dates';
import { CATEGORIES } from './types';
import type { Cover, Dish, HistoryEntry, Category } from './types';

export type StatsPeriod = 'week' | 'month' | 'year' | 'all';
export const STATS_PERIODS: StatsPeriod[] = ['week', 'month', 'year', 'all'];

/** First day of the period (inclusive), or null for «всё время». */
export function periodStart(period: StatsPeriod, today: string): string | null {
  if (period === 'week') return addDays(today, -6);
  if (period === 'month') return addDays(today, -29);
  if (period === 'year') return addDays(today, -364);
  return null;
}

export interface DishCount {
  dishId: string;
  name: string;
  /** Undefined when the dish was deleted. */
  cover?: Cover;
  count: number;
  lastDate: string;
}

export interface Stats {
  total: number;
  /** «Принято!» on breakfast / lunch / dinner. */
  cooked: number;
  /** «Заказываем!» on the treats tab. */
  ordered: number;
  distinct: number;
  byTab: Record<Category, number>;
  /** Most chosen first; ties — the more recent first. */
  top: DishCount[];
}

export function computeStats(history: HistoryEntry[], dishes: Dish[], today: string, period: StatsPeriod): Stats {
  const start = periodStart(period, today);
  const entries = history.filter((e) => (!start || e.date >= start) && e.date <= today);
  const byId = new Map(dishes.map((d) => [d.id, d]));

  const byTab = Object.fromEntries(CATEGORIES.map((t) => [t, 0])) as Record<Category, number>;
  const groups = new Map<string, DishCount>();
  for (const e of entries) {
    byTab[e.tab]++;
    const g = groups.get(e.dishId);
    if (g) {
      g.count++;
      if (e.date > g.lastDate) g.lastDate = e.date;
    } else {
      const dish = byId.get(e.dishId);
      groups.set(e.dishId, { dishId: e.dishId, name: dish?.name ?? e.dishName, cover: dish?.cover, count: 1, lastDate: e.date });
    }
  }

  const top = [...groups.values()].sort(
    (a, b) => b.count - a.count || b.lastDate.localeCompare(a.lastDate) || a.name.localeCompare(b.name, 'ru'),
  );
  return {
    total: entries.length,
    cooked: entries.length - byTab.treats,
    ordered: byTab.treats,
    distinct: groups.size,
    byTab,
    top,
  };
}

/** Dishes from «Часто готовим» not cooked for at least `minDays`, the oldest first. */
export function forgotten(dishes: Dish[], today: string, minDays = FORGOTTEN_DAYS, limit = 5): Dish[] {
  const border = addDays(today, -minDays);
  return dishes
    .filter((d) => !d.wantToTry && d.lastCookedAt && d.lastCookedAt <= border)
    .sort((a, b) => a.lastCookedAt!.localeCompare(b.lastCookedAt!))
    .slice(0, limit);
}

/** Journal, newest day first; inside a day — breakfast, lunch, dinner, treats. */
export function journalByDay(history: HistoryEntry[], limitDays: number): { date: string; entries: HistoryEntry[] }[] {
  const days = new Map<string, HistoryEntry[]>();
  const sorted = [...history].sort(
    (a, b) => b.date.localeCompare(a.date) || CATEGORIES.indexOf(a.tab) - CATEGORIES.indexOf(b.tab) || compareHistory(a, b),
  );
  for (const e of sorted) {
    if (!days.has(e.date)) {
      if (days.size >= limitDays) break;
      days.set(e.date, []);
    }
    days.get(e.date)!.push(e);
  }
  return [...days].map(([date, entries]) => ({ date, entries }));
}
