import { useMemo, useSyncExternalStore } from 'react';

export type Route =
  | { name: 'home' }
  | { name: 'player'; accountId: number; tab: string | null }
  | { name: 'match'; matchId: number; playerId: number | null }
  | { name: 'live' }
  | { name: 'meta' }
  | { name: 'heroes' }
  | { name: 'hero'; slug: string }
  | { name: 'crosshair' }
  | { name: 'items' }
  | { name: 'builds' }
  | { name: 'patches' }
  | { name: 'patch'; id: string }
  | { name: 'notFound' };

export function parseHash(hash: string): Route {
  const raw = hash.replace(/^#/, '') || '/';
  const [pathPart, queryPart = ''] = raw.split('?');
  const params = new URLSearchParams(queryPart);
  const segments = pathPart.split('/').filter(Boolean);

  if (segments.length === 0) return { name: 'home' };
  if (segments[0] === 'live') return { name: 'live' };
  if (segments[0] === 'meta') return { name: 'meta' };
  if (segments[0] === 'heroes') {
    return segments[1] ? { name: 'hero', slug: decodeURIComponent(segments[1]) } : { name: 'heroes' };
  }
  if (segments[0] === 'crosshair') return { name: 'crosshair' };
  if (segments[0] === 'items') return { name: 'items' };
  if (segments[0] === 'builds') return { name: 'builds' };
  if (segments[0] === 'patches') {
    return segments[1] ? { name: 'patch', id: decodeURIComponent(segments[1]) } : { name: 'patches' };
  }
  if (segments[0] === 'player' && /^\d+$/.test(segments[1] ?? '')) {
    return { name: 'player', accountId: Number(segments[1]), tab: params.get('tab') };
  }
  if (segments[0] === 'match' && /^\d+$/.test(segments[1] ?? '')) {
    const player = params.get('player');
    return {
      name: 'match',
      matchId: Number(segments[1]),
      playerId: player && /^\d+$/.test(player) ? Number(player) : null,
    };
  }
  return { name: 'notFound' };
}

export function playerPath(accountId: number): string {
  return `/player/${accountId}`;
}

export function matchPath(matchId: number, accountId?: number | null): string {
  return `/match/${matchId}${accountId ? `?player=${accountId}` : ''}`;
}


export function navigate(path: string): void {
  const next = `#${path}`;
  if (window.location.hash === next) return;
  window.location.hash = next;
}

export function replaceRoute(path: string): void {
  const next = `#${path}`;
  if (window.location.hash === next) return;
  window.history.replaceState(null, '', next);
}

function subscribe(callback: () => void): () => void {
  window.addEventListener('hashchange', callback);
  return () => window.removeEventListener('hashchange', callback);
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(
    subscribe,
    () => window.location.hash,
    () => '',
  );
  return useMemo(() => parseHash(hash), [hash]);
}
