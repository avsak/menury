export const CATEGORIES = ['breakfast', 'main', 'soups', 'salads', 'desserts', 'snacks', 'treats'] as const;
export type Category = typeof CATEGORIES[number];
export const IDEA_TABS = ['breakfast', 'main', 'soups', 'salads'] as const;
export type IdeaTab = typeof IDEA_TABS[number];
export type HistoryTab = Category;
export const FEATURES = ['easy', 'batch', 'light', 'noCook'] as const;
export type Feature = typeof FEATURES[number];
export const COOK_TIMES = ['fast', 'hour', 'long'] as const;
export type CookTime = typeof COOK_TIMES[number];

export interface Cover {
  art: number | null;
  color: number;
}

export interface Dish {
  id: string;
  name: string;
  categories: Category[];
  features: Feature[];
  wantToTry: boolean;
  cookTime?: CookTime;
  note?: string;
  link?: string;
  cover: Cover;
  lastCookedAt?: string;
  /** Date known before the first recorded decision. */
  originalCookedAt?: string;
  createdAt: string;
}

export interface HistoryEntry {
  id: string;
  date: string;
  tab: HistoryTab;
  dishId: string;
  dishName: string;
  order: number;
}

export const DEFAULT_COVER: Cover = { art: 14, color: 1 };
