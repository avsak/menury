import { describe, expect, it } from 'vitest';
import { candidatesFor, ideaOrder, tabForTime, tryPickFor } from './ideas';
import type { Dish } from './types';

const dish = (name: string, extra: Partial<Dish> = {}): Dish => ({
  id: name,
  name,
  section: 'often',
  meals: ['breakfast'],
  cover: { art: 14, color: 1 },
  createdAt: '2026-01-01T00:00:00.000Z',
  ...extra,
});

describe('tabForTime', () => {
  it('picks breakfast before 11, lunch before 16, dinner after', () => {
    expect(tabForTime(new Date(2026, 0, 1, 7))).toBe('breakfast');
    expect(tabForTime(new Date(2026, 0, 1, 10, 59))).toBe('breakfast');
    expect(tabForTime(new Date(2026, 0, 1, 11))).toBe('lunch');
    expect(tabForTime(new Date(2026, 0, 1, 15, 59))).toBe('lunch');
    expect(tabForTime(new Date(2026, 0, 1, 16))).toBe('dinner');
    expect(tabForTime(new Date(2026, 0, 1, 2))).toBe('breakfast');
  });
});

describe('candidatesFor', () => {
  const dishes = [
    dish('Сырники'),
    dish('Борщ', { meals: ['lunch', 'dinner'] }),
    dish('Пицца', { section: 'treats', meals: [] }),
    dish('Брускетты', { section: 'snacks', meals: [] }),
    dish('Шакшука', { section: 'try', meals: ['breakfast'] }),
  ];

  it('takes «often» dishes for the meal', () => {
    expect(candidatesFor(dishes, 'breakfast').map((d) => d.name)).toEqual(['Сырники']);
    expect(candidatesFor(dishes, 'dinner').map((d) => d.name)).toEqual(['Борщ']);
  });

  it('takes all treats on the treats tab', () => {
    expect(candidatesFor(dishes, 'treats').map((d) => d.name)).toEqual(['Пицца']);
  });
});

describe('ideaOrder', () => {
  const today = '2026-12-16';
  const first = () => 0;

  it('starts with the dish not cooked for the longest time, never cooked first', () => {
    const order = ideaOrder(
      [
        dish('A', { lastCookedAt: '2026-12-10' }),
        dish('B', { lastCookedAt: '2026-11-01' }),
        dish('C'),
      ],
      today,
      first,
    );
    expect(order.map((d) => d.name)).toEqual(['C', 'B', 'A']);
  });

  it('puts dishes accepted today or yesterday last', () => {
    const order = ideaOrder(
      [
        dish('Вчера', { lastCookedAt: '2026-12-15' }),
        dish('Сегодня', { lastCookedAt: '2026-12-16' }),
        dish('Давно', { lastCookedAt: '2026-10-01' }),
      ],
      today,
      first,
    );
    expect(order.map((d) => d.name)).toEqual(['Давно', 'Вчера', 'Сегодня']);
  });

  it('only picks from the top part of the list', () => {
    const dishes = Array.from({ length: 12 }, (_, i) =>
      dish(`D${i}`, { lastCookedAt: `2026-11-${String(i + 1).padStart(2, '0')}` }),
    );
    for (let run = 0; run < 50; run++) {
      const [firstIdea] = ideaOrder(dishes, today);
      // top third of 12 = 4 oldest dishes
      expect(['D0', 'D1', 'D2', 'D3']).toContain(firstIdea.name);
    }
  });

  it('keeps every candidate exactly once', () => {
    const dishes = Array.from({ length: 9 }, (_, i) => dish(`D${i}`));
    const order = ideaOrder(dishes, today);
    expect(new Set(order.map((d) => d.id)).size).toBe(9);
  });
});

describe('tryPickFor', () => {
  const tries = [
    dish('Тирамису', { section: 'try', meals: [], createdAt: '2026-01-01T00:00:00Z' }),
    dish('Том ям', { section: 'try', meals: ['lunch'], createdAt: '2026-02-01T00:00:00Z' }),
  ];

  it('prefers a recipe for the tab, else any', () => {
    expect(tryPickFor(tries, 'lunch')?.name).toBe('Том ям');
    expect(tryPickFor(tries, 'dinner')?.name).toBe('Тирамису');
    expect(tryPickFor([], 'dinner')).toBeUndefined();
  });
});
