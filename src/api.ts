import type {
  AbilityMaxFirstStats,
  ActiveMatch,
  AnalyticsGameStats,
  AnalyticsHeroStats,
  BadgeDistributionEntry,
  BuildSearchResult,
  CrosshairSettings,
  EnemyStats,
  Hero,
  HeroAssetItem,
  HeroBanStats,
  HeroBuildStat,
  HeroCounterStat,
  HeroLeaderboardEntry,
  HeroScoreboardEntry,
  HeroStats,
  HeroSwapStats,
  HeroSynergyStat,
  ItemStat,
  ItemWpaStat,
  LiveUrl,
  MapMeta,
  PatchNote,
  MatchMetadata,
  MatchSnapshot,
  MateStats,
  PlayerBundle,
  PlayerMatch,
  PlayerMetricsBucket,
  PlayerRegion,
  Rank,
  RankDistributionEntry,
  RankResponse,
  SteamProfile,
} from './types';
import { accountIdToSteam64, parseSteamProfileXml } from './lib/account';
import { crosshairSettingsParams } from './lib/crosshair';
import { parseSteamCommunityXml, type SteamCommunityInfo } from './lib/dossier';

export const API_BASE = 'https://api.deadlock-api.com';

export class ApiError extends Error {
  status: number;

  constructor(message: string, status = 0) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(path: string, timeoutMs = 30000): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'TimeoutError') {
      throw new ApiError('Deadlock API не ответил вовремя. Попробуйте ещё раз.');
    }
    throw new ApiError('Не удалось связаться с Deadlock API. Проверьте соединение.');
  }

  if (!response.ok) {
    let detail = '';
    try {
      const body = await response.json();
      detail = body?.message || body?.error || body?.detail || '';
      if (typeof detail !== 'string') detail = '';
    } catch {
      // Тело ошибки не JSON — обойдёмся статусом.
    }
    if (response.status === 429) {
      throw new ApiError('Слишком много запросов к Deadlock API. Подождите немного и повторите.', 429);
    }
    if (response.status === 404) {
      throw new ApiError(detail || 'Данные не найдены.', 404);
    }
    throw new ApiError(detail || `Deadlock API вернул ошибку ${response.status}.`, response.status);
  }

  return (await response.json()) as T;
}

/* ---------- Справочники ---------- */

let heroesPromise: Promise<Hero[]> | null = null;
let ranksPromise: Promise<Rank[]> | null = null;

export function loadHeroes(): Promise<Hero[]> {
  heroesPromise ??= request<Hero[]>('/v1/assets/heroes?language=russian').catch((error) => {
    heroesPromise = null;
    throw error;
  });
  return heroesPromise;
}

export function loadRanks(): Promise<Rank[]> {
  ranksPromise ??= request<Rank[]>('/v1/assets/ranks?language=russian').catch((error) => {
    ranksPromise = null;
    throw error;
  });
  return ranksPromise;
}

let mapMetaPromise: Promise<MapMeta> | null = null;

export function getMapMeta(): Promise<MapMeta> {
  mapMetaPromise ??= request<MapMeta>('/v1/assets/map', 30000).catch((error) => {
    mapMetaPromise = null;
    throw error;
  });
  return mapMetaPromise;
}

/* ---------- Игроки ---------- */

export function searchSteam(query: string, limit = 8, includeInactive = false): Promise<SteamProfile[]> {
  const params = new URLSearchParams({
    search_query: query,
    limit: String(limit),
    min_matches_played_last_30d: includeInactive ? '0' : '5',
  });
  return request<SteamProfile[]>(`/v1/players/steam-search?${params}`);
}

// Steam Community не отдаёт CORS-заголовки, поэтому XML профиля читаем через публичные CORS-прокси.
const STEAM_XML_PROXIES = [
  (target: string) => `https://cors.red/${target}`,
  (target: string) => `https://api.allorigins.win/raw?url=${encodeURIComponent(target)}`,
];

export async function resolveSteamVanity(vanity: string): Promise<number> {
  const target = `https://steamcommunity.com/id/${encodeURIComponent(vanity)}/?xml=1`;
  for (const proxy of STEAM_XML_PROXIES) {
    try {
      const response = await fetch(proxy(target), { signal: AbortSignal.timeout(9000) });
      if (!response.ok) continue;
      const xml = await response.text();
      const accountId = parseSteamProfileXml(xml);
      if (accountId != null) return accountId;
      if (/could not be found/i.test(xml)) {
        throw new ApiError('Профиль Steam с таким адресом не найден. Проверьте ссылку или вставьте SteamID.', 404);
      }
    } catch (error) {
      if (error instanceof ApiError) throw error;
      // Прокси не ответил — пробуем следующий.
    }
  }
  throw new ApiError('Не удалось открыть профиль Steam по этой ссылке. Попробуйте вставить SteamID64 или найти по нику.');
}

export async function getSteamProfiles(accountIds: number[]): Promise<SteamProfile[]> {
  const unique = [...new Set(accountIds)].filter((id) => Number.isFinite(id) && id > 0);
  if (!unique.length) return [];
  const profiles: SteamProfile[] = [];
  // API принимает до 1000 id за раз; режем с запасом, чтобы не упереться в длину URL.
  for (let index = 0; index < unique.length; index += 100) {
    const chunk = unique.slice(index, index + 100);
    const params = new URLSearchParams({ account_ids: chunk.join(',') });
    profiles.push(...(await request<SteamProfile[]>(`/v1/players/steam?${params}`)));
  }
  return profiles;
}

const steamCommunityCache = new Map<number, Promise<SteamCommunityInfo | null>>();

/** Публичный XML Steam только для проверяемого аккаунта — друзей через прокси не читаем. */
export function getSteamCommunityInfo(accountId: number): Promise<SteamCommunityInfo | null> {
  const cached = steamCommunityCache.get(accountId);
  if (cached) return cached;
  const promise = (async (): Promise<SteamCommunityInfo | null> => {
    const target = `https://steamcommunity.com/profiles/${accountIdToSteam64(accountId)}/?xml=1`;
    for (const proxy of STEAM_XML_PROXIES) {
      try {
        const response = await fetch(proxy(target), { signal: AbortSignal.timeout(9000) });
        if (!response.ok) continue;
        const xml = await response.text();
        if (!/<profile[\s>]/i.test(xml)) continue;
        return parseSteamCommunityXml(xml);
      } catch {
        // Прокси не ответил — пробуем следующий.
      }
    }
    return null;
  })();
  steamCommunityCache.set(accountId, promise);
  promise.then(
    (value) => {
      if (!value) steamCommunityCache.delete(accountId);
    },
    () => steamCommunityCache.delete(accountId),
  );
  return promise;
}

export async function getPlayerBundle(accountId: number): Promise<PlayerBundle> {
  const core = [
    ['Профиль Steam', getSteamProfiles([accountId]).then((items) => items[0] ?? null)],
    ['История матчей', request<PlayerMatch[]>(`/v1/players/${accountId}/match-history`)],
    ['Рейтинг', request<RankResponse>(`/v1/players/${accountId}/rank`)],
  ] as const;

  const secondary = [
    ['Регион', request<PlayerRegion>(`/v1/players/${accountId}/region`)],
    [
      'Статистика героев',
      request<HeroStats[]>(
        `/v1/players/hero-stats?account_ids=${accountId}&game_mode=normal,street_brawl`,
      ),
    ],
    ['Напарники', request<MateStats[]>(`/v1/players/${accountId}/mate-stats`)],
    ['Противники', request<EnemyStats[]>(`/v1/players/${accountId}/enemy-stats`)],
    ['Активные матчи', request<ActiveMatch[]>(`/v1/matches/active?account_id=${accountId}`)],
  ] as const;

  const [coreResults, secondaryResults] = await Promise.all([
    Promise.allSettled(core.map(([, promise]) => promise)),
    Promise.allSettled(secondary.map(([, promise]) => promise)),
  ]);

  const failed: string[] = [];
  core.forEach(([label], index) => {
    if (coreResults[index].status === 'rejected') failed.push(label);
  });
  secondary.forEach(([label], index) => {
    if (secondaryResults[index].status === 'rejected') failed.push(label);
  });

  const coreFailed = coreResults.filter((result) => result.status === 'rejected').length;
  if (coreFailed === core.length) {
    const first = coreResults[0] as PromiseRejectedResult;
    throw first.reason instanceof Error
      ? first.reason
      : new ApiError('Не удалось загрузить данные игрока.');
  }

  const value = <T,>(results: PromiseSettledResult<unknown>[], index: number, fallback: T): T =>
    results[index].status === 'fulfilled' ? (results[index].value as T) : fallback;

  const activeMatches = value<ActiveMatch[]>(secondaryResults, 4, []);
  const active =
    activeMatches.find((match) => match.players.some((player) => player.account_id === accountId)) ?? null;

  return {
    accountId,
    profile: value<SteamProfile | null>(coreResults, 0, null),
    history: value<PlayerMatch[]>(coreResults, 1, []),
    rank: value<RankResponse | null>(coreResults, 2, null),
    region: value<PlayerRegion | null>(secondaryResults, 0, null),
    heroStats: value<HeroStats[]>(secondaryResults, 1, []),
    mates: value<MateStats[]>(secondaryResults, 2, []),
    enemies: value<EnemyStats[]>(secondaryResults, 3, []),
    active,
    failed,
  };
}

const samePartyCache = new Map<number, Promise<MateStats[]>>();

/** Только напарники, с которыми аккаунт реально играл в одной пати (same_party=true). */
export function getSamePartyMates(accountId: number): Promise<MateStats[]> {
  const cached = samePartyCache.get(accountId);
  if (cached) return cached;
  const promise = request<MateStats[]>(`/v1/players/${accountId}/mate-stats?same_party=true`).catch((error) => {
    samePartyCache.delete(accountId);
    throw error;
  });
  samePartyCache.set(accountId, promise);
  return promise;
}

/* ---------- Матчи ---------- */

const matchMetadataCache = new Map<number, Promise<MatchMetadata>>();

export function getMatchMetadata(matchId: number): Promise<MatchMetadata> {
  const cached = matchMetadataCache.get(matchId);
  if (cached) return cached;
  const promise = request<MatchMetadata>(`/v1/matches/${matchId}/metadata`, 45000).catch((error) => {
    matchMetadataCache.delete(matchId);
    throw error;
  });
  matchMetadataCache.set(matchId, promise);
  return promise;
}

/** Проверяет, существует ли завершённый матч с таким ID (для поиска по ID матча). */
export async function matchExists(matchId: number): Promise<boolean> {
  try {
    const metadata = await getMatchMetadata(matchId);
    return (metadata?.match_info?.players?.length ?? 0) > 0;
  } catch {
    return false;
  }
}

export function getActiveMatches(accountId?: number): Promise<ActiveMatch[]> {
  const query = accountId != null ? `?account_id=${accountId}` : '';
  return request<ActiveMatch[]>(`/v1/matches/active${query}`, 20000);
}

export function getLiveUrls(): Promise<LiveUrl[]> {
  return request<LiveUrl[]>('/v1/matches/live/urls', 15000);
}

/* ---------- Аналитика ---------- */

let heroMetaPromise: Promise<AnalyticsHeroStats[]> | null = null;

export function getHeroMetaStats(): Promise<AnalyticsHeroStats[]> {
  heroMetaPromise ??= request<AnalyticsHeroStats[]>('/v1/analytics/hero-stats?bucket=no_bucket', 45000).catch(
    (error) => {
      heroMetaPromise = null;
      throw error;
    },
  );
  return heroMetaPromise;
}

let heroBadgePromise: Promise<AnalyticsHeroStats[]> | null = null;

export function getHeroBadgeStats(): Promise<AnalyticsHeroStats[]> {
  heroBadgePromise ??= request<AnalyticsHeroStats[]>('/v1/analytics/hero-stats?bucket=avg_badge', 45000).catch(
    (error) => {
      heroBadgePromise = null;
      throw error;
    },
  );
  return heroBadgePromise;
}

export function getRankDistribution(): Promise<RankDistributionEntry[]> {
  return request<RankDistributionEntry[]>('/v1/players/rank/distribution', 45000);
}

/* ---------- Патчи ---------- */

let patchesPromise: Promise<PatchNote[]> | null = null;

export function getPatches(): Promise<PatchNote[]> {
  patchesPromise ??= request<PatchNote[]>('/v2/patches', 30000).catch((error) => {
    patchesPromise = null;
    throw error;
  });
  return patchesPromise;
}

/* ---------- Лёгкие метаданные матчей для истории ---------- */

const snapshotCache = new Map<number, MatchSnapshot>();

export async function getMatchSnapshots(matchIds: number[]): Promise<MatchSnapshot[]> {
  const missing = [...new Set(matchIds)].filter(
    (id) => Number.isFinite(id) && id > 0 && !snapshotCache.has(id),
  );
  if (!missing.length) return matchIds.map((id) => snapshotCache.get(id)).filter((item): item is MatchSnapshot => Boolean(item));
  const collected: MatchSnapshot[] = [];
  for (let index = 0; index < missing.length; index += 10) {
    const chunk = missing.slice(index, index + 10);
    const params = new URLSearchParams({
      match_ids: chunk.join(','),
      include_info: 'true',
      include_player_items: 'true',
      limit: String(chunk.length),
    });
    const list = await request<MatchSnapshot[]>(`/v1/matches/metadata?${params}`, 45000);
    for (const item of list) snapshotCache.set(item.match_id, item);
    collected.push(...list);
  }
  return collected;
}

/* ---------- Недельная и геройская аналитика ---------- */

let heroWeeklyPromise: Promise<AnalyticsHeroStats[]> | null = null;

export function getHeroWeeklyStats(): Promise<AnalyticsHeroStats[]> {
  heroWeeklyPromise ??= request<AnalyticsHeroStats[]>('/v1/analytics/hero-stats?bucket=start_time_week', 45000).catch(
    (error) => {
      heroWeeklyPromise = null;
      throw error;
    },
  );
  return heroWeeklyPromise;
}

const heroItemStatsCache = new Map<number, Promise<ItemStat[]>>();

export function getHeroItemStats(heroId: number): Promise<ItemStat[]> {
  const cached = heroItemStatsCache.get(heroId);
  if (cached) return cached;
  const promise = request<ItemStat[]>(`/v1/analytics/item-stats?bucket=hero&hero_ids=${heroId}`, 45000).catch(
    (error) => {
      heroItemStatsCache.delete(heroId);
      throw error;
    },
  );
  heroItemStatsCache.set(heroId, promise);
  return promise;
}

/* ---------- Предметы и сборки ---------- */

let itemStatsPromise: Promise<ItemStat[]> | null = null;

export function getItemStats(): Promise<ItemStat[]> {
  itemStatsPromise ??= request<ItemStat[]>('/v1/analytics/item-stats', 45000).catch((error) => {
    itemStatsPromise = null;
    throw error;
  });
  return itemStatsPromise;
}

const buildStatsCache = new Map<number, Promise<HeroBuildStat[]>>();

/** Статистика сборок героя только среди игроков Фантом+; кэшируется на сессию. */
export function getHeroBuildStats(heroId: number, minBadge = 91): Promise<HeroBuildStat[]> {
  const cached = buildStatsCache.get(heroId);
  if (cached) return cached;
  const params = new URLSearchParams({
    hero_ids: String(heroId),
    min_average_badge: String(minBadge),
    min_matches: '20',
    include_performance: 'true',
  });
  const promise = request<HeroBuildStat[]>(`/v1/analytics/hero-build-stats?${params}`, 60000).catch(
    (error) => {
      buildStatsCache.delete(heroId);
      throw error;
    },
  );
  buildStatsCache.set(heroId, promise);
  return promise;
}

const heroBuildCache = new Map<string, Promise<BuildSearchResult>>();

export function getHeroBuild(heroId: number, buildId: number): Promise<BuildSearchResult> {
  const key = `${heroId}:${buildId}`;
  const cached = heroBuildCache.get(key);
  if (cached) return cached;
  const promise = request<BuildSearchResult>(`/v1/builds/${heroId}/${buildId}`, 30000).catch(
    (error) => {
      heroBuildCache.delete(key);
      throw error;
    },
  );
  heroBuildCache.set(key, promise);
  return promise;
}

/** Запасной вариант, если у героя нет статистики сборок: популярные публичные сборки. */
export function searchHeroBuilds(heroId: number): Promise<BuildSearchResult[]> {
  const params = new URLSearchParams({
    hero_id: String(heroId),
    only_latest: 'true',
    limit: '12',
    sort_by: 'weekly_favorites',
    sort_direction: 'desc',
  });
  return request<BuildSearchResult[]>(`/v1/builds?${params}`, 30000);
}

/* ---------- Герои: справочник, способности, матчапы, лидерборд ---------- */

const assetItemCache = new Map<string, Promise<HeroAssetItem | null>>();

export function getAssetItem(className: string): Promise<HeroAssetItem | null> {
  const cached = assetItemCache.get(className);
  if (cached) return cached;
  const promise = request<HeroAssetItem>(`/v1/assets/items/${encodeURIComponent(className)}?language=russian`, 30000).catch(
    () => null,
  );
  assetItemCache.set(className, promise);
  return promise;
}

/** Способности и оружие героя по class_name из ассета героя. */
export async function getHeroAbilities(hero: Hero): Promise<HeroAssetItem[]> {
  const names = ['signature1', 'signature2', 'signature3', 'signature4', 'weapon_primary']
    .map((key) => hero.items?.[key])
    .filter((value): value is string => Boolean(value));
  const items = await Promise.all(names.map((name) => getAssetItem(name)));
  return items.filter((item): item is HeroAssetItem => Boolean(item));
}

let heroCountersPromise: Promise<HeroCounterStat[]> | null = null;

export function getHeroCounterStats(): Promise<HeroCounterStat[]> {
  heroCountersPromise ??= request<HeroCounterStat[]>('/v1/analytics/hero-counter-stats', 60000).catch((error) => {
    heroCountersPromise = null;
    throw error;
  });
  return heroCountersPromise;
}

let heroSynergiesPromise: Promise<HeroSynergyStat[]> | null = null;

export function getHeroSynergyStats(): Promise<HeroSynergyStat[]> {
  heroSynergiesPromise ??= request<HeroSynergyStat[]>('/v1/analytics/hero-synergy-stats', 60000).catch((error) => {
    heroSynergiesPromise = null;
    throw error;
  });
  return heroSynergiesPromise;
}

const leaderboardCache = new Map<string, Promise<HeroLeaderboardEntry[]>>();

export function getHeroLeaderboard(heroId: number, region: string): Promise<HeroLeaderboardEntry[]> {
  const key = `${region}:${heroId}`;
  const cached = leaderboardCache.get(key);
  if (cached) return cached;
  const promise = request<{ entries: HeroLeaderboardEntry[] }>(`/v1/leaderboard/${region}/${heroId}`, 30000)
    .then((data) => data.entries ?? [])
    .catch((error) => {
      leaderboardCache.delete(key);
      throw error;
    });
  leaderboardCache.set(key, promise);
  return promise;
}

/* ---------- Расширенная аналитика: герои, мета, предметы, перцентили ---------- */

const abilityMaxFirstCache = new Map<string, Promise<AbilityMaxFirstStats[]>>();

export function getAbilityMaxFirstStats(
  heroId: number,
  gameMode: 'normal' | 'street_brawl' = 'normal',
): Promise<AbilityMaxFirstStats[]> {
  const key = `${heroId}:${gameMode}`;
  const cached = abilityMaxFirstCache.get(key);
  if (cached) return cached;
  const params = new URLSearchParams({ hero_id: String(heroId), game_mode: gameMode });
  const promise = request<AbilityMaxFirstStats[]>(`/v1/analytics/ability-max-first-stats?${params}`).catch(
    (error) => {
      abilityMaxFirstCache.delete(key);
      throw error;
    },
  );
  abilityMaxFirstCache.set(key, promise);
  return promise;
}

let heroBanStatsPromise: Promise<HeroBanStats[]> | null = null;

export function getHeroBanStats(): Promise<HeroBanStats[]> {
  heroBanStatsPromise ??= request<HeroBanStats[]>('/v1/analytics/hero-ban-stats?bucket=no_bucket').catch(
    (error) => {
      heroBanStatsPromise = null;
      throw error;
    },
  );
  return heroBanStatsPromise;
}

let heroSwapStatsPromise: Promise<HeroSwapStats[]> | null = null;

export function getHeroSwapStats(): Promise<HeroSwapStats[]> {
  heroSwapStatsPromise ??= request<HeroSwapStats[]>('/v1/analytics/hero-swap-stats?bucket=no_bucket').catch(
    (error) => {
      heroSwapStatsPromise = null;
      throw error;
    },
  );
  return heroSwapStatsPromise;
}

const heroFilteredStatsCache = new Map<string, Promise<AnalyticsHeroStats[]>>();

export interface HeroFilteredStatsQuery {
  gameMode: 'normal' | 'street_brawl';
  minBadge?: number;
  minDurationS?: number;
  maxDurationS?: number;
}

export function getHeroStatsFiltered(query: HeroFilteredStatsQuery): Promise<AnalyticsHeroStats[]> {
  const params = new URLSearchParams({ game_mode: query.gameMode });
  if (query.minBadge != null) params.set('min_average_badge', String(query.minBadge));
  if (query.minDurationS != null) params.set('min_duration_s', String(query.minDurationS));
  if (query.maxDurationS != null) params.set('max_duration_s', String(query.maxDurationS));
  const key = params.toString();
  const cached = heroFilteredStatsCache.get(key);
  if (cached) return cached;
  const promise = request<AnalyticsHeroStats[]>(`/v1/analytics/hero-stats?${key}`, 45000).catch((error) => {
    heroFilteredStatsCache.delete(key);
    throw error;
  });
  heroFilteredStatsCache.set(key, promise);
  return promise;
}

let gameStatsPromise: Promise<AnalyticsGameStats[]> | null = null;

export function getGameStats(): Promise<AnalyticsGameStats[]> {
  gameStatsPromise ??= request<AnalyticsGameStats[]>('/v1/analytics/game-stats?bucket=no_bucket').catch((error) => {
    gameStatsPromise = null;
    throw error;
  });
  return gameStatsPromise;
}

const heroScoreboardCache = new Map<string, Promise<HeroScoreboardEntry[]>>();

export function getHeroScoreboard(sortBy: string): Promise<HeroScoreboardEntry[]> {
  const cached = heroScoreboardCache.get(sortBy);
  if (cached) return cached;
  const params = new URLSearchParams({ sort_by: sortBy, sort_direction: 'desc' });
  const promise = request<HeroScoreboardEntry[]>(`/v1/analytics/scoreboards/heroes?${params}`).catch(
    (error) => {
      heroScoreboardCache.delete(sortBy);
      throw error;
    },
  );
  heroScoreboardCache.set(sortBy, promise);
  return promise;
}

let badgeDistributionPromise: Promise<BadgeDistributionEntry[]> | null = null;

export function getBadgeDistribution(): Promise<BadgeDistributionEntry[]> {
  badgeDistributionPromise ??= request<BadgeDistributionEntry[]>('/v1/analytics/badge-distribution').catch(
    (error) => {
      badgeDistributionPromise = null;
      throw error;
    },
  );
  return badgeDistributionPromise;
}

let itemWpaPromise: Promise<ItemWpaStat[]> | null = null;

/** Экспериментальный эндпоинт: ответ может меняться, запрос долгий — вызываем только по требованию. */
export function getItemWpaStats(): Promise<ItemWpaStat[]> {
  itemWpaPromise ??= request<ItemWpaStat[]>('/v1/analytics/item-wpa-stats', 45000).catch((error) => {
    itemWpaPromise = null;
    throw error;
  });
  return itemWpaPromise;
}

const heroMetricsCache = new Map<number, Promise<PlayerMetricsBucket | null>>();

export function getHeroMetricDistribution(heroId: number): Promise<PlayerMetricsBucket | null> {
  const cached = heroMetricsCache.get(heroId);
  if (cached) return cached;
  const params = new URLSearchParams({
    bucket: 'hero',
    hero_ids: String(heroId),
    game_mode: 'normal,street_brawl',
  });
  const promise = request<PlayerMetricsBucket[]>(`/v1/analytics/player-stats/metrics?${params}`, 45000)
    .then((list) => list.find((item) => item.bucket === heroId) ?? list[0] ?? null)
    .catch((error) => {
      heroMetricsCache.delete(heroId);
      throw error;
    });
  heroMetricsCache.set(heroId, promise);
  return promise;
}

/* ---------- Прицелы ---------- */

const crosshairDecodeCache = new Map<string, Promise<CrosshairSettings>>();

export function getCrosshairSettingsFromCode(code: string): Promise<CrosshairSettings> {
  const key = code.trim();
  const cached = crosshairDecodeCache.get(key);
  if (cached) return cached;
  const params = new URLSearchParams({ code: key });
  const promise = request<CrosshairSettings>(`/v1/crosshair/code/settings?${params}`, 15000).catch((error) => {
    crosshairDecodeCache.delete(key);
    throw error;
  });
  crosshairDecodeCache.set(key, promise);
  return promise;
}

const crosshairCodeCache = new Map<string, Promise<string>>();

export function getCrosshairCode(settings: CrosshairSettings): Promise<string> {
  const params = crosshairSettingsParams(settings);
  const key = params.toString();
  const cached = crosshairCodeCache.get(key);
  if (cached) return cached;
  const promise = request<{ code: string }>(`/v1/crosshair/settings/code?${params}`, 15000)
    .then((data) => data.code)
    .catch((error) => {
      crosshairCodeCache.delete(key);
      throw error;
    });
  crosshairCodeCache.set(key, promise);
  return promise;
}

export function getCrosshairImageUrl(
  settings: CrosshairSettings,
  screenHeight: number,
  scale = 4,
): string {
  const params = crosshairSettingsParams(settings);
  params.set('screen_height', String(screenHeight));
  params.set('scale', String(scale));
  return `${API_BASE}/v1/crosshair/settings/image?${params}`;
}
