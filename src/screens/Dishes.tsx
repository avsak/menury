import { useState } from 'react';
import { db, saveDish } from '../db';
import { dishMeta } from '../domain/format';
import { CATEGORIES } from '../domain/types';
import type { Category, Dish } from '../domain/types';
import { useDishes, useToday } from '../hooks';
import { navigate } from '../router';
import { CoverThumb } from '../ui/Cover';
import { CategoryPicker } from '../ui/CategoryPicker';
import { PlusIcon, SearchIcon, SettingsIcon } from '../ui/icons';

let query = '';
let undoAction: (() => Promise<void>) | undefined;

export function offerUndo(action: () => Promise<void>) {
  undoAction = action;
}

export function Dishes({ params }: { params: URLSearchParams }) {
  const category = CATEGORIES.find((c) => c === params.get('category'));
  const tryOnly = params.has('try');
  const [search, setSearch] = useState(query);
  const [message, setMessage] = useState('');
  const [, refresh] = useState(0);
  const dishes = useDishes();
  const today = useToday();
  const norm = (value: string) => value.toLowerCase().replaceAll('ё', 'е');
  const rows = (dishes ?? []).filter((d) => (!category || d.categories.includes(category))
    && (!tryOnly || d.wantToTry) && norm(d.name).includes(norm(search.trim())))
    .sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  const filters = (next?: Category, wanted = tryOnly) => {
    const nextParams = new URLSearchParams();
    if (next) nextParams.set('category', next);
    if (wanted) nextParams.set('try', '1');
    navigate('/dishes?' + nextParams, { replace: true });
  };
  const toggleTry = async (dish: Dish) => {
    try {
      await saveDish({ ...dish, wantToTry: !dish.wantToTry });
      offerUndo(async () => {
        await db.dishes.update(dish.id, { wantToTry: dish.wantToTry });
      });
      refresh((n) => n + 1);
    } catch { setMessage('Не получилось изменить отметку'); }
  };
  return <div className="screen">
    <header className="screen-header screen-header--row">
      <h1>Мои блюда</h1>
      <button className="icon-btn" aria-label="Настройки" onClick={() => navigate('/settings')}><SettingsIcon /></button>
      <button className="icon-btn icon-btn--accent" aria-label="Добавить блюдо"
        onClick={() => navigate('/dish/new?' + params)}><PlusIcon /></button>
    </header>
    <CategoryPicker selected={category ? [category] : []} onToggle={(c) => filters(c === category ? undefined : c)} />
    <button className="pill" aria-pressed={tryOnly} onClick={() => filters(category, !tryOnly)}>Хочу попробовать</button>
    <label className="search"><SearchIcon /><input type="search" placeholder="Найти" value={search}
      onChange={(e) => { query = e.target.value; setSearch(query); }} /></label>
    {undoAction && <button className="btn-secondary" onClick={async () => {
      try { await undoAction?.(); undoAction = undefined; refresh((n) => n + 1); }
      catch { setMessage('Не получилось отменить'); }
    }}>Отменить последнее изменение</button>}
    {message && <p role="alert">{message}</p>}
    <div className="list-panel">
      {rows.map((dish) => <div key={dish.id} className="collection-row">
        <button className="dish-row" onClick={() => navigate('/dish/' + dish.id)}>
          <CoverThumb cover={dish.cover} /><span className="dish-row__text">
            <span className="dish-row__name">{dish.name}</span>
            <span className="dish-row__meta">{dishMeta(dish, today)}</span>
          </span>
        </button>
        <button className="pill" aria-label={'Хочу попробовать: ' + dish.name} aria-pressed={dish.wantToTry}
          onClick={() => void toggleTry(dish)}>☆</button>
      </div>)}
      {dishes && !rows.length && <p className="list-empty">Ничего не нашлось</p>}
    </div>
  </div>;
}
