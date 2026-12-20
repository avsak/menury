import Dexie, { type Table } from 'dexie';
import type { MergePlan } from './domain/backup';
import { compareHistory, migrateDish, migrateHistory } from './domain/migration';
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
      const history = migrateHistory(await tx.table('history').toArray());
      await tx.table('history').bulkPut(history);
      await tx.table('dishes').bulkPut(dishes.map((row) => {
        const dish = migrateDish(row);
        const first = history.filter((entry) => entry.dishId === dish.id).sort(compareHistory)[0];
        const originalCookedAt = first
          ? decisions.find((entry) => entry.id === first.id)?.prevCookedAt
            ?? (dish.lastCookedAt && dish.lastCookedAt < first.date ? dish.lastCookedAt : undefined)
          : dish.lastCookedAt;
        return { ...dish, originalCookedAt };
      }));
      await tx.table('meta').bulkDelete(['syncToken', 'syncGistId', 'syncLastAt']);
    });
    this.version(5).stores({ decisions: null });
  }
}

export const db = new MenuryDB();
export const newId = () => crypto.randomUUID();

export async function saveDish(dish: Dish): Promise<void> {
  await db.dishes.put(dish);
}

export async function deleteDish(id: string): Promise<void> {
  await db.dishes.delete(id);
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
      originalCookedAt: history.some((e) => e.dishId === dishId) ? dish.originalCookedAt : dish.lastCookedAt,
      lastCookedAt: [dish.lastCookedAt ?? '', today].sort().at(-1),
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
      lastCookedAt: [previous?.date, dish.originalCookedAt].filter(Boolean).sort().at(-1),
    });
  });
}

export async function replaceAll(dishes: Dish[], history: HistoryEntry[] = []): Promise<void> {
  await db.transaction('rw', db.dishes, db.history, async () => {
    await db.dishes.clear();
    await db.history.clear();
    await db.dishes.bulkAdd(dishes);
    await db.history.bulkAdd(history);
  });
}

export async function applyMerge(plan: MergePlan): Promise<void> {
  await db.transaction('rw', db.dishes, db.history, async () => {
    await db.dishes.bulkAdd(plan.fresh);
    for (const update of plan.noteUpdates) await db.dishes.update(update.id, { note: update.note });
    for (const update of plan.cookedUpdates) {
      const dish = await db.dishes.get(update.id);
      const hasHistory = await db.history.where('dishId').equals(update.id).count();
      await db.dishes.update(update.id, { lastCookedAt: update.lastCookedAt,
        originalCookedAt: hasHistory ? dish?.originalCookedAt : dish?.lastCookedAt });
    }
    await db.history.bulkAdd(plan.history);
  });
}

export async function setMeta(key: string, value: string): Promise<void> {
  await db.meta.put({ key, value });
}
