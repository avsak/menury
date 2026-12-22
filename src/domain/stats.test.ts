import { describe, expect, it } from 'vitest';
import { computeStats, forgotten, journalByDay, periodStart } from './stats';
import type { Dish, HistoryEntry } from './types';

const today = '2026-12-17';
const dish = (id: string, name: string, lastCookedAt?: string): Dish => ({
  id, name, categories: ['main'], features: [], wantToTry: false, cover: { art: 2, color: 1 }, createdAt: '2026-01-01T00:00:00Z',
  ...(lastCookedAt ? { lastCookedAt } : {}),
});
const e = (date: string, tab: HistoryEntry['tab'], dishId: string, dishName = dishId): HistoryEntry => ({
  id: `${date}:${tab}`, date, tab, dishId, dishName, order: 1,
});

describe('computeStats', () => {
  const dishes = [dish('borsch', 'Борщ'), dish('plov', 'Плов')];
  const history = [
    e('2026-12-17', 'main', 'borsch'),
    e('2026-12-15', 'main', 'plov'),
    e('2026-12-14', 'main', 'borsch'),
    e('2026-12-14', 'treats', 'pizza', 'Пицца'),
    e('2026-11-01', 'main', 'plov'),
  ];

  it('counts within the period', () => {
    const s = computeStats(history, dishes, today, 'week');
    expect(s.total).toBe(4);
    expect(s.cooked).toBe(3);
    expect(s.ordered).toBe(1);
    expect(s.distinct).toBe(3);
    expect(s.byTab).toEqual({ breakfast: 0, soups: 0, main: 3, salads: 0, desserts: 0, snacks: 0, treats: 1 });
    expect(s.top.map((d) => [d.name, d.count])).toEqual([['Борщ', 2], ['Плов', 1], ['Пицца', 1]]);
  });

  it('keeps deleted dishes by their saved name', () => {
    const pizza = computeStats(history, dishes, today, 'all').top.find((d) => d.dishId === 'pizza')!;
    expect(pizza.name).toBe('Пицца');
    expect(pizza.cover).toBeUndefined();
  });

  it('uses the whole journal for «всё время»', () => {
    expect(computeStats(history, dishes, today, 'all').total).toBe(5);
    expect(periodStart('month', today)).toBe('2026-11-18');
  });
});

describe('forgotten', () => {
  it('lists dishes not cooked for two weeks, oldest first', () => {
    const dishes = [dish('a', 'А', '2026-12-10'), dish('b', 'Б', '2026-10-01'), dish('c', 'В', '2026-11-20'), dish('d', 'Г')];
    expect(forgotten(dishes, today).map((d) => d.id)).toEqual(['b', 'c']);
  });
});

describe('journalByDay', () => {
  it('groups by day, newest first, meals in order', () => {
    const days = journalByDay([e('2026-12-14', 'main', 'a'), e('2026-12-15', 'main', 'b'), e('2026-12-14', 'breakfast', 'c')], 10);
    expect(days.map((d) => [d.date, d.entries.map((x) => x.tab)])).toEqual([
      ['2026-12-15', ['main']],
      ['2026-12-14', ['breakfast', 'main']],
    ]);
  });
});

it('orders choices within the same date and category by recorded order', () => {
  const first = { ...e('2026-12-14', 'main', 'a'), id: 'z', order: 1 };
  const second = { ...e('2026-12-14', 'main', 'b'), id: 'a', order: 2 };
  expect(journalByDay([second, first], 1)[0].entries).toEqual([first, second]);
});
