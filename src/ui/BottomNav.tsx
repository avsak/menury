import { navigate } from '../router';
import { IdeasIcon, ListIcon, RecipeIcon, SettingsIcon } from './icons';

const ITEMS = [
  { path: '/ideas', label: 'Идеи', Icon: IdeasIcon },
  { path: '/dishes', label: 'Мои блюда', Icon: ListIcon },
  { path: '/try', label: 'Попробовать', Icon: RecipeIcon },
  { path: '/settings', label: 'Настройки', Icon: SettingsIcon },
];

export function BottomNav({ current }: { current: string }) {
  return (
    <nav className="bottom-nav">
      {ITEMS.map(({ path, label, Icon }) => (
        <a
          key={path}
          href={`#${path}`}
          aria-current={current === path ? 'page' : undefined}
          onClick={(e) => {
            e.preventDefault();
            if (current !== path) navigate(path, { replace: true });
          }}
        >
          <Icon />
          {label}
        </a>
      ))}
    </nav>
  );
}
