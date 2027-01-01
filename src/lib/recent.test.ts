import { describe, expect, it } from 'vitest';
import { mergeRecent, type RecentEntry } from './recent';

describe('recent views', () => {
  it('ставит свежую запись первой, убирает дубль и режет по лимиту', () => {
    const base: RecentEntry[] = [
      { kind: 'player', id: 1, label: 'A', ts: 3 },
      { kind: 'match', id: 10, label: 'M', ts: 2 },
      { kind: 'player', id: 2, label: 'B', ts: 1 },
    ];
    const merged = mergeRecent(base, { kind: 'player', id: 1, label: 'A2', ts: 4 }, 3);
    expect(merged.map((item) => `${item.kind}:${item.id}`)).toEqual(['player:1', 'match:10', 'player:2']);
    expect(merged[0].label).toBe('A2');
    expect(mergeRecent(merged, { kind: 'match', id: 11, label: 'N', ts: 5 }, 3)).toHaveLength(3);
  });
});
