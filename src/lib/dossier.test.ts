import { describe, expect, it } from 'vitest';
import {
  averageAccuracy,
  buildArchetype,
  buildHeroSkillRows,
  buildObservations,
  parseSteamCommunityXml,
  summarizeActivity,
  summarizeRankProgress,
  type ObservationInput,
} from './dossier';
import type {
  AnalyticsHeroStats,
  HeroStats,
  PlayerMatch,
  Rank,
  RankResponse,
  SteamProfile,
} from '../types';

const RANKS: Rank[] = Array.from({ length: 12 }, (_, tier) => ({
  tier,
  name: ['Обскурус', 'Послушник', 'Искатель', 'Аколит', 'Страж', 'Мистик', 'Ритуалист'][tier] ?? `Ранг ${tier}`,
  color: '#e3aa4b',
  images: {},
}));

function heroStat(overrides: Partial<HeroStats> = {}): HeroStats {
  return {
    account_id: 1,
    hero_id: 3,
    matches_played: 20,
    last_played: 1_700_000_000,
    time_played: 36_000,
    wins: 11,
    ending_level: 20,
    kills: 150,
    deaths: 100,
    assists: 200,
    total_player_damage: 600_000,
    total_player_damage_taken: 300_000,
    total_boss_damage: 0,
    total_creep_damage: 0,
    total_neutral_damage: 0,
    denies_per_match: 0,
    kills_per_min: 0,
    deaths_per_min: 0,
    assists_per_min: 0,
    denies_per_min: 0,
    networth_per_min: 1000,
    last_hits_per_min: 0,
    damage_per_min: 0,
    damage_per_soul: 0,
    damage_mitigated_per_min: 0,
    damage_taken_per_min: 0,
    damage_taken_per_soul: 0,
    creeps_per_min: 0,
    obj_damage_per_min: 0,
    obj_damage_per_soul: 0,
    accuracy: 0,
    crit_shot_rate: 0,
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

function heroMeta(overrides: Partial<AnalyticsHeroStats> = {}): AnalyticsHeroStats {
  return {
    hero_id: 3,
    wins: 1000,
    losses: 1000,
    matches: 2000,
    matches_per_bucket: 2000,
    total_kills: 12_000,
    total_deaths: 12_000,
    total_assists: 16_000,
    total_net_worth: 0,
    total_last_hits: 0,
    total_denies: 0,
    total_player_damage: 40_000_000,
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

function match(overrides: Partial<PlayerMatch> = {}): PlayerMatch {
  return {
    account_id: 1,
    match_id: 1,
    hero_id: 3,
    hero_level: 20,
    start_time: 1_700_000_000,
    game_mode: 1,
    match_mode: 4,
    player_team: 0,
    player_kills: 5,
    player_deaths: 2,
    player_assists: 7,
    denies: 0,
    net_worth: 30_000,
    last_hits: 100,
    abandoned_time_s: 0,
    match_duration_s: 1800,
    match_result: 0,
    objectives_mask_team0: 0,
    objectives_mask_team1: 0,
    brawl_score_team0: null,
    brawl_score_team1: null,
    brawl_avg_round_time_s: null,
    player_match_outcome: 1,
    ranked_display_badge: 42,
    ranked_delta: 120,
    ranked_calibration_match: null,
    ranked_used_demotion_protection: null,
    low_pri_pool: false,
    ...overrides,
  };
}

const PROFILE: SteamProfile = {
  account_id: 1,
  personaname: 'Test',
  profileurl: 'https://steamcommunity.com/profiles/76561197960265729',
  avatar: '',
  avatarmedium: '',
  avatarfull: '',
  realname: null,
  countrycode: null,
  last_updated: '2026-01-01T00:00:00Z',
  friends: [],
  matches_played_last_30d: 10,
  last_team_avg_badge: null,
};

function input(overrides: Partial<ObservationInput> = {}): ObservationInput {
  return {
    profile: PROFILE,
    steam: { memberSince: 'August 19', vacBanned: false, tradeBanState: null, limitedAccount: false },
    history: [],
    rank: null,
    ranks: RANKS,
    heroStats: [],
    skillRows: [],
    partyTop: null,
    ...overrides,
  };
}

describe('parseSteamCommunityXml', () => {
  it('разбирает memberSince, VAC, торговый бан и limited-флаг', () => {
    const xml = `<profile><vacBanned>1</vacBanned><tradeBanState>Probation</tradeBanState><isLimitedAccount>1</isLimitedAccount><memberSince>August 19</memberSince></profile>`;
    expect(parseSteamCommunityXml(xml)).toEqual({
      memberSince: 'August 19',
      vacBanned: true,
      tradeBanState: 'Probation',
      limitedAccount: true,
    });
  });

  it('считает None торговым баном-пустышкой', () => {
    const xml = `<profile><vacBanned>0</vacBanned><tradeBanState>None</tradeBanState><isLimitedAccount>0</isLimitedAccount></profile>`;
    expect(parseSteamCommunityXml(xml)).toEqual({
      memberSince: null,
      vacBanned: false,
      tradeBanState: null,
      limitedAccount: false,
    });
  });
});

describe('buildHeroSkillRows', () => {
  it('сравнивает героя со средним и ставит verdict above', () => {
    const rows = buildHeroSkillRows(
      [heroStat({ matches_played: 20, wins: 13, total_player_damage: 600_000 })],
      [heroMeta()],
      6,
      () => 'Герой',
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].baselineDamagePerMatch).toBe(20_000);
    expect(rows[0].damageRatio).toBeCloseTo(1.5);
    expect(rows[0].verdict).toBe('above');
  });

  it('возвращает unknown без базлайна', () => {
    const rows = buildHeroSkillRows([heroStat()], [], 6);
    expect(rows[0].verdict).toBe('unknown');
    expect(rows[0].baselineKda).toBeNull();
    expect(rows[0].heroName).toBe('Герой #3');
  });

  it('считает точность, души и добивания за матч и сравнивает с базлайном', () => {
    const rows = buildHeroSkillRows(
      [
        heroStat({
          matches_played: 20,
          time_played: 36_000,
          accuracy: 0.55,
          networth_per_min: 1000,
          last_hits_per_min: 5,
        }),
      ],
      [
        heroMeta({
          total_shots_hit: 120_000,
          total_shots_missed: 80_000,
          total_net_worth: 60_000_000,
          total_last_hits: 200_000,
        }),
      ],
    );
    expect(rows[0].networthPerMatch).toBe(30_000);
    expect(rows[0].lastHitsPerMatch).toBe(150);
    expect(rows[0].baselineAccuracy).toBeCloseTo(0.6);
    expect(rows[0].baselineNetworthPerMatch).toBe(30_000);
    expect(rows[0].baselineLastHitsPerMatch).toBe(100);
    expect(rows[0].accuracyRatio).toBeCloseTo(0.55 / 0.6);
  });
});

describe('buildArchetype', () => {
  it('выбирает «Каратель» при высоком уроне в минуту', () => {
    const result = buildArchetype([heroStat({ time_played: 3600, total_player_damage: 120_000 })]);
    expect(result?.key).toBe('striker');
    expect(result?.damagePerMin).toBeCloseTo(2000);
  });

  it('усредняет точность, души, крит и добивания с весом по времени', () => {
    const result = buildArchetype([
      heroStat({ time_played: 1800, accuracy: 0.4, crit_shot_rate: 0.1, last_hits_per_min: 4, obj_damage_per_min: 200, damage_taken_per_min: 800 }),
      heroStat({ time_played: 1800, accuracy: 0.6, crit_shot_rate: 0.2, last_hits_per_min: 6, obj_damage_per_min: 300, damage_taken_per_min: 1000 }),
    ]);
    expect(result?.accuracy).toBeCloseTo(0.5);
    expect(result?.critShotRate).toBeCloseTo(0.15);
    expect(result?.lastHitsPerMin).toBeCloseTo(5);
    expect(result?.objDamagePerMin).toBeCloseTo(250);
    expect(result?.damageTakenPerMin).toBeCloseTo(900);
  });

  it('выбирает «Координатор» при большой доле ассистов', () => {
    const result = buildArchetype([
      heroStat({ time_played: 3600, total_player_damage: 30_000, kills: 50, assists: 300, deaths: 60 }),
    ]);
    expect(result?.key).toBe('coordinator');
  });

  it('возвращает null без статистики', () => {
    expect(buildArchetype([])).toBeNull();
  });
});

describe('averageAccuracy', () => {
  it('считает среднюю точность по всем героям с весом по времени', () => {
    const result = averageAccuracy([
      heroStat({ time_played: 1800, accuracy: 0.4 }),
      heroStat({ time_played: 5400, accuracy: 0.6 }),
      heroStat({ time_played: 0, accuracy: 0.9 }),
    ]);
    expect(result).toBeCloseTo(0.55);
  });

  it('возвращает null, если играть не на чем', () => {
    expect(averageAccuracy([])).toBeNull();
    expect(averageAccuracy([heroStat({ time_played: 0, accuracy: 0 })])).toBeNull();
  });
});

describe('summarizeActivity', () => {
  it('считает окна 7/30 дней и любимые день/время', () => {
    const now = new Date(2026, 0, 20, 12, 0, 0).getTime();
    const at = (daysAgo: number, hour: number) =>
      Math.floor(new Date(2026, 0, 20 - daysAgo, hour, 0, 0).getTime() / 1000);
    const history = [
      match({ start_time: at(0, 14) }),
      match({ start_time: at(1, 14) }),
      match({ start_time: at(2, 15) }),
      match({ start_time: at(10, 14) }),
      match({ start_time: at(40, 14) }),
    ];
    const result = summarizeActivity(history, now);
    expect(result.last7).toBe(3);
    expect(result.last30).toBe(4);
    expect(result.activeDays30).toBe(4);
    expect(result.favoriteMode?.label).toBe('Ranked');
    expect(result.favoriteTimeBucket).toBe('12–16');
  });
});

describe('buildObservations', () => {
  it('отмечает VAC и ограниченный аккаунт нейтральными формулировками', () => {
    const items = buildObservations(
      input({
        steam: { memberSince: 'August 19', vacBanned: true, tradeBanState: null, limitedAccount: true },
      }),
    );
    expect(items.map((item) => item.id)).toEqual(['vac', 'limited']);
    expect(items.every((item) => item.tone === 'attention')).toBe(true);
  });

  it('отмечает высокий ранг при малом числе матчей', () => {
    const rank: RankResponse = { badge: 63, rank: 6, subrank: 3, last_match: null };
    const items = buildObservations(
      input({
        rank,
        heroStats: [heroStat({ matches_played: 120 })],
        history: [match()],
      }),
    );
    expect(items.some((item) => item.id === 'rank-volume')).toBe(true);
  });

  it('отмечает высокий винрейт и быстрый рост рейтинга', () => {
    const history = Array.from({ length: 12 }, (_, index) =>
      match({ match_id: index + 1, start_time: 1_700_000_000 + index * 1000, ranked_delta: 80 }),
    );
    const items = buildObservations(input({ history }));
    expect(items.some((item) => item.id === 'recent-winrate')).toBe(true);
    expect(items.some((item) => item.id === 'rank-climb')).toBe(true);
  });

  it('добавляет спокойный итог, если поводов нет', () => {
    const items = buildObservations(input());
    expect(items).toHaveLength(1);
    expect(items[0].id).toBe('clean');
    expect(items[0].tone).toBe('note');
  });
});

describe('summarizeRankProgress', () => {
  it('суммирует рейтинговые дельты за 20 матчей', () => {
    const history = [
      match({ match_id: 1, ranked_delta: 100, start_time: 100 }),
      match({ match_id: 2, ranked_delta: -40, start_time: 200 }),
      match({ match_id: 3, ranked_delta: 50, start_time: 300, player_match_outcome: 2 }),
      match({ match_id: 4, ranked_delta: 50, start_time: 400, match_mode: 1 }),
    ];
    const result = summarizeRankProgress(history);
    expect(result.rankedMatches).toBe(3);
    expect(result.delta20).toBe(110);
    expect(result.ratedInWindow).toBe(3);
    expect(result.recent[0].match_id).toBe(3);
    expect(result.rankedWinrate).toBeCloseTo(2 / 3);
  });
});
