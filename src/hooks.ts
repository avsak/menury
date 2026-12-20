import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import { toLocalDate } from './domain/dates';

export function useDishes() {
  return useLiveQuery(() => db.dishes.toArray(), []);
}

export function useHistory() {
  return useLiveQuery(() => db.history.toArray(), []);
}

export function useToday(): string {
  const [today, setToday] = useState(() => toLocalDate(new Date()));
  useEffect(() => {
    const update = () => setToday(toLocalDate(new Date()));
    const interval = window.setInterval(update, 1000);
    document.addEventListener('visibilitychange', update);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);
  return today;
}
