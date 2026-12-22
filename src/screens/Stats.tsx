import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { dayLabel, lastCookedLabel, plural, TAB_LABEL, timesLabel } from '../domain/format';
import { computeStats, forgotten, journalByDay, STATS_PERIODS } from '../domain/stats';
import type { StatsPeriod } from '../domain/stats';
import { CATEGORIES } from '../domain/types';
import type { Category } from '../domain/types';
import { useDishes, useToday } from '../hooks';
import { goBack, navigate } from '../router';
import { CoverThumb } from '../ui/Cover';
import { Segmented } from '../ui/Segmented';
import { TopBar } from './CoverPicker';

const PERIOD_LABEL: Record<StatsPeriod, string> = { week: 'Неделя', month: 'Месяц', year: 'Год', all: 'Всё время' };
const TOP_LIMIT = 10;
const JOURNAL_DAYS = 14;
const TONE: Record<Category, string> = { breakfast: 'breakfast', soups: 'lunch', main: 'lunch', salads: 'dinner', desserts: 'treat', snacks: 'breakfast', treats: 'treat' };

export function Stats() {
  const today = useToday();
  const dishes = useDishes();
  const history = useLiveQuery(() => db.history.toArray(), []);
  const [period, setPeriod] = useState<StatsPeriod>('month');

  if (!dishes || !history) return <div className="screen screen--form" />;

  const stats = computeStats(history, dishes, today, period);
  const byTabMax = Math.max(1, ...CATEGORIES.map((t) => stats.byTab[t]));
  const top = stats.top.slice(0, TOP_LIMIT);
  const topMax = Math.max(1, ...top.map((d) => d.count));
  const old = forgotten(dishes, today);
  const journal = journalByDay(history, JOURNAL_DAYS);

  return (
    <div className="screen screen--form stats">
      <TopBar title="Статистика" onBack={() => goBack('/settings')} />

      {history.length === 0 ? (
        <div className="stack">
          <section className="panel stats-empty">
            <h2>Пока пусто</h2>
            <p className="panel__text">
              Нажимай «Принято!» на экране «Идеи» — здесь появится, что вы выбирали чаще всего и что давно не выбирали.
            </p>
            <button type="button" className="btn-accent" onClick={() => navigate('/ideas', { replace: true })}>
              К идеям
            </button>
          </section>
        </div>
      ) : (
        <div className="stack">
          <Segmented
            label="Период"
            options={STATS_PERIODS.map((p) => ({ value: p, label: PERIOD_LABEL[p] }))}
            value={period}
            onChange={setPeriod}
          />

          <div className="stat-tiles">
            <Tile value={stats.cooked} label={plural(stats.cooked, ['раз выбирали', 'раза выбирали', 'раз выбирали'])} />
            <Tile value={stats.ordered} label={plural(stats.ordered, ['раз выбирали гадости', 'раза выбирали гадости', 'раз выбирали гадости'])} />
            <Tile value={stats.distinct} label={plural(stats.distinct, ['разное блюдо', 'разных блюда', 'разных блюд'])} />
          </div>

          {stats.total === 0 ? (
            <p className="list-empty">За этот период ничего не выбирали</p>
          ) : (
            <>
              <section className="panel">
                <h2 className="caption">По категориям</h2>
                <ul className="bars">
                  {CATEGORIES.map((t) => (
                    <li key={t} className="bar-row">
                      <span className="bar-row__label">{TAB_LABEL[t]}</span>
                      <Bar value={stats.byTab[t]} max={byTabMax} tone={TONE[t]} />
                      <span className="bar-row__value">{stats.byTab[t]}</span>
                    </li>
                  ))}
                </ul>
              </section>

              <section className="panel">
                <h2 className="caption">Чаще всего</h2>
                <ul className="top-list">
                  {top.map((d) => (
                    <li key={d.dishId}>
                      <button
                        type="button"
                        className="top-row"
                        disabled={!d.cover}
                        onClick={() => navigate(`/dish/${d.dishId}`)}
                      >
                        {d.cover ? <CoverThumb cover={d.cover} size={36} radius={11} /> : <span className="top-row__gone" />}
                        <span className="top-row__main">
                          <span className="top-row__name">{d.name}</span>
                          <Bar value={d.count} max={topMax} />
                        </span>
                        <span className="top-row__count">Выбирали {timesLabel(d.count)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            </>
          )}

          {old.length > 0 && (
            <section className="panel">
              <h2 className="caption">Давно не выбирали</h2>
              <ul className="top-list">
                {old.map((d) => (
                  <li key={d.id}>
                    <button type="button" className="top-row" onClick={() => navigate(`/dish/${d.id}`)}>
                      <CoverThumb cover={d.cover} size={36} radius={11} />
                      <span className="top-row__main">
                        <span className="top-row__name">{d.name}</span>
                        <span className="top-row__date">{lastCookedLabel(d, today)}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="panel">
            <h2 className="caption">Журнал</h2>
            <ol className="journal">
              {journal.map(({ date, entries }) => (
                <li key={date}>
                  <span className="journal__day">{dayLabel(date, today)}</span>
                  <ul>
                    {entries.map((e) => (
                      <li key={e.id} className="journal__entry">
                        <span className={`tag tag--${TONE[e.tab]}`}>{TAB_LABEL[e.tab]}</span>
                        <span className="journal__dish">{dishes.find((d) => d.id === e.dishId)?.name ?? e.dishName}</span>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
            {history.length > 0 && journal.length === JOURNAL_DAYS && (
              <span className="field__hint">Последние {JOURNAL_DAYS} дней с решениями. Весь журнал сохраняется в файл.</span>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

function Tile({ value, label }: { value: number; label: string }) {
  return (
    <div className="stat-tile">
      <span className="stat-tile__value">{value}</span>
      <span className="stat-tile__label">{label}</span>
    </div>
  );
}

function Bar({ value, max, tone }: { value: number; max: number; tone?: string }) {
  return (
    <span className="bar" aria-hidden="true">
      <span className={`bar__fill${tone ? ` bar__fill--${tone}` : ''}`} style={{ width: value ? `max(4px, ${(value / max) * 100}%)` : 0 }} />
    </span>
  );
}
