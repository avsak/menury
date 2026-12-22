import { useState } from 'react';
import { hasCollectionUndo, setWantToTry, undoCollectionChange } from '../db';
import { dishMeta } from '../domain/format';
import { CATEGORIES } from '../domain/types';
import type { Category, Dish } from '../domain/types';
import { useDishes, useToday } from '../hooks';
import { canGoBack, goBack, navigate, useBackSwipe } from '../router';
import { CoverThumb } from '../ui/Cover';
import { CategoryPicker } from '../ui/CategoryPicker';
import { BackIcon, PlusIcon, SearchIcon, SettingsIcon } from '../ui/icons';

export function Dishes({ params }: { params: URLSearchParams }) {
  const back = canGoBack() ? () => goBack('/ideas') : undefined;
  useBackSwipe(back);
  const category = CATEGORIES.find((c) => c === params.get('category'));
  const tryOnly = params.has('try');
  const search = params.get('q') ?? '';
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
    if (search) nextParams.set('q', search);
    navigate('/dishes?' + nextParams, { replace: true });
  };
  const toggleTry = async (dish: Dish) => {
    try {
      await setWantToTry(dish.id, !dish.wantToTry);
      refresh((n) => n + 1);
    } catch { setMessage('Не получилось изменить отметку'); }
  };
  return <div className="screen screen--collection">
    <header className="screen-header screen-header--row">
      <div className="screen-header__title">
        {back && <button className="icon-btn" aria-label="Назад" onClick={back}><BackIcon /></button>}
        <h1>Мои блюда</h1>
      </div>
      <button className="icon-btn" aria-label="Настройки" onClick={() => navigate('/settings')}><SettingsIcon /></button>
    </header>
    <div className="collection-controls">
      <CategoryPicker selected={category ? [category] : []} onToggle={(c) => filters(c === category ? undefined : c)} />
      <button className="pill" aria-pressed={tryOnly} onClick={() => filters(category, !tryOnly)}>Хочу попробовать</button>
      <label className="search"><SearchIcon /><input type="search" aria-label="Найти блюдо" placeholder="Найти" value={search}
        onChange={(e) => {
          const next = new URLSearchParams(params);
          if (e.target.value) next.set('q', e.target.value); else next.delete('q');
          navigate('/dishes?' + next, { replace: true, scroll: false });
        }} /></label>
      {hasCollectionUndo() && <button className="btn-secondary" onClick={async () => {
        try { await undoCollectionChange(); refresh((n) => n + 1); }
        catch { setMessage('Не получилось отменить'); }
      }}>Отменить последнее изменение</button>}
      {message && <p role="alert" className="notice">{message}</p>}
    </div>
    <div className="list-panel">
      {rows.map((dish) => <div key={dish.id} className="collection-row">
        <button className="dish-row" onClick={() => navigate('/dish/' + dish.id)}>
          <CoverThumb cover={dish.cover} /><span className="dish-row__text">
            <span className="dish-row__name">{dish.name}</span>
            <span className="dish-row__meta">{dishMeta(dish, today)}</span>
          </span>
        </button>
        <button className="pill collection-row__try" aria-label={'Хочу попробовать: ' + dish.name} aria-pressed={dish.wantToTry}
          onClick={() => void toggleTry(dish)}>{dish.wantToTry ? '★' : '☆'}</button>
      </div>)}
      {dishes && !rows.length && <p className="list-empty">Ничего не нашлось</p>}
    </div>
    <button type="button" className="collection-add" aria-label="Добавить блюдо"
      onClick={() => navigate('/dish/new?' + params)}><PlusIcon size={28} /></button>
  </div>;
}
