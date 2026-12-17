import { daysBetween, toLocalDate } from './dates';
import type { CookTime, Dish, IdeaTab, Meal, Section } from './types';

export const MEAL_LABEL: Record<Meal, string> = {
  breakfast: 'Завтрак',
  lunch: 'Обед',
  dinner: 'Ужин',
};
export const MEAL_SHORT: Record<Meal, string> = { breakfast: 'З', lunch: 'О', dinner: 'У' };
export const TAB_LABEL: Record<IdeaTab, string> = { ...MEAL_LABEL, treats: 'Гадости' };
export const SECTION_LABEL: Record<Section, string> = {
  often: 'Часто готовим',
  snacks: 'Закуски',
  treats: 'Гадости',
  try: 'Попробовать',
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
export function lastCookedLabel(dish: Pick<Dish, 'section' | 'lastCookedAt'>, today: string): string {
  const days = dish.lastCookedAt ? daysBetween(dish.lastCookedAt, today) : null;
  if (dish.section === 'treats') {
    return days === null ? 'ещё не заказывали' : `заказывали ${ago(days)}`;
  }
  if (dish.section === 'snacks') {
    return days === null ? 'ещё не делали' : `делали ${ago(days)}`;
  }
  if (days === null) return 'ещё не готовили';
  if (days <= 0) return 'готовили сегодня';
  if (days === 1) return 'готовили вчера';
  return `не было ${period(days)}`;
}

/** «добавлено 3 дня назад». */
export function addedLabel(createdAt: string, today: string): string {
  return `добавлено ${ago(daysBetween(toLocalDate(new Date(createdAt)), today))}`;
}

export function cookTimeLabel(dish: Pick<Dish, 'section' | 'cookTime'>): string | null {
  if (dish.section === 'treats') return 'доставка';
  return dish.cookTime ? COOK_TIME_LABEL[dish.cookTime] : null;
}

/** Row meta in «Мои блюда»: «до часа · не было 2 недели». */
export function dishMeta(dish: Dish, today: string): string {
  const parts = [dish.section === 'treats' ? null : cookTimeLabel(dish), lastCookedLabel(dish, today)];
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
