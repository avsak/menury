import { useEffect, useRef, useState } from 'react';
import { accept, undo } from '../db';
import { candidatesFor, ideaOrder, tabForTime, tryPickFor } from '../domain/ideas';
import { cookTimeLabel, lastCookedLabel, TAB_LABEL } from '../domain/format';
import { IDEA_TABS } from '../domain/types';
import type { Dish, IdeaTab } from '../domain/types';
import { useDecisions, useDishes, useToday } from '../hooks';
import { navigate } from '../router';
import { Art, coverColor } from '../ui/Cover';
import { RecipeIcon, ShuffleIcon, SnackIcon } from '../ui/icons';
import { Segmented } from '../ui/Segmented';

/** Re-pick the tab by time of day if the user hasn't chosen one for this long. */
const TAB_STICKY_MS = 2 * 60 * 60 * 1000;

/** Survives switching screens: which tab is open and the order of ideas per tab. */
const session = {
  day: '',
  tab: null as IdeaTab | null,
  tabChosenAt: 0,
  orders: {} as Partial<Record<IdeaTab, string[]>>,
  current: {} as Partial<Record<IdeaTab, string>>,
};

function autoTab(): IdeaTab {
  if (session.tab && Date.now() - session.tabChosenAt < TAB_STICKY_MS) return session.tab;
  return tabForTime(new Date());
}

const KICKER: Record<IdeaTab, [string, string]> = {
  breakfast: ['Может, на завтрак', 'Сегодня на завтрак'],
  lunch: ['Может, на обед', 'Сегодня на обед'],
  dinner: ['Может, на ужин', 'Сегодня на ужин'],
  treats: ['Может, закажем гадостей?', 'Сегодня заказываем'],
};

export function Ideas() {
  const today = useToday();
  const dishes = useDishes();
  const decisions = useDecisions(today);
  const [tab, setTabState] = useState<IdeaTab>(autoTab);
  const [, rerender] = useState(0);
  const roulette = useRoulette();

  // Back from the background after a while → open the tab for the current time.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') setTabState(autoTab());
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);

  const setTab = (t: IdeaTab) => {
    roulette.stop();
    session.tab = t;
    session.tabChosenAt = Date.now();
    setTabState(t);
  };

  if (session.day !== today) {
    session.day = today;
    session.orders = {};
    session.current = {};
  }

  if (!dishes || !decisions) return <div className="screen" />;

  const candidates = candidatesFor(dishes, tab);
  const order = syncOrder(tab, candidates, today);
  const byId = new Map(candidates.map((d) => [d.id, d]));
  const decision = decisions.find((d) => d.tab === tab && byId.has(d.dishId));

  let currentId = session.current[tab];
  if (!currentId || !byId.has(currentId)) currentId = decision?.dishId ?? order[0];
  session.current[tab] = currentId;
  const current = currentId ? byId.get(currentId) : undefined;
  const others = order.filter((id) => id !== currentId).map((id) => byId.get(id)!);

  const show = (id: string) => {
    roulette.stop();
    session.current[tab] = id;
    rerender((n) => n + 1);
  };
  // «Другая идея»: the card flips through other dishes like a roulette and stops on the next one in order.
  const next = () => {
    const i = order.indexOf(currentId!);
    const target = order[(i + 1) % order.length];
    roulette.spin(others.map((d) => d.id), target, () => {
      session.current[tab] = target;
      rerender((n) => n + 1);
    });
  };
  const shown = (roulette.flashId && byId.get(roulette.flashId)) || current;

  const decided = !!current && decision?.dishId === current.id;
  const onTake = () => {
    if (!current) return;
    if (decided) void undo(decision);
    else void accept(tab, current.id, today);
  };

  const tryPick = tryPickFor(dishes, tab);
  const isTreats = tab === 'treats';

  return (
    <div className="screen">
      <Header />
      <Segmented
        label="Приём пищи"
        options={IDEA_TABS.map((t) => ({ value: t, label: TAB_LABEL[t], tone: t }))}
        value={tab}
        onChange={setTab}
      />

      <div className="stack">
        {current ? (
          <article
            className={`idea-card${roulette.spinning ? ' is-spinning' : ''}${roulette.landed ? ' is-landed' : ''}`}
            style={{ background: coverColor(shown!.cover) }}
          >
            <div className="idea-card__top">
              <div className="idea-card__text">
                <div className="kicker">{KICKER[tab][decided && !roulette.spinning ? 1 : 0]}</div>
                <h2 className="idea-card__title" key={roulette.tick} aria-live={roulette.spinning ? 'off' : 'polite'}>
                  {shown!.name}
                </h2>
                <div className="chips-on-cover">
                  {cookTimeLabel(shown!) && <span>{cookTimeLabel(shown!)}</span>}
                  <span>{lastCookedLabel(shown!, today)}</span>
                </div>
              </div>
              <div className="idea-card__art" key={`art-${roulette.tick}`}>
                <Art art={shown!.cover.art} size={100} />
              </div>
            </div>
            <div className="idea-card__actions">
              <button
                type="button"
                className="btn-on-cover btn-roulette"
                onClick={next}
                disabled={order.length < 2 || roulette.spinning}
              >
                <ShuffleIcon size={18} />
                Другая идея
              </button>
              <button type="button" className="btn-accent" onClick={onTake} aria-pressed={decided} disabled={roulette.spinning}>
                {decided ? 'Решено ✓' : isTreats ? 'Заказываем!' : 'Принято!'}
              </button>
            </div>
          </article>
        ) : (
          <EmptyCard tab={tab} />
        )}

        {others.length > 0 && (
          <section className="more">
            <h3 className="caption">{isTreats ? 'Ещё гадости' : 'Ещё из привычного'}</h3>
            <div className="chip-wrap">
              {others.map((d) => (
                <button key={d.id} type="button" className="chip" onClick={() => show(d.id)}>
                  {d.name}
                </button>
              ))}
            </div>
          </section>
        )}

        <div className="tiles">
          <a
            className="tile"
            href="#/try"
            onClick={(e) => {
              e.preventDefault();
              navigate('/try', { replace: true });
            }}
          >
            <span className="tile__icon tile__icon--dinner">
              <RecipeIcon size={18} />
            </span>
            <span className="tile__text">
              <span className="tile__label">Что-то новое?</span>
              <span className="tile__title">{tryPick ? tryPick.name : 'Добавить рецепт'}</span>
            </span>
          </a>
          <a
            className="tile"
            href="#/dishes?seg=snacks"
            onClick={(e) => {
              e.preventDefault();
              navigate('/dishes?seg=snacks', { replace: true });
            }}
          >
            <span className="tile__icon tile__icon--breakfast">
              <SnackIcon size={18} />
            </span>
            <span className="tile__text">
              <span className="tile__label">Ждём гостей?</span>
              <span className="tile__title">Закуски</span>
            </span>
          </a>
        </div>
      </div>
    </div>
  );
}

function Header() {
  return (
    <header className="screen-header">
      <h1>Идеи</h1>
    </header>
  );
}

function EmptyCard({ tab }: { tab: IdeaTab }) {
  const isTreats = tab === 'treats';
  const section = isTreats ? 'treats' : 'often';
  const query = isTreats ? `section=${section}` : `section=${section}&meal=${tab}`;
  return (
    <article className="empty-card">
      <h2>{isTreats ? 'Гадостей пока нет' : `На ${TAB_LABEL[tab].toLowerCase()} пока ничего нет`}</h2>
      <button type="button" className="btn-accent" onClick={() => navigate(`/dish/new?${query}`)}>
        Добавить блюдо
      </button>
    </article>
  );
}

/** Keeps the per-tab order stable while dishes are added or removed. */
function syncOrder(tab: IdeaTab, candidates: Dish[], today: string): string[] {
  const ids = new Set(candidates.map((d) => d.id));
  let order = session.orders[tab];
  if (!order || order.length === 0) {
    order = ideaOrder(candidates, today).map((d) => d.id);
  } else {
    order = order.filter((id) => ids.has(id));
    for (const d of candidates) if (!order.includes(d.id)) order.push(d.id);
  }
  session.orders[tab] = order;
  return order;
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
    const rest = pool.filter((id) => id !== target);
    while (flips.length < FLIP_DELAYS.length - 1) {
      const options = (rest.length ? rest : pool).filter((id) => id !== flips[flips.length - 1]);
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
