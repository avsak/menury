import { describe, expect, it } from 'vitest';
import { dishMeta, lastCookedLabel, period, plural } from './format';
import type { Dish } from './types';

describe('plural', () => {
  it('handles Russian forms', () => {
    const f: [string, string, string] = ['день', 'дня', 'дней'];
    expect([1, 2, 5, 11, 12, 21, 22, 25, 111].map((n) => plural(n, f))).toEqual([
      'день', 'дня', 'дней', 'дней', 'дней', 'день', 'дня', 'дней', 'дней',
    ]);
  });
});

describe('period', () => {
  it('uses days, weeks, months', () => {
    expect(period(9)).toBe('9 дней');
    expect(period(2)).toBe('2 дня');
    expect(period(14)).toBe('2 недели');
    expect(period(21)).toBe('3 недели');
    expect(period(30)).toBe('месяц');
    expect(period(65)).toBe('2 месяца');
    expect(period(200)).toBe('6 месяцев');
    expect(period(400)).toBe('больше года');
  });
});

describe('lastCookedLabel', () => {
  const today = '2026-12-16';
  it('speaks about cooking for regular dishes', () => {
    expect(lastCookedLabel({ section: 'often', lastCookedAt: '2026-12-07' }, today)).toBe('не было 9 дней');
    expect(lastCookedLabel({ section: 'often', lastCookedAt: '2026-12-15' }, today)).toBe('готовили вчера');
    expect(lastCookedLabel({ section: 'often', lastCookedAt: '2026-12-16' }, today)).toBe('готовили сегодня');
    expect(lastCookedLabel({ section: 'often' }, today)).toBe('ещё не готовили');
  });

  it('speaks about ordering for treats', () => {
    expect(lastCookedLabel({ section: 'treats', lastCookedAt: '2026-11-25' }, today)).toBe('заказывали 3 недели назад');
    expect(lastCookedLabel({ section: 'treats' }, today)).toBe('ещё не заказывали');
  });

  it('crosses month and year boundaries', () => {
    expect(lastCookedLabel({ section: 'often', lastCookedAt: '2025-12-31' }, '2026-01-02')).toBe('не было 2 дня');
  });
});

describe('dishMeta', () => {
  it('joins cook time and last cooked', () => {
    const d = { section: 'often', cookTime: 'hour', lastCookedAt: '2026-12-02' } as Dish;
    expect(dishMeta(d, '2026-12-16')).toBe('до часа · не было 2 недели');
  });
});
