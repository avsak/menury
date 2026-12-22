import type { Category, Dish, HistoryEntry } from '../../src/domain/types';

const mainDishes = [
  'Гречка с мясом', 'Жаркое', 'Паста с томатами', 'Плов',
  'Запечённая рыба с овощами и картофелем', 'Котлеты', 'Рагу', 'Рис с курицей',
];

function dish(id: string, name: string, categories: Category[], index: number, extra: Partial<Dish> = {}): Dish {
  return {
    id,
    name,
    categories,
    features: [],
    wantToTry: false,
    cookTime: index % 2 === 0 ? 'fast' : 'hour',
    cover: { art: index % 17, color: index % 8 },
    createdAt: '2026-12-01T10:00:00Z',
    ...extra,
  };
}

const dishes = [
  ...mainDishes.map((name, index) => dish(`main-${index}`, name, ['main'], index + 2, {
    features: ['easy', 'batch'],
    lastCookedAt: '2026-12-02',
  })),
  dish('soup-1', 'Борщ', ['main'], 2, { lastCookedAt: '2026-12-02' }),
  dish('soup-2', 'Гороховый суп', ['main'], 2),
  dish('breakfast', 'Сырники', ['breakfast', 'desserts'], 8, {
    note: 'Подать со сметаной и ягодами.',
    features: ['easy', 'light'],
  }),
  dish('salad', 'Овощной салат', ['salads'], 15, { features: ['noCook', 'light'] }),
  dish('snack', 'Брускетты', ['snacks'], 13),
  dish('treat', 'Пицца', ['treats'], 9),
  dish('new', 'Тыквенный суп с имбирём', ['main'], 2, { wantToTry: true }),
];

const history: HistoryEntry[] = [
  { id: 'choice-1', date: '2026-12-02', tab: 'main', dishId: 'soup-1', dishName: 'Борщ', order: 1 },
];

export const fixture = {
  app: 'menury',
  version: 3,
  exportedAt: '2026-12-22T09:00:00Z',
  dishes,
  history,
};
