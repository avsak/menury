import { useState } from 'react';
import { TAB_LABEL } from '../domain/format';
import { ART_NAMES, ART_PICKER_ORDER, COVER_COLORS } from '../domain/palette';
import type { Cover, Category } from '../domain/types';
import { useBackSwipe } from '../router';
import { Art } from '../ui/Cover';
import { BackIcon } from '../ui/icons';

interface Props {
  name: string;
  meals: Category[];
  initial: Cover;
  onDone: (cover: Cover) => void;
  onBack: () => void;
}

export function CoverPicker({ name, meals, initial, onDone, onBack }: Props) {
  const [cover, setCover] = useState(initial);
  const bg = COVER_COLORS[cover.color].hex;

  return (
    <div className="screen screen--form">
      <TopBar title="Обложка блюда" onBack={onBack} />
      <div className="form">
        <div className="cover-preview" style={{ background: bg }}>
          <div className="cover-preview__text">
            <div className="kicker">Так будет выглядеть</div>
            <div className="cover-preview__title">{name.trim() || 'Новое блюдо'}</div>
            {meals.length > 0 && (
              <div className="chips-on-cover">
                {meals.map((m) => (
                  <span key={m}>{TAB_LABEL[m]}</span>
                ))}
              </div>
            )}
          </div>
          <div className="cover-preview__art">
            <Art art={cover.art} size={104} />
          </div>
        </div>

        <div className="field">
          <span className="field__label">Цвет карточки</span>
          <div className="color-row">
            {COVER_COLORS.map((c, i) => (
              <button
                key={c.hex}
                type="button"
                className="color-dot"
                style={{ background: c.hex }}
                aria-label={c.name}
                aria-pressed={cover.color === i}
                onClick={() => setCover({ ...cover, color: i })}
              />
            ))}
          </div>
        </div>

        <div className="field">
          <div className="field__row">
            <span className="field__label">Картинка</span>
            <button type="button" className="btn-underline" onClick={() => setCover({ ...cover, art: null })}>
              Без картинки
            </button>
          </div>
          <div className="art-grid">
            {ART_PICKER_ORDER.map((id) => (
              <button
                key={id}
                type="button"
                className="art-tile"
                style={{ background: bg }}
                aria-label={ART_NAMES[id]}
                aria-pressed={cover.art === id}
                onClick={() => setCover({ ...cover, art: id })}
              >
                <Art art={id} size={56} />
              </button>
            ))}
          </div>
          <span className="field__hint">
            {cover.art === null ? 'Без картинки' : `Выбрано: ${ART_NAMES[cover.art].toLowerCase()}`}
          </span>
        </div>
      </div>
      <div className="form-footer">
        <button type="button" className="btn-accent btn-big" onClick={() => onDone(cover)}>
          Готово
        </button>
      </div>
    </div>
  );
}

export function TopBar({ title, onBack }: { title: string; onBack: () => void }) {
  useBackSwipe(onBack);
  return (
    <div className="top-bar">
      <button type="button" className="icon-btn" aria-label="Назад" onClick={onBack}>
        <BackIcon size={24} />
      </button>
      <span className="top-bar__title">{title}</span>
      <span className="top-bar__spacer" />
    </div>
  );
}
