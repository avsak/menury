import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, deleteDish, newId, saveDish } from '../db';
import { continueList } from '../domain/noteList';
import { COOK_TIME_LABEL } from '../domain/format';
import { COOK_TIMES, DEFAULT_COVER, CATEGORIES, FEATURES } from '../domain/types';
import type { Dish, Category } from '../domain/types';
import { goBack } from '../router';
import { CoverThumb } from '../ui/Cover';
import { CategoryPicker } from '../ui/CategoryPicker';
import { FILTER_LABELS } from '../domain/ideas';
import { offerUndo } from './Dishes';
import { CoverPicker, TopBar } from './CoverPicker';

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
  const category = CATEGORIES.find((c) => c === params.get('category'));
  return {
    id: newId(),
    name: '',
    categories: category ? [category] : [],
    features: [],
    wantToTry: params.has('try'),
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

  const [error, setError] = useState('');
  const canSave = draft.name.trim().length > 0;
  if (pickingCover) {
    return (
      <CoverPicker
        name={draft.name}
        meals={draft.categories}
        initial={draft.cover}
        onBack={() => setPickingCover(false)}
        onDone={(cover) => {
          set({ cover });
          setPickingCover(false);
        }}
      />
    );
  }

  const toggleCategory = (category: Category) => set({
    categories: draft.categories.includes(category) ? draft.categories.filter((c) => c !== category) : [...draft.categories, category],
  });

  const save = async () => {
    setTried(true);
    if (!canSave) return;
    try {
      await saveDish({ ...draft, name: draft.name.trim(), note: draft.note?.trim() || undefined, link: draft.link?.trim() || undefined });
      if (!isNew && initial.wantToTry !== draft.wantToTry) offerUndo(async () => {
        await db.dishes.update(initial.id, { wantToTry: initial.wantToTry });
      });
      goBack('/dishes');
    } catch {
      setError('Не получилось сохранить блюдо. Попробуй ещё раз.');
    }
  };

  const remove = async () => {
    if (!confirm(`Удалить «${initial.name}»?`)) return;
    try {
      await deleteDish(initial.id);
      offerUndo(() => saveDish(initial));
      goBack('/dishes');
    } catch { setError('Не получилось удалить блюдо'); }
  };

  return (
    <div className="screen screen--form">
      <TopBar title={isNew ? 'Новое блюдо' : 'Блюдо'} onBack={() => goBack('/dishes')} />
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div className="field">
          <span className="field__label">Категория</span>
          <CategoryPicker selected={draft.categories} onToggle={toggleCategory} />
          <span className="field__hint">Можно выбрать несколько</span>
          <button type="button" className="pill" aria-pressed={draft.wantToTry} onClick={() => set({ wantToTry: !draft.wantToTry })}>Хочу попробовать</button>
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

        <div className="field">
          <span className="field__label">Особенности</span>
          <div className="chip-wrap">
            {FEATURES.map((feature) => <button type="button" key={feature} className="pill"
              aria-pressed={draft.features.includes(feature)} onClick={() => set({ features: draft.features.includes(feature)
                ? draft.features.filter((f) => f !== feature) : [...draft.features, feature] })}>{FILTER_LABELS[feature]}</button>)}
          </div>
        </div>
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

        <div className="field">
          <label className="field__label" htmlFor="link">
            {draft.wantToTry ? 'Ссылка на рецепт' : 'Ссылка'}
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
      {error && <p role="alert" className="notice">{error}</p>}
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
