import { useState } from 'react';
import { dishMeta, MEAL_LABEL, MEAL_SHORT, SECTION_LABEL } from '../domain/format';
import { MEALS } from '../domain/types';
import type { Dish, Meal, Section } from '../domain/types';
import { useDishes, useToday } from '../hooks';
import { navigate } from '../router';
import { CoverThumb } from '../ui/Cover';
import { PlusIcon, SearchIcon } from '../ui/icons';
import { Segmented } from '../ui/Segmented';

type Seg = Extract<Section, 'often' | 'snacks' | 'treats'>;
const SEGS: Seg[] = ['often', 'snacks', 'treats'];

const norm = (s: string) => s.toLowerCase().replaceAll('ё', 'е');

export function Dishes({ seg: segParam }: { seg: string | null }) {
  const seg: Seg = SEGS.includes(segParam as Seg) ? (segParam as Seg) : 'often';
  const today = useToday();
  const dishes = useDishes();
  const [query, setQuery] = useState('');
  const [meal, setMeal] = useState<Meal | null>(null);

  const setSeg = (s: Seg) => {
    setMeal(null);
    navigate(`/dishes?seg=${s}`, { replace: true });
  };

  const q = norm(query.trim());
  const rows = (dishes ?? [])
    .filter((d) => d.section === seg)
    .filter((d) => !q || norm(d.name).includes(q))
    .filter((d) => seg !== 'often' || !meal || d.meals.includes(meal))
    .sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  const total = (dishes ?? []).filter((d) => d.section === seg).length;

  return (
    <div className="screen">
      <header className="screen-header screen-header--row">
        <h1>Мои блюда</h1>
        <button
          type="button"
          className="icon-btn icon-btn--accent"
          aria-label="Добавить блюдо"
          onClick={() => navigate(`/dish/new?section=${seg}`)}
        >
          <PlusIcon />
        </button>
      </header>

      <Segmented
        label="Раздел"
        options={SEGS.map((s) => ({ value: s, label: SECTION_LABEL[s] }))}
        value={seg}
        onChange={setSeg}
      />

      <div className="search-row">
        <label className="search">
          <SearchIcon size={20} />
          <span className="visually-hidden">Поиск блюда</span>
          <input type="search" placeholder="Найти" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        {seg === 'often' &&
          MEALS.map((m) => (
            <button
              key={m}
              type="button"
              className={`meal-filter meal-filter--${m}`}
              aria-pressed={meal === m}
              aria-label={`Только ${MEAL_LABEL[m].toLowerCase()}`}
              onClick={() => setMeal(meal === m ? null : m)}
            >
              {MEAL_SHORT[m]}
            </button>
          ))}
      </div>

      {dishes && (
        <div className="list-panel">
          {rows.map((d) => (
            <DishRow key={d.id} dish={d} today={today} />
          ))}
          {rows.length === 0 && (
            <div className="list-empty">
              {total === 0 ? (
                <>
                  <p>Здесь пока пусто</p>
                  <button type="button" className="btn-text" onClick={() => navigate(`/dish/new?section=${seg}`)}>
                    Добавить блюдо
                  </button>
                </>
              ) : (
                <p>Ничего не нашлось</p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function DishRow({ dish, today }: { dish: Dish; today: string }) {
  return (
    <button type="button" className="dish-row" onClick={() => navigate(`/dish/${dish.id}`)}>
      <CoverThumb cover={dish.cover} />
      <span className="dish-row__text">
        <span className="dish-row__name">{dish.name}</span>
        <span className="dish-row__meta">{dishMeta(dish, today)}</span>
      </span>
      {dish.section === 'often' && (
        <span className="badges">
          {MEALS.map((m) => (
            <span
              key={m}
              className={`badge badge--${m}`}
              data-on={dish.meals.includes(m) || undefined}
              title={MEAL_LABEL[m]}
            >
              {MEAL_SHORT[m]}
            </span>
          ))}
        </span>
      )}
      {dish.section === 'treats' && (
        <span className="badges">
          <span className="badge badge--treat" data-on title="Заказать">
            ★
          </span>
        </span>
      )}
    </button>
  );
}
