// Only bundled SVGs are inlined so CSS can move individual ingredients.
// Imported dishes select an illustration by number and never supply markup.
const files = import.meta.glob<string>('../assets/art/*.svg', { eager: true, query: '?raw', import: 'default' });
const illustrations = Object.entries(files).sort(([a], [b]) => a.localeCompare(b)).map(([, svg]) => svg);

export function Serving({ art, serving }: { art: number | null; serving: boolean }) {
  const svg = art === null ? undefined : illustrations[art];
  return <div className="idea-card__art" aria-hidden="true">
    {svg && <div className="serving-dish" dangerouslySetInnerHTML={{ __html: svg }} />}
    {serving && <svg className="serving-lid" viewBox="0 0 120 120">
      <defs>
        <linearGradient id="silver" x2="1" y2=".25">
          <stop stopColor="#c2c6de" />
          <stop offset=".32" stopColor="#fffdfa" />
          <stop offset=".67" stopColor="#e4e6f4" />
          <stop offset=".92" stopColor="#a4a8c6" />
          <stop offset="1" stopColor="#d8daeb" />
        </linearGradient>
      </defs>
      <ellipse cx="60" cy="96" rx="53" ry="7" fill="#53415f" opacity=".18" />
      <circle cx="60" cy="27" r="10" fill="url(#silver)" stroke="#aaaac2" />
      <path d="M10 88Q12 35 60 34Q108 35 110 88Z" fill="url(#silver)" stroke="#aaaac2" />
      <path d="M12 80Q60 89 108 80L110 90H10Z" fill="#9397b6" opacity=".42" />
      <path d="M24 68Q30 49 48 45" fill="none" stroke="white" strokeWidth="6" strokeLinecap="round" />
      <rect x="4" y="86" width="112" height="9" rx="4.5" fill="url(#silver)" stroke="#aaaac2" />
      <path d="M90 22Q91 34 102 35Q91 36 90 48Q89 36 78 35Q89 34 90 22" fill="white" />
    </svg>}
  </div>;
}
