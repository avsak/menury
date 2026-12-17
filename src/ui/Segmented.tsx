interface Props<T extends string> {
  /** `tone` tints the active item with a meal colour (tone-breakfast, …). */
  options: { value: T; label: string; tone?: string }[];
  value: T;
  onChange: (value: T) => void;
  columns?: number;
  /** "accent" — active item in the accent colour (Settings). */
  variant?: 'default' | 'accent';
  label?: string;
}

export function Segmented<T extends string>({ options, value, onChange, columns, variant = 'default', label }: Props<T>) {
  return (
    <div
      className={`segmented segmented--${variant}`}
      role="tablist"
      aria-label={label}
      style={{ gridTemplateColumns: `repeat(${columns ?? options.length}, minmax(0, 1fr))` }}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={o.value === value}
          className={[o.value === value && 'is-active', o.tone && `tone-${o.tone}`].filter(Boolean).join(' ') || undefined}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
