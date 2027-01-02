import { describe, expect, it } from 'vitest';
import {
  activityMonth,
  buildActivity,
  buildRatingSeries,
  currentStreak,
  filterMatches,
  finalBuild,
  lastDaysActivity,
  groupRegionHistory,
  modeCategory,
  modeLabel,
  outcomeKind,
  parseAccountInput,
  parseMatchIdInput,
  parseSteamProfileXml,
  regionLabel,
  summarizeMatches,
  TEAM_NAMES,
  toPeopleRows,
} from './account';
import type { ItemCatalog, MatchItemEvent, PlayerMatch, RegionHistoryEntry } from '../types';

const DEMO_ID = 693993005;
const DEMO_STEAM64 = '76561198654258733';

describe('match id input', () => {
  it('принимает ID матча и не трогает SteamID64 и ник', () => {
    expect(parseMatchIdInput(' 163875927 ')).toBe(163875927);
    expect(parseMatchIdInput(DEMO_STEAM64)).toBeNull();
    expect(parseMatchIdInput('PlayerName')).toBeNull();
    expect(parseMatchIdInput('123')).toBeNull();
  });
});

describe('activity by days', () => {
  const now = Math.floor(new Date(2026, 5, 15, 12, 0, 0).getTime() / 1000); // понедельник
  const day = (offset: number) => now + offset * 86400;

  it('раскладывает матчи за 7 дней по победам и поражениям', () => {
    const days = lastDaysActivity(
      [
        match({ player_match_outcome: 1, start_time: now }),
        match({ player_match_outcome: 1, start_time: now - 3600 }),
        match({ player_match_outcome: 2, start_time: day(-1) }),
        match({ player_match_outcome: 1, start_time: day(-30) }),
      ],
      7,
      now,
    );
    expect(days).toHaveLength(7);
    expect(days[6]).toMatchObject({ wins: 2, losses: 0, total: 2 });
    expect(days[5]).toMatchObject({ wins: 0, losses: 1, total: 1 });
    expect(days.reduce((sum, item) => sum + item.total, 0)).toBe(3);
  });

  it('строит календарь текущего месяца по неделям пн→вс с датами и матчами', () => {
    const july = Math.floor(new Date(2026, 6, 15, 12, 0, 0).getTime() / 1000);
    const month = activityMonth(
      [
        match({ player_match_outcome: 1, start_time: Math.floor(new Date(2026, 6, 1, 12, 0, 0).getTime() / 1000) }),
        match({ player_match_outcome: 2, start_time: Math.floor(new Date(2026, 6, 15, 10, 0, 0).getTime() / 1000) }),
        match({ player_match_outcome: 1, start_time: Math.floor(new Date(2026, 5, 30, 10, 0, 0).getTime() / 1000) }),
      ],
      july,
    );
    expect(month.weeks).toHaveLength(5);
    expect(month.weeks.every((week) => week.length === 7)).toBe(true);
    expect(month.weeks[0][0]).toBeNull();
    expect(month.weeks[0][1]).toBeNull();
    expect(month.weeks[0][2]).toMatchObject({ wins: 1, losses: 0, total: 1 });
    const days = month.weeks.flat().filter((day) => day !== null);
    expect(days).toHaveLength(31);
    expect(new Date(days[0].dayStart * 1000).getDate()).toBe(1);
    expect(new Date(days[days.length - 1].dayStart * 1000).getDate()).toBe(31);
    expect(days.find((day) => new Date(day.dayStart * 1000).getDate() === 15)).toMatchObject({
      wins: 0,
      losses: 1,
      total: 1,
    });
    expect(month.total).toBe(2);
  });
});

function match(overrides: Partial<PlayerMatch> = {}): PlayerMatch {
  return {
    account_id: DEMO_ID,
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
    denies: 1,
    net_worth: 30_000,
    last_hits: 150,
    abandoned_time_s: 0,
    match_duration_s: 1800,
    match_result: 0,
    objectives_mask_team0: 0,
    objectives_mask_team1: 0,
    brawl_score_team0: null,
    brawl_score_team1: null,
    brawl_avg_round_time_s: null,
    player_match_outcome: 1,
    ranked_display_badge: 61,
    ranked_delta: 100,
    ranked_calibration_match: 0,
    ranked_used_demotion_protection: false,
    low_pri_pool: false,
    ...overrides,
  };
}

function item(overrides: Partial<MatchItemEvent> = {}): MatchItemEvent {
  return {
    game_time_s: 60,
    item_id: 1,
    upgrade_id: 1,
    sold_time_s: 0,
    flags: 0,
    imbued_ability_id: 0,
    upgrade_info: 0,
    ...overrides,
  };
}

describe('parseAccountInput', () => {
  it('returns null for empty input', () => {
    expect(parseAccountInput('')).toBeNull();
    expect(parseAccountInput('   ')).toBeNull();
    expect(parseAccountInput('@@')).toBeNull();
  });

  it('parses SteamID64, SteamID3, SteamID2 and plain account id', () => {
    expect(parseAccountInput(DEMO_STEAM64)).toEqual({ kind: 'id', id: DEMO_ID });
    expect(parseAccountInput(String(DEMO_ID))).toEqual({ kind: 'id', id: DEMO_ID });
    expect(parseAccountInput(`[U:1:${DEMO_ID}]`)).toEqual({ kind: 'id', id: DEMO_ID });
    expect(parseAccountInput('STEAM_1:1:346996502')).toEqual({ kind: 'id', id: DEMO_ID });
    expect(parseAccountInput('STEAM_0:1:346996502')).toEqual({ kind: 'id', id: DEMO_ID });
    expect(parseAccountInput('STEAM_0:0:346996502')).toEqual({ kind: 'id', id: DEMO_ID - 1 });
  });

  it('parses Steam profile links, including percent-encoded ones', () => {
    expect(parseAccountInput(`https://steamcommunity.com/profiles/${DEMO_STEAM64}/`)).toEqual({
      kind: 'id',
      id: DEMO_ID,
    });
    expect(
      parseAccountInput(`https%3A%2F%2Fsteamcommunity.com%2Fprofiles%2F${DEMO_STEAM64}`),
    ).toEqual({ kind: 'id', id: DEMO_ID });
    expect(parseAccountInput('https://steamcommunity.com/id/CoolPlayer/?tab=all')).toEqual({
      kind: 'vanity',
      vanity: 'CoolPlayer',
    });
  });

  it('extracts account_id from Steam Community profile XML and renames teams', () => {
    const xml = `<?xml version="1.0"?><profile><steamID64>76561199169871420</steamID64><steamID><![CDATA[svgg]]></steamID></profile>`;
    expect(parseSteamProfileXml(xml)).toBe(1209605692);
    expect(parseSteamProfileXml('<response><error><![CDATA[The specified profile could not be found.]]></error></response>')).toBeNull();
    expect(parseSteamProfileXml('<profile><steamID64>76561197960265728</steamID64></profile>')).toBe(0);
    expect(parseSteamProfileXml('<profile><steamID64>123</steamID64></profile>')).toBeNull();
    expect(TEAM_NAMES).toEqual(['Тайный Король', 'Архиматерь']);
  });

  it('treats nicknames as names and strips a leading @', () => {
    expect(parseAccountInput('Deadlock')).toEqual({ kind: 'name', name: 'Deadlock' });
    expect(parseAccountInput('@Deadlock')).toEqual({ kind: 'name', name: 'Deadlock' });
    expect(parseAccountInput('  Игрок 123  ')).toEqual({ kind: 'name', name: 'Игрок 123' });
  });

  it('rejects numbers outside the account id / SteamID64 range', () => {
    expect(parseAccountInput('99999999999999999999999')).toBeNull();
    expect(parseAccountInput('STEAM_0:0:9999999999')).toBeNull();
    expect(parseAccountInput(`https://steamcommunity.com/profiles/${DEMO_STEAM64.replace('7656', '7655')}`)).toBeNull();
  });
});

describe('outcomes, modes and summary', () => {
  it('maps player_match_outcome, not match_result', () => {
    expect(outcomeKind({ player_match_outcome: 1 })).toBe('win');
    expect(outcomeKind({ player_match_outcome: 2 })).toBe('loss');
    expect(outcomeKind({ player_match_outcome: 5 })).toBe('neutral');
    // match_result — победившая команда; при поражении игрока он равен 0.
    const loss = match({ player_match_outcome: 2, match_result: 0 });
    expect(outcomeKind(loss)).toBe('loss');
  });

  it('labels modes and classifies them', () => {
    expect(modeLabel({ game_mode: 4, match_mode: 4 })).toBe('Street Brawl');
    expect(modeCategory({ game_mode: 4, match_mode: 4 })).toBe('street_brawl');
    expect(modeLabel({ game_mode: 1, match_mode: 4 })).toBe('Ranked');
    expect(modeCategory({ game_mode: 1, match_mode: 4 })).toBe('ranked');
    expect(modeCategory({ game_mode: 1, match_mode: 1 })).toBe('unranked');
    expect(modeCategory({ game_mode: 1, match_mode: 6 })).toBe('other');
    expect(modeLabel({ game_mode: 1, match_mode: 99 })).toBe('Режим #99');
  });

  it('summarizes wins, losses, neutrals, KDA and averages', () => {
    const summary = summarizeMatches([
      match({ player_match_outcome: 1, player_kills: 10, player_deaths: 0, player_assists: 10, net_worth: 40_000 }),
      match({ player_match_outcome: 2, player_kills: 2, player_deaths: 4, player_assists: 2, net_worth: 20_000 }),
      match({ player_match_outcome: 3, player_kills: 4, player_deaths: 2, player_assists: 6, net_worth: 30_000 }),
    ]);
    expect(summary.total).toBe(3);
    expect(summary.wins).toBe(1);
    expect(summary.losses).toBe(1);
    expect(summary.neutral).toBe(1);
    expect(summary.winrate).toBeCloseTo(0.5);
    expect(summary.avgKills).toBeCloseTo(16 / 3);
    expect(summary.avgDeaths).toBeCloseTo(2);
    expect(summary.avgNetWorth).toBe(30_000);
    // (avgK + avgA) / avgD = (16/3 + 6) / 2 = 17/3
    expect(summary.kda).toBeCloseTo(17 / 3);
  });

  it('returns null winrate and zero averages for an empty list', () => {
    const summary = summarizeMatches([]);
    expect(summary.winrate).toBeNull();
    expect(summary.kda).toBe(0);
    expect(summary.avgNetWorth).toBe(0);
  });
});

describe('filterMatches', () => {
  const list = [
    match({ match_id: 1, match_mode: 4, hero_id: 3, player_match_outcome: 1 }),
    match({ match_id: 2, match_mode: 1, hero_id: 3, player_match_outcome: 2 }),
    match({ match_id: 3, game_mode: 4, match_mode: 4, hero_id: 7, player_match_outcome: 1 }),
    match({ match_id: 4, match_mode: 4, hero_id: 7, player_match_outcome: 5 }),
  ];
  const ids = (filters: Parameters<typeof filterMatches>[1]) =>
    filterMatches(list, filters).map((entry) => entry.match_id);

  it('returns everything for default filters', () => {
    expect(ids({ mode: 'all', heroId: 'all', result: 'all' })).toEqual([1, 2, 3, 4]);
  });

  it('filters by mode category, excluding Street Brawl from ranked', () => {
    expect(ids({ mode: 'ranked', heroId: 'all', result: 'all' })).toEqual([1, 4]);
    expect(ids({ mode: 'unranked', heroId: 'all', result: 'all' })).toEqual([2]);
    expect(ids({ mode: 'street_brawl', heroId: 'all', result: 'all' })).toEqual([3]);
    expect(ids({ mode: 'other', heroId: 'all', result: 'all' })).toEqual([]);
  });

  it('filters by hero and result, and combines them', () => {
    expect(ids({ mode: 'all', heroId: 3, result: 'all' })).toEqual([1, 2]);
    expect(ids({ mode: 'all', heroId: 'all', result: 'win' })).toEqual([1, 3]);
    expect(ids({ mode: 'all', heroId: 7, result: 'win' })).toEqual([3]);
    expect(ids({ mode: 'ranked', heroId: 7, result: 'win' })).toEqual([]);
  });
});

describe('rating series and streak', () => {
  it('builds a cumulative series of the last ranked matches in chronological order', () => {
    const history = [
      match({ match_id: 1, start_time: 300, ranked_delta: 50 }),
      match({ match_id: 2, start_time: 100, ranked_delta: -30 }),
      match({ match_id: 3, start_time: 200, ranked_delta: 20 }),
      match({ match_id: 4, start_time: 400, ranked_delta: 100, match_mode: 1 }), // unranked
      match({ match_id: 5, start_time: 500, ranked_delta: 80, game_mode: 4 }), // street brawl
      match({ match_id: 6, start_time: 600, ranked_delta: null }),
      match({ match_id: 7, start_time: 700, ranked_delta: 0 }),
    ];
    const series = buildRatingSeries(history, 40);
    expect(series.map((point) => point.matchId)).toEqual([2, 3, 1]);
    expect(series.map((point) => point.value)).toEqual([-30, -10, 40]);
    expect(series[2].delta).toBe(50);

    // limit applies to the newest matches, not the first ones in the input
    expect(buildRatingSeries(history, 2).map((point) => point.matchId)).toEqual([3, 1]);
    expect(buildRatingSeries(history, 2).map((point) => point.value)).toEqual([20, 70]);
  });

  it('returns an empty series when there are no rated matches', () => {
    expect(buildRatingSeries([match({ ranked_delta: null }), match({ match_mode: 1 })])).toEqual([]);
  });

  it('counts the current streak from the newest match, skipping neutral ones', () => {
    const history = [
      match({ start_time: 10, player_match_outcome: 2 }),
      match({ start_time: 20, player_match_outcome: 1 }),
      match({ start_time: 30, player_match_outcome: 3 }),
      match({ start_time: 40, player_match_outcome: 1 }),
      match({ start_time: 50, player_match_outcome: 1 }),
      match({ start_time: 5, player_match_outcome: 1 }),
    ];
    expect(currentStreak(history)).toEqual({ kind: 'win', count: 3 });
    expect(currentStreak([match({ player_match_outcome: 2 }), match({ player_match_outcome: 2 })])).toEqual({
      kind: 'loss',
      count: 2,
    });
    expect(currentStreak([match({ player_match_outcome: 4 })])).toEqual({ kind: null, count: 0 });
    expect(currentStreak([])).toEqual({ kind: null, count: 0 });
  });
});

describe('region history', () => {
  const entry = (overrides: Partial<RegionHistoryEntry>): RegionHistoryEntry => ({
    month: 202601,
    cluster_id: 1,
    region: 'eu_west',
    datacenter: 'Frankfurt',
    matches: 1,
    ...overrides,
  });

  it('groups by month and region, summing matches and deduplicating clusters', () => {
    const months = groupRegionHistory([
      entry({ month: 202512, region: 'us_east', datacenter: 'Virginia', matches: 4, cluster_id: 10 }),
      entry({ month: 202601, region: 'eu_west', datacenter: 'Frankfurt', matches: 3, cluster_id: 1 }),
      entry({ month: 202601, region: 'eu_west', datacenter: 'Frankfurt', matches: 2, cluster_id: 1 }),
      entry({ month: 202601, region: 'eu_west', datacenter: 'Amsterdam', matches: 5, cluster_id: 2 }),
      entry({ month: 202601, region: 'russia', datacenter: 'Moscow', matches: 7, cluster_id: 3 }),
      entry({ month: 202601, region: null, datacenter: null, matches: 1, cluster_id: 4 }),
    ]);

    expect(months.map((month) => month.month)).toEqual([202601, 202512]);

    const latest = months[0];
    expect(latest.total).toBe(18);
    expect(latest.regions.map((region) => [region.region, region.matches])).toEqual([
      ['eu_west', 10],
      ['russia', 7],
      ['unknown', 1],
    ]);

    const eu = latest.regions.find((region) => region.region === 'eu_west')!;
    expect(eu.datacenters).toEqual([
      { name: 'Frankfurt', matches: 5, clusters: [1] },
      { name: 'Amsterdam', matches: 5, clusters: [2] },
    ]);

    const unknown = latest.regions.find((region) => region.region === 'unknown')!;
    expect(unknown.datacenters).toEqual([{ name: '—', matches: 1, clusters: [4] }]);
  });

  it('returns an empty list for no history and labels known/unknown regions', () => {
    expect(groupRegionHistory([])).toEqual([]);
    expect(regionLabel('eu_west')).toBe('Западная Европа');
    expect(regionLabel('russia')).toBe('Россия');
    expect(regionLabel(null)).toBe('Регион не определён');
    expect(regionLabel('some_new_region')).toBe('Some New Region');
  });
});

describe('finalBuild', () => {
  const catalog: ItemCatalog = {
    '1': { n: 'Boots', i: 'boots.png', t: 1, s: 'vitality', c: 500 },
    '2': { n: 'Gun', i: 'gun.png', t: 2, s: 'weapon', c: 1200 },
    '3': { n: 'Sold Item', i: 'sold.png', t: 2, s: 'spirit', c: 900 },
  };

  it('keeps only unsold catalog items, unique by item id, sorted by purchase time', () => {
    const items = [
      item({ item_id: 2, game_time_s: 300 }),
      item({ item_id: 99, game_time_s: 50 }), // прокачка способности, не предмет
      item({ item_id: 3, game_time_s: 100, sold_time_s: 400 }), // продан
      item({ item_id: 1, game_time_s: 200 }),
      item({ item_id: 2, game_time_s: 320, upgrade_id: 3 }), // повторная покупка того же предмета
      item({ item_id: 1, game_time_s: 10 }),
    ];
    const build = finalBuild({ items }, catalog);
    expect(build.map((entry) => entry.event.game_time_s)).toEqual([10, 300]);
    expect(build.map((entry) => entry.meta.n)).toEqual(['Boots', 'Gun']);
    expect(build.map((entry) => entry.event.item_id)).toEqual([1, 2]);
  });

  it('returns an empty build when nothing matches or items are missing', () => {
    expect(finalBuild({ items: [item({ item_id: 42 })] }, catalog)).toEqual([]);
    expect(finalBuild({ items: [] }, catalog)).toEqual([]);
  });
});

describe('activity and people rows', () => {
  it('counts matches by weekday/time bucket and by mode category', () => {
    // 2026-01-05 — понедельник; 2026-01-11 — воскресенье (локальное время)
    const mondayMorning = new Date(2026, 0, 5, 9, 0, 0).getTime() / 1000;
    const mondayEvening = new Date(2026, 0, 5, 21, 30, 0).getTime() / 1000;
    const sundayNight = new Date(2026, 0, 11, 2, 0, 0).getTime() / 1000;
    const activity = buildActivity([
      match({ start_time: mondayMorning, match_mode: 4, game_mode: 1 }),
      match({ start_time: mondayEvening, match_mode: 4, game_mode: 1 }),
      match({ start_time: sundayNight, match_mode: 1, game_mode: 1 }),
      match({ start_time: mondayEvening + 60, match_mode: 4, game_mode: 4 }),
    ]);
    expect(activity.cells[0][2]).toBe(1); // пн, 08–12
    expect(activity.cells[0][5]).toBe(2); // пн, 20–24: рейтинговый и Street Brawl
    expect(activity.cells[6][0]).toBe(1); // вс, 00–04
    expect(activity.cells.flat().reduce((sum, value) => sum + value, 0)).toBe(4);
    expect(activity.max).toBe(2);
    expect(activity.byMode).toEqual([
      { category: 'ranked', label: 'Ranked', count: 2 },
      { category: 'unranked', label: 'Unranked', count: 1 },
      { category: 'street_brawl', label: 'Street Brawl', count: 1 },
    ]);
  });

  it('normalizes mate and enemy stats into sorted rows', () => {
    const rows = toPeopleRows([
      { mate_id: 10, wins: 5, matches_played: 10, matches: [] },
      { mate_id: 20, wins: 8, matches_played: 10, matches: [] },
      { mate_id: 30, wins: 1, matches_played: 4, matches: [] },
    ]);
    expect(rows.map((row) => row.accountId)).toEqual([20, 10, 30]);
    expect(rows[0].winrate).toBeCloseTo(0.8);
    expect(rows[1].winrate).toBeCloseTo(0.5);
    const enemies = toPeopleRows([{ enemy_id: 7, wins: 0, matches_played: 0, matches: [] }]);
    expect(enemies[0]).toEqual({ accountId: 7, matches: 0, wins: 0, winrate: 0 });
  });
});
