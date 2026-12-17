import { addDays } from './dates';
import type { Dish, IdeaTab, Meal } from './types';

/** Tab to open by time of day: before 11 — breakfast, before 16 — lunch, then dinner. */
export function tabForTime(now: Date): Meal {
  const h = now.getHours();
  if (h < 11) return 'breakfast';
  if (h < 16) return 'lunch';
  return 'dinner';
}

/** Dishes that can be suggested on a tab. */
export function candidatesFor(dishes: Dish[], tab: IdeaTab): Dish[] {
  if (tab === 'treats') return dishes.filter((d) => d.section === 'treats');
  return dishes.filter((d) => d.section === 'often' && d.meals.includes(tab));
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

/** One recipe from «Попробовать» for the «Что-то новое?» tile: one that fits the tab if possible. */
export function tryPickFor(dishes: Dish[], tab: IdeaTab): Dish | undefined {
  const tries = dishes
    .filter((d) => d.section === 'try')
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  if (tab === 'treats') return tries[0];
  return tries.find((d) => d.meals.includes(tab)) ?? tries[0];
}

function shuffle<T>(items: T[], random: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
