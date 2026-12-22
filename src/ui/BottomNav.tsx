import { canGoBack, goBack, navigate } from '../router';
import { IdeasIcon, ListIcon } from './icons';

const ITEMS = [
  { path: '/ideas', label: 'Идеи', Icon: IdeasIcon },
  { path: '/dishes', label: 'Мои блюда', Icon: ListIcon },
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
            if (current === '/dishes' && canGoBack()) goBack(path);
            else navigate(path, { replace: true });
          }}
        >
          <Icon />
          {label}
        </a>
      ))}
    </nav>
  );
}
