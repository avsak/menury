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
    expect(lastCookedLabel({ lastCookedAt: '2026-12-07' }, today)).toBe('выбирали 9 дней назад');
    expect(lastCookedLabel({ lastCookedAt: '2026-12-15' }, today)).toBe('выбирали вчера');
    expect(lastCookedLabel({ lastCookedAt: '2026-12-16' }, today)).toBe('выбирали сегодня');
    expect(lastCookedLabel({}, today)).toBe('ещё не выбирали');
  });

  it('speaks about ordering for treats', () => {
    expect(lastCookedLabel({ lastCookedAt: '2026-11-25' }, today)).toBe('выбирали 3 недели назад');
    expect(lastCookedLabel({}, today)).toBe('ещё не выбирали');
  });

  it('crosses month and year boundaries', () => {
    expect(lastCookedLabel({ lastCookedAt: '2025-12-31' }, '2026-01-02')).toBe('выбирали 2 дня назад');
  });
});

describe('dishMeta', () => {
  it('joins cook time and last cooked', () => {
    const d = { cookTime: 'hour', lastCookedAt: '2026-12-02' } as Dish;
    expect(dishMeta(d, '2026-12-16')).toBe('до часа · выбирали 2 недели назад');
  });
});
