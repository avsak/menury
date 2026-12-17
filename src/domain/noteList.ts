/** Markers that start a list line in a note: «- », «— », «• », «* », «1. », «1) ». */
const ITEM = /^(\s*)(?:([-—•*])|(\d+)([.)]))(\s+)/;

export interface Edit {
  text: string;
  cursor: number;
}

/**
 * Enter inside a note. If the line before the cursor is a list item, the new line
 * gets the same marker (numbers go up by one). Enter on an empty item ends the list:
 * the marker is removed. Returns null when Enter should work as usual.
 */
export function continueList(text: string, cursor: number): Edit | null {
  const lineStart = text.lastIndexOf('\n', cursor - 1) + 1;
  const lineEnd = text.indexOf('\n', cursor);
  const line = text.slice(lineStart, lineEnd === -1 ? text.length : lineEnd);
  const m = ITEM.exec(line);
  if (!m || cursor - lineStart < m[0].length) return null;

  const [marker, indent, bullet, num, sep, space] = m;
  if (line.slice(marker.length).trim() === '' && cursor === lineStart + line.length) {
    // Empty item: drop the marker and stay on this line.
    return { text: text.slice(0, lineStart) + text.slice(lineStart + line.length), cursor: lineStart };
  }

  const next = indent + (bullet ?? `${Number(num) + 1}${sep}`) + space;
  const insert = '\n' + next;
  return { text: text.slice(0, cursor) + insert + text.slice(cursor), cursor: cursor + insert.length };
}
