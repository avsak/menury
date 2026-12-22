import { useEffect, useSyncExternalStore } from 'react';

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
  if (canGoBack()) history.back();
  else navigate(fallback, { replace: true });
}

export function canGoBack(): boolean {
  return (history.state?.depth ?? 0) > 0;
}

/** A rightward swipe starting at the left edge acts like the screen's back button. */
export function useBackSwipe(onBack?: () => void): void {
  useEffect(() => {
    if (!onBack) return;
    let start: Touch | undefined;
    const reset = () => { start = undefined; };
    const begin = (event: TouchEvent) => {
      reset();
      const touch = event.touches[0];
      if (event.touches.length !== 1 || touch.clientX > 24) return;
      if (document.querySelector('[role="dialog"]')) return;
      if (event.target instanceof Element && event.target.closest('input, textarea, [contenteditable]')) return;
      start = touch;
    };
    const move = (event: TouchEvent) => {
      if (!start) return;
      const touch = event.touches[0];
      if (event.touches.length !== 1 || Math.abs(touch.clientY - start.clientY) > 48 || touch.clientX < start.clientX - 12) reset();
    };
    const end = (event: TouchEvent) => {
      if (!start) return;
      const touch = event.changedTouches[0];
      const dx = touch.clientX - start.clientX;
      const dy = Math.abs(touch.clientY - start.clientY);
      reset();
      if (dx >= 72 && dy <= 48 && dx > 2 * dy) onBack();
    };
    window.addEventListener('touchstart', begin, { passive: true });
    window.addEventListener('touchmove', move, { passive: true });
    window.addEventListener('touchend', end, { passive: true });
    window.addEventListener('touchcancel', reset);
    return () => {
      window.removeEventListener('touchstart', begin);
      window.removeEventListener('touchmove', move);
      window.removeEventListener('touchend', end);
      window.removeEventListener('touchcancel', reset);
    };
  }, [onBack]);
}
