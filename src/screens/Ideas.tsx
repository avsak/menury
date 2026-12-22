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
import { Art, coverColor } from '../ui/Cover';
import { RecipeIcon, ShuffleIcon, SnackIcon, SettingsIcon } from '../ui/icons';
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
  const roulette = useRoulette();
  const order = useMemo(() => ideaOrder(candidatesFor(dishes ?? [], tab, filters, today), today),
    [dishes, tab, filters, today]);
  const decision = history?.filter((entry) => entry.tab === tab).sort(compareHistory).at(-1);
  const acceptedDish = decision?.id === acceptedId ? dishes?.find((dish) => dish.id === decision?.dishId) : undefined;
  const current = acceptedDish ?? order.find((dish) => dish.id === currentId) ?? order.find((dish) => dish.id !== decision?.dishId) ?? order[0];
  const shown = order.find((dish) => dish.id === roulette.flashId) ?? current;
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
  const reset = () => { roulette.stop(); setCurrentId(undefined); setAcceptedId(undefined); setExpanded(false); };
  const changeFilters = (next: IdeaFilter[]) => { if (busy) return; reset(); sessionFilters = next; setFilters(next); };
  const next = () => {
    if (!order.length) { reset(); return; }
    setAcceptedId(undefined);
    const target = order[(order.findIndex((dish) => dish.id === current?.id) + 1) % order.length];
    if (target) roulette.spin(order.map((dish) => dish.id), target.id, () => setCurrentId(target.id));
  };
  const take = async () => {
    if (!current || busy) return;
    setBusy(true);
    try {
      const entry = await accept(tab, current.id, today);
      setCurrentId(current.id);
      setAcceptedId(entry?.id);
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
      {shown && current ? <article ref={card} className={`idea-card${roulette.spinning ? ' is-spinning' : ''}${roulette.landed ? ' is-landed' : ''}`} style={{ background: coverColor(shown.cover) }}>
        <div className="idea-card__top">
          <div className="kicker">{TAB_LABEL[tab]}</div>
          <h2 className="idea-card__title" key={roulette.tick}>
            <button type="button" className="idea-card__dish" title="Открыть карточку блюда" disabled={roulette.spinning || busy}
              onClick={() => navigate('/dish/' + encodeURIComponent(shown.id))}>
              <span>{shown.name}</span><span className="idea-card__arrow" aria-hidden="true">›</span>
            </button>
          </h2>
          <div className="chips-on-cover">{cookTimeLabel(shown) && <span>{cookTimeLabel(shown)}</span>}
            <span>{lastCookedLabel(shown, today)}</span></div>
          <div className="idea-card__art"><Art art={shown.cover.art} size={100} /></div>
        </div><div className="idea-card__actions">
          <button className="btn-on-cover btn-roulette" disabled={(decided ? alternatives.total === 0 && order.length > 0 : order.length < 2) || roulette.spinning || busy} onClick={next}>
            <ShuffleIcon size={18} />{decided ? 'Ещё идеи' : 'Другая идея'}</button>
          <button className={decided ? 'btn-accent is-decided' : 'btn-accent'} disabled={decided || busy || roulette.spinning} onClick={() => void take()}>
            {decided ? 'Решено ✓' : 'Принято!'}</button>
        </div>{decided && <button className="btn-on-cover" onClick={() => void cancel()} disabled={busy}>Отменить выбор</button>}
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
          disabled={busy} onClick={() => { roulette.stop(); revealCard.current = true; setAcceptedId(undefined); setCurrentId(dish.id); }}>{dish.name}</button>)}</div>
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

/** Pauses between flips: fast at first, then slowing down like a wheel. */
const FLIP_DELAYS = [55, 60, 65, 75, 85, 100, 120, 145, 175, 215];
const LANDED_MS = 500;

/** Drives the «Другая идея» roulette: which dish flashes on the card while it spins. */
function useRoulette() {
  const [flashId, setFlashId] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [landed, setLanded] = useState(false);
  const timers = useRef<number[]>([]);

  const clear = () => {
    timers.current.forEach((t) => clearTimeout(t));
    timers.current = [];
  };
  useEffect(() => clear, []);

  const stop = () => {
    clear();
    setFlashId(null);
    setSpinning(false);
    setLanded(false);
  };

  const spin = (pool: string[], target: string, done: () => void) => {
    clear();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || pool.length < 2) {
      done();
      return;
    }
    // Flip through the other dishes in random order, never the same one twice in a row, ending on the target.
    const flips: string[] = [];
    while (flips.length < FLIP_DELAYS.length - 1) {
      const options = pool.filter((id) => id !== flips[flips.length - 1]);
      flips.push(options[Math.floor(Math.random() * options.length)]);
    }
    flips.push(target);

    setSpinning(true);
    setLanded(false);
    let at = 0;
    flips.forEach((id, i) => {
      at += FLIP_DELAYS[i];
      timers.current.push(
        window.setTimeout(() => {
          setFlashId(id);
          setTick((n) => n + 1);
          if (i === flips.length - 1) {
            done();
            setFlashId(null);
            setSpinning(false);
            setLanded(true);
            timers.current.push(window.setTimeout(() => setLanded(false), LANDED_MS));
          }
        }, at),
      );
    });
  };

  return { flashId, tick, spinning, landed, spin, stop };
}
