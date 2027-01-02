import { assignWinrateTiers, buildHeroMeta, type HeroMetaRow, type TierLetter } from './arena';
import { fmtDecimal, fmtInt, fmtKda, fmtPercent } from './format';
import type {
  AbilityMaxFirstStats,
  AnalyticsHeroStats,
  Hero,
  HeroAssetItem,
  HeroBanStats,
  HeroCounterStat,
  HeroSwapStats,
  HeroSynergyStat,
  PatchNote,
} from '../types';

export const HERO_ROLE_LABELS: Record<string, string> = {
  mystic: 'Мистик',
  marksman: 'Стрелок',
  brawler: 'Боец',
  healer: 'Целитель',
  assassin: 'Убийца',
};

export const HERO_COMPLEXITY_LABELS: Record<number, string> = {
  1: 'Простой',
  2: 'Средний',
  3: 'Сложный',
};

export function heroRoleLabel(hero: Hero | undefined): string {
  if (!hero) return 'Герой';
  return HERO_ROLE_LABELS[hero.hero_type ?? ''] ?? 'Герой';
}

/** URL-слаг героя: hero_haze → haze. */
export function heroSlug(hero: Pick<Hero, 'class_name'>): string {
  return hero.class_name.replace(/^hero_/, '').toLowerCase();
}

export function heroPath(hero: Pick<Hero, 'class_name'> | undefined): string {
  return hero ? `/heroes/${heroSlug(hero)}` : '/heroes';
}

/** Ищем героя по слагу (haze), class_name (hero_haze) или числовому id. */
export function findHeroBySlug(heroes: Hero[], slug: string): Hero | undefined {
  const needle = decodeURIComponent(slug).trim().toLowerCase();
  if (!needle) return undefined;
  if (/^\d+$/.test(needle)) {
    const byId = heroes.find((hero) => hero.id === Number(needle));
    if (byId) return byId;
  }
  return heroes.find(
    (hero) => heroSlug(hero) === needle || hero.class_name.toLowerCase() === needle || hero.name.toLowerCase() === needle,
  );
}

/** Играбельные герои: без тестовых/недоступных записей. */
export function selectableHeroes(heroes: Hero[]): Hero[] {
  return heroes.filter(
    (hero) =>
      hero.player_selectable !== false &&
      !hero.in_development &&
      !hero.disabled &&
      !/testhero/i.test(hero.class_name),
  );
}

export interface HeroDirectoryRow extends HeroMetaRow {
  hero: Hero;
  tier: TierLetter;
  rank: number;
  role: string;
}

/** Каталог героев: только играбельные, с метой и тиром; без статистики — в конце. */
export function buildHeroDirectory(heroes: Hero[], stats: AnalyticsHeroStats[]): HeroDirectoryRow[] {
  const meta = buildHeroMeta(stats);
  const metaById = new Map(meta.map((row) => [row.heroId, row]));
  const tierByHero = new Map<number, TierLetter>();
  for (const [tier, rows] of Object.entries(assignWinrateTiers(meta)) as [TierLetter, HeroMetaRow[]][]) {
    for (const row of rows) tierByHero.set(row.heroId, tier);
  }
  const rows = selectableHeroes(heroes)
    .map((hero): Omit<HeroDirectoryRow, 'rank'> => {
      const row = metaById.get(hero.id) ?? {
        heroId: hero.id,
        matches: 0,
        wins: 0,
        winrate: 0,
        pickrate: 0,
        kda: 0,
        avgSouls: 0,
        avgDamage: 0,
      };
      return {
        ...row,
        hero,
        tier: tierByHero.get(hero.id) ?? 'C',
        role: heroRoleLabel(hero),
      };
    })
    .sort((a, b) => {
      const aHas = a.matches > 0;
      const bHas = b.matches > 0;
      if (aHas !== bHas) return aHas ? -1 : 1;
      return b.winrate - a.winrate || b.matches - a.matches || a.hero.name.localeCompare(b.hero.name, 'ru');
    });
  return rows.map((row, index) => ({ ...row, rank: index + 1 }));
}

export interface HeroProfile {
  row: HeroMetaRow;
  rank: number;
  totalHeroes: number;
  tier: TierLetter;
  totalMatches: number;
  avgDamage: number;
  avgSouls: number;
}

export function buildHeroProfile(heroId: number, stats: AnalyticsHeroStats[]): HeroProfile | null {
  const meta = buildHeroMeta(stats);
  const row = meta.find((item) => item.heroId === heroId);
  if (!row) return null;
  const sorted = [...meta].sort((a, b) => b.winrate - a.winrate || b.matches - a.matches);
  const rank = sorted.findIndex((item) => item.heroId === heroId) + 1;
  const tierByHero = new Map<number, TierLetter>();
  for (const [tier, rows] of Object.entries(assignWinrateTiers(meta)) as [TierLetter, HeroMetaRow[]][]) {
    for (const item of rows) tierByHero.set(item.heroId, tier);
  }
  const totalMatches = stats.reduce((sum, item) => sum + item.matches, 0);
  return {
    row,
    rank,
    totalHeroes: meta.length,
    tier: tierByHero.get(heroId) ?? 'C',
    totalMatches,
    avgDamage: row.avgDamage,
    avgSouls: row.avgSouls,
  };
}

export interface HeroMatchupRow {
  heroId: number;
  matches: number;
  winrate: number;
  delta: number;
}

export interface HeroMatchups {
  counters: HeroMatchupRow[];
  partners: HeroMatchupRow[];
}

/** Контрпики и синергии из глобальных пар; дельта — к среднему винрейту героя. */
export function buildHeroMatchups(
  counters: HeroCounterStat[],
  synergies: HeroSynergyStat[],
  heroId: number,
  heroWinrate: number,
  minMatches = 100,
): HeroMatchups {
  const counterRows: HeroMatchupRow[] = [];
  for (const row of counters) {
    if (row.hero_id !== heroId || row.enemy_hero_id === heroId) continue;
    if (row.matches_played < minMatches) continue;
    const winrate = row.wins / row.matches_played;
    counterRows.push({
      heroId: row.enemy_hero_id,
      matches: row.matches_played,
      winrate,
      delta: winrate - heroWinrate,
    });
  }
  const partnerRows: HeroMatchupRow[] = [];
  for (const row of synergies) {
    let otherId: number | null = null;
    if (row.hero_id1 === heroId) otherId = row.hero_id2;
    else if (row.hero_id2 === heroId) otherId = row.hero_id1;
    if (otherId == null || otherId === heroId) continue;
    if (row.matches_played < minMatches) continue;
    const winrate = row.wins / row.matches_played;
    partnerRows.push({
      heroId: otherId,
      matches: row.matches_played,
      winrate,
      delta: winrate - heroWinrate,
    });
  }
  return {
    counters: counterRows.sort((a, b) => a.delta - b.delta || b.matches - a.matches),
    partners: partnerRows.sort((a, b) => b.delta - a.delta || b.matches - a.matches),
  };
}

const HTML_ENTITIES: Record<string, string> = {
  '&nbsp;': ' ',
  '&quot;': '"',
  '&#39;': "'",
  '&lt;': '<',
  '&gt;': '>',
  '&amp;': '&',
};

export function stripAbilityHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&(nbsp|quot|#39|lt|gt|amp);/g, (entity) => HTML_ENTITIES[entity] ?? entity)
    .replace(/\s+/g, ' ')
    .trim();
}

export interface AbilityView {
  id: number;
  name: string;
  image: string;
  description: string;
  tiers: { level: number; text: string }[];
  stats: string[];
  isWeapon: boolean;
}

const ABILITY_STAT_KEYS = [
  'AbilityCooldown',
  'AbilityDuration',
  'AbilityCastRange',
  'AbilityCharges',
  'AbilityResourceCost',
  'AbilityCastDelay',
];

export function buildAbilityView(asset: HeroAssetItem): AbilityView {
  const desc = typeof asset.description === 'string' ? asset.description : asset.description ?? {};
  const tiers: { level: number; text: string }[] = [];
  if (typeof desc !== 'string') {
    for (const level of [1, 2, 3] as const) {
      const text = stripAbilityHtml(desc[`t${level}_desc`]);
      if (text) tiers.push({ level, text });
    }
  }
  const stats: string[] = [];
  const properties = asset.properties ?? {};
  const pushStat = (key: string) => {
    const prop = properties[key];
    if (!prop || prop.value == null) return;
    const value = String(prop.value).trim();
    if (!value || ['0', '-1', '-1.0'].includes(value)) return;
    const label = prop.label ?? prop.postvalue_label ?? key;
    const line = `${label}: ${value}${prop.postfix ?? ''}`;
    if (!stats.includes(line)) stats.push(line);
  };
  for (const key of ABILITY_STAT_KEYS) pushStat(key);
  for (const key of Object.keys(properties)) {
    if (stats.length >= 5) break;
    if (!ABILITY_STAT_KEYS.includes(key) && properties[key]?.label) pushStat(key);
  }
  return {
    id: asset.id,
    name: asset.name,
    image: asset.image_webp || asset.image || '',
    description: typeof desc === 'string' ? stripAbilityHtml(desc) : stripAbilityHtml(desc.desc),
    tiers,
    stats: stats.slice(0, 5),
    isWeapon: asset.type === 'weapon',
  };
}

export interface StatLine {
  label: string;
  value: string;
}

const BASE_STAT_LABELS: [string, string, string?][] = [
  ['max_health', 'Здоровье'],
  ['max_move_speed', 'Скорость бега', ' м/с'],
  ['sprint_speed', 'Спринт', ' м/с'],
  ['stamina', 'Выносливость'],
  ['base_health_regen', 'Регенерация', ' /с'],
  ['light_melee_damage', 'Лёгкий удар'],
  ['heavy_melee_damage', 'Тяжёлый удар'],
  ['crouch_speed', 'Скорость на корточках', ' м/с'],
];

export function buildBaseStats(hero: Hero, weapon?: HeroAssetItem | null): StatLine[] {
  const starting = hero.starting_stats ?? {};
  const lines: StatLine[] = [];
  for (const [key, label, unit = ''] of BASE_STAT_LABELS) {
    const value = starting[key]?.value;
    if (typeof value !== 'number' || !Number.isFinite(value)) continue;
    lines.push({ label, value: `${fmtDecimal(value, value % 1 === 0 ? 0 : 1)}${unit}` });
  }
  const info = weapon?.weapon_info;
  if (info) {
    const bullets = info.bullets ?? 1;
    const cycle = info.cycle_time ?? 0;
    if (info.bullet_damage && cycle > 0) {
      const dps = (info.bullet_damage * bullets) / cycle;
      lines.push({ label: 'Урон оружия (DPS)', value: fmtDecimal(dps, 1) });
    }
    if (info.clip_size) lines.push({ label: 'Магазин', value: fmtInt(info.clip_size) });
    if (info.reload_duration) lines.push({ label: 'Перезарядка', value: `${fmtDecimal(info.reload_duration, 2)} с` });
  }
  return lines;
}

export interface HeroSummaryInput {
  name: string;
  role: string;
  tier: TierLetter;
  winrate: number;
  pickrate: number;
  kda: number;
  avgDamage: number;
  matches: number;
  worst?: HeroMatchupRow & { name: string };
  best?: HeroMatchupRow & { name: string };
  partner?: HeroMatchupRow & { name: string };
}

/** Автосводка «коротко о главном»: только из посчитанных цифр, без ручных текстов. */
export function buildHeroSummary(input: HeroSummaryInput): string {
  const parts: string[] = [];
  parts.push(
    `${input.name} — ${input.role.toLowerCase()} в тире ${input.tier}${
      input.matches ? ` с винрейтом ${fmtPercent(input.winrate, 1)} на выборке ${fmtInt(input.matches)} матчей` : ''
    }.`,
  );
  parts.push(`KDA ${fmtKda(input.kda)}, средний урон за матч ${fmtDecimal(input.avgDamage / 1000, 1)}K.`);
  if (input.best) {
    parts.push(`Лучше всего герой раскрывается против ${input.best.name} (${fmtPercent(input.best.winrate, 1)}).`);
  }
  if (input.worst) {
    parts.push(`Тяжелее всего против ${input.worst.name} (${fmtPercent(input.worst.winrate, 1)}).`);
  }
  if (input.partner) {
    parts.push(`Сильнее всего в паре с ${input.partner.name} (${fmtPercent(input.partner.winrate, 1)}).`);
  }
  return parts.join(' ');
}

/* ---------- Приоритет способностей, баны, обмены и длина матча ---------- */

export interface AbilityMaxFirstRow {
  abilityId: number | null;
  name: string;
  winrate: number;
  matches: number;
  players: number;
  share: number;
}

/** Кто какую способность качает до максимума первой; null — не прокачал ни одну первой. */
export function buildAbilityMaxFirst(
  rows: AbilityMaxFirstStats[],
  abilityNames: Map<number, string>,
): AbilityMaxFirstRow[] {
  const totalPlayers = rows.reduce((sum, row) => sum + row.players, 0);
  return rows
    .map((row) => {
      const decided = row.wins + row.losses;
      return {
        abilityId: row.ability_id,
        name:
          row.ability_id == null
            ? 'Без максимальной способности'
            : abilityNames.get(row.ability_id) ?? `Способность #${row.ability_id}`,
        winrate: decided ? row.wins / decided : 0,
        matches: row.matches,
        players: row.players,
        share: totalPlayers ? row.players / totalPlayers : 0,
      };
    })
    .sort((a, b) => b.players - a.players || b.matches - a.matches);
}

export interface HeroBanSwapSummary {
  banRate: number | null;
  bans: number;
  banSample: number;
  swapInRate: number | null;
  swappedIn: number;
  swapInWinrate: number | null;
  swapAwayRate: number | null;
  swappedAway: number;
  pregamePicks: number;
  swapMatches: number;
}

export function buildHeroBanSwap(
  ban: HeroBanStats | undefined,
  swap: HeroSwapStats | undefined,
): HeroBanSwapSummary {
  return {
    banRate: ban && ban.matches > 0 ? ban.bans / ban.matches : null,
    bans: ban?.bans ?? 0,
    banSample: ban?.matches ?? 0,
    swapInRate: swap && swap.matches > 0 ? swap.swapped_in / swap.matches : null,
    swappedIn: swap?.swapped_in ?? 0,
    swapInWinrate: swap && swap.swapped_in > 0 ? swap.swapped_in_wins / swap.swapped_in : null,
    swapAwayRate: swap && swap.pregame_picks > 0 ? swap.swapped_away / swap.pregame_picks : null,
    swappedAway: swap?.swapped_away ?? 0,
    pregamePicks: swap?.pregame_picks ?? 0,
    swapMatches: swap?.matches ?? 0,
  };
}

export type HeroModeFilter = 'normal' | 'street_brawl';

export const HERO_MODE_FILTERS: { id: HeroModeFilter; label: string }[] = [
  { id: 'normal', label: 'Обычные матчи' },
  { id: 'street_brawl', label: 'Street Brawl' },
];

export type HeroRankFilterId = 'all' | 'rank9' | 'rank10' | 'rank11';

export const HERO_RANK_FILTERS: { id: HeroRankFilterId; label: string; minBadge?: number }[] = [
  { id: 'all', label: 'Все звания' },
  { id: 'rank9', label: 'Фантом+', minBadge: 91 },
  { id: 'rank10', label: 'Владыка+', minBadge: 101 },
  { id: 'rank11', label: 'Этернус+', minBadge: 111 },
];

export interface HeroDurationBucket {
  id: string;
  label: string;
  minDurationS: number;
  maxDurationS?: number;
}

export const HERO_DURATION_BUCKETS: HeroDurationBucket[] = [
  { id: 'short', label: 'До 25 минут', minDurationS: 0, maxDurationS: 1500 },
  { id: 'mid', label: '25–35 минут', minDurationS: 1500, maxDurationS: 2100 },
  { id: 'long', label: 'От 35 минут', minDurationS: 2100 },
];

export interface HeroDurationWinrateRow {
  id: string;
  label: string;
  matches: number;
  winrate: number | null;
}

/** Винрейт героя в каждой корзине длительности (массивы идут в порядке HERO_DURATION_BUCKETS). */
export function buildHeroDurationWinrate(
  heroId: number,
  buckets: AnalyticsHeroStats[][],
): HeroDurationWinrateRow[] {
  return HERO_DURATION_BUCKETS.map((bucket, index) => {
    const row = buckets[index]?.find((item) => item.hero_id === heroId);
    const decided = row ? row.wins + row.losses : 0;
    return {
      id: bucket.id,
      label: bucket.label,
      matches: row?.matches ?? 0,
      winrate: row && decided > 0 ? row.wins / decided : null,
    };
  });
}

export interface HeroPatchNote {
  title: string;
  pubDate: string;
  link: string;
  snippet: string;
}

/** Последний патч, где упоминается герой (по русскому имени или английскому слагу). */
export function pickHeroPatch(patches: PatchNote[], hero: Hero, extraTerms: string[] = []): HeroPatchNote | null {
  const slug = heroSlug(hero);
  const terms = [hero.name, slug, ...extraTerms].filter((term) => term && term.length > 2);
  const sorted = [...patches].sort((a, b) => Date.parse(b.pub_date) - Date.parse(a.pub_date));
  for (const patch of sorted) {
    const text = stripAbilityHtml(patch.content ?? patch.content_encoded ?? '');
    if (!text) continue;
    const lower = text.toLowerCase();
    for (const term of terms) {
      const index = lower.indexOf(term.toLowerCase());
      if (index < 0) continue;
      const start = Math.max(0, index - 110);
      const end = Math.min(text.length, index + term.length + 160);
      const snippet = `${start > 0 ? '…' : ''}${text.slice(start, end).trim()}${end < text.length ? '…' : ''}`;
      return {
        title: patch.title || 'Патч Deadlock',
        pubDate: patch.pub_date,
        link: patch.link || '',
        snippet,
      };
    }
  }
  return null;
}
