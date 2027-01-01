import { describe, expect, it } from 'vitest';
import { detectTone, parsePatchContent, patchId, sortPatches } from './patches';
import type { PatchNote } from '../types';

describe('patches parser', () => {
  it('разбирает строки, группы и тональность изменений', () => {
    const parsed = parsePatchContent(
      '<div class="bbWrapper">- Bebop: Stamina increased from 2 to 3<br />' +
        '- Bebop: Sticky Bomb base damage reduced from 100 to 75<br />' +
        '- Bebop: Stamina regeneration cooldown increased from 4.55s to 6s<br />' +
        '- Seven: Lightning Ball now deals 10 bonus damage<br />' +
        '- Grey Talon...<br /><br /><a href="#">Read more</a></div>',
    );
    expect(parsed.changes).toHaveLength(4);
    expect(parsed.groups.map((group) => group.subject)).toEqual(['Bebop', 'Seven']);
    expect(parsed.groups[0].changes).toHaveLength(3);
    expect(parsed.buffs).toBe(2);
    expect(parsed.nerfs).toBe(2);
    expect(parsed.neutral).toBe(0);
    expect(parsed.topSubject).toBe('Bebop');
  });

  it('определяет тон по ключевым словам и не путает рост перезарядки с баффом', () => {
    expect(detectTone('damage increased from 10 to 20')).toBe('buff');
    expect(detectTone('cooldown increased from 4s to 6s')).toBe('nerf');
    expect(detectTone('slow reduced from 30% to 20%')).toBe('nerf');
    expect(detectTone('changed tooltip wording')).toBe('neutral');
  });

  it('достаёт id из ссылки и сортирует патчи по дате', () => {
    const base: PatchNote = { title: 'A', pub_date: '2026-01-01T00:00:00Z', link: 'https://forum/threads/a.123/' };
    expect(patchId(base)).toBe('123');
    const sorted = sortPatches([
      base,
      { title: 'B', pub_date: '2026-03-01T00:00:00Z', link: 'https://forum/threads/b.456/' },
    ]);
    expect(sorted.map((patch) => patch.title)).toEqual(['B', 'A']);
  });

  it('возвращает пустой результат для патча без списка изменений', () => {
    const parsed = parsePatchContent('<div>steam link only</div>');
    expect(parsed.changes).toEqual([]);
    expect(parsed.topSubject).toBeNull();
  });
});
