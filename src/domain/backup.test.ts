import { describe, expect, it } from 'vitest';
import { BackupError, makeBackup, parseBackup, mergeIncoming } from './backup';
import type { Dish, HistoryEntry } from './types';

const today = '2026-12-16';
let n = 0;
const newId = () => `id${++n}`;

describe('parseBackup', () => {
  it('round-trips an export', () => {
    const dishes: Dish[] = [
      {
        id: 'a', name: 'Сырники', categories: ['breakfast'], features: [], wantToTry: false, cookTime: 'fast',
        cover: { art: 1, color: 0 }, lastCookedAt: '2026-12-07', createdAt: '2026-01-01T10:00:00.000Z',
      },
      {
        id: 'b', name: 'Пицца', categories: ['treats'], features: [], wantToTry: false, cover: { art: null, color: 3 },
        createdAt: '2026-01-01T10:00:00.000Z',
      },
    ];
    const text = JSON.stringify(makeBackup(dishes, [], new Date()));
    expect(parseBackup(text, today, newId)).toEqual({ dishes, history: [], skipped: 0 });
  });

  it('reads the hand-written format with daysSinceCooked', () => {
    const text = JSON.stringify({
      note: 'примерные данные',
      dishes: [
        { name: 'Сырники', section: 'often', meals: ['breakfast'], cookTime: 'fast', cover: { art: 1, color: 0 }, daysSinceCooked: 9 },
        { name: 'Пицца', section: 'treats', meals: [], cookTime: null, cover: { art: 9, color: 3 }, daysSinceCooked: 21 },
      ],
    });
    const { dishes } = parseBackup(text, today, newId);
    expect(dishes).toHaveLength(2);
    const syrniki = dishes.find((d) => d.name === 'Сырники')!;
    expect(syrniki.lastCookedAt).toBe('2026-12-07');
    expect(syrniki.cover).toEqual({ art: 1, color: 0 });
    const pizza = dishes.find((d) => d.name === 'Пицца')!;
    expect(pizza.cookTime).toBeUndefined();
  });

  it('fills in defaults for a minimal list', () => {
    const [d] = parseBackup('[{"name": " Борщ "}]', today, newId).dishes;
    expect(d.name).toBe('Борщ');
    expect(d.wantToTry).toBe(false);
    expect(d.categories).toEqual([]);
    expect(d.cover).toEqual({ art: 14, color: 1 });
  });

  it('drops invalid values', () => {
    const [d] = parseBackup(
      JSON.stringify([{ name: 'Салат', section: 'snacks', meals: ['main'], cookTime: 'forever', cover: { art: 99, color: -1 } }]),
      today,
      newId,
    ).dishes;
    expect(d.categories).toEqual(['snacks']);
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
    id, name, categories: [], features: [], wantToTry: false, cover: { art: 14, color: 1 }, createdAt: '2026-01-01T00:00:00Z',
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

describe('journal in the file', () => {
  const dish = (id: string, name: string, lastCookedAt?: string): Dish => ({
    id, name, categories: ['main'], features: [], wantToTry: false, cover: { art: 2, color: 1 }, createdAt: '2026-01-01T00:00:00Z',
    ...(lastCookedAt ? { lastCookedAt } : {}),
  });
  const entry = (date: string, tab: HistoryEntry['tab'], dishId: string, dishName: string): HistoryEntry => ({
    id: `${date}:${tab}`, date, tab, dishId, dishName, order: 1,
  });

  it('round-trips the journal', () => {
    const dishes = [dish('a', 'Борщ')];
    const history = [entry('2026-12-10', 'main', 'a', 'Борщ'), entry('2026-12-01', 'treats', 'gone', 'Шаурма')];
    const parsed = parseBackup(JSON.stringify(makeBackup(dishes, history, new Date())), today, newId);
    expect(parsed.history).toEqual([...history].reverse());
  });

  it('skips broken entries and keeps the saved dish name', () => {
    const text = JSON.stringify({
      dishes: [dish('a', 'Борщ')],
      history: [
        { date: '2026-12-10', tab: 'main', dishId: 'a', dishName: 'старое имя' },
        { date: '10.12.2026', tab: 'main', dishId: 'a' },
        { date: '2026-12-11', tab: 'brunch', dishId: 'a' },
        { date: '2026-12-12', tab: 'main', dishId: 'unknown' },
      ],
    });
    expect(parseBackup(text, today, newId).history).toEqual([entry('2026-12-10', 'main', 'a', 'старое имя')]);
  });

  it('adds missing entries, keeps the app ones and points them at the app dishes', () => {
    const existing = [dish('app-borsch', 'Борщ', '2026-12-05')];
    const existingHistory = [entry('2026-12-05', 'main', 'app-borsch', 'Борщ')];
    const incoming = [dish('file-borsch', 'Борщ'), dish('file-plov', 'Плов')];
    const incomingHistory = [
      entry('2026-12-05', 'main', 'file-plov', 'Плов'),
      entry('2026-12-09', 'main', 'file-borsch', 'Борщ'),
      entry('2026-12-08', 'main', 'file-plov', 'Плов'),
    ];
    const plan = mergeIncoming(existing, incoming, existingHistory, incomingHistory);
    expect(plan.fresh.map((d) => d.id)).toEqual(['file-plov']);
    expect(plan.history).toEqual([
      entry('2026-12-09', 'main', 'app-borsch', 'Борщ'),
      entry('2026-12-08', 'main', 'file-plov', 'Плов'),
    ]);
  });

  it('preserves both legacy events on the same day and their deterministic order', () => {
    const parsed = parseBackup(JSON.stringify({
      version: 2, dishes: [{ name: 'Борщ', id: 'a', meals: ['lunch', 'dinner'] }],
      history: [
        { date: '2026-12-10', tab: 'dinner', dishId: 'a', dishName: 'Котлеты' },
        { date: '2026-12-10', tab: 'lunch', dishId: 'a', dishName: 'Борщ' },
      ],
    }), today, newId);
    expect(parsed.dishes[0].categories).toEqual(['soups']);
    expect(parsed.history.map(({ id, tab, order }) => ({ id, tab, order }))).toEqual([
      { id: '2026-12-10:lunch', tab: 'soups', order: 1 },
      { id: '2026-12-10:dinner', tab: 'main', order: 2 },
    ]);
  });

  it('moves recognizable soups from v3 and preserves explicit v4 category choices', () => {
    const dishes = [dish('a', 'Суп-пюре'), dish('b', 'Плов'), dish('c', 'Щи')];
    const first = { ...entry('2026-12-10', 'main', 'a', 'Суп-пюре'), id: 'first' };
    const second = { ...entry('2026-12-10', 'main', 'c', 'Щи'), id: 'second', order: 2 };
    const parsed = parseBackup(JSON.stringify({ version: 3, dishes, history: [first, second] }), today, newId);
    expect(parsed.dishes.map((d) => d.categories)).toEqual([['soups'], ['main'], ['soups']]);
    expect(parsed.history).toEqual([{ ...first, tab: 'soups' }, { ...second, tab: 'soups' }]);
    expect(parseBackup(JSON.stringify(makeBackup(parsed.dishes, parsed.history, new Date())), today, newId)).toEqual(parsed);
    const exported = makeBackup(dishes, [first, second], new Date());
    expect(parseBackup(JSON.stringify(exported), today, newId).dishes).toEqual(dishes);
    expect(parseBackup(JSON.stringify(exported), today, newId).history).toEqual([first, second]);
  });

  it('reports skipped invalid records and rejects malformed or unsupported backup envelopes', () => {
    const file = { version: 3, dishes: [dish('a', 'Борщ'), { id: 'bad' }], history: [
      { ...entry('2026-12-10', 'main', 'a', 'Борщ'), order: 'bad' },
      entry('2026-02-31', 'main', 'a', 'Борщ'),
      entry('2026-12-10', 'main', 'a', 'Борщ'),
    ] };
    const parsed = parseBackup(JSON.stringify(file), today, newId);
    expect(parsed.skipped).toBe(3);
    expect(parsed.history).toHaveLength(1);
    expect(() => parseBackup(JSON.stringify({ ...file, history: {} }), today, newId)).toThrow(BackupError);
    expect(() => parseBackup(JSON.stringify({ ...file, version: 99 }), today, newId)).toThrow(BackupError);
  });

  it('reads files without a journal', () => {
    expect(parseBackup('{"dishes": [{"name": "Борщ"}]}', today, newId).history).toEqual([]);
  });
});
