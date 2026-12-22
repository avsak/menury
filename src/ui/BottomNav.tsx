import { canGoBack, goBack, navigate } from '../router';
import { IdeasIcon, ListIcon, StarIcon } from './icons';

const ITEMS = [
  { path: '/ideas', label: 'Идеи', Icon: IdeasIcon },
  { path: '/dishes', label: 'Мои блюда', Icon: ListIcon },
  { path: '/try', label: 'Хочу попробовать', Icon: StarIcon },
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
            if (current === path) return;
            if (path === '/ideas' && canGoBack()) goBack(path);
            else navigate(path, { replace: true });
          }}
        >
          <Icon />
          <span>{label}</span>
        </a>
      ))}
    </nav>
  );
}
