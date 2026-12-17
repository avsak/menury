import { describe, expect, it } from 'vitest';
import { continueList } from './noteList';

const enterAtEnd = (text: string) => continueList(text, text.length);

describe('continueList', () => {
  it('continues a dash list', () => {
    expect(enterAtEnd('Купить:\n- свёкла')).toEqual({ text: 'Купить:\n- свёкла\n- ', cursor: 19 });
  });

  it('keeps the bullet that was typed', () => {
    expect(enterAtEnd('• лук')?.text).toBe('• лук\n• ');
    expect(enterAtEnd('— морковь')?.text).toBe('— морковь\n— ');
  });

  it('counts numbered lines up', () => {
    expect(enterAtEnd('1. Сварить бульон')?.text).toBe('1. Сварить бульон\n2. ');
    expect(enterAtEnd('9) Посолить')?.text).toBe('9) Посолить\n10) ');
  });

  it('ends the list on an empty item', () => {
    expect(enterAtEnd('- лук\n- ')).toEqual({ text: '- лук\n', cursor: 6 });
    expect(enterAtEnd('1. лук\n2. ')).toEqual({ text: '1. лук\n', cursor: 7 });
  });

  it('works in the middle of the text', () => {
    const text = '- лук\nдальше';
    expect(continueList(text, 5)).toEqual({ text: '- лук\n- \nдальше', cursor: 8 });
  });

  it('leaves ordinary lines alone', () => {
    expect(enterAtEnd('Свёклу натереть заранее')).toBeNull();
    expect(enterAtEnd('-минус')).toBeNull();
    expect(enterAtEnd('2026 год')).toBeNull();
  });

  it('does nothing when the cursor is inside the marker', () => {
    expect(continueList('- лук', 1)).toBeNull();
  });
});
