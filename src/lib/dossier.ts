import {
  TIME_BUCKETS,
  WEEKDAYS_SHORT,
  modeCategory,
  MODE_CATEGORY_LABELS,
  outcomeKind,
  sortByNewest,
  currentStreak,
  type ModeCategory,
} from './account';
import { fmtInt, fmtKda, fmtMatches, fmtPercent, rankName } from './format';
import type {
  AnalyticsHeroStats,
  HeroStats,
  PlayerMatch,
  Rank,
  RankResponse,
  SteamProfile,
} from '../types';

/* ---------- Публичный XML Steam Community ---------- */

export interface SteamCommunityInfo {
  memberSince: string | null;
  vacBanned: boolean;
  tradeBanState: string | null;
  limitedAccount: boolean;
}

function xmlTag(xml: string, tag: string): string {
  const match = xml.match(new RegExp(`<${tag}>([\\s\\S]*?)<\\/${tag}>`));
  if (!match) return '';
  return match[1]
    .replace(/<!\[CDATA\[/g, '')
    .replace(/\]\]>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

/** Разбирает только те поля XML, которые реально нужны для досье. */
export function parseSteamCommunityXml(xml: string): SteamCommunityInfo {
  const memberSince = xmlTag(xml, 'memberSince');
  const tradeBan = xmlTag(xml, 'tradeBanState');
  return {
    memberSince: memberSince || null,
    vacBanned: xmlTag(xml, 'vacBanned') === '1',
    tradeBanState: tradeBan && tradeBan.toLowerCase() !== 'none' ? tradeBan : null,
    limitedAccount: xmlTag(xml, 'isLimitedAccount') === '1',
  };
}

/* ---------- Скилл против среднего по герою ---------- */

export interface HeroSkillRow {
  heroId: number;
  heroName: string;
  matches: number;
  winrate: number;
  kda: number;
  damagePerMatch: number;
  accuracy: number;
  networthPerMatch: number;
  lastHitsPerMatch: number;
  baselineWinrate: number | null;
  baselineKda: number | null;
  baselineDamagePerMatch: number | null;
  baselineAccuracy: number | null;
  baselineNetworthPerMatch: number | null;
  baselineLastHitsPerMatch: number | null;
  damageRatio: number | null;
  kdaRatio: number | null;
  accuracyRatio: number | null;
  verdict: 'above' | 'near' | 'below' | 'unknown';
}

export function buildHeroSkillRows(
  heroStats: HeroStats[],
  heroMeta: AnalyticsHeroStats[],
  limit = 6,
  heroName: (heroId: number) => string = (heroId) => `Герой #${heroId}`,
): HeroSkillRow[] {
  const baseline = new Map(heroMeta.map((item) => [item.hero_id, item]));
  return [...heroStats]
    .filter((item) => item.matches_played > 0)
    .sort((a, b) => b.matches_played - a.matches_played)
    .slice(0, limit)
    .map((item) => {
      const matches = item.matches_played;
      const winrate = item.wins / matches;
      const kda = (item.kills + item.assists) / Math.max(1, item.deaths);
      const damagePerMatch = item.total_player_damage / matches;
      const minutes = item.time_played / 60;
      const accuracy = item.accuracy;
      const networthPerMatch = minutes > 0 ? (item.networth_per_min * minutes) / matches : 0;
      const lastHitsPerMatch = minutes > 0 ? (item.last_hits_per_min * minutes) / matches : 0;
      const base = baseline.get(item.hero_id);
      let baselineWinrate: number | null = null;
      let baselineKda: number | null = null;
      let baselineDamagePerMatch: number | null = null;
      let baselineAccuracy: number | null = null;
      let baselineNetworthPerMatch: number | null = null;
      let baselineLastHitsPerMatch: number | null = null;
      if (base && base.matches > 0) {
        baselineWinrate = base.wins / base.matches;
        baselineKda = (base.total_kills + base.total_assists) / Math.max(1, base.total_deaths);
        baselineDamagePerMatch = base.total_player_damage / base.matches;
        const shots = base.total_shots_hit + base.total_shots_missed;
        baselineAccuracy = shots > 0 ? base.total_shots_hit / shots : null;
        baselineNetworthPerMatch = base.total_net_worth / base.matches;
        baselineLastHitsPerMatch = base.total_last_hits / base.matches;
      }
      const damageRatio = baselineDamagePerMatch ? damagePerMatch / baselineDamagePerMatch : null;
      const kdaRatio = baselineKda ? kda / baselineKda : null;
      const accuracyRatio = baselineAccuracy ? accuracy / baselineAccuracy : null;
      let verdict: HeroSkillRow['verdict'] = 'unknown';
      if (damageRatio != null && kdaRatio != null) {
        if (damageRatio >= 1.12 && kdaRatio >= 1.12) verdict = 'above';
        else if (damageRatio <= 0.9 && kdaRatio <= 0.9) verdict = 'below';
        else verdict = 'near';
      }
      return {
        heroId: item.hero_id,
        heroName: heroName(item.hero_id),
        matches,
        winrate,
        kda,
        damagePerMatch,
        accuracy,
        networthPerMatch,
        lastHitsPerMatch,
        baselineWinrate,
        baselineKda,
        baselineDamagePerMatch,
        baselineAccuracy,
        baselineNetworthPerMatch,
        baselineLastHitsPerMatch,
        damageRatio,
        kdaRatio,
        accuracyRatio,
        verdict,
      };
    });
}

/* ---------- Архетип для карточки бойца ---------- */

/** Средняя точность по всем героям: взвешена по времени в игре, чтобы редкие герои не перевешивали. */
export function averageAccuracy(heroStats: HeroStats[]): number | null {
  const relevant = heroStats.filter(
    (item) => item.matches_played > 0 && item.time_played > 0 && Number.isFinite(item.accuracy),
  );
  const totalTime = relevant.reduce((sum, item) => sum + item.time_played, 0);
  if (!totalTime) return null;
  return relevant.reduce((sum, item) => sum + item.accuracy * item.time_played, 0) / totalTime;
}

export interface FighterArchetype {
  key: string;
  title: string;
  description: string;
  matches: number;
  winrate: number | null;
  kda: number;
  damagePerMin: number;
  networthPerMin: number;
  accuracy: number;
  critShotRate: number;
  lastHitsPerMin: number;
  objDamagePerMin: number;
  damageTakenPerMin: number;
  assistsShare: number;
  deathsPerMatch: number;
}

export function buildArchetype(heroStats: HeroStats[]): FighterArchetype | null {
  const matches = heroStats.reduce((sum, item) => sum + item.matches_played, 0);
  const timePlayed = heroStats.reduce((sum, item) => sum + item.time_played, 0);
  if (!matches || !timePlayed) return null;

  const wins = heroStats.reduce((sum, item) => sum + item.wins, 0);
  const kills = heroStats.reduce((sum, item) => sum + item.kills, 0);
  const deaths = heroStats.reduce((sum, item) => sum + item.deaths, 0);
  const assists = heroStats.reduce((sum, item) => sum + item.assists, 0);
  const damage = heroStats.reduce((sum, item) => sum + item.total_player_damage, 0);
  const weighted = (pick: (item: HeroStats) => number) =>
    heroStats.reduce((sum, item) => sum + pick(item) * item.time_played, 0) / timePlayed;

  const minutes = timePlayed / 60;
  const metrics = {
    matches,
    winrate: wins / matches,
    kda: (kills + assists) / Math.max(1, deaths),
    damagePerMin: damage / minutes,
    networthPerMin: weighted((item) => item.networth_per_min),
    accuracy: weighted((item) => item.accuracy),
    critShotRate: weighted((item) => item.crit_shot_rate),
    lastHitsPerMin: weighted((item) => item.last_hits_per_min),
    objDamagePerMin: weighted((item) => item.obj_damage_per_min),
    damageTakenPerMin: weighted((item) => item.damage_taken_per_min),
    assistsShare: kills + assists > 0 ? assists / (kills + assists) : 0,
    deathsPerMatch: deaths / matches,
  };
  const wr = fmtPercent(metrics.winrate);
  const dpm = fmtInt(metrics.damagePerMin);

  let key = 'universal';
  let title = 'Универсальный боец';
  let description = `Сбалансированный профиль: ${dpm} урона в минуту, KDA ${fmtKda(metrics.kda)}, винрейт ${wr}.`;
  if (metrics.damagePerMin >= 1000) {
    key = 'striker';
    title = 'Каратель';
    description = `Наносит ${dpm} урона в минуту. Профиль строится на давлении и размене уроном.`;
  } else if (metrics.assistsShare >= 0.55) {
    key = 'coordinator';
    title = 'Координатор';
    description = `Доля ассистов — ${fmtPercent(metrics.assistsShare)} от убийств и ассистов: чаще помогает команде, чем добивает сам.`;
  } else if (metrics.networthPerMin >= 1150) {
    key = 'farmer';
    title = 'Фарм-машина';
    description = `Доход — ${fmtInt(metrics.networthPerMin)} душ в минуту при ${dpm} урона в минуту: делает ставку на экономику.`;
  } else if (metrics.deathsPerMatch <= 4.2 && metrics.winrate >= 0.5) {
    key = 'tactician';
    title = 'Аккуратный тактик';
    description = `В среднем ${metrics.deathsPerMatch.toFixed(1).replace('.', ',')} смертей за матч при винрейте ${wr}: играет осторожно и доживает до конца.`;
  }
  return { key, title, description, ...metrics };
}

/* ---------- Активность ---------- */

export interface ActivitySummary {
  lastPlayed: number | null;
  last7: number;
  last30: number;
  activeDays30: number;
  favoriteMode: { label: string; count: number } | null;
  favoriteWeekday: string | null;
  favoriteTimeBucket: string | null;
}

export function summarizeActivity(history: PlayerMatch[], now = Date.now()): ActivitySummary {
  const dayMs = 86_400_000;
  const sorted = sortByNewest(history);
  const weekdays = Array<number>(7).fill(0);
  const buckets = Array<number>(6).fill(0);
  const modes = new Map<ModeCategory, number>();
  const days = new Set<string>();
  let last7 = 0;
  let last30 = 0;

  for (const match of history) {
    const date = new Date(match.start_time * 1000);
    const age = now - date.getTime();
    if (age <= 7 * dayMs) last7 += 1;
    if (age <= 30 * dayMs) {
      last30 += 1;
      days.add(`${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`);
    }
    weekdays[(date.getDay() + 6) % 7] += 1;
    buckets[Math.min(5, Math.floor(date.getHours() / 4))] += 1;
    const category = modeCategory(match);
    modes.set(category, (modes.get(category) ?? 0) + 1);
  }

  const topIndex = (counts: number[]): number => {
    let best = -1;
    counts.forEach((count, index) => {
      if (count > 0 && (best === -1 || count > counts[best])) best = index;
    });
    return best;
  };
  const bestMode = [...modes.entries()].sort((a, b) => b[1] - a[1])[0];
  const bestWeekday = topIndex(weekdays);
  const bestBucket = topIndex(buckets);

  return {
    lastPlayed: sorted[0]?.start_time ?? null,
    last7,
    last30,
    activeDays30: days.size,
    favoriteMode: bestMode ? { label: MODE_CATEGORY_LABELS[bestMode[0]], count: bestMode[1] } : null,
    favoriteWeekday: bestWeekday >= 0 ? WEEKDAYS_SHORT[bestWeekday] : null,
    favoriteTimeBucket: bestBucket >= 0 ? TIME_BUCKETS[bestBucket] : null,
  };
}

/* ---------- Наблюдения «на что посмотреть» ---------- */

export interface DossierObservation {
  id: string;
  tone: 'attention' | 'note';
  title: string;
  detail: string;
}

export interface ObservationInput {
  profile: SteamProfile | null;
  steam: SteamCommunityInfo | null;
  history: PlayerMatch[];
  rank: RankResponse | null;
  ranks: Rank[];
  heroStats: HeroStats[];
  skillRows: HeroSkillRow[];
  partyTop: { name: string; matches: number } | null;
}

export function buildObservations(input: ObservationInput): DossierObservation[] {
  const { profile, steam, history, rank, ranks, heroStats, skillRows, partyTop } = input;
  const observations: DossierObservation[] = [];
  const add = (id: string, tone: DossierObservation['tone'], title: string, detail: string) =>
    observations.push({ id, tone, title, detail });

  if (steam?.vacBanned) {
    add(
      'vac',
      'attention',
      'В профиле Steam есть отметка VAC-бана',
      'Это факт из публичного XML профиля Steam. VAC-банн не доказывает читерство именно в Deadlock, но это повод посмотреть матчи внимательнее.',
    );
  }
  if (steam?.tradeBanState) {
    add(
      'trade-ban',
      'attention',
      'Ограничения торговли в Steam',
      `Steam указывает статус торговли: ${steam.tradeBanState}. Это ограничение аккаунта, а не доказательство нарушения в игре.`,
    );
  }
  if (steam?.limitedAccount) {
    add(
      'limited',
      'attention',
      'Steam помечает аккаунт как ограниченный',
      'Ограниченный аккаунт обычно означает, что в Steam не пополняли кошелёк. Это чаще встречается у свежих или запасных аккаунтов, но само по себе ни о чём не говорит.',
    );
  }

  const totalMatches = heroStats.reduce((sum, item) => sum + item.matches_played, 0) || history.length;
  const tier = rank?.rank ?? (rank?.badge ? Math.floor(rank.badge / 10) : null);
  if (rank?.badge && tier != null && tier >= 6 && totalMatches > 0 && totalMatches < 300) {
    add(
      'rank-volume',
      'attention',
      'Высокий ранг при небольшом числе матчей',
      `Ранг «${rankName(rank.badge, ranks)}» и ${fmtMatches(totalMatches)} в статистике героев. Быстрый старт бывает у сильных игроков из других игр — и у свежих аккаунтов.`,
    );
  }

  const newest = sortByNewest(history);
  const recent = newest.filter((match) => outcomeKind(match) !== 'neutral').slice(0, 20);
  if (recent.length >= 10) {
    const wins = recent.filter((match) => outcomeKind(match) === 'win').length;
    const winrate = wins / recent.length;
    if (winrate >= 0.65) {
      add(
        'recent-winrate',
        'attention',
        'Высокий винрейт в последних матчах',
        `${wins} побед из ${recent.length} (${fmtPercent(winrate)}) в последних сыгранных матчах.`,
      );
    }
  }

  const streak = currentStreak(history);
  if (streak.kind && streak.count >= 5) {
    add(
      'streak',
      'attention',
      streak.kind === 'win' ? 'Серия побед подряд' : 'Серия поражений подряд',
      `${streak.count} ${streak.kind === 'win' ? 'побед' : 'поражений'} в последних матчах подряд.`,
    );
  }

  const rankedRecent = newest
    .filter(
      (match) =>
        match.match_mode === 4 &&
        match.game_mode !== 4 &&
        typeof match.ranked_delta === 'number' &&
        match.ranked_delta !== 0,
    )
    .slice(0, 20);
  if (rankedRecent.length >= 5) {
    const delta = rankedRecent.reduce((sum, match) => sum + (match.ranked_delta ?? 0), 0);
    if (delta >= 600) {
      add(
        'rank-climb',
        'attention',
        'Быстрый рост рейтинга',
        `+${fmtInt(delta)} очков за последние ${rankedRecent.length} рейтинговых матчей с изменением рейтинга.`,
      );
    }
  }

  const standout = skillRows.find(
    (row) =>
      row.matches >= 10 &&
      row.verdict === 'above' &&
      (row.damageRatio ?? 0) >= 1.3 &&
      row.winrate >= 0.55,
  );
  if (standout) {
    const baseline = standout.baselineDamagePerMatch ?? 0;
    add(
      'skill-vs-baseline',
      'attention',
      `Статистика на ${standout.heroName} выше средней по герою`,
      `Урон за матч — ${fmtInt(standout.damagePerMatch)} против ${fmtInt(baseline)} в среднем по всем игрокам (+${fmtPercent((standout.damageRatio ?? 1) - 1)}), винрейт ${fmtPercent(standout.winrate)} на ${fmtMatches(standout.matches)}.`,
    );
  }

  if (partyTop && partyTop.matches >= 5 && history.length > 0) {
    const share = partyTop.matches / history.length;
    if (share >= 0.4 || partyTop.matches >= 15) {
      add(
        'party',
        share >= 0.5 || partyTop.matches >= 20 ? 'attention' : 'note',
        'Постоянная игра в пати',
        `С игроком ${partyTop.name} — ${fmtMatches(partyTop.matches)} вместе (${fmtPercent(share)} от истории матчей).`,
      );
    }
  }

  const abandons = history.filter((match) => (match.abandoned_time_s ?? 0) > 0).length;
  if (abandons > 0) {
    add(
      'abandons',
      'attention',
      'Матчи с преждевременным выходом',
      `${fmtMatches(abandons)} в истории отмечены как покинутые до конца игры.`,
    );
  }
  const lowPriority = history.filter((match) => match.low_pri_pool).length;
  if (lowPriority > 0) {
    add(
      'low-priority',
      'attention',
      'Матчи в low priority',
      `${fmtMatches(lowPriority)} в истории с флагом low priority pool.`,
    );
  }

  if (!observations.length) {
    const hasAnyData = Boolean(profile || steam || history.length || rank?.badge);
    add(
      'clean',
      'note',
      hasAnyData ? 'Явных поводов присмотреться не нашлось' : 'Недостаточно данных для выводов',
      hasAnyData
        ? 'Доступные данные выглядят обычно. Это не гарантия: API не показывает всю историю аккаунта, а Steam XML — прошлые баны и железо.'
        : 'Deadlock API и Steam не вернули достаточно данных. Попробуйте обновить досье позже.',
    );
  }
  return observations;
}

/* ---------- Ранг и прогресс ---------- */

export interface RankProgress {
  rankedMatches: number;
  rankedWinrate: number | null;
  delta20: number;
  ratedInWindow: number;
  recent: PlayerMatch[];
}

export function summarizeRankProgress(history: PlayerMatch[]): RankProgress {
  const ranked = history.filter((match) => match.match_mode === 4 && match.game_mode !== 4);
  const wins = ranked.filter((match) => outcomeKind(match) === 'win').length;
  const losses = ranked.filter((match) => outcomeKind(match) === 'loss').length;
  const rated = sortByNewest(
    ranked.filter((match) => typeof match.ranked_delta === 'number' && match.ranked_delta !== 0),
  );
  const window = rated.slice(0, 20);
  return {
    rankedMatches: ranked.length,
    rankedWinrate: wins + losses ? wins / (wins + losses) : null,
    delta20: window.reduce((sum, match) => sum + (match.ranked_delta ?? 0), 0),
    ratedInWindow: window.length,
    recent: rated.slice(0, 5),
  };
}

/** Вспомогательная подпись сабрана для паспорта: «Ритуалист III». */
export function formatBadge(badge: number | null | undefined, ranks: Rank[]): string {
  return rankName(badge ?? 0, ranks);
}
