import { describe, expect, it } from 'vitest';
import {
  classifyPatchSubject,
  detectTone,
  filterParsedPatch,
  parsePatchContent,
  patchId,
  patchRawContent,
  sortPatches,
} from './patches';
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

  it('читает полный HTML из /v2/patches и строки со звёздочкой', () => {
    const patch: PatchNote = {
      title: 'Test',
      pub_date: '2026-11-01T00:00:00Z',
      link: 'https://example.com/p/1',
      content_encoded: '- старое',
      content: '<p>- Bebop: Max HP increased from 10 to 20</p><p>* Mystic Shot: Damage reduced from 55 to 45</p>',
    };
    expect(patchRawContent(patch)).toContain('Mystic Shot');
    const parsed = parsePatchContent(patchRawContent(patch));
    expect(parsed.changes).toHaveLength(2);
    expect(parsed.groups.map((group) => group.subject)).toEqual(['Bebop', 'Mystic Shot']);
  });

  it('отделяет героев и предметы от общих изменений', () => {
    const heroes = new Set(['bebop', 'seven']);
    const items = new Set(['mystic shot', 'monster rounds']);
    expect(classifyPatchSubject('Bebop', heroes, items)).toBe('hero');
    expect(classifyPatchSubject('Mystic Shot', heroes, items)).toBe('item');
    expect(classifyPatchSubject('Общее', heroes, items)).toBe('general');
    const parsed = parsePatchContent(
      '- Bebop: Stamina increased from 2 to 3<br>- Mystic Shot: Damage reduced from 55 to 45<br>- Base HP reduced by 10',
    );
    const heroesOnly = filterParsedPatch(parsed, 'hero', heroes, items);
    expect(heroesOnly.groups.map((group) => group.subject)).toEqual(['Bebop']);
    expect(heroesOnly.changes).toHaveLength(1);
    const itemsOnly = filterParsedPatch(parsed, 'item', heroes, items);
    expect(itemsOnly.groups.map((group) => group.subject)).toEqual(['Mystic Shot']);
    expect(filterParsedPatch(parsed, 'all', heroes, items)).toBe(parsed);
  });
});
