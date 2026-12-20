import { useSyncExternalStore } from 'react';

/** Tiny hash router: works on GitHub Pages without server rewrites. */

export interface Route {
  path: string;
  params: URLSearchParams;
}

const CHANGE = 'menury:navigate';

function read(): string {
  return location.hash.replace(/^#/, '') || '/ideas';
}

function subscribe(cb: () => void) {
  window.addEventListener('popstate', cb);
  window.addEventListener('hashchange', cb);
  window.addEventListener(CHANGE, cb);
  return () => {
    window.removeEventListener('popstate', cb);
    window.removeEventListener('hashchange', cb);
    window.removeEventListener(CHANGE, cb);
  };
}

export function useRoute(): Route {
  const raw = useSyncExternalStore(subscribe, read);
  const [path, query = ''] = raw.split('?');
  return { path, params: new URLSearchParams(query) };
}

export function navigate(to: string, opts: { replace?: boolean; scroll?: boolean } = {}): void {
  const depth = (history.state?.depth ?? 0) + (opts.replace ? 0 : 1);
  const state = { depth: opts.replace ? history.state?.depth ?? 0 : depth };
  if (opts.replace) history.replaceState(state, '', `#${to}`);
  else history.pushState(state, '', `#${to}`);
  window.dispatchEvent(new Event(CHANGE));
  if (opts.scroll !== false) window.scrollTo(0, 0);
}

/** Back inside the app; if the screen was opened directly, go to `fallback`. */
export function goBack(fallback: string): void {
  if ((history.state?.depth ?? 0) > 0) history.back();
  else navigate(fallback, { replace: true });
}
