import type {
  ActiveMatch,
  EnemyStats,
  HeroStats,
  ItemCatalog,
  ItemMeta,
  MateStats,
  MatchItemEvent,
  MatchPlayer,
  PlayerMatch,
  RegionHistoryEntry,
  SteamProfile,
} from '../types';

/* ---------- Поиск и разбор ввода ---------- */

export type AccountInput =
  | { kind: 'id'; id: number }
  | { kind: 'vanity'; vanity: string }
  | { kind: 'name'; name: string }
  | null;

export const TEAM_NAMES = ['Тайный Король', 'Архиматерь'] as const;

const STEAM64_BASE = 76561197960265728n;
const MAX_ACCOUNT_ID = 4294967295n;

export function parseAccountInput(raw: string): AccountInput {
  let value = raw.trim();
  if (!value) return null;
  try {
    value = decodeURIComponent(value);
  } catch {
    // Некорректный percent-encoding — ищем как обычный ник.
  }

  const profileMatch = value.match(/steamcommunity\.com\/profiles\/(\d{17})/i);
  if (profileMatch) return steam64ToAccountId(profileMatch[1]);

  const customUrl = value.match(/steamcommunity\.com\/id\/([^/?#\s]+)/i);
  if (customUrl) return { kind: 'vanity', vanity: customUrl[1] };

  const steam2 = value.match(/^STEAM_[0-5]:([01]):(\d+)$/i);
  if (steam2) {
    const id = BigInt(steam2[2]) * 2n + BigInt(steam2[1]);
    return id <= MAX_ACCOUNT_ID ? { kind: 'id', id: Number(id) } : null;
  }

  const steam3 = value.match(/^\[U:1:(\d+)\]$/i);
  if (steam3) {
    const id = BigInt(steam3[1]);
    return id <= MAX_ACCOUNT_ID ? { kind: 'id', id: Number(id) } : null;
  }

  if (/^\d+$/.test(value)) {
    const numeric = BigInt(value);
    if (numeric >= STEAM64_BASE && numeric <= STEAM64_BASE + MAX_ACCOUNT_ID) {
      return { kind: 'id', id: Number(numeric - STEAM64_BASE) };
    }
    if (numeric <= MAX_ACCOUNT_ID) return { kind: 'id', id: Number(numeric) };
    return null;
  }

  const name = value.replace(/^@+/, '').trim();
  return name ? { kind: 'name', name } : null;
}

/** ID матча из ввода: только цифры (SteamID64 из 17 цифр сюда не попадает). */
export function parseMatchIdInput(raw: string): number | null {
  const value = raw.trim();
  return /^\d{5,12}$/.test(value) ? Number(value) : null;
}

function steam64ToAccountId(value: string): AccountInput {
  const numeric = BigInt(value);
  const id = numeric - STEAM64_BASE;
  return id >= 0n && id <= MAX_ACCOUNT_ID ? { kind: 'id', id: Number(id) } : null;
}

export function accountIdToSteam64(accountId: number): string {
  return (STEAM64_BASE + BigInt(accountId)).toString();
}

/** Достаёт SteamID64 из XML-профиля Steam Community и переводит в account_id (SteamID3). */
export function parseSteamProfileXml(xml: string): number | null {
  const match = xml.match(/<steamID64>(\d{17})<\/steamID64>/);
  if (!match) return null;
  const parsed = steam64ToAccountId(match[1]);
  return parsed?.kind === 'id' ? parsed.id : null;
}

/* ---------- Режимы и исходы ---------- */

export type OutcomeKind = 'win' | 'loss' | 'neutral';
export type ModeCategory = 'ranked' | 'unranked' | 'street_brawl' | 'other';

export function outcomeKind(match: Pick<PlayerMatch, 'player_match_outcome'>): OutcomeKind {
  if (match.player_match_outcome === 1) return 'win';
  if (match.player_match_outcome === 2) return 'loss';
  return 'neutral';
}

const MATCH_MODES: Record<number, string> = {
  0: 'Неизвестный режим',
  1: 'Unranked',
  2: 'Приватное лобби',
  3: 'Против ботов',
  4: 'Ranked',
  5: 'Тестовый сервер',
  6: 'Обучение',
  7: 'Hero Labs',
  8: 'Калибровка',
};

export function modeCategory(match: Pick<PlayerMatch, 'game_mode' | 'match_mode'>): ModeCategory {
  if (match.game_mode === 4) return 'street_brawl';
  if (match.match_mode === 4) return 'ranked';
  if (match.match_mode === 1) return 'unranked';
  return 'other';
}

export function modeLabel(match: Pick<PlayerMatch, 'game_mode' | 'match_mode'>): string {
  if (match.game_mode === 4) return 'Street Brawl';
  return MATCH_MODES[match.match_mode] ?? `Режим #${match.match_mode}`;
}

export const MODE_CATEGORY_LABELS: Record<ModeCategory | 'all', string> = {
  all: 'Все режимы',
  ranked: 'Ranked',
  unranked: 'Unranked',
  street_brawl: 'Street Brawl',
  other: 'Другое',
};

export const OUTCOME_LABELS: Record<number, string> = {
  0: 'Недействительный',
  1: 'Победа',
  2: 'Поражение',
  3: 'Штраф',
  4: 'Штраф команды',
  5: 'Без оценки',
};

/* ---------- Сводка по матчам ---------- */

export interface MatchSummary {
  total: number;
  wins: number;
  losses: number;
  neutral: number;
  winrate: number | null;
  avgKills: number;
  avgDeaths: number;
  avgAssists: number;
  kda: number;
  avgNetWorth: number;
  avgLastHits: number;
  avgDenies: number;
  avgDuration: number;
  avgLevel: number;
}

const average = (values: number[]): number =>
  values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;

export function summarizeMatches(matches: PlayerMatch[]): MatchSummary {
  const wins = matches.filter((match) => outcomeKind(match) === 'win').length;
  const losses = matches.filter((match) => outcomeKind(match) === 'loss').length;
  const avgKills = average(matches.map((match) => match.player_kills));
  const avgDeaths = average(matches.map((match) => match.player_deaths));
  const avgAssists = average(matches.map((match) => match.player_assists));
  return {
    total: matches.length,
    wins,
    losses,
    neutral: matches.length - wins - losses,
    winrate: wins + losses ? wins / (wins + losses) : null,
    avgKills,
    avgDeaths,
    avgAssists,
    kda: (avgKills + avgAssists) / Math.max(1, avgDeaths),
    avgNetWorth: average(matches.map((match) => match.net_worth)),
    avgLastHits: average(matches.map((match) => match.last_hits)),
    avgDenies: average(matches.map((match) => match.denies)),
    avgDuration: average(matches.map((match) => match.match_duration_s)),
    avgLevel: average(matches.map((match) => match.hero_level)),
  };
}

export interface MatchFilters {
  mode: ModeCategory | 'all';
  heroId: number | 'all';
  result: 'all' | 'win' | 'loss';
}

export const DEFAULT_MATCH_FILTERS: MatchFilters = { mode: 'all', heroId: 'all', result: 'all' };

export function filterMatches(matches: PlayerMatch[], filters: MatchFilters): PlayerMatch[] {
  return matches.filter((match) => {
    if (filters.mode !== 'all' && modeCategory(match) !== filters.mode) return false;
    if (filters.heroId !== 'all' && match.hero_id !== filters.heroId) return false;
    if (filters.result !== 'all' && outcomeKind(match) !== filters.result) return false;
    return true;
  });
}

export function sortByNewest(matches: PlayerMatch[]): PlayerMatch[] {
  return [...matches].sort((a, b) => b.start_time - a.start_time);
}

/* ---------- Форма и рейтинг ---------- */

export function recentForm(history: PlayerMatch[], limit = 12): OutcomeKind[] {
  return sortByNewest(history)
    .slice(0, limit)
    .map((match) => outcomeKind(match));
}

export function currentStreak(history: PlayerMatch[]): { kind: 'win' | 'loss' | null; count: number } {
  let kind: 'win' | 'loss' | null = null;
  let count = 0;
  for (const match of sortByNewest(history)) {
    const outcome = outcomeKind(match);
    if (outcome === 'neutral') continue;
    if (kind === null) {
      kind = outcome;
      count = 1;
    } else if (outcome === kind) {
      count += 1;
    } else {
      break;
    }
  }
  return { kind, count };
}

export interface RatingPoint {
  matchId: number;
  startTime: number;
  heroId: number;
  delta: number;
  value: number;
  outcome: OutcomeKind;
}

export function buildRatingSeries(history: PlayerMatch[], limit = 40): RatingPoint[] {
  const ranked = [...history]
    .filter(
      (match) =>
        match.match_mode === 4 &&
        match.game_mode !== 4 &&
        typeof match.ranked_delta === 'number' &&
        match.ranked_delta !== 0,
    )
    .sort((a, b) => a.start_time - b.start_time)
    .slice(-limit);

  let total = 0;
  return ranked.map((match) => {
    const delta = match.ranked_delta as number;
    total += delta;
    return {
      matchId: match.match_id,
      startTime: match.start_time,
      heroId: match.hero_id,
      delta,
      value: total,
      outcome: outcomeKind(match),
    };
  });
}

/* ---------- Активность ---------- */

export const WEEKDAYS_SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
export const TIME_BUCKETS = ['00–04', '04–08', '08–12', '12–16', '16–20', '20–24'];

export interface Activity {
  cells: number[][];
  max: number;
  byMode: { category: ModeCategory; label: string; count: number }[];
}

export function buildActivity(history: PlayerMatch[]): Activity {
  const cells = Array.from({ length: 7 }, () => Array<number>(6).fill(0));
  for (const match of history) {
    const date = new Date(match.start_time * 1000);
    const weekday = (date.getDay() + 6) % 7;
    const bucket = Math.floor(date.getHours() / 4);
    cells[weekday][bucket] += 1;
  }
  const counts = new Map<ModeCategory, number>();
  for (const match of history) {
    const category = modeCategory(match);
    counts.set(category, (counts.get(category) ?? 0) + 1);
  }
  const order: ModeCategory[] = ['ranked', 'unranked', 'street_brawl', 'other'];
  return {
    cells,
    max: Math.max(1, ...cells.flat()),
    byMode: order
      .filter((category) => counts.has(category))
      .map((category) => ({
        category,
        label: MODE_CATEGORY_LABELS[category],
        count: counts.get(category) ?? 0,
      })),
  };
}

/* ---------- Регион ---------- */

export interface RegionSlice {
  region: string;
  matches: number;
  datacenters: { name: string; matches: number; clusters: number[] }[];
}

export interface RegionMonth {
  month: number;
  total: number;
  regions: RegionSlice[];
}

const UNKNOWN_REGION = 'unknown';

export function groupRegionHistory(history: RegionHistoryEntry[]): RegionMonth[] {
  const months = new Map<number, Map<string, Map<string, { matches: number; clusters: number[] }>>>();
  for (const entry of history) {
    const month = months.get(entry.month) ?? new Map();
    months.set(entry.month, month);
    const regionKey = entry.region ?? UNKNOWN_REGION;
    const region = month.get(regionKey) ?? new Map();
    month.set(regionKey, region);
    const dcKey = entry.datacenter || '—';
    const dc = region.get(dcKey) ?? { matches: 0, clusters: [] };
    dc.matches += entry.matches;
    if (!dc.clusters.includes(entry.cluster_id)) dc.clusters.push(entry.cluster_id);
    region.set(dcKey, dc);
  }

  return [...months.entries()]
    .map(([month, regionMap]) => {
      const regions: RegionSlice[] = [...regionMap.entries()]
        .map(([region, dcMap]) => {
          const datacenters = [...dcMap.entries()]
            .map(([name, value]) => ({ name, ...value }))
            .sort((a, b) => b.matches - a.matches);
          return {
            region,
            matches: datacenters.reduce((sum, dc) => sum + dc.matches, 0),
            datacenters,
          };
        })
        .sort((a, b) => b.matches - a.matches);
      return { month, total: regions.reduce((sum, region) => sum + region.matches, 0), regions };
    })
    .sort((a, b) => b.month - a.month);
}

const REGION_LABELS: Record<string, string> = {
  us_west: 'Запад США',
  us_east: 'Восток США',
  us_north_central: 'Север США',
  us_south_central: 'Юг США',
  us_southeast: 'Юго-восток США',
  us_southwest: 'Юго-запад США',
  eu_west: 'Западная Европа',
  eu_east: 'Восточная Европа',
  eu_north: 'Северная Европа',
  eu_south: 'Южная Европа',
  europe_west: 'Западная Европа',
  europe_east: 'Восточная Европа',
  russia: 'Россия',
  asia_east: 'Восточная Азия',
  asia_southeast: 'Юго-Восточная Азия',
  south_america: 'Южная Америка',
  oceania: 'Океания',
  australia: 'Австралия',
  india: 'Индия',
  japan: 'Япония',
  [UNKNOWN_REGION]: 'Регион не определён',
};

export function regionLabel(region: string | null | undefined): string {
  if (!region) return REGION_LABELS[UNKNOWN_REGION];
  if (REGION_LABELS[region]) return REGION_LABELS[region];
  return region
    .split('_')
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join(' ');
}

/* ---------- Активность и форма по дням ---------- */

export interface ActivityDay {
  dayStart: number;
  wins: number;
  losses: number;
  total: number;
}

function localDayStart(unixSeconds: number): number {
  const date = new Date(unixSeconds * 1000);
  date.setHours(0, 0, 0, 0);
  return Math.floor(date.getTime() / 1000);
}

function fillDay(map: Map<number, ActivityDay>, dayStart: number): ActivityDay {
  let day = map.get(dayStart);
  if (!day) {
    day = { dayStart, wins: 0, losses: 0, total: 0 };
    map.set(dayStart, day);
  }
  return day;
}

/** Последние `days` календарных дней (от старых к сегодняшнему) с победами и поражениями. */
export function lastDaysActivity(
  history: PlayerMatch[],
  days = 7,
  nowSec = Math.floor(Date.now() / 1000),
): ActivityDay[] {
  const today = localDayStart(nowSec);
  const map = new Map<number, ActivityDay>();
  for (let i = days - 1; i >= 0; i -= 1) fillDay(map, today - i * 86400);
  for (const match of history) {
    const dayStart = localDayStart(match.start_time);
    const day = map.get(dayStart);
    if (!day) continue;
    const outcome = outcomeKind(match);
    if (outcome === 'win') day.wins += 1;
    else if (outcome === 'loss') day.losses += 1;
    else continue;
    day.total += 1;
  }
  return [...map.values()].sort((a, b) => a.dayStart - b.dayStart);
}

/** Календарь текущего месяца: недели пн→вс, пустые клетки до/после месяца — null. */
export function activityMonth(
  history: PlayerMatch[],
  nowSec = Math.floor(Date.now() / 1000),
): { monthStart: number; weeks: (ActivityDay | null)[][]; total: number } {
  const today = new Date(nowSec * 1000);
  const year = today.getFullYear();
  const monthIndex = today.getMonth();
  const monthStart = Math.floor(new Date(year, monthIndex, 1).getTime() / 1000);
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const map = new Map<number, ActivityDay>();
  for (let date = 1; date <= daysInMonth; date += 1) {
    fillDay(map, Math.floor(new Date(year, monthIndex, date).getTime() / 1000));
  }
  let total = 0;
  for (const match of history) {
    const day = map.get(localDayStart(match.start_time));
    if (!day) continue;
    const outcome = outcomeKind(match);
    if (outcome === 'win') day.wins += 1;
    else if (outcome === 'loss') day.losses += 1;
    else continue;
    day.total += 1;
    total += 1;
  }
  const firstWeekday = (new Date(year, monthIndex, 1).getDay() + 6) % 7; // пн = 0
  const cells: (ActivityDay | null)[] = Array.from({ length: firstWeekday }, () => null);
  for (let date = 1; date <= daysInMonth; date += 1) {
    cells.push(map.get(Math.floor(new Date(year, monthIndex, date).getTime() / 1000))!);
  }
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, week) => cells.slice(week * 7, week * 7 + 7));
  return { monthStart, weeks, total };
}

/* ---------- Люди ---------- */

export interface PersonRow {
  accountId: number;
  matches: number;
  wins: number;
  winrate: number;
}

export function toPeopleRows(stats: (MateStats | EnemyStats)[]): PersonRow[] {
  return stats
    .map((item) => {
      const accountId = 'mate_id' in item ? item.mate_id : item.enemy_id;
      return {
        accountId,
        matches: item.matches_played,
        wins: item.wins,
        winrate: item.matches_played ? item.wins / item.matches_played : 0,
      };
    })
    .sort((a, b) => b.matches - a.matches || b.winrate - a.winrate);
}

export function profileDisplayName(profile: SteamProfile | null | undefined, accountId: number): string {
  return profile?.personaname?.trim() || `Игрок #${accountId}`;
}

export function activeForAccount(active: ActiveMatch | null, accountId: number) {
  if (!active) return null;
  const player = active.players.find((item) => item.account_id === accountId);
  return player ? { match: active, player } : null;
}

/* ---------- Разбор матча ---------- */

export interface BuildEntry {
  event: MatchItemEvent;
  meta: ItemMeta;
}

/**
 * В items[] лежат и прокачки способностей, и проданные предметы.
 * Финальная сборка — только предметы из каталога, которые не были проданы.
 */
export function finalBuild(player: Pick<MatchPlayer, 'items'>, catalog: ItemCatalog): BuildEntry[] {
  const seen = new Set<number>();
  return player.items
    .filter((event) => catalog[String(event.item_id)] && event.sold_time_s === 0)
    .sort((a, b) => a.game_time_s - b.game_time_s)
    .filter((event) => {
      if (seen.has(event.item_id)) return false;
      seen.add(event.item_id);
      return true;
    })
    .map((event) => ({ event, meta: catalog[String(event.item_id)] }));
}

export function teamTotals(players: MatchPlayer[], team: number) {
  const list = players.filter((player) => player.team === team);
  return {
    kills: list.reduce((sum, player) => sum + player.kills, 0),
    deaths: list.reduce((sum, player) => sum + player.deaths, 0),
    assists: list.reduce((sum, player) => sum + player.assists, 0),
    netWorth: list.reduce((sum, player) => sum + player.net_worth, 0),
  };
}

export function teamAverageNetWorthSeries(players: MatchPlayer[], team: number) {
  const series = players
    .filter((player) => player.team === team)
    .map((player) => player.stats.map((stat) => ({ t: stat.time_stamp_s, value: stat.net_worth })));
  if (!series.length) return [];
  const base = series[0];
  return base.map((point, index) => {
    const values = series.map((line) => line[index]?.value ?? 0);
    return { t: point.t, value: average(values) };
  });
}

export function kdaRatio(kills: number, deaths: number, assists: number): number {
  return (kills + assists) / Math.max(1, deaths);
}

export function heroPool(heroStats: HeroStats[], limit?: number): HeroStats[] {
  const sorted = [...heroStats].sort((a, b) => b.matches_played - a.matches_played || b.wins - a.wins);
  return limit ? sorted.slice(0, limit) : sorted;
}
