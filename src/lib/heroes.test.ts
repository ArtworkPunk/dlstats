import { describe, expect, it } from 'vitest';
import {
  buildAbilityMaxFirst,
  buildAbilityView,
  buildBaseStats,
  buildHeroBanSwap,
  buildHeroDirectory,
  buildHeroDurationWinrate,
  buildHeroMatchups,
  buildHeroProfile,
  buildHeroSummary,
  findHeroBySlug,
  heroSlug,
  pickHeroPatch,
  stripAbilityHtml,
} from './heroes';
import type {
  AnalyticsHeroStats,
  Hero,
  HeroAssetItem,
  HeroCounterStat,
  HeroSynergyStat,
  PatchNote,
} from '../types';

function hero(overrides: Partial<Hero> = {}): Hero {
  return {
    id: 13,
    class_name: 'hero_haze',
    name: 'Пелена',
    hero_type: 'assassin',
    player_selectable: true,
    images: {},
    ...overrides,
  };
}

function stats(overrides: Partial<AnalyticsHeroStats> = {}): AnalyticsHeroStats {
  return {
    hero_id: 13,
    wins: 60,
    losses: 40,
    matches: 100,
    matches_per_bucket: 100,
    total_kills: 300,
    total_deaths: 100,
    total_assists: 200,
    total_net_worth: 100_000,
    total_last_hits: 0,
    total_denies: 0,
    total_player_damage: 3_000_000,
    total_player_damage_taken: 0,
    total_boss_damage: 0,
    total_creep_damage: 0,
    total_neutral_damage: 0,
    total_max_health: 0,
    total_shots_hit: 0,
    total_shots_missed: 0,
    bucket_matches_since_first_day: 0,
    ...overrides,
  };
}

describe('heroes helpers', () => {
  it('строит слаг и находит героя по слагу, class_name или id', () => {
    const haze = hero();
    expect(heroSlug(haze)).toBe('haze');
    expect(findHeroBySlug([haze], 'haze')).toBe(haze);
    expect(findHeroBySlug([haze], 'hero_haze')).toBe(haze);
    expect(findHeroBySlug([haze], '13')).toBe(haze);
    expect(findHeroBySlug([haze], 'nope')).toBeUndefined();
  });

  it('оставляет в каталоге только играбельных и сортирует по винрейту', () => {
    const list = [
      hero({ id: 1, class_name: 'hero_a', name: 'A' }),
      hero({ id: 2, class_name: 'hero_b', name: 'B' }),
      hero({ id: 3, class_name: 'hero_testhero', name: 'Test' }),
      hero({ id: 4, class_name: 'hero_c', name: 'C', player_selectable: false }),
    ];
    const rows = buildHeroDirectory(list, [
      stats({ hero_id: 1, wins: 50, losses: 50, matches: 100 }),
      stats({ hero_id: 2, wins: 70, losses: 30, matches: 100 }),
      stats({ hero_id: 3, wins: 99, losses: 1, matches: 100 }),
    ]);
    expect(rows.map((row) => row.hero.id)).toEqual([2, 1]);
    expect(rows[0].winrate).toBeCloseTo(0.7);
    expect(rows[0].rank).toBe(1);
    expect(rows[0].role).toBe('Убийца');
  });

  it('считает профиль, пикрейт, KDA и место', () => {
    const profile = buildHeroProfile(13, [
      stats(),
      stats({ hero_id: 1, wins: 70, losses: 30, matches: 200, total_player_damage: 1_000_000 }),
    ]);
    expect(profile).not.toBeNull();
    expect(profile!.row.winrate).toBeCloseTo(0.6);
    expect(profile!.row.kda).toBeCloseTo(5);
    expect(profile!.row.pickrate).toBeCloseTo(100 / 300);
    expect(profile!.rank).toBe(2);
    expect(profile!.totalHeroes).toBe(2);
    expect(profile!.tier).toBe('C');
  });

  it('считает контрпики и синергии относительно винрейта героя', () => {
    const counters: HeroCounterStat[] = [
      { hero_id: 13, enemy_hero_id: 1, wins: 40, matches_played: 100 },
      { hero_id: 13, enemy_hero_id: 2, wins: 70, matches_played: 100 },
      { hero_id: 13, enemy_hero_id: 3, wins: 0, matches_played: 10 },
      { hero_id: 99, enemy_hero_id: 13, wins: 0, matches_played: 500 },
    ];
    const synergies: HeroSynergyStat[] = [
      { hero_id1: 13, hero_id2: 4, wins: 65, matches_played: 100 },
      { hero_id1: 5, hero_id2: 13, wins: 50, matches_played: 100 },
    ];
    const result = buildHeroMatchups(counters, synergies, 13, 0.55);
    expect(result.counters.map((row) => row.heroId)).toEqual([1, 2]);
    expect(result.counters[0].delta).toBeCloseTo(-0.15);
    expect(result.partners.map((row) => row.heroId)).toEqual([4, 5]);
    expect(result.partners[0].delta).toBeCloseTo(0.1);
  });

  it('разбирает способность, статы и шаблонную сводку', () => {
    const asset: HeroAssetItem = {
      id: 1,
      class_name: 'ability_test',
      type: 'ability',
      name: 'Тест',
      image_webp: 'img.webp',
      description: {
        desc: '<span class="highlight">Урон</span> и <br>сон &amp; покой',
        t1_desc: '+1 сек.',
        t2_desc: '',
        t3_desc: '-5 сек.',
      },
      properties: {
        AbilityCooldown: { value: 30, label: 'Перезарядка', postfix: ' с.' },
        AbilityDuration: { value: '0', label: 'Длительность', postfix: ' с.' },
      },
    };
    const view = buildAbilityView(asset);
    expect(view.description).toBe('Урон и сон & покой');
    expect(view.tiers.map((tier) => tier.level)).toEqual([1, 3]);
    expect(view.stats).toEqual(['Перезарядка: 30 с.']);
    expect(stripAbilityHtml('<b>x</b>&nbsp;y')).toBe('x y');

    const base = buildBaseStats(
      hero({ starting_stats: { max_health: { value: 695 }, max_move_speed: { value: 8.2 } } }),
      { id: 2, class_name: 'w', type: 'weapon', name: 'W', weapon_info: { bullet_damage: 5.26, bullets: 1, cycle_time: 0.105, clip_size: 25 } },
    );
    expect(base).toEqual([
      { label: 'Здоровье', value: '695' },
      { label: 'Скорость бега', value: '8,2 м/с' },
      { label: 'Урон оружия (DPS)', value: '50,1' },
      { label: 'Магазин', value: '25' },
    ]);

    const summary = buildHeroSummary({
      name: 'Пелена',
      role: 'Убийца',
      tier: 'S',
      winrate: 0.545,
      pickrate: 0.037,
      kda: 3.03,
      avgDamage: 35900,
      matches: 1000,
    });
    expect(summary).toContain('тире S');
    expect(summary).toContain('54,5%');
    expect(summary).toContain('35,9K');
  });

  it('строит рейтинг первых максимальных способностей и баны/обмены', () => {
    const rows = buildAbilityMaxFirst(
      [
        { ability_id: 10, wins: 60, losses: 40, matches: 100, players: 50 },
        { ability_id: null, wins: 20, losses: 20, matches: 40, players: 10 },
        { ability_id: 11, wins: 70, losses: 30, matches: 100, players: 40 },
      ],
      new Map([[10, 'Дымовая завеса']]),
    );
    expect(rows.map((row) => row.name)).toEqual(['Дымовая завеса', 'Способность #11', 'Без максимальной способности']);
    expect(rows[0].winrate).toBeCloseTo(0.6);
    expect(rows[0].share).toBeCloseTo(0.5);
    expect(rows[2].winrate).toBeCloseTo(0.5);

    const banSwap = buildHeroBanSwap(
      { hero_id: 13, bucket: 0, bans: 25, matches: 100 },
      { hero_id: 13, bucket: 0, matches: 80, swapped_in: 20, swapped_in_wins: 12, pregame_picks: 90, swapped_away: 9 },
    );
    expect(banSwap.banRate).toBeCloseTo(0.25);
    expect(banSwap.swapInRate).toBeCloseTo(0.25);
    expect(banSwap.swapInWinrate).toBeCloseTo(0.6);
    expect(banSwap.swapAwayRate).toBeCloseTo(0.1);
    expect(buildHeroBanSwap(undefined, undefined)).toMatchObject({
      banRate: null,
      swapInRate: null,
      swapAwayRate: null,
      banSample: 0,
    });
  });

  it('считает винрейт по корзинам длительности', () => {
    const rows = buildHeroDurationWinrate(13, [
      [stats({ hero_id: 13, wins: 30, losses: 10, matches: 40 })],
      [
        stats({ hero_id: 13, wins: 50, losses: 50, matches: 100 }),
        stats({ hero_id: 1, wins: 90, losses: 10, matches: 100 }),
      ],
      [],
    ]);
    expect(rows.map((row) => row.id)).toEqual(['short', 'mid', 'long']);
    expect(rows[0].winrate).toBeCloseTo(0.75);
    expect(rows[1].winrate).toBeCloseTo(0.5);
    expect(rows[2]).toMatchObject({ matches: 0, winrate: null });
  });

  it('находит последний патч с упоминанием героя', () => {
    const patches: PatchNote[] = [
      { title: 'Старый', pub_date: '2026-01-01T00:00:00Z', link: 'a', content: '<p>Haze changes</p>' },
      { title: 'Новый', pub_date: '2026-02-01T00:00:00Z', link: 'b', content: '<p>Пелена получила нерф</p>' },
    ];
    const found = pickHeroPatch(patches, hero());
    expect(found?.title).toBe('Новый');
    expect(found?.snippet).toContain('Пелена');
    expect(pickHeroPatch([patches[0]], { ...hero(), class_name: 'hero_nobody', name: 'Кто-то' }, ['нет'])).toBeNull();
  });
});
