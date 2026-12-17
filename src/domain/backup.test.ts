import { describe, expect, it } from 'vitest';
import { BackupError, makeBackup, parseBackup , mergeIncoming } from './backup';
import type { Dish } from './types';

const today = '2026-12-16';
let n = 0;
const newId = () => `id${++n}`;

describe('parseBackup', () => {
  it('round-trips an export', () => {
    const dishes: Dish[] = [
      {
        id: 'a', name: 'Сырники', section: 'often', meals: ['breakfast'], cookTime: 'fast',
        cover: { art: 1, color: 0 }, lastCookedAt: '2026-12-07', createdAt: '2026-01-01T10:00:00.000Z',
      },
      {
        id: 'b', name: 'Пицца', section: 'treats', meals: [], cover: { art: null, color: 3 },
        createdAt: '2026-01-01T10:00:00.000Z',
      },
    ];
    const text = JSON.stringify(makeBackup(dishes, new Date()));
    expect(parseBackup(text, today, newId)).toEqual(dishes);
  });

  it('reads the hand-written format with daysSinceCooked', () => {
    const text = JSON.stringify({
      note: 'примерные данные',
      dishes: [
        { name: 'Сырники', section: 'often', meals: ['breakfast'], cookTime: 'fast', cover: { art: 1, color: 0 }, daysSinceCooked: 9 },
        { name: 'Пицца', section: 'treats', meals: [], cookTime: null, cover: { art: 9, color: 3 }, daysSinceCooked: 21 },
      ],
    });
    const dishes = parseBackup(text, today, newId);
    expect(dishes).toHaveLength(2);
    const syrniki = dishes.find((d) => d.name === 'Сырники')!;
    expect(syrniki.lastCookedAt).toBe('2026-12-07');
    expect(syrniki.cover).toEqual({ art: 1, color: 0 });
    const pizza = dishes.find((d) => d.name === 'Пицца')!;
    expect(pizza.cookTime).toBeUndefined();
  });

  it('fills in defaults for a minimal list', () => {
    const [d] = parseBackup('[{"name": " Борщ "}]', today, newId);
    expect(d.name).toBe('Борщ');
    expect(d.section).toBe('often');
    expect(d.meals).toEqual([]);
    expect(d.cover).toEqual({ art: 14, color: 1 });
  });

  it('drops invalid values', () => {
    const [d] = parseBackup(
      JSON.stringify([{ name: 'Салат', section: 'snacks', meals: ['lunch'], cookTime: 'forever', cover: { art: 99, color: -1 } }]),
      today,
      newId,
    );
    expect(d.meals).toEqual([]);
    expect(d.cookTime).toBeUndefined();
    expect(d.cover).toEqual({ art: 14, color: 1 });
  });

  it('rejects files that are not a list of dishes', () => {
    expect(() => parseBackup('not json', today, newId)).toThrow(BackupError);
    expect(() => parseBackup('{"foo": 1}', today, newId)).toThrow(BackupError);
    expect(() => parseBackup('[{"title": "x"}]', today, newId)).toThrow(BackupError);
  });
});

describe('mergeIncoming', () => {
  const base = (id: string, name: string): Dish => ({
    id, name, section: 'often', meals: [], cover: { art: 14, color: 1 }, createdAt: '2026-01-01T00:00:00Z',
  });

  it('skips dishes that already exist by id or by name', () => {
    const existing = [base('1', 'Борщ')];
    const incoming = [base('1', 'Другое'), base('2', 'борщ'), base('3', 'Плов')];
    const { fresh, noteUpdates } = mergeIncoming(existing, incoming);
    expect(fresh.map((d) => d.name)).toEqual(['Плов']);
    expect(noteUpdates).toEqual([]);
  });

  it('takes a new note from the file for an existing dish', () => {
    const existing = [{ ...base('1', 'Борщ'), note: 'старая' }, base('2', 'Щи'), { ...base('3', 'Плов'), note: 'своя' }];
    const incoming = [
      { ...base('x', 'борщ'), note: 'Свёклу натереть заранее' },
      { ...base('2', 'Щи'), note: 'С квашеной капустой' },
      base('y', 'Плов'),
      { ...base('z', 'Котлетки'), note: 'новая' },
    ];
    const { fresh, noteUpdates } = mergeIncoming(existing, incoming);
    expect(fresh.map((d) => d.name)).toEqual(['Котлетки']);
    expect(noteUpdates).toEqual([
      { id: '1', note: 'Свёклу натереть заранее' },
      { id: '2', note: 'С квашеной капустой' },
    ]);
  });

  it('ignores a note that is already the same', () => {
    const existing = [{ ...base('1', 'Борщ'), note: 'одна' }];
    expect(mergeIncoming(existing, [{ ...base('1', 'Борщ'), note: 'одна' }]).noteUpdates).toEqual([]);
  });
});
