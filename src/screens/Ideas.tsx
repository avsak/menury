import { useEffect, useMemo, useRef, useState } from 'react';
import { accept, undo } from '../db';
import { alternativeIdeas, candidatesFor, FILTER_LABELS, ideaOrder, tabForTime } from '../domain/ideas';
import type { IdeaFilter } from '../domain/ideas';
import { compareHistory } from '../domain/history';
import { cookTimeLabel, lastCookedLabel, TAB_LABEL, plural } from '../domain/format';
import { IDEA_TABS } from '../domain/types';
import type { IdeaTab } from '../domain/types';
import { useDishes, useHistory, useToday } from '../hooks';
import { navigate } from '../router';
import { Serving } from '../ui/Serving';
import { coverColor } from '../ui/Cover';
import { RecipeIcon, ShuffleIcon, SnackIcon, SettingsIcon, UndoIcon } from '../ui/icons';
import { Segmented } from '../ui/Segmented';

let sessionTab = tabForTime(new Date());
let sessionFilters: IdeaFilter[] = [];
let sessionCurrentId: string | undefined;
let sessionAcceptedId: string | undefined;
let sessionExpanded = false;
const FILTER_ORDER: IdeaFilter[] = ['fast', 'light', 'new', 'easy', 'batch', 'noCook', 'forgotten'];

export function Ideas() {
  const today = useToday();
  const dishes = useDishes();
  const history = useHistory();
  const [tab, setTab] = useState<IdeaTab>(sessionTab);
  const [filters, setFilters] = useState<IdeaFilter[]>(sessionFilters);
  const [currentId, setCurrentId] = useState(sessionCurrentId);
  const [acceptedId, setAcceptedId] = useState(sessionAcceptedId);
  const [expanded, setExpanded] = useState(sessionExpanded);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const card = useRef<HTMLElement>(null);
  const revealCard = useRef(false);
  const [serving, setServing] = useState<{ phase: 'covering' | 'opening'; id: string }>();
  useEffect(() => {
    if (!serving) return;
    const timer = window.setTimeout(() => {
      if (serving.phase === 'covering') {
        setCurrentId(serving.id);
        setAcceptedId(undefined);
        setServing({ ...serving, phase: 'opening' });
      } else {
        setServing(undefined);
      }
    }, serving.phase === 'covering' ? 320 : 480);
    return () => clearTimeout(timer);
  }, [serving]);
  const order = useMemo(() => ideaOrder(candidatesFor(dishes ?? [], tab, filters, today), today),
    [dishes, tab, filters, today]);
  const decision = history?.filter((entry) => entry.tab === tab).sort(compareHistory).at(-1);
  const acceptedDish = decision?.id === acceptedId ? dishes?.find((dish) => dish.id === decision?.dishId) : undefined;
  const current = acceptedDish ?? order.find((dish) => dish.id === currentId) ?? order.find((dish) => dish.id !== decision?.dishId) ?? order[0];
  const decided = !!decision && decision.id === acceptedId && current?.id === decision.dishId;
  const alternatives = alternativeIdeas(order, current?.id, expanded);
  useEffect(() => {
    if (dishes) sessionCurrentId = current?.id;
    sessionAcceptedId = acceptedId;
    sessionExpanded = expanded;
  }, [dishes, current?.id, acceptedId, expanded]);
  useEffect(() => {
    if (!revealCard.current && !decided) return;
    revealCard.current = false;
    card.current?.scrollIntoView({
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      block: 'center',
    });
  }, [currentId, decided]);
  const reset = () => { setServing(undefined); setCurrentId(undefined); setAcceptedId(undefined); setExpanded(false); };
  const changeFilters = (next: IdeaFilter[]) => { if (busy) return; reset(); sessionFilters = next; setFilters(next); };
  const next = () => {
    if (!order.length) { reset(); return; }
    const target = order[(order.findIndex((dish) => dish.id === current?.id) + 1) % order.length];
    if (!target) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setAcceptedId(undefined);
      setCurrentId(target.id);
    } else {
      setServing({ phase: 'covering', id: target.id });
    }
  };
  const take = async () => {
    if (!current || busy) return;
    setBusy(true);
    try {
      const entry = await accept(tab, current.id, today);
      setCurrentId(current.id);
      setAcceptedId(entry?.id);
      if (entry && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        navigator.vibrate?.(18);
      }
    } catch { setError('Не получилось сохранить выбор'); }
    finally { setBusy(false); }
  };
  const cancel = async () => {
    if (busy) return;
    setBusy(true);
    try { await undo(tab); reset(); }
    catch { setError('Не получилось отменить выбор'); }
    finally { setBusy(false); }
  };
  const tiles = [
    ['Что-то новое?', 'Попробовать', 'try=1'],
    ['К чаю?', 'Десерты', 'category=desserts'],
    ['Ждём гостей?', 'Закуски', 'category=snacks'],
    ['Не хочется готовить?', 'Гадости', 'category=treats'],
  ];
  return <div className="screen">
    <header className="screen-header screen-header--row"><h1>Идеи</h1>
      <button className="icon-btn" aria-label="Настройки" onClick={() => navigate('/settings')}><SettingsIcon /></button>
    </header>
    <Segmented label="Категория" options={IDEA_TABS.map((t) => ({ value: t, label: TAB_LABEL[t], tone: t === 'main' || t === 'soups' ? 'lunch' : t === 'salads' ? 'dinner' : t }))}
      value={tab} onChange={(t) => { if (busy) return; reset(); sessionTab = t; setTab(t); }} />
    <div className="chip-wrap ideas-filters" aria-label="Фильтры">
      {FILTER_ORDER.map((filter) => <button key={filter} className="pill"
        disabled={busy} aria-pressed={filters.includes(filter)} onClick={() => changeFilters(filters.includes(filter)
          ? filters.filter((f) => f !== filter) : [...filters, filter])}>{FILTER_LABELS[filter]}</button>)}
    </div>
    <div className="stack">
      {current ? <article ref={card} className="idea-card" data-serving={serving?.phase} style={{ background: coverColor(current.cover) }}>
        <div className="idea-card__top">
          <div className="kicker" role="status">
            {decided ? <span className="decision-stamp">Решено ✓</span> : TAB_LABEL[tab]}
          </div>
          <h2 className="idea-card__title" aria-live="polite">
            <button type="button" className="idea-card__dish" title="Открыть карточку блюда" disabled={!!serving || busy}
              onClick={() => navigate('/dish/' + encodeURIComponent(current.id))}>
              <span>{current.name}</span><span className="idea-card__arrow" aria-hidden="true">›</span>
            </button>
          </h2>
          <div className="chips-on-cover">{cookTimeLabel(current) && <span>{cookTimeLabel(current)}</span>}
            <span>{lastCookedLabel(current, today)}</span></div>
          <Serving art={current.cover.art} serving={!!serving} />
        </div><div className="idea-card__actions">
          <button className="btn-on-cover btn-roulette" disabled={(decided ? alternatives.total === 0 && order.length > 0 : order.length < 2) || !!serving || busy} onClick={next}>
            <ShuffleIcon size={18} />{decided ? 'Ещё идеи' : 'Другая идея'}</button>
          {decided ? (
            <button className="btn-on-cover" aria-label="Отменить выбор" disabled={busy || !!serving} onClick={() => void cancel()}>
              <UndoIcon size={18} />Отменить
            </button>
          ) : (
            <button className="btn-accent" disabled={busy || !!serving} onClick={() => void take()}>Принято!</button>
          )}
        </div>
      </article> : dishes && <article className="empty-card"><h2>Нет подходящих блюд</h2>
        {filters.length ? <button className="btn-accent" onClick={() => changeFilters([])}>Сбросить фильтры</button>
          : <button className="btn-accent" onClick={() => navigate('/dish/new?category=' + tab)}>Добавить блюдо</button>}
      </article>}
      {decision && !decided && <div className="decision-banner">
        <div className="decision-banner__text"><span className="caption">Последний выбор</span><strong>{decision.dishName}</strong></div>
        <button className="btn-text" disabled={busy} onClick={() => void cancel()}>Отменить выбор</button>
      </div>}
      {error && <p role="alert">{error}</p>}
      {alternatives.total > 0 && <section className="more"><h3 className="caption">Другие варианты</h3>
        <div className="chip-wrap">{alternatives.visible.map((dish) => <button key={dish.id} className="chip"
          disabled={busy} onClick={() => { setServing(undefined); revealCard.current = true; setAcceptedId(undefined); setCurrentId(dish.id); }}>{dish.name}</button>)}</div>
        {alternatives.hidden > 0 && <button className="btn-text" onClick={() => setExpanded(!expanded)}>
          {expanded ? 'Свернуть' : `Показать ещё ${alternatives.hidden} ${plural(alternatives.hidden, ['блюдо', 'блюда', 'блюд'])}`}
        </button>}
      </section>}
      <div className="tiles">{tiles.map(([label, title, query], i) => <a key={query} className="tile" href={'#/dishes?' + query}
        onClick={(event) => { event.preventDefault(); navigate('/dishes?' + query); }}>
        <span className="tile__icon tile__icon--breakfast">{i === 0 ? <RecipeIcon size={18} /> : <SnackIcon size={18} />}</span>
        <span className="tile__text"><span className="tile__label">{label}</span><span className="tile__title">{title}</span></span>
      </a>)}</div>
    </div>
  </div>;
}
