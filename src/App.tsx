import { useRoute } from './router';
import { Dishes } from './screens/Dishes';
import { DishForm } from './screens/DishForm';
import { Ideas } from './screens/Ideas';
import { Settings } from './screens/Settings';
import { Stats } from './screens/Stats';
import { useThemePref } from './theme';
import { BottomNav } from './ui/BottomNav';

export function App() {
  const { path, params } = useRoute();
  const [theme, setTheme] = useThemePref();
  if (path === '/stats') return <Stats />;
  if (path === '/settings') return <Settings theme={theme} setTheme={setTheme} />;
  if (path.startsWith('/dish/')) return <DishForm id={decodeURIComponent(path.slice('/dish/'.length))} params={params} />;
  // Older links opened the wishlist as a filter on /dishes.
  const current = path === '/try' || (path === '/dishes' && params.has('try'))
    ? '/try' : path === '/dishes' ? '/dishes' : '/ideas';
  return (
    <>
      {current === '/ideas' ? <Ideas /> : <Dishes key={current} path={current} params={params} />}
      <BottomNav current={current} />
    </>
  );
}
