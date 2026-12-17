import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, deleteDish, newId, saveDish } from '../db';
import { continueList } from '../domain/noteList';
import { COOK_TIME_LABEL, MEAL_LABEL, SECTION_LABEL } from '../domain/format';
import { COOK_TIMES, DEFAULT_COVER, MEALS, SECTIONS } from '../domain/types';
import type { Dish, Meal, Section } from '../domain/types';
import { goBack, navigate } from '../router';
import { CoverThumb } from '../ui/Cover';
import { Segmented } from '../ui/Segmented';
import { CoverPicker, TopBar } from './CoverPicker';

const listFor = (s: Section) => (s === 'try' ? '/try' : `/dishes?seg=${s}`);

/** «Новое блюдо» (id = "new") and editing an existing dish. */
export function DishForm({ id, params }: { id: string; params: URLSearchParams }) {
  const isNew = id === 'new';
  const existing = useLiveQuery(() => (isNew ? null : db.dishes.get(id).then((d) => d ?? null)), [id]);

  if (!isNew && existing === undefined) return <div className="screen" />;
  if (!isNew && existing === null) {
    return (
      <div className="screen screen--form">
        <TopBar title="Блюдо" onBack={() => goBack('/dishes')} />
        <p className="list-empty">Блюдо не найдено</p>
      </div>
    );
  }

  const initial: Dish = existing ?? blankDish(params);
  return <Form key={initial.id} initial={initial} isNew={isNew} />;
}

function blankDish(params: URLSearchParams): Dish {
  const section = SECTIONS.includes(params.get('section') as Section) ? (params.get('section') as Section) : 'often';
  const meal = params.get('meal') as Meal | null;
  return {
    id: newId(),
    name: '',
    section,
    meals: meal && MEALS.includes(meal) ? [meal] : [],
    cover: { ...DEFAULT_COVER },
    createdAt: new Date().toISOString(),
  };
}

function Form({ initial, isNew }: { initial: Dish; isNew: boolean }) {
  const [draft, setDraft] = useState(initial);
  const [pickingCover, setPickingCover] = useState(false);
  const [tried, setTried] = useState(false);
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const set = (patch: Partial<Dish>) => setDraft((d) => ({ ...d, ...patch }));

  const hasMeals = draft.section === 'often' || draft.section === 'try';
  const hasCookTime = draft.section !== 'treats';
  const needMeal = draft.section === 'often' && draft.meals.length === 0;
  const canSave = draft.name.trim().length > 0 && !needMeal;

  if (pickingCover) {
    return (
      <CoverPicker
        name={draft.name}
        meals={hasMeals ? draft.meals : []}
        initial={draft.cover}
        onBack={() => setPickingCover(false)}
        onDone={(cover) => {
          set({ cover });
          setPickingCover(false);
        }}
      />
    );
  }

  const toggleMeal = (m: Meal) =>
    set({ meals: draft.meals.includes(m) ? draft.meals.filter((x) => x !== m) : MEALS.filter((x) => x === m || draft.meals.includes(x)) });

  const save = async () => {
    setTried(true);
    if (!canSave) return;
    const dish: Dish = {
      ...draft,
      name: draft.name.trim(),
      meals: hasMeals ? draft.meals : [],
      note: draft.note?.trim() || undefined,
      link: draft.link?.trim() || undefined,
    };
    if (!hasCookTime) delete dish.cookTime;
    for (const k of ['note', 'link', 'cookTime'] as const) if (dish[k] === undefined) delete dish[k];
    await saveDish(dish);
    navigate(listFor(dish.section), { replace: true });
  };

  const remove = async () => {
    if (!confirm(`Удалить «${initial.name}»?`)) return;
    await deleteDish(initial.id);
    navigate(listFor(initial.section), { replace: true });
  };

  return (
    <div className="screen screen--form">
      <TopBar title={isNew ? 'Новое блюдо' : 'Блюдо'} onBack={() => goBack(listFor(initial.section))} />
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div className="field">
          <span className="field__label">{isNew ? 'Куда добавить' : 'Раздел'}</span>
          <Segmented
            label="Раздел"
            columns={2}
            options={SECTIONS.map((s) => ({ value: s, label: SECTION_LABEL[s] }))}
            value={draft.section}
            onChange={(section) => set({ section })}
          />
        </div>

        <div className="field">
          <label className="field__label" htmlFor="name">
            Название
          </label>
          <input
            id="name"
            className="input input--big"
            value={draft.name}
            placeholder="Например: борщ"
            autoComplete="off"
            enterKeyHint="done"
            onChange={(e) => set({ name: e.target.value })}
          />
          {tried && !draft.name.trim() && <span className="field__error">Напиши название</span>}
        </div>

        <div className="field">
          <span className="field__label">Обложка</span>
          <button type="button" className="cover-row" onClick={() => setPickingCover(true)} aria-label="Изменить обложку">
            <CoverThumb cover={draft.cover} size={56} />
            <span className="cover-row__link">Изменить</span>
          </button>
        </div>

        {hasMeals && (
          <div className="field">
            <span className="field__label">Подходит на</span>
            <div className="meal-toggles">
              {MEALS.map((m) => (
                <button
                  key={m}
                  type="button"
                  className={`meal-toggle meal-toggle--${m}`}
                  aria-pressed={draft.meals.includes(m)}
                  onClick={() => toggleMeal(m)}
                >
                  {MEAL_LABEL[m]}
                  {draft.meals.includes(m) && ' ✓'}
                </button>
              ))}
            </div>
            {tried && needMeal ? (
              <span className="field__error">Выбери хотя бы один приём пищи</span>
            ) : (
              <span className="field__hint">Можно выбрать несколько</span>
            )}
          </div>
        )}

        {hasCookTime && (
          <div className="field">
            <span className="field__label">Сколько готовить</span>
            <div className="pill-row">
              {COOK_TIMES.map((t) => (
                <button
                  key={t}
                  type="button"
                  className="pill"
                  aria-pressed={draft.cookTime === t}
                  onClick={() => set({ cookTime: draft.cookTime === t ? undefined : t })}
                >
                  {t === 'long' ? 'дольше' : COOK_TIME_LABEL[t]}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="field">
          <label className="field__label" htmlFor="link">
            {draft.section === 'try' ? 'Ссылка на рецепт' : 'Ссылка'}
          </label>
          <input
            id="link"
            className="input"
            type="url"
            inputMode="url"
            autoComplete="off"
            autoCapitalize="off"
            placeholder="https://…"
            value={draft.link ?? ''}
            onChange={(e) => set({ link: e.target.value })}
          />
          {isWebLink(draft.link) && (
            <a className="field__link" href={draft.link!.trim()} target="_blank" rel="noreferrer">
              Открыть ссылку ↗
            </a>
          )}
        </div>

        <div className="field">
          <label className="field__label" htmlFor="note">
            Заметка
          </label>
          <textarea
            id="note"
            className="input textarea"
            ref={noteRef}
            placeholder={'Например: фарш из морозилки\n- свёкла\n- капуста'}
            value={draft.note ?? ''}
            onChange={(e) => set({ note: e.target.value })}
            onKeyDown={(e) => {
              // Lists: Enter after «- …» or «1. …» starts the next item.
              if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
              const el = e.currentTarget;
              if (el.selectionStart !== el.selectionEnd) return;
              const edit = continueList(el.value, el.selectionStart);
              if (!edit) return;
              e.preventDefault();
              set({ note: edit.text });
              requestAnimationFrame(() => noteRef.current?.setSelectionRange(edit.cursor, edit.cursor));
            }}
          />
        </div>

        {!isNew && (
          <button type="button" className="btn-text btn-danger" onClick={() => void remove()}>
            Удалить блюдо
          </button>
        )}
      </form>
      <div className="form-footer">
        <button type="button" className="btn-accent btn-big" onClick={() => void save()}>
          Сохранить
        </button>
      </div>
    </div>
  );
}

function isWebLink(link: string | undefined): boolean {
  return !!link && /^https?:\/\/\S+$/i.test(link.trim());
}
