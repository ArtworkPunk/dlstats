import { describe, expect, it } from 'vitest';
import { buildPlayerPercentiles, percentileRank } from './percentiles';
import type { HeroStats, MetricValues, PlayerMetricsBucket } from '../types';

function metric(overrides: Partial<MetricValues> = {}): MetricValues {
  return {
    avg: 40,
    std: 10,
    percentile1: 0,
    percentile5: 10,
    percentile10: 20,
    percentile25: 30,
    percentile50: 40,
    percentile75: 50,
    percentile90: 60,
    percentile95: 70,
    percentile99: 80,
    ...overrides,
  };
}

function ladder(values: [number, number, number, number, number, number, number, number, number]): MetricValues {
  const keys = [
    'percentile1',
    'percentile5',
    'percentile10',
    'percentile25',
    'percentile50',
    'percentile75',
    'percentile90',
    'percentile95',
    'percentile99',
  ] as const;
  const result: Partial<MetricValues> = { avg: values[4], std: 0 };
  keys.forEach((key, index) => {
    result[key] = values[index];
  });
  return result as MetricValues;
}

function heroStats(overrides: Partial<HeroStats> = {}): HeroStats {
  return {
    account_id: 1,
    hero_id: 13,
    matches_played: 10,
    last_played: 0,
    time_played: 0,
    wins: 5,
    ending_level: 30,
    kills: 50,
    deaths: 40,
    assists: 100,
    total_player_damage: 500_000,
    total_player_damage_taken: 300_000,
    total_boss_damage: 0,
    total_creep_damage: 0,
    total_neutral_damage: 0,
    denies_per_match: 4,
    kills_per_min: 0.5,
    deaths_per_min: 0.4,
    assists_per_min: 1,
    denies_per_min: 0.04,
    networth_per_min: 600,
    last_hits_per_min: 5,
    damage_per_min: 1000,
    damage_per_soul: 2,
    damage_mitigated_per_min: 0,
    damage_taken_per_min: 700,
    damage_taken_per_soul: 1,
    creeps_per_min: 5,
    obj_damage_per_min: 0,
    obj_damage_per_soul: 0,
    accuracy: 0.6,
    crit_shot_rate: 0.15,
    mvp_rank_counts: [],
    mvp_rated_matches: 0,
    matches: [],
    permanent_buffs: 0,
    permanent_buff_matches: 0,
    permanent_buffs_per_min: null,
    avg_first_permanent_buff_time_s: null,
    ...overrides,
  };
}

describe('percentiles', () => {
  it('оценивает перцентиль по лестнице и ограничивает края', () => {
    const base = metric();
    expect(percentileRank(base, 40)).toBeCloseTo(50);
    expect(percentileRank(base, 35)).toBeCloseTo(37.5);
    expect(percentileRank(base, -10)).toBe(0);
    expect(percentileRank(base, 500)).toBe(100);
    expect(
      percentileRank(
        metric({
          percentile1: null,
          percentile5: null,
          percentile10: 20,
          percentile25: null,
          percentile50: 40,
          percentile75: 50,
          percentile90: null,
          percentile95: null,
          percentile99: null,
        }),
        30,
      ),
    ).toBeCloseTo(30);
    const empty: MetricValues = {
      avg: null,
      std: null,
      percentile1: null,
      percentile5: null,
      percentile10: null,
      percentile25: null,
      percentile50: null,
      percentile75: null,
      percentile90: null,
      percentile95: null,
      percentile99: null,
    };
    expect(percentileRank(empty, 30)).toBeNull();
    expect(percentileRank(undefined, 30)).toBeNull();
  });

  it('строит строки перцентилей по средним героя и формулирует выше/ниже', () => {
    const dist: PlayerMetricsBucket = {
      bucket: 13,
      player_damage_per_min: ladder([100, 300, 400, 450, 500, 600, 700, 750, 800]),
      net_worth_per_min: ladder([200, 250, 280, 320, 400, 500, 550, 580, 700]),
      kda: ladder([0.5, 1, 1.5, 2, 3, 4, 6, 8, 12]),
      kills: ladder([0, 1, 2, 4, 6, 8, 10, 12, 16]),
      assists: ladder([1, 3, 4, 6, 8, 10, 12, 14, 18]),
      player_damage_taken_per_min: ladder([400, 500, 550, 600, 900, 1000, 1100, 1200, 1300]),
      accuracy: ladder([0.2, 0.3, 0.35, 0.42, 0.5, 0.56, 0.6, 0.64, 0.7]),
      denies: ladder([0, 0, 1, 1, 2, 3, 4, 5, 8]),
    };
    const rows = buildPlayerPercentiles(heroStats(), dist);
    const dmg = rows.find((row) => row.key === 'player_damage_per_min');
    expect(dmg?.value).toBe(1000);
    expect(dmg?.percentile).toBe(100);
    expect(dmg?.phrase).toBe('Ваш средний показатель выше, чем у 100% матчей');
    const taken = rows.find((row) => row.key === 'player_damage_taken_per_min');
    expect(taken?.percentile).toBe(33);
    expect(taken?.phrase).toBe('Ваш средний показатель ниже, чем у 67% матчей');
    const kills = rows.find((row) => row.key === 'kills');
    expect(kills?.value).toBeCloseTo(5);
    expect(kills?.percentile).toBeLessThan(50);
    expect(kills?.phrase).toBe('Ваш средний показатель ниже, чем у 62% матчей');

    const noMatches = buildPlayerPercentiles(heroStats({ matches_played: 0 }), dist);
    expect(noMatches.map((row) => row.key)).toEqual([
      'player_damage_per_min',
      'net_worth_per_min',
      'kda',
      'player_damage_taken_per_min',
      'accuracy',
      'denies',
    ]);
  });
});
