import { daysBetween, toLocalDate } from './dates';
import type { Category, CookTime, Dish } from './types';

export const TAB_LABEL: Record<Category, string> = {
  breakfast: 'Завтрак', soups: 'Супы', main: 'Основное', salads: 'Салаты',
  desserts: 'Десерты', snacks: 'Закуски', treats: 'Гадости',
};
export const COOK_TIME_LABEL: Record<CookTime, string> = {
  fast: 'до 20 мин',
  hour: 'до часа',
  long: 'дольше часа',
};

/** Russian plural: plural(5, ['день', 'дня', 'дней']) → 'дней'. */
export function plural(n: number, forms: [string, string, string]): string {
  const n10 = n % 10;
  const n100 = n % 100;
  if (n10 === 1 && n100 !== 11) return forms[0];
  if (n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14)) return forms[1];
  return forms[2];
}

/** Length of a period ≥ 2 days: «9 дней», «2 недели», «месяц», «3 месяца», «больше года». */
export function period(days: number): string {
  if (days < 14) return `${days} ${plural(days, ['день', 'дня', 'дней'])}`;
  if (days < 28) {
    const w = Math.floor(days / 7);
    return `${w} ${plural(w, ['неделю', 'недели', 'недель'])}`;
  }
  if (days < 60) return 'месяц';
  if (days < 365) {
    const m = Math.floor(days / 30);
    return `${m} ${plural(m, ['месяц', 'месяца', 'месяцев'])}`;
  }
  return 'больше года';
}

function ago(days: number): string {
  if (days <= 0) return 'сегодня';
  if (days === 1) return 'вчера';
  return `${period(days)} назад`;
}

/** «не было 9 дней», «заказывали 3 недели назад», «делали месяц назад». */
export function lastCookedLabel(dish: Pick<Dish, 'lastCookedAt'>, today: string): string {
  return dish.lastCookedAt ? `выбирали ${ago(daysBetween(dish.lastCookedAt, today))}` : 'ещё не выбирали';
}

/** «добавлено 3 дня назад». */
export function addedLabel(createdAt: string, today: string): string {
  return `добавлено ${ago(daysBetween(toLocalDate(new Date(createdAt)), today))}`;
}

export function cookTimeLabel(dish: Pick<Dish, 'cookTime'>): string | null {
  return dish.cookTime ? COOK_TIME_LABEL[dish.cookTime] : null;
}

/** Row meta in «Мои блюда»: «до часа · не было 2 недели». */
export function dishMeta(dish: Dish, today: string): string {
  const parts = [cookTimeLabel(dish), lastCookedLabel(dish, today)];
  return parts.filter(Boolean).join(' · ');
}

const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];

/** «Сегодня», «Вчера», «12 декабря», «12 декабря 2025». */
export function dayLabel(date: string, today: string): string {
  const days = daysBetween(date, today);
  if (days === 0) return 'Сегодня';
  if (days === 1) return 'Вчера';
  const [y, m, d] = date.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]}${y === Number(today.slice(0, 4)) ? '' : ` ${y}`}`;
}

/** «1 раз», «3 раза», «5 раз». */
export function timesLabel(n: number): string {
  return `${n} ${plural(n, ['раз', 'раза', 'раз'])}`;
}
