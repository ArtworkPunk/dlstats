import type { ActiveMatch, AnalyticsHeroStats, LiveUrl, RankDistributionEntry } from '../types';

/* ---------- Пульс Арены: живые матчи ---------- */

export type LiveFilter = 'all' | 'ranked' | 'street_brawl';

export const LIVE_FILTERS: { id: LiveFilter; label: string }[] = [
  { id: 'all', label: 'Все матчи' },
  { id: 'ranked', label: 'Ranked' },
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

export function spectateLink(
  match: Pick<ActiveMatch, 'lobby_id'>,
  live?: Pick<LiveUrl, 'lobby_id' | 'broadcast_url'> | null,
): { url: string; label: string } | null {
  const lobbyId = live?.lobby_id ?? match.lobby_id;
  if (lobbyId) return { url: `https://steamcommunity.com/broadcast/watch/${lobbyId}`, label: 'Смотреть в Steam' };
  if (live?.broadcast_url) return { url: live.broadcast_url, label: 'Открыть трансляцию' };
  return null;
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
