import { useState } from 'react';
import { hasCollectionUndo, setWantToTry, undoCollectionChange } from '../db';
import { dishMeta } from '../domain/format';
import { CATEGORIES } from '../domain/types';
import { useDishes, useToday } from '../hooks';
import { canGoBack, goBack, navigate, useBackSwipe } from '../router';
import { CoverThumb } from '../ui/Cover';
import { CategoryPicker } from '../ui/CategoryPicker';
import { BackIcon, PlusIcon, SearchIcon, SettingsIcon } from '../ui/icons';

export function Dishes({ path, params }: { path: '/dishes' | '/try'; params: URLSearchParams }) {
  const back = canGoBack() ? () => goBack('/ideas') : undefined;
  useBackSwipe(back);
  const category = CATEGORIES.find((c) => c === params.get('category'));
  const tryOnly = path === '/try';
  const search = params.get('q') ?? '';
  const [message, setMessage] = useState('');
  const [, refresh] = useState(0);
  const dishes = useDishes();
  const today = useToday();
  const norm = (value: string) => value.toLowerCase().replaceAll('ё', 'е');
  const rows = (dishes ?? []).filter((d) => (!category || d.categories.includes(category))
    && d.wantToTry === tryOnly && norm(d.name).includes(norm(search.trim())))
    .sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  const updateFilter = (key: 'category' | 'q', value?: string) => {
    const next = new URLSearchParams(params);
    next.delete('try');
    if (value) next.set(key, value); else next.delete(key);
    navigate(next.size ? path + '?' + next : path, { replace: true, scroll: key !== 'q' });
  };
  const addDish = () => {
    const next = new URLSearchParams();
    if (category) next.set('category', category);
    if (tryOnly) next.set('try', '1');
    navigate(next.size ? '/dish/new?' + next : '/dish/new');
  };
  const moveToDishes = async (id: string) => {
    try {
      await setWantToTry(id, false);
      refresh((n) => n + 1);
    } catch { setMessage('Не получилось перенести блюдо'); }
  };
  return <div className="screen screen--collection">
    <header className="screen-header screen-header--row">
      <div className="screen-header__title">
        {back && <button className="icon-btn" aria-label="Назад" onClick={back}><BackIcon /></button>}
        <h1>{tryOnly ? 'Хочу попробовать' : 'Мои блюда'}</h1>
      </div>
      <button className="icon-btn" aria-label="Настройки" onClick={() => navigate('/settings')}><SettingsIcon /></button>
    </header>
    <div className="collection-controls">
      <CategoryPicker selected={category ? [category] : []} onToggle={(c) => updateFilter('category', c === category ? undefined : c)} />
      <label className="search"><SearchIcon /><input type="search" aria-label="Найти блюдо" placeholder="Найти" value={search}
        onChange={(e) => updateFilter('q', e.target.value)} /></label>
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
        {tryOnly && <button className="pill collection-row__move" aria-label={'В мои блюда: ' + dish.name}
          onClick={() => void moveToDishes(dish.id)}>В мои блюда</button>}
      </div>)}
      {dishes && !rows.length && <p className="list-empty">
        {tryOnly && !category && !search ? 'Здесь пока пусто. Нажми «+», чтобы добавить блюдо, которое хочется попробовать.' : 'Ничего не нашлось'}
      </p>}
    </div>
    <button type="button" className="collection-add" aria-label="Добавить блюдо"
      onClick={addDish}><PlusIcon size={28} /></button>
  </div>;
}
