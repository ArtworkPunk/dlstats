import type { ActiveMatch, AnalyticsHeroStats, BadgeDistributionEntry, RankDistributionEntry } from '../types';
import { fmtDecimal, fmtInt, fmtPercent } from './format';

/* ---------- Пульс Арены: живые матчи ---------- */

export type LiveFilter = 'all' | 'ranked' | 'unranked' | 'street_brawl';

export const LIVE_FILTERS: { id: LiveFilter; label: string }[] = [
  { id: 'all', label: 'Все матчи' },
  { id: 'ranked', label: 'Ranked' },
  { id: 'unranked', label: 'Unranked' },
  { id: 'street_brawl', label: 'Street Brawl' },
];

export function liveNetWorth(match: ActiveMatch): [number, number] {
  const stats = match.team_stats ?? [];
  const team0 = stats.find((item) => item.team === 0)?.net_worth ?? match.net_worth_team_0 ?? 0;
  const team1 = stats.find((item) => item.team === 1)?.net_worth ?? match.net_worth_team_1 ?? 0;
  return [team0, team1];
}

/** Накал 0–100: чем ближе команды по душам, тем горячее матч. */
export function pulseScore(netWorth0: number, netWorth1: number): number {
  const total = netWorth0 + netWorth1;
  if (total <= 0) return 0;
  return Math.round((1 - Math.abs(netWorth0 - netWorth1) / total) * 100);
}

export function livePulse(match: ActiveMatch): number {
  const [team0, team1] = liveNetWorth(match);
  return pulseScore(team0, team1);
}

export function isStreetBrawl(
  match: Pick<ActiveMatch, 'game_mode' | 'game_mode_parsed'>,
): boolean {
  return match.game_mode === 4 || /StreetBrawl/i.test(match.game_mode_parsed ?? '');
}

export function liveMatchKind(
  match: Pick<ActiveMatch, 'game_mode' | 'game_mode_parsed' | 'match_mode' | 'match_mode_parsed'>,
): Exclude<LiveFilter, 'all'> | 'other' {
  if (isStreetBrawl(match)) return 'street_brawl';
  if (match.match_mode === 4 || /^ranked$/i.test((match.match_mode_parsed ?? '').trim())) return 'ranked';
  if (match.match_mode === 1 || /^unranked$/i.test((match.match_mode_parsed ?? '').trim())) return 'unranked';
  return 'other';
}

export function filterLiveMatches(matches: ActiveMatch[], filter: LiveFilter): ActiveMatch[] {
  return filter === 'all' ? matches : matches.filter((match) => liveMatchKind(match) === filter);
}

export function liveModeLabel(
  match: Pick<ActiveMatch, 'game_mode' | 'game_mode_parsed' | 'match_mode' | 'match_mode_parsed'>,
): string {
  if (isStreetBrawl(match)) return 'Street Brawl';
  if (match.match_mode_parsed) return match.match_mode_parsed;
  if (match.match_mode === 4) return 'Ranked';
  if (match.match_mode === 1) return 'Unranked';
  return match.game_mode_parsed?.replace(/^KECitadelGameMode/, '') || 'Deadlock';
}

const LIVE_REGION_LABELS: Record<string, string> = {
  europe: 'Европа',
  asia: 'Азия',
  namerica: 'Северная Америка',
  samerica: 'Южная Америка',
  oceania: 'Океания',
};

export function liveRegionLabel(region: string | null | undefined): string {
  if (!region) return 'Регион не определён';
  return LIVE_REGION_LABELS[region.toLowerCase()] ?? region.charAt(0).toUpperCase() + region.slice(1);
}

export function matchElapsedSeconds(
  match: Pick<ActiveMatch, 'start_time' | 'duration_s'>,
  nowSeconds: number,
): number | null {
  if (match.duration_s != null) return Math.max(0, match.duration_s);
  if (match.start_time == null) return null;
  return Math.max(0, nowSeconds - match.start_time);
}

export function brawlScore(match: ActiveMatch, team: number): number | null {
  const score = match.team_stats?.find((item) => item.team === team)?.brawl_score;
  return typeof score === 'number' ? score : null;
}

/* ---------- Мета Арены: глобальная статистика ---------- */

export interface HeroMetaRow {
  heroId: number;
  matches: number;
  wins: number;
  winrate: number;
  pickrate: number;
  kda: number;
  avgSouls: number;
  avgDamage: number;
}

export function buildHeroMeta(rows: AnalyticsHeroStats[]): HeroMetaRow[] {
  const totalMatches = rows.reduce((sum, row) => sum + row.matches, 0);
  return rows.map((row) => {
    const decided = row.wins + row.losses;
    const matches = Math.max(1, row.matches);
    return {
      heroId: row.hero_id,
      matches: row.matches,
      wins: row.wins,
      winrate: decided ? row.wins / decided : 0,
      pickrate: totalMatches ? row.matches / totalMatches : 0,
      kda: (row.total_kills + row.total_assists) / Math.max(1, row.total_deaths),
      avgSouls: row.total_net_worth / matches,
      avgDamage: row.total_player_damage / matches,
    };
  });
}

export interface RankShare {
  rank: number;
  players: number;
  share: number;
}

export function buildRankDistribution(entries: RankDistributionEntry[]): RankShare[] {
  const byRank = new Map<number, number>();
  for (const entry of entries) {
    byRank.set(entry.rank, (byRank.get(entry.rank) ?? 0) + entry.players);
  }
  const total = [...byRank.values()].reduce((sum, players) => sum + players, 0);
  return [...byRank.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([rank, players]) => ({ rank, players, share: total ? players / total : 0 }));
}

/* ---------- Рекорды героев и распределение бейджей ---------- */

export type HeroScoreboardMetric =
  | 'winrate'
  | 'avg_player_damage_per_match'
  | 'avg_net_worth_per_match'
  | 'avg_kills_per_match'
  | 'avg_assists_per_match'
  | 'avg_last_hits_per_match'
  | 'avg_hero_bullets_hit_per_match'
  | 'avg_permanent_buffs_per_match';

export const HERO_SCOREBOARDS: { id: HeroScoreboardMetric; label: string; format: 'percent' | 'decimal' | 'int' }[] = [
  { id: 'winrate', label: 'Винрейт', format: 'percent' },
  { id: 'avg_player_damage_per_match', label: 'Урон за матч', format: 'int' },
  { id: 'avg_net_worth_per_match', label: 'Души за матч', format: 'int' },
  { id: 'avg_kills_per_match', label: 'Убийства за матч', format: 'decimal' },
  { id: 'avg_assists_per_match', label: 'Помощь за матч', format: 'decimal' },
  { id: 'avg_last_hits_per_match', label: 'Добивания за матч', format: 'int' },
  { id: 'avg_hero_bullets_hit_per_match', label: 'Попадания пуль', format: 'int' },
  { id: 'avg_permanent_buffs_per_match', label: 'Постоянные баффы', format: 'decimal' },
];

export function formatScoreboardValue(metric: HeroScoreboardMetric, value: number): string {
  if (!Number.isFinite(value)) return '—';
  const format = HERO_SCOREBOARDS.find((item) => item.id === metric)?.format ?? 'decimal';
  if (format === 'percent') return fmtPercent(value, 1);
  if (format === 'int') return fmtInt(value);
  return fmtDecimal(value, 1);
}

export interface BadgeTierRow {
  tier: number;
  players: number;
  matches: number;
  share: number;
}

/** Схлопывает бейджи 11..116 в тиры 1..11; доля — по числу игроков. */
export function buildBadgeTierDistribution(entries: BadgeDistributionEntry[]): BadgeTierRow[] {
  const byTier = new Map<number, { players: number; matches: number }>();
  for (const entry of entries) {
    const tier = Math.floor(entry.badge_level / 10);
    const current = byTier.get(tier) ?? { players: 0, matches: 0 };
    current.players += entry.unique_players;
    current.matches += entry.total_matches;
    byTier.set(tier, current);
  }
  const totalPlayers = [...byTier.values()].reduce((sum, row) => sum + row.players, 0);
  return [...byTier.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([tier, row]) => ({
      tier,
      players: row.players,
      matches: row.matches,
      share: totalPlayers ? row.players / totalPlayers : 0,
    }));
}

/* ---------- Тир-листы по званиям ---------- */

export type MetaRankTier = 9 | 10 | 11;

export const META_RANK_FILTERS: { id: MetaRankTier; fallback: string }[] = [
  { id: 9, fallback: 'Фантом' },
  { id: 10, fallback: 'Владыка' },
  { id: 11, fallback: 'Этернус' },
];

/** bucket в avg_badge — это бейдж звания: 91–96 = 9-й тир, 101–106 = 10-й и т.д. */
export function badgeBucketTier(bucket: number): number {
  return bucket > 0 ? Math.floor(bucket / 10) : 0;
}

export function buildTierMeta(rows: AnalyticsHeroStats[], tier: MetaRankTier): HeroMetaRow[] {
  const aggregate = new Map<number, AnalyticsHeroStats>();
  for (const row of rows) {
    if (badgeBucketTier(row.bucket ?? 0) !== tier) continue;
    const current = aggregate.get(row.hero_id);
    if (!current) {
      aggregate.set(row.hero_id, { ...row, bucket: 0 });
      continue;
    }
    current.wins += row.wins;
    current.losses += row.losses;
    current.matches += row.matches;
    current.total_kills += row.total_kills;
    current.total_deaths += row.total_deaths;
    current.total_assists += row.total_assists;
    current.total_net_worth += row.total_net_worth;
    current.total_player_damage += row.total_player_damage;
  }
  return buildHeroMeta([...aggregate.values()]);
}

export interface HeroMove {
  heroId: number;
  delta: number;
  winrate: number;
  prevWinrate: number;
  matches: number;
}

export interface WeekMovers {
  risers: HeroMove[];
  fallers: HeroMove[];
  weekStart: number | null;
  prevStart: number | null;
}

/** Динамика героев: последняя неделя против предыдущей по недельным бакетам. */
export function buildWeekMovers(rows: AnalyticsHeroStats[], limit = 5, minMatches = 1000): WeekMovers {
  const buckets = [...new Set(rows.map((row) => row.bucket ?? 0).filter((bucket) => bucket > 0))].sort(
    (a, b) => a - b,
  );
  if (buckets.length < 2) return { risers: [], fallers: [], weekStart: null, prevStart: null };
  const prevStart = buckets[buckets.length - 2];
  const weekStart = buckets[buckets.length - 1];
  const agg = new Map<number, { curW: number; curL: number; prevW: number; prevL: number }>();
  for (const row of rows) {
    if (row.bucket !== weekStart && row.bucket !== prevStart) continue;
    const entry = agg.get(row.hero_id) ?? { curW: 0, curL: 0, prevW: 0, prevL: 0 };
    if (row.bucket === weekStart) {
      entry.curW += row.wins;
      entry.curL += row.losses;
    } else {
      entry.prevW += row.wins;
      entry.prevL += row.losses;
    }
    agg.set(row.hero_id, entry);
  }
  const moves: HeroMove[] = [];
  for (const [heroId, entry] of agg) {
    const curDecided = entry.curW + entry.curL;
    const prevDecided = entry.prevW + entry.prevL;
    if (curDecided < minMatches || prevDecided < minMatches) continue;
    const winrate = entry.curW / curDecided;
    const prevWinrate = entry.prevW / prevDecided;
    moves.push({ heroId, delta: winrate - prevWinrate, winrate, prevWinrate, matches: curDecided });
  }
  const risers = [...moves].sort((a, b) => b.delta - a.delta || b.matches - a.matches).slice(0, limit);
  const fallers = [...moves].sort((a, b) => a.delta - b.delta || b.matches - a.matches).slice(0, limit);
  return { risers, fallers, weekStart, prevStart };
}

export type TierLetter = 'S' | 'A' | 'B' | 'C';
export const TIER_LETTERS: TierLetter[] = ['S', 'A', 'B', 'C'];

/** Делит героев на тиры по винрейту относительно среднего в выборке. */
export function assignWinrateTiers(rows: HeroMetaRow[]): Record<TierLetter, HeroMetaRow[]> {
  const result: Record<TierLetter, HeroMetaRow[]> = { S: [], A: [], B: [], C: [] };
  if (rows.length === 0) return result;
  const totalMatches = rows.reduce((sum, row) => sum + row.matches, 0);
  const average = totalMatches
    ? rows.reduce((sum, row) => sum + row.winrate * row.matches, 0) / totalMatches
    : 0.5;
  const sorted = [...rows].sort((a, b) => b.winrate - a.winrate || b.matches - a.matches);
  for (const row of sorted) {
    const delta = row.winrate - average;
    const letter: TierLetter = delta >= 0.015 ? 'S' : delta >= 0.005 ? 'A' : delta >= -0.005 ? 'B' : 'C';
    result[letter].push(row);
  }
  return result;
}
