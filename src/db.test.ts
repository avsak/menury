import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { afterEach, describe, expect, it } from 'vitest';
import { accept, db, deleteDish, replaceAll, saveDish, undo, applyMerge, undoCollectionChange, setWantToTry, readCollection, replaceAfterBackup, hasCollectionUndo } from './db';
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
    await undoCollectionChange();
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

  it('recovers the decision from a v1 database before removing the old table', async () => {
    const old = new Dexie('menury');
    old.version(1).stores({ dishes: 'id, section', decisions: 'id, date', meta: 'key' });
    await old.open();
    await old.table('dishes').add({ ...dish, categories: undefined, section: 'often', meals: ['lunch'], lastCookedAt: '2026-12-01' });
    await old.table('decisions').add({ id: '2026-12-01:lunch', date: '2026-12-01', tab: 'lunch', dishId: 'a', prevCookedAt: '2026-11-01' });
    old.close();
    await db.open();
    expect(await db.history.count()).toBe(1);
    expect((await db.history.toArray())[0]).toMatchObject({ tab: 'main', dishName: dish.name });
    await undo('main');
    expect((await db.dishes.get('a'))?.lastCookedAt).toBe('2026-11-01');
  });

  it('retains a known more recent date when an older event is merged or restored', async () => {
    await db.open();
    const local = { ...dish, lastCookedAt: '2026-12-10' };
    const entry = { id: 'older', date: '2026-12-01', tab: 'main' as const, dishId: dish.id, dishName: dish.name, order: 1 };
    await saveDish(local);
    await applyMerge(mergeIncoming([local], [local], [], [entry]));
    await undo('main');
    expect((await db.dishes.get('a'))?.lastCookedAt).toBe('2026-12-10');
    await replaceAll([local], [entry]);
    await undo('main');
    expect((await db.dishes.get('a'))?.lastCookedAt).toBe('2026-12-10');
  });

  it('merges two distinct same-day events and restores the previous one', async () => {
    await db.open();
    await saveDish(dish);
    const first = (await accept('main', 'a', '2026-12-01'))!;
    const second = { ...first, id: 'second', order: first.order + 1 };
    const snapshot = await readCollection();
    await applyMerge(mergeIncoming(snapshot.dishes, snapshot.dishes, snapshot.history, [second]), snapshot);
    expect(await db.history.count()).toBe(2);
    await undo('main');
    expect(await db.history.toArray()).toEqual([first]);
  });

  it('moves existing soups and their journal without changing dates or decision identifiers', async () => {
    const old = new Dexie('menury');
    old.version(5).stores({ dishes: 'id', meta: 'key', history: 'id, date, dishId' });
    await old.open();
    const soup = { ...dish, name: 'Борщ', categories: ['main', 'breakfast'], lastCookedAt: '2026-12-01', originalCookedAt: '2026-11-01' };
    const first = { id: 'one', date: '2026-12-01', tab: 'main', dishId: soup.id, dishName: soup.name, order: 1 };
    const second = { ...first, id: 'two', order: 2 };
    await old.table('dishes').add(soup);
    await old.table('history').bulkAdd([first, second]);
    old.close();
    await db.open();
    expect(await db.dishes.get(soup.id)).toEqual({ ...soup, categories: ['soups', 'breakfast'] });
    const backup = parseBackup(JSON.stringify({ version: 3, dishes: [soup], history: [first, second] }), '2026-12-02', () => 'new');
    expect(backup.history).toEqual([{ ...first, tab: 'soups' }, { ...second, tab: 'soups' }]);
    const snapshot = await readCollection();
    expect(snapshot.history).toEqual(backup.history);
    await applyMerge(mergeIncoming(snapshot.dishes, backup.dishes, snapshot.history, backup.history));
    expect(await db.history.count()).toBe(2);
    await replaceAll(backup.dishes, backup.history);
    expect(await db.history.count()).toBe(2);
    await undo('soups');
    expect(await db.history.toArray()).toEqual([{ ...first, tab: 'soups' }]);
    await undo('soups');
    expect((await db.dishes.get(soup.id))?.lastCookedAt).toBe('2026-11-01');
  });

  it('restores a deleted dish with recalculated recency and clears stale undo on replacement', async () => {
    await db.open();
    await saveDish(dish);
    await accept('main', 'a', '2026-12-01');
    await deleteDish('a');
    await undo('main');
    await undoCollectionChange();
    expect((await db.dishes.get('a'))?.lastCookedAt).toBe('2026-11-01');
    await deleteDish('a');
    expect(hasCollectionUndo()).toBe(true);
    await replaceAll([]);
    await undoCollectionChange();
    expect(await db.dishes.count()).toBe(0);
  });

  it('undoes only the try flag and preserves other edits', async () => {
    await db.open();
    await saveDish(dish);
    await setWantToTry('a', true);
    await saveDish({ ...dish, wantToTry: true, note: 'Новая заметка' });
    await undoCollectionChange();
    expect(await db.dishes.get('a')).toMatchObject({ wantToTry: false, note: 'Новая заметка' });
  });

  it('keeps the previous journal when copy or confirmation is cancelled or export fails', async () => {
    await db.open();
    await saveDish(dish);
    await accept('main', 'a', '2026-12-01');
    await deleteDish('a');
    const before = await readCollection();
    const incoming = { dishes: [dish], history: [], skipped: 0 };
    expect(await replaceAfterBackup(incoming, before, async (copy) => {
      expect(copy).toEqual(before);
      return false;
    }, () => true)).toBe(false);
    expect(await readCollection()).toEqual(before);
    expect(await replaceAfterBackup(incoming, before, async () => true, () => false)).toBe(false);
    expect(await readCollection()).toEqual(before);
    await expect(replaceAfterBackup(incoming, before, async () => { throw new Error('Export failed'); }, () => true)).rejects.toThrow();
    expect(await readCollection()).toEqual(before);
    expect(await replaceAfterBackup(incoming, before, async (copy) => {
      expect(copy).toEqual(before);
      return true;
    }, () => true)).toBe(true);
    expect(await db.history.count()).toBe(0);
    expect(await db.dishes.count()).toBe(1);
  });

  it('rejects replacement when collection changes after export', async () => {
    await db.open();
    await saveDish(dish);
    const before = await readCollection();
    await expect(replaceAfterBackup({ dishes: [], history: [], skipped: 0 }, before, async () => {
      await saveDish({ ...dish, note: 'Правка после открытия импорта' });
      return true;
    }, () => true)).rejects.toThrow('Collection changed');
    expect((await db.dishes.get('a'))?.note).toBe('Правка после открытия импорта');
  });

});
