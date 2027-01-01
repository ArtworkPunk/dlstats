export type RecentKind = 'player' | 'match';

export interface RecentEntry {
  kind: RecentKind;
  id: number;
  label: string;
  ts: number;
}

const KEY = 'dlstats:recent';
const LIMIT = 6;

/** Добавляет запись в начало списка, убирает дубли и ограничивает длину. */
export function mergeRecent(list: RecentEntry[], entry: RecentEntry, limit = LIMIT): RecentEntry[] {
  const rest = list.filter((item) => !(item.kind === entry.kind && item.id === entry.id));
  return [entry, ...rest].slice(0, limit);
}

function readRecent(): RecentEntry[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is RecentEntry =>
        Boolean(item) &&
        typeof item === 'object' &&
        (item.kind === 'player' || item.kind === 'match') &&
        typeof item.id === 'number' &&
        typeof item.label === 'string' &&
        typeof item.ts === 'number',
    );
  } catch {
    return [];
  }
}

export function recordRecent(kind: RecentKind, id: number, label: string): void {
  try {
    const entry: RecentEntry = { kind, id, label, ts: Date.now() };
    localStorage.setItem(KEY, JSON.stringify(mergeRecent(readRecent(), entry)));
  } catch {
    // localStorage может быть недоступен (приватный режим/переполнение).
  }
}

export function getRecent(): RecentEntry[] {
  return readRecent().sort((a, b) => b.ts - a.ts).slice(0, LIMIT);
}
