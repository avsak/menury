import Dexie, { type Table } from 'dexie';
import type { MergePlan, ParsedBackup } from './domain/backup';
import { migrateCollection, migrateSoups } from './domain/migration';
import { compareHistory, inferOriginalDate, latestDate, reconcileDish } from './domain/history';
import type { Dish, HistoryEntry, IdeaTab } from './domain/types';

interface MetaRow {
  key: string;
  value: string;
}

export class MenuryDB extends Dexie {
  dishes!: Table<Dish, string>;
  meta!: Table<MetaRow, string>;
  history!: Table<HistoryEntry, string>;

  constructor(name = 'menury') {
    super(name);
    this.version(1).stores({ dishes: 'id, section', decisions: 'id, date', meta: 'key' });
    this.version(2).stores({ history: 'id, date, dishId' });
    this.version(3).stores({ tombstones: 'key' });
    this.version(4).stores({ dishes: 'id', tombstones: null }).upgrade(async (tx) => {
      const dishes = await tx.table('dishes').toArray();
      const decisions = await tx.table('decisions').toArray();
      const migrated = migrateCollection(dishes, await tx.table('history').toArray(), decisions);
      await tx.table('history').bulkPut(migrated.history);
      await tx.table('dishes').bulkPut(migrated.dishes);
      await tx.table('meta').bulkDelete(['syncToken', 'syncGistId', 'syncLastAt']);
    });
    this.version(5).stores({ decisions: null });
    this.version(6).stores({}).upgrade(async (tx) => {
      const dishes = tx.table<Dish, string>('dishes');
      const history = tx.table<HistoryEntry, string>('history');
      const migrated = migrateSoups(await dishes.toArray(), await history.toArray());
      await dishes.bulkPut(migrated.dishes);
      await history.bulkPut(migrated.history);
    });
  }
}

export const db = new MenuryDB();
export const newId = () => crypto.randomUUID();

export async function saveDish(dish: Dish): Promise<void> {
  const prior = await db.transaction('rw', db.dishes, async () => {
    const current = await db.dishes.get(dish.id);
    await db.dishes.put(current ? { ...dish, originalCookedAt: current.originalCookedAt, lastCookedAt: current.lastCookedAt } : dish);
    return current;
  });
  if (prior && prior.wantToTry !== dish.wantToTry) collectionUndo = { id: dish.id, wantToTry: prior.wantToTry };
}

type CollectionUndo = { dish: Dish } | { id: string; wantToTry: boolean };
let collectionUndo: CollectionUndo | undefined;

export function hasCollectionUndo(): boolean {
  return !!collectionUndo;
}

export async function setWantToTry(id: string, value: boolean): Promise<void> {
  const previous = await db.transaction('rw', db.dishes, async () => {
    const dish = await db.dishes.get(id);
    if (!dish) return;
    await db.dishes.update(id, { wantToTry: value });
    return dish.wantToTry;
  });
  if (previous !== undefined && previous !== value) collectionUndo = { id, wantToTry: previous };
}

export async function deleteDish(id: string): Promise<void> {
  const dish = await db.transaction('rw', db.dishes, db.history, async () => {
    const current = await db.dishes.get(id);
    if (!current) return;
    const history = await db.history.where('dishId').equals(id).toArray();
    await db.dishes.delete(id);
    return { ...current, originalCookedAt: inferOriginalDate(current, history) };
  });
  if (dish) collectionUndo = { dish };
}

export async function undoCollectionChange(): Promise<void> {
  const action = collectionUndo;
  if (!action) return;
  await db.transaction('rw', db.dishes, db.history, async () => {
    if ('dish' in action) {
      const dish = action.dish;
      if (await db.dishes.get(dish.id)) return;
      const history = await db.history.where('dishId').equals(dish.id).toArray();
      await db.dishes.add(reconcileDish(dish, history, dish.originalCookedAt));
    } else {
      await db.dishes.update(action.id, { wantToTry: action.wantToTry });
    }
  });
  if (collectionUndo === action) collectionUndo = undefined;
}

export interface CollectionSnapshot {
  dishes: Dish[];
  history: HistoryEntry[];
}

export function readCollection(): Promise<CollectionSnapshot> {
  return db.transaction('r', db.dishes, db.history, async () => ({
    dishes: await db.dishes.toArray(),
    history: await db.history.toArray(),
  }));
}

export async function accept(tab: IdeaTab, dishId: string, today: string): Promise<HistoryEntry | undefined> {
  return db.transaction('rw', db.dishes, db.history, async () => {
    const dish = await db.dishes.get(dishId);
    if (!dish) return;
    const history = await db.history.toArray();
    const order = Math.max(0, ...history.map((entry) => entry.order)) + 1;
    const entry = { id: newId(), date: today, tab, dishId, dishName: dish.name, order };
    await db.history.add(entry);
    await db.dishes.update(dishId, {
      originalCookedAt: inferOriginalDate(dish, history),
      lastCookedAt: latestDate(dish.lastCookedAt, today),
    });
    return entry;
  });
}

export async function undo(tab: IdeaTab): Promise<void> {
  await db.transaction('rw', db.dishes, db.history, async () => {
    const history = (await db.history.toArray()).sort(compareHistory);
    const latest = history.filter((entry) => entry.tab === tab).at(-1);
    if (!latest) return;
    await db.history.delete(latest.id);
    const dish = await db.dishes.get(latest.dishId);
    if (!dish) return;
    const previous = history.filter((e) => e.id !== latest.id && e.dishId === dish.id).at(-1);
    await db.dishes.update(dish.id, {
      lastCookedAt: latestDate(previous?.date, dish.originalCookedAt),
    });
  });
}

export async function replaceAll(dishes: Dish[], history: HistoryEntry[] = [], expected?: CollectionSnapshot): Promise<void> {
  await db.transaction('rw', db.dishes, db.history, async () => {
    await checkSnapshot(expected);
    await db.dishes.clear();
    await db.history.clear();
    await db.dishes.bulkAdd(dishes.map((dish) => reconcileDish(dish, history, inferOriginalDate(dish, history))));
    await db.history.bulkAdd(history);
  });
  collectionUndo = undefined;
}

export async function applyMerge(plan: MergePlan, expected?: CollectionSnapshot): Promise<void> {
  await db.transaction('rw', db.dishes, db.history, async () => {
    await checkSnapshot(expected);
    await db.dishes.bulkAdd(plan.fresh);
    for (const update of plan.noteUpdates) await db.dishes.update(update.id, { note: update.note });
    const affectedIds = [...new Set(plan.history.map((entry) => entry.dishId))];
    for (const id of affectedIds) {
      const dish = await db.dishes.get(id);
      if (!dish) continue;
      const previous = await db.history.where('dishId').equals(id).toArray();
      const incoming = plan.history.filter((entry) => entry.dishId === id);
      const fresh = plan.fresh.some((entry) => entry.id === id);
      const original = inferOriginalDate(dish, fresh ? incoming : previous);
      await db.dishes.put(reconcileDish(dish, [...previous, ...incoming], original));
    }
    await db.history.bulkAdd(plan.history);
  });
  collectionUndo = undefined;
}

export async function setMeta(key: string, value: string): Promise<void> {
  await db.meta.put({ key, value });
}

async function checkSnapshot(expected?: CollectionSnapshot): Promise<void> {
  if (!expected) return;
  const current = { dishes: await db.dishes.toArray(), history: await db.history.toArray() };
  if (JSON.stringify(current) !== JSON.stringify(expected)) throw new Error('Collection changed');
}

export async function replaceAfterBackup(
  file: ParsedBackup,
  existing: CollectionSnapshot,
  saveCopy: (snapshot: CollectionSnapshot) => Promise<boolean>,
  confirmReplacement: () => boolean,
): Promise<boolean> {
  if ((existing.dishes.length || existing.history.length) && !await saveCopy(existing)) return false;
  if (!confirmReplacement()) return false;
  await replaceAll(file.dishes, file.history, existing);
  return true;
}
