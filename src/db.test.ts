import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { afterEach, describe, expect, it } from 'vitest';
import { accept, db, deleteDish, replaceAll, saveDish, undo, applyMerge } from './db';
import { makeBackup, mergeIncoming, parseBackup } from './domain/backup';
import type { Dish } from './domain/types';

const dish: Dish = { id: 'a', name: 'Сырники', categories: ['breakfast', 'desserts', 'main'],
  features: ['easy'], wantToTry: false, cover: { art: 1, color: 2 },
  createdAt: '2026-01-01T00:00:00Z', lastCookedAt: '2026-11-01', note: 'Рецепт', link: 'https://example.com' };

afterEach(async () => { await db.delete(); });

describe('local collection', () => {
  it('migrates the old database and preserves both decisions and theme', async () => {
    const old = new Dexie('menury');
    old.version(3).stores({ dishes: 'id, section', decisions: 'id, date', meta: 'key', history: 'id, date, dishId', tombstones: 'key' });
    await old.open();
    await old.table('dishes').add({ ...dish, categories: undefined, section: 'often', meals: ['breakfast', 'lunch', 'dinner'] });
    await old.table('history').bulkAdd([
      { id: '2026-12-01:lunch', date: '2026-12-01', tab: 'lunch', dishId: 'a', dishName: dish.name },
      { id: '2026-12-01:dinner', date: '2026-12-01', tab: 'dinner', dishId: 'a', dishName: dish.name },
    ]);
    await old.table('meta').bulkAdd([{ key: 'syncToken', value: 'test' }, { key: 'theme', value: 'dark' }]);
    old.close();
    await db.open();
    expect((await db.dishes.get('a'))?.categories).toEqual(['breakfast', 'main']);
    expect((await db.history.toArray()).map(e => e.tab)).toEqual(['main', 'main']);
    expect(await db.meta.get('syncToken')).toBeUndefined();
    expect((await db.meta.get('theme'))?.value).toBe('dark');
    db.close();
    await db.open();
    expect(await db.history.count()).toBe(2);
  });

  it('keeps same-day choices, restores dates across tabs and survives restart and export', async () => {
    await db.open();
    await saveDish(dish);
    await accept('breakfast', 'a', '2026-12-01');
    await accept('main', 'a', '2026-12-02');
    await accept('main', 'a', '2026-12-02');
    const file = parseBackup(JSON.stringify(makeBackup(await db.dishes.toArray(), await db.history.toArray(), new Date())), '2026-12-03', () => 'new');
    await replaceAll(file.dishes, file.history);
    await applyMerge(mergeIncoming(await db.dishes.toArray(), file.dishes, await db.history.toArray(), file.history));
    expect(await db.history.count()).toBe(3);
    db.close();
    await db.open();
    await undo('main');
    expect(await db.history.count()).toBe(2);
    await undo('main');
    expect((await db.dishes.get('a'))?.lastCookedAt).toBe('2026-12-01');
    await undo('breakfast');
    expect((await db.dishes.get('a'))?.lastCookedAt).toBe('2026-11-01');
  });

  it('keeps journal after deletion and restores the card by its original id', async () => {
    await db.open();
    await saveDish(dish);
    await accept('main', 'a', '2026-12-01');
    const saved = (await db.dishes.get('a'))!;
    await deleteDish('a');
    expect(await db.history.count()).toBe(1);
    await saveDish(saved);
    expect(await db.dishes.get('a')).toEqual(saved);
  });

  it('rolls back replacement when a duplicate causes a transaction failure', async () => {
    await db.open();
    await saveDish(dish);
    await accept('main', 'a', '2026-12-01');
    await expect(replaceAll([dish, dish])).rejects.toThrow();
    expect(await db.dishes.count()).toBe(1);
    expect(await db.history.count()).toBe(1);
  });
});
