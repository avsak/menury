import { saveDish } from '../db';
import { addedLabel, cookTimeLabel, MEAL_LABEL } from '../domain/format';
import type { Dish } from '../domain/types';
import { useDishes, useToday } from '../hooks';
import { navigate } from '../router';
import { LinkIcon } from '../ui/icons';

export function Try() {
  const today = useToday();
  const dishes = useDishes();
  const tries = (dishes ?? [])
    .filter((d) => d.section === 'try')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <div className="screen">
      <header className="screen-header">
        <h1>Попробовать</h1>
        <p className="subtitle">Чужие рецепты, которые хочется приготовить. Получилось — переносим в «Мои блюда»</p>
      </header>

      <div className="stack stack--tight">
        <button type="button" className="add-link" onClick={() => navigate('/dish/new?section=try')}>
          <span className="tile__icon tile__icon--dinner tile__icon--lg">
            <LinkIcon />
          </span>
          <span className="tile__text">
            <span className="add-link__title">Добавить по ссылке</span>
            <span className="tile__label">Сайт, видео или пост</span>
          </span>
        </button>

        {tries.map((d) => (
          <RecipeCard key={d.id} dish={d} today={today} />
        ))}
      </div>
    </div>
  );
}

function RecipeCard({ dish, today }: { dish: Dish; today: string }) {
  const meta = [cookTimeLabel(dish), dish.note, addedLabel(dish.createdAt, today)].filter(Boolean).join(' · ');
  const meal = dish.meals[0];

  const toMine = async () => {
    await saveDish({ ...dish, section: 'often' });
    // Without meals the dish would never show up in ideas — let them pick.
    if (dish.meals.length === 0) navigate(`/dish/${dish.id}`);
  };

  return (
    <article className="recipe-card">
      <button type="button" className="recipe-card__head" onClick={() => navigate(`/dish/${dish.id}`)}>
        <span className="recipe-card__text">
          <span className="dish-row__name">{dish.name}</span>
          <span className="dish-row__meta">{meta}</span>
        </span>
        {meal && <span className={`tag tag--${meal}`}>{MEAL_LABEL[meal]}</span>}
      </button>
      <div className="recipe-card__actions">
        {dish.link && (
          <a className="btn-secondary" href={dish.link} target="_blank" rel="noreferrer">
            Открыть рецепт
          </a>
        )}
        <button type="button" className="btn-accent" onClick={() => void toMine()}>
          В мои блюда
        </button>
      </div>
    </article>
  );
}
