import { useEffect } from 'react';
import { pruneDecisions } from './db';
import { useToday } from './hooks';
import { useRoute } from './router';
import { Dishes } from './screens/Dishes';
import { DishForm } from './screens/DishForm';
import { Ideas } from './screens/Ideas';
import { Settings } from './screens/Settings';
import { Stats } from './screens/Stats';
import { Try } from './screens/Try';
import { useThemePref } from './theme';
import { BottomNav } from './ui/BottomNav';

export function App() {
  const { path, params } = useRoute();
  const [theme, setTheme] = useThemePref();
  const today = useToday();

  useEffect(() => {
    void pruneDecisions(today);
  }, [today]);

  if (path === '/stats') return <Stats />;

  if (path.startsWith('/dish/')) {
    return <DishForm id={decodeURIComponent(path.slice('/dish/'.length))} params={params} />;
  }

  let screen;
  let tab = path;
  switch (path) {
    case '/dishes':
      screen = <Dishes seg={params.get('seg')} />;
      break;
    case '/try':
      screen = <Try />;
      break;
    case '/settings':
      screen = <Settings theme={theme} setTheme={setTheme} />;
      break;
    default:
      tab = '/ideas';
      screen = <Ideas />;
  }

  return (
    <>
      {screen}
      <BottomNav current={tab} />
    </>
  );
}
