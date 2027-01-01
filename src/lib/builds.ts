import { ITEM_CATALOG } from './items';
import type { HeroBuildStat, ItemCatalog } from '../types';

/** Фантом+ (тир ранга 9): порог для «хай тир» выборки сборок. */
export const HIGH_TIER_MIN_BADGE = 91;
export const HIGH_TIER_MIN_MATCHES = 20;
export const HIGH_TIER_LIMIT = 8;

export interface RankedBuild extends HeroBuildStat {
  winrate: number;
  avgBadge: number | null;
}

export function rankHighTierBuilds(
  stats: HeroBuildStat[],
  limit = HIGH_TIER_LIMIT,
  rankTier: number | null = null,
): RankedBuild[] {
  return stats
    .filter((item) => item.matches >= HIGH_TIER_MIN_MATCHES && item.matches > 0)
    .map((item) => ({
      ...item,
      winrate: item.wins / item.matches,
      avgBadge: item.avg_average_badge != null ? Math.round(item.avg_average_badge) : null,
    }))
    .filter((item) => rankTier == null || (item.avgBadge != null && Math.floor(item.avgBadge / 10) === rankTier))
    .sort((a, b) => b.winrate - a.winrate || b.matches - a.matches || b.wins - a.wins)
    .slice(0, limit);
}

const CATEGORY_LABELS: Record<string, string> = {
  Line: 'Линия',
  'Early Game': 'Ранняя игра',
  'Mid Game': 'Середина игры',
  'Late Game': 'Поздняя игра',
  Utility: 'Утилити',
  Armor: 'Броня',
  'Armor / Resist': 'Броня и сопротивление',
  Survival: 'Выживание',
  'Support items': 'Поддержка',
  'Support Items': 'Поддержка',
  Luxury: 'Люкс',
  Core: 'Ядро сборки',
  Situational: 'По ситуации',
  '#Citadel_HeroBuilds_Early': 'Ранняя игра',
  '#Citadel_HeroBuilds_Mid': 'Середина игры',
  '#Citadel_HeroBuilds_Late': 'Поздняя игра',
  '#Citadel_HeroBuilds_Utility': 'Утилити',
  '#Citadel_HeroBuilds_Armor': 'Броня',
  '#Citadel_HeroBuilds_Survival': 'Выживание',
  '#Citadel_HeroBuilds_Support': 'Поддержка',
  '#Citadel_HeroBuilds_Luxury': 'Люкс',
};

/** Стоимость набора предметов в душах (неизвестные предметы считаются бесплатными). */
export function modsCost(
  mods: { ability_id: number }[],
  catalog: ItemCatalog = ITEM_CATALOG,
): number {
  return mods.reduce((sum, mod) => sum + (catalog[String(mod.ability_id)]?.c ?? 0), 0);
}

export function buildCategoryLabel(name: string, index: number): string {
  const trimmed = name.trim();
  if (!trimmed) return `Блок ${index + 1}`;
  if (CATEGORY_LABELS[trimmed]) return CATEGORY_LABELS[trimmed];
  if (trimmed.startsWith('#Citadel_HeroBuilds_')) {
    const rest = trimmed.replace('#Citadel_HeroBuilds_', '');
    return CATEGORY_LABELS[rest] ?? rest.replace(/_/g, ' ');
  }
  return trimmed;
}
