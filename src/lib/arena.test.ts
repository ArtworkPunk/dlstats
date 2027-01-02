import { describe, expect, it } from 'vitest';
import {
  assignWinrateTiers,
  badgeBucketTier,
  buildBadgeTierDistribution,
  buildHeroMeta,
  buildRankDistribution,
  buildTierMeta,
  buildWeekMovers,
  filterLiveMatches,
  formatScoreboardValue,
  liveMatchKind,
  liveModeLabel,
  liveNetWorth,
  livePulse,
  liveRegionLabel,
  matchElapsedSeconds,
  pulseScore,
} from './arena';
import { fmtInt } from './format';
import type { ActiveMatch, AnalyticsHeroStats, RankDistributionEntry } from '../types';

function active(overrides: Partial<ActiveMatch> = {}): ActiveMatch {
  return {
    match_id: 1,
    start_time: 1_700_000_000,
    duration_s: null,
    game_mode: 1,
    game_mode_parsed: 'KECitadelGameModeNormal',
    match_mode: 4,
    match_mode_parsed: 'Ranked',
    match_score: 0,
    net_worth_team_0: 40_000,
    net_worth_team_1: 60_000,
    region_mode_parsed: 'europe',
    team_stats: [
      { team: 0, net_worth: 42_000, brawl_score: 1 },
      { team: 1, net_worth: 58_000, brawl_score: 2 },
    ],
    players: [],
    ...overrides,
  };
}

function heroStats(overrides: Partial<AnalyticsHeroStats> = {}): AnalyticsHeroStats {
  return {
    hero_id: 1,
    wins: 60,
    losses: 40,
    matches: 100,
    matches_per_bucket: 100,
    total_kills: 500,
    total_deaths: 300,
    total_assists: 700,
    total_net_worth: 2_000_000,
    total_last_hits: 10_000,
    total_denies: 1_000,
    total_player_damage: 5_000_000,
    total_player_damage_taken: 4_000_000,
    total_boss_damage: 1_000_000,
    total_creep_damage: 2_000_000,
    total_neutral_damage: 1_000_000,
    total_max_health: 100_000,
    total_shots_hit: 50_000,
    total_shots_missed: 50_000,
    bucket_matches_since_first_day: 100,
    ...overrides,
  };
}

describe('Пульс Арены', () => {
  it('takes live net worth from team_stats and falls back to top-level fields', () => {
    expect(liveNetWorth(active())).toEqual([42_000, 58_000]);
    expect(liveNetWorth(active({ team_stats: undefined }))).toEqual([40_000, 60_000]);
    expect(liveNetWorth(active({ team_stats: [], net_worth_team_0: null, net_worth_team_1: null }))).toEqual([0, 0]);
  });

  it('computes pulse as closeness of net worth and handles empty/equal scores', () => {
    expect(pulseScore(50_000, 50_000)).toBe(100);
    expect(pulseScore(40_000, 60_000)).toBe(80);
    expect(pulseScore(0, 100)).toBe(0);
    expect(pulseScore(0, 0)).toBe(0);
    expect(livePulse(active())).toBe(84);
  });

  it('labels live modes and classifies ranked / unranked / Street Brawl / other', () => {
    expect(liveModeLabel(active())).toBe('Ranked');
    const brawl = active({ game_mode: 4, game_mode_parsed: 'KECitadelGameModeStreetBrawl', match_mode: 1, match_mode_parsed: 'Unranked' });
    expect(liveModeLabel(brawl)).toBe('Street Brawl');
    expect(liveMatchKind(brawl)).toBe('street_brawl');
    expect(liveMatchKind(active())).toBe('ranked');
    expect(liveMatchKind(active({ match_mode: 1, match_mode_parsed: 'Unranked' }))).toBe('unranked');
    expect(liveMatchKind(active({ match_mode: 2, match_mode_parsed: 'Private' }))).toBe('other');
    const list = [brawl, active(), active({ match_id: 2, match_mode: 1, match_mode_parsed: 'Unranked' })];
    expect(filterLiveMatches(list, 'all')).toHaveLength(3);
    expect(filterLiveMatches(list, 'ranked').map((match) => match.match_id)).toEqual([1]);
    expect(filterLiveMatches(list, 'unranked').map((match) => match.match_id)).toEqual([2]);
    expect(filterLiveMatches(list, 'street_brawl').map((match) => match.match_id)).toEqual([1]);
  });

  it('derives elapsed time from start_time until the match finishes', () => {
    expect(matchElapsedSeconds(active(), 1_700_000_300)).toBe(300);
    expect(matchElapsedSeconds(active({ start_time: 1_700_000_500 }), 1_700_000_300)).toBe(0);
    expect(matchElapsedSeconds(active({ start_time: null }), 1_700_000_300)).toBeNull();
    expect(matchElapsedSeconds(active({ duration_s: 1_800 }), 1_700_000_300)).toBe(1_800);
  });

  it('labels regions', () => {
    expect(liveRegionLabel('europe')).toBe('Европа');
    expect(liveRegionLabel('asia')).toBe('Азия');
    expect(liveRegionLabel(null)).toBe('Регион не определён');
  });
});

describe('Мета Арены', () => {
  it('builds hero meta rows with winrate, pickrate, KDA and averages', () => {
    const rows = buildHeroMeta([
      heroStats(),
      heroStats({ hero_id: 2, wins: 20, losses: 80, matches: 100, total_net_worth: 1_000_000, total_player_damage: 1_000_000 }),
    ]);
    expect(rows).toHaveLength(2);
    expect(rows[0].winrate).toBeCloseTo(0.6);
    expect(rows[0].pickrate).toBeCloseTo(0.5);
    expect(rows[0].kda).toBeCloseTo(4);
    expect(rows[0].avgSouls).toBe(20_000);
    expect(rows[0].avgDamage).toBe(50_000);
    expect(rows[1].winrate).toBeCloseTo(0.2);
    expect(buildHeroMeta([])).toEqual([]);
  });

  it('aggregates rank distribution by rank with shares', () => {
    const entries: RankDistributionEntry[] = [
      { badge: 11, rank: 1, subrank: 1, players: 10 },
      { badge: 12, rank: 1, subrank: 2, players: 30 },
      { badge: 21, rank: 2, subrank: 1, players: 60 },
    ];
    expect(buildRankDistribution(entries)).toEqual([
      { rank: 1, players: 40, share: 0.4 },
      { rank: 2, players: 60, share: 0.6 },
    ]);
    expect(buildRankDistribution([])).toEqual([]);
  });

  it('группирует статистику по званиям и раскладывает героев по тирам', () => {
    expect(badgeBucketTier(94)).toBe(9);
    expect(badgeBucketTier(105)).toBe(10);
    expect(badgeBucketTier(0)).toBe(0);
    const rows = buildTierMeta(
      [
        heroStats({ hero_id: 1, bucket: 91, wins: 10, losses: 10, matches: 20 }),
        heroStats({ hero_id: 1, bucket: 92, wins: 30, losses: 10, matches: 40 }),
        heroStats({ hero_id: 2, bucket: 93, wins: 20, losses: 20, matches: 40 }),
        heroStats({ hero_id: 3, bucket: 105, wins: 90, losses: 10, matches: 100 }),
      ],
      9,
    );
    expect(rows.map((row) => row.heroId).sort()).toEqual([1, 2]);
    expect(rows.find((row) => row.heroId === 1)?.matches).toBe(60);
    expect(rows.find((row) => row.heroId === 1)?.winrate).toBeCloseTo(2 / 3);
    const tiers = assignWinrateTiers(rows);
    expect(tiers.S.map((row) => row.heroId)).toEqual([1]);
    expect(tiers.C.map((row) => row.heroId)).toEqual([2]);
  });

  it('считает взлёты и падения героев по двум последним неделям', () => {
    const movers = buildWeekMovers(
      [
        heroStats({ hero_id: 1, bucket: 100, wins: 50, losses: 50 }),
        heroStats({ hero_id: 1, bucket: 200, wins: 70, losses: 30 }),
        heroStats({ hero_id: 2, bucket: 100, wins: 60, losses: 40 }),
        heroStats({ hero_id: 2, bucket: 200, wins: 40, losses: 60 }),
        heroStats({ hero_id: 3, bucket: 100, wins: 10, losses: 0 }),
        heroStats({ hero_id: 3, bucket: 200, wins: 10, losses: 0 }),
        heroStats({ hero_id: 4, bucket: 200, wins: 90, losses: 10 }),
      ],
      2,
      50,
    );
    expect(movers.weekStart).toBe(200);
    expect(movers.prevStart).toBe(100);
    expect(movers.risers[0]).toMatchObject({ heroId: 1 });
    expect(movers.risers[0].delta).toBeCloseTo(0.2);
    expect(movers.fallers[0]).toMatchObject({ heroId: 2 });
    expect(movers.fallers[0].delta).toBeCloseTo(-0.2);
    expect(movers.risers.map((row) => row.heroId)).not.toContain(3);
    expect(buildWeekMovers([heroStats({ bucket: 100 })]).risers).toEqual([]);
  });

  it('форматирует метрики рекордов героев и агрегирует бейджи по тирам', () => {
    expect(formatScoreboardValue('winrate', 0.5672)).toBe('56,7%');
    expect(formatScoreboardValue('avg_kills_per_match', 6.76)).toBe('6,8');
    expect(formatScoreboardValue('avg_player_damage_per_match', 44124)).toBe(fmtInt(44124));
    expect(formatScoreboardValue('winrate', Number.NaN)).toBe('—');

    const dist = buildBadgeTierDistribution([
      { badge_level: 11, total_matches: 10, unique_players: 100 },
      { badge_level: 15, total_matches: 20, unique_players: 300 },
      { badge_level: 91, total_matches: 50, unique_players: 600 },
    ]);
    expect(dist.map((row) => [row.tier, row.players, row.matches])).toEqual([
      [1, 400, 30],
      [9, 600, 50],
    ]);
    expect(dist[0].share).toBeCloseTo(0.4);
    expect(buildBadgeTierDistribution([])).toEqual([]);
  });
});
