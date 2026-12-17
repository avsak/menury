import type { Cover } from '../domain/types';
import { COVER_COLORS } from '../domain/palette';

const files = import.meta.glob<string>('../assets/art/*.svg', { eager: true, query: '?url', import: 'default' });
/** Illustration URLs by id: file names start with the id («05-chicken.svg»). */
export const ART_URLS: string[] = Object.entries(files)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([, url]) => url);

export function coverColor(cover: Cover): string {
  return COVER_COLORS[cover.color]?.hex ?? COVER_COLORS[1].hex;
}

export function Art({ art, size }: { art: number | null; size: number }) {
  if (art === null || !ART_URLS[art]) return null;
  return <img src={ART_URLS[art]} width={size} height={size} alt="" draggable={false} className="art" />;
}

/** Small cover tile: colour + illustration. */
export function CoverThumb({ cover, size = 44, radius = 13 }: { cover: Cover; size?: number; radius?: number }) {
  return (
    <span
      className="cover-thumb"
      style={{ width: size, height: size, borderRadius: radius, background: coverColor(cover) }}
      aria-hidden="true"
    >
      <Art art={cover.art} size={Math.round(size * 0.82)} />
    </span>
  );
}
