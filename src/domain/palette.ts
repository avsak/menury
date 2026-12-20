/** Card colours (tokens.coverColors). Index = Cover.color. */
export const COVER_COLORS = [
  { name: 'Ванильный', hex: '#F9E7B0' },
  { name: 'Персиковый', hex: '#FBCDBA' },
  { name: 'Розовый', hex: '#F8C6D6' },
  { name: 'Лавандовый', hex: '#DED0F7' },
  { name: 'Небесный', hex: '#CDE1F8' },
  { name: 'Мятный', hex: '#C3EADF' },
  { name: 'Фисташковый', hex: '#D8EDC6' },
  { name: 'Овсяный', hex: '#EDE3D9' },
] as const;

/** Illustration names (illustrations/index.json). Index = Cover.art. */
export const ART_NAMES = [
  'Яичница', 'Блины', 'Суп', 'Паста', 'Салат', 'Курица', 'Рыба', 'Пельмени',
  'Торт', 'Пицца', 'Бургер', 'Суши', 'Кофе', 'Канапе', 'Блюдо', 'Овощной салат', 'Мороженое',
] as const;

export const COLOR_COUNT = COVER_COLORS.length;
export const ART_COUNT = ART_NAMES.length;
/** «Блюдо под крышкой» goes first in the picker. */
export const ART_PICKER_ORDER = [14, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 15, 16];
