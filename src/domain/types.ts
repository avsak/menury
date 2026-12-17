export type Section = 'often' | 'snacks' | 'treats' | 'try';
export type Meal = 'breakfast' | 'lunch' | 'dinner';
/** fast ≤20 мин, hour ≤1 ч, long >1 ч */
export type CookTime = 'fast' | 'hour' | 'long';
/** Tabs on the Ideas screen. */
export type IdeaTab = Meal | 'treats';

export interface Cover {
  /** Illustration id (see ART), null = colour only. */
  art: number | null;
  /** Colour id (see COVER_COLORS). */
  color: number;
}

export interface Dish {
  id: string;
  name: string;
  section: Section;
  /** For often and try; empty for snacks and treats. */
  meals: Meal[];
  cookTime?: CookTime;
  note?: string;
  link?: string;
  cover: Cover;
  /** Local date YYYY-MM-DD of the last «Принято!». */
  lastCookedAt?: string;
  /** ISO timestamp. */
  createdAt: string;
}

/** A «Принято!» made on the Ideas screen, kept so it can be undone. */
export interface Decision {
  /** `${date}:${tab}` */
  id: string;
  date: string;
  tab: IdeaTab;
  dishId: string;
  /** lastCookedAt of the dish before the decision, restored on undo. */
  prevCookedAt?: string;
}

/**
 * One entry of the cooking journal: what was chosen on a day for a tab.
 * Same id as the Decision, so a day has at most one entry per tab.
 */
export interface HistoryEntry {
  /** `${date}:${tab}` */
  id: string;
  date: string;
  tab: IdeaTab;
  dishId: string;
  /** Name at the time of the choice, so the journal still reads after the dish is deleted. */
  dishName: string;
}

export const MEALS: Meal[] = ['breakfast', 'lunch', 'dinner'];
export const IDEA_TABS: IdeaTab[] = ['breakfast', 'lunch', 'dinner', 'treats'];
export const SECTIONS: Section[] = ['often', 'snacks', 'treats', 'try'];
export const COOK_TIMES: CookTime[] = ['fast', 'hour', 'long'];

export const DEFAULT_COVER: Cover = { art: 14, color: 1 };
