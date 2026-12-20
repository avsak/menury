import { CATEGORIES } from '../domain/types';
import type { Category } from '../domain/types';
import { TAB_LABEL } from '../domain/format';

export function CategoryPicker({ selected, onToggle }: { selected: Category[]; onToggle: (category: Category) => void }) {
  return <div className="category-grid" aria-label="Категория">
    {CATEGORIES.map((category) => <button key={category} type="button" className="pill"
      aria-pressed={selected.includes(category)} onClick={() => onToggle(category)}>{TAB_LABEL[category]}</button>)}
  </div>;
}
