import { addDays, toLocalDate } from './dates';
import type { Dish, Feature, IdeaTab } from './types';

export const FORGOTTEN_DAYS = 14;

export type IdeaFilter = Feature | 'fast' | 'forgotten' | 'new';
export const FILTER_LABELS: Record<IdeaFilter, string> = {
  fast: '⚡ Быстро', easy: '✨ Без хлопот', batch: '🍲 На несколько дней',
  light: '🌿 Лёгкое', noCook: '🥪 Без готовки', forgotten: 'Давно не ели', new: 'Новенькое',
};

export function tabForTime(now: Date): IdeaTab {
  return now.getHours() < 11 ? 'breakfast' : 'main';
}

export function candidatesFor(dishes: Dish[], tab: IdeaTab, filters: IdeaFilter[] = [], today = toLocalDate(new Date())): Dish[] {
  return dishes.filter((dish) => dish.categories.includes(tab)
    && dish.wantToTry === filters.includes('new')
    && filters.every((filter) => {
      if (filter === 'new') return true;
      if (filter === 'fast') return dish.cookTime === 'fast';
      if (filter === 'forgotten') return !!dish.lastCookedAt && dish.lastCookedAt <= addDays(today, -FORGOTTEN_DAYS);
      return dish.features.includes(filter);
    }));
}

/**
 * Order in which ideas are shown («Другая идея» walks through it).
 *
 * Long-forgotten dishes come first: candidates are sorted by lastCookedAt
 * (never cooked = oldest), and each next idea is picked at random from the
 * top third of what is left, so ideas don't go strictly in a circle.
 * Dishes accepted today or yesterday go last.
 */
export function ideaOrder(candidates: Dish[], today: string, random: () => number = Math.random): Dish[] {
  const yesterday = addDays(today, -1);
  const isRecent = (d: Dish) => !!d.lastCookedAt && d.lastCookedAt >= yesterday;
  const byLastCooked = (a: Dish, b: Dish) => (a.lastCookedAt ?? '').localeCompare(b.lastCookedAt ?? '');

  // Shuffle first so that ties (e.g. never cooked) are broken randomly by the stable sort.
  const pool = shuffle(candidates.filter((d) => !isRecent(d)), random).sort(byLastCooked);
  const recent = candidates.filter(isRecent).sort(byLastCooked);

  const order: Dish[] = [];
  while (pool.length > 0) {
    const top = Math.max(3, Math.ceil(pool.length / 3));
    const i = Math.floor(random() * Math.min(top, pool.length));
    order.push(pool.splice(i, 1)[0]);
  }
  return [...order, ...recent];
}

function shuffle<T>(items: T[], random: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function alternativeIdeas(order: Dish[], currentId: string | undefined, expanded: boolean) {
  const others = order.filter((dish) => dish.id !== currentId);
  return {
    visible: expanded ? others : others.slice(0, 6),
    hidden: Math.max(0, others.length - 6),
    total: others.length,
  };
}
