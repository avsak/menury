import Dexie, { type Table } from 'dexie';
import type { MergePlan } from './domain/backup';
import type { Decision, Dish, HistoryEntry, IdeaTab } from './domain/types';

interface MetaRow {
  key: string;
  value: string;
}

class MenuryDB extends Dexie {
  dishes!: Table<Dish, string>;
  decisions!: Table<Decision, string>;
  meta!: Table<MetaRow, string>;
  history!: Table<HistoryEntry, string>;

  constructor() {
    super('menury');
    this.version(1).stores({
      dishes: 'id, section',
      decisions: 'id, date',
      meta: 'key',
    });
    // v2: cooking journal for statistics.
    this.version(2).stores({
      history: 'id, date, dishId',
    });
  }
}

export const db = new MenuryDB();

export const newId = () => crypto.randomUUID();

export async function saveDish(dish: Dish): Promise<void> {
  await db.dishes.put(dish);
}

export async function deleteDish(id: string): Promise<void> {
  await db.transaction('rw', db.dishes, db.decisions, async () => {
    await db.dishes.delete(id);
    await db.decisions.filter((d) => d.dishId === id).delete();
  });
}

/** «Принято!»: remembers the decision for today, writes it to the journal and marks the dish as cooked today. */
export async function accept(tab: IdeaTab, dishId: string, today: string): Promise<void> {
  await db.transaction('rw', db.dishes, db.decisions, db.history, async () => {
    const id = `${today}:${tab}`;
    const previous = await db.decisions.get(id);
    if (previous) await undoInTx(previous);
    const dish = await db.dishes.get(dishId);
    if (!dish) return;
    await db.decisions.put({ id, date: today, tab, dishId, prevCookedAt: dish.lastCookedAt });
    await db.history.put({ id, date: today, tab, dishId, dishName: dish.name });
    await db.dishes.update(dishId, { lastCookedAt: today });
  });
}

/** Second tap on «Решено ✓»: forget the decision and restore the previous date. */
export async function undo(decision: Decision): Promise<void> {
  await db.transaction('rw', db.dishes, db.decisions, db.history, () => undoInTx(decision));
}

async function undoInTx(decision: Decision): Promise<void> {
  const dish = await db.dishes.get(decision.dishId);
  if (dish && dish.lastCookedAt === decision.date) {
    // Dexie: setting a key to undefined removes it.
    await db.dishes.update(dish.id, { lastCookedAt: decision.prevCookedAt });
  }
  await db.decisions.delete(decision.id);
  await db.history.delete(decision.id);
}

/** Decisions only matter for today; drop older ones. */
export async function pruneDecisions(today: string): Promise<void> {
  await db.decisions.where('date').below(today).delete();
}

/** «Заменить всё»: dishes and the journal from the file replace what is in the app. */
export async function replaceAll(dishes: Dish[], history: HistoryEntry[] = []): Promise<void> {
  await db.transaction('rw', db.dishes, db.decisions, db.history, async () => {
    await db.dishes.clear();
    await db.decisions.clear();
    await db.history.clear();
    await db.dishes.bulkAdd(dishes);
    await db.history.bulkPut(history);
  });
}

/** «Добавить новые» from a file: see mergeIncoming. */
export async function applyMerge(plan: MergePlan): Promise<void> {
  await db.transaction('rw', db.dishes, db.history, async () => {
    await db.dishes.bulkAdd(plan.fresh);
    for (const u of plan.noteUpdates) await db.dishes.update(u.id, { note: u.note });
    for (const u of plan.cookedUpdates) await db.dishes.update(u.id, { lastCookedAt: u.lastCookedAt });
    await db.history.bulkAdd(plan.history);
  });
}

export async function getMeta(key: string): Promise<string | undefined> {
  return (await db.meta.get(key))?.value;
}

export async function setMeta(key: string, value: string): Promise<void> {
  await db.meta.put({ key, value });
}
