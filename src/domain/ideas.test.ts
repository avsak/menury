import { describe, expect, it } from 'vitest';
import { alternativeIdeas, candidatesFor, ideaOrder, tabForTime } from './ideas';
import type { Dish } from './types';

const dish = (name: string, extra: Partial<Dish> = {}): Dish => ({
  id: name,
  name,
  categories: ['breakfast'], features: [], wantToTry: false,
  cover: { art: 14, color: 1 },
  createdAt: '2026-01-01T00:00:00.000Z',
  ...extra,
});

describe('tabForTime', () => {
  it('picks breakfast before 11, main after', () => {
    expect(tabForTime(new Date(2026, 0, 1, 7))).toBe('breakfast');
    expect(tabForTime(new Date(2026, 0, 1, 10, 59))).toBe('breakfast');
    expect(tabForTime(new Date(2026, 0, 1, 11))).toBe('main');
    expect(tabForTime(new Date(2026, 0, 1, 15, 59))).toBe('main');
    expect(tabForTime(new Date(2026, 0, 1, 16))).toBe('main');
    expect(tabForTime(new Date(2026, 0, 1, 2))).toBe('breakfast');
  });
});

describe('candidatesFor', () => {
  const dishes = [
    dish('Сырники'),
    dish('Борщ', { categories: ['soups'] }),
    dish('Плов', { categories: ['main'] }),
    dish('Пицца', { categories: ['treats'] }),
    dish('Брускетты', { categories: ['snacks'] }),
    dish('Шакшука', { wantToTry: true, categories: ['breakfast'] }),
  ];

  it('takes «often» dishes for the meal', () => {
    expect(candidatesFor(dishes, 'breakfast').map((d) => d.name)).toEqual(['Сырники']);
    expect(candidatesFor(dishes, 'main').map((d) => d.name)).toEqual(['Плов']);
    expect(candidatesFor(dishes, 'soups').map((d) => d.name)).toEqual(['Борщ']);
  });

  it('takes only new recipes with new filter', () => {
    expect(candidatesFor(dishes, 'breakfast', ['new']).map((d) => d.name)).toEqual(['Шакшука']);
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


it('intersects filters and includes exactly fourteen days, excluding unknown dates', () => {
  const dishes = [
    dish('13', { lastCookedAt: '2026-12-03', cookTime: 'fast', features: ['easy', 'batch'] }),
    dish('14', { lastCookedAt: '2026-12-02', cookTime: 'fast', features: ['easy', 'batch'] }),
    dish('unknown', { cookTime: 'fast', features: ['easy', 'batch'] }),
    dish('other', { lastCookedAt: '2026-12-01', cookTime: 'fast', features: ['easy'] }),
  ];
  expect(candidatesFor(dishes, 'breakfast', ['fast', 'forgotten', 'easy', 'batch'], '2026-12-16').map(d => d.id)).toEqual(['14']);
});

it.each([0, 1, 7, 8])('shows up to six alternatives for %i candidates', (count) => {
  const order = Array.from({ length: count }, (_, i) => dish(String(i)));
  const current = order[0]?.id;
  const collapsed = alternativeIdeas(order, current, false);
  expect(collapsed.visible).toHaveLength(Math.min(6, Math.max(0, count - 1)));
  expect(collapsed.hidden).toBe(Math.max(0, count - 7));
  const expanded = alternativeIdeas(order, current, true);
  expect(expanded.visible).toEqual(order.slice(1));
  expect(expanded.visible.map((d) => d.id)).not.toContain(current);
});
