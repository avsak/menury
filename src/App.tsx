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
  const collection = path === '/dishes' || path === '/try';
  return (
    <>
      {collection ? <Dishes params={params} /> : <Ideas />}
      <BottomNav current={collection ? '/dishes' : '/ideas'} />
    </>
  );
}
