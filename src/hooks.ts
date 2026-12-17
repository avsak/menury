import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import { toLocalDate } from './domain/dates';
import type { Decision, Dish } from './domain/types';

/** All dishes; undefined while loading. */
export function useDishes(): Dish[] | undefined {
  return useLiveQuery(() => db.dishes.toArray(), []);
}

export function useDecisions(today: string): Decision[] | undefined {
  return useLiveQuery(() => db.decisions.where('date').equals(today).toArray(), [today]);
}

/** Today's local date; refreshes when the app comes back to the foreground. */
export function useToday(): string {
  const [today, setToday] = useState(() => toLocalDate(new Date()));
  useEffect(() => {
    const update = () => {
      if (document.visibilityState === 'visible') setToday(toLocalDate(new Date()));
    };
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  return today;
}
