import itemsJson from '../data/items.json';
import type { ItemCatalog, ItemMeta, ItemStat, ItemWpaStat, WpaGrade } from '../types';

export const ITEM_CATALOG = itemsJson as ItemCatalog;
export const ITEMS = ITEM_CATALOG;

export type ItemSlot = 'weapon' | 'spirit' | 'vitality';

export const ITEM_SLOTS: { id: ItemSlot; label: string }[] = [
  { id: 'weapon', label: 'Оружие' },
  { id: 'spirit', label: 'Духи' },
  { id: 'vitality', label: 'Живучесть' },
];

export const SLOT_LABELS: Record<string, string> = {
  weapon: 'Оружие',
  spirit: 'Духи',
  vitality: 'Живучесть',
};

export interface ShopItem {
  id: number;
  meta: ItemMeta;
}

export function shopItems(catalog: ItemCatalog = ITEM_CATALOG): ShopItem[] {
  return Object.entries(catalog)
    .filter(([, meta]) => meta.sh === 1)
    .map(([id, meta]) => ({ id: Number(id), meta }))
    .sort((a, b) => a.meta.t - b.meta.t || a.meta.s.localeCompare(b.meta.s) || a.meta.c - b.meta.c || a.meta.n.localeCompare(b.meta.n, 'ru'));
}

export function filterShopItems(
  items: ShopItem[],
  query: string,
  slot: ItemSlot | 'all',
  tier: number | 'all' = 'all',
): ShopItem[] {
  const needle = query.trim().toLowerCase();
  return items.filter(({ meta }) => {
    if (slot !== 'all' && meta.s !== slot) return false;
    if (tier !== 'all' && meta.t !== tier) return false;
    if (!needle) return true;
    return meta.n.toLowerCase().includes(needle) || (meta.cl ?? '').toLowerCase().includes(needle);
  });
}

/* ---------- Статистика предметов ---------- */

export interface ItemStatSummary {
  winrate: number;
  matches: number;
  players: number;
  avgBuyRelative: number;
}

export function summarizeItemStats(stats: ItemStat[]): Map<number, ItemStatSummary> {
  const map = new Map<number, ItemStatSummary>();
  for (const stat of stats) {
    const matches = stat.matches ?? 0;
    if (matches <= 0) continue;
    map.set(stat.item_id, {
      winrate: (stat.wins ?? 0) / matches,
      matches,
      players: stat.players ?? 0,
      avgBuyRelative: stat.avg_buy_time_relative ?? 0,
    });
  }
  return map;
}

export const WPA_GRADE_LABELS: Record<WpaGrade, string> = {
  clearly_better: 'Заметно лучше',
  better: 'Лучше',
  unclear: 'Неясно',
  worse: 'Хуже',
  clearly_worse: 'Заметно хуже',
};

export interface ItemWpaSummary {
  itemId: number;
  wpa: number;
  wpaLow: number;
  wpaHigh: number;
  grade: WpaGrade;
  gradeLabel: string;
  purchases: number;
}

export function summarizeItemWpa(rows: ItemWpaStat[]): Map<number, ItemWpaSummary> {
  const map = new Map<number, ItemWpaSummary>();
  for (const row of rows) {
    map.set(row.item_id, {
      itemId: row.item_id,
      wpa: row.wpa,
      wpaLow: row.wpa_low,
      wpaHigh: row.wpa_high,
      grade: row.grade,
      gradeLabel: WPA_GRADE_LABELS[row.grade] ?? row.grade,
      purchases: row.purchases,
    });
  }
  return map;
}

export type ItemSort = 'tier' | 'price' | 'name' | 'winrate' | 'popularity' | 'wpa';

export const ITEM_SORTS: { id: ItemSort; label: string }[] = [
  { id: 'tier', label: 'По тиру' },
  { id: 'price', label: 'По цене' },
  { id: 'name', label: 'По имени' },
  { id: 'winrate', label: 'По винрейту' },
  { id: 'popularity', label: 'По популярности' },
  { id: 'wpa', label: 'По WPA (эксперимент)' },
];

export function sortShopItems(
  items: ShopItem[],
  sort: ItemSort,
  stats: Map<number, ItemStatSummary> = new Map(),
  wpa: Map<number, ItemWpaSummary> = new Map(),
): ShopItem[] {
  if (sort === 'tier') return [...items];
  return [...items].sort((a, b) => {
    if (sort === 'price') return a.meta.c - b.meta.c || a.meta.n.localeCompare(b.meta.n, 'ru');
    if (sort === 'name') return a.meta.n.localeCompare(b.meta.n, 'ru');
    if (sort === 'wpa') {
      const wpaA = wpa.get(a.id);
      const wpaB = wpa.get(b.id);
      if (!wpaA || !wpaB) return wpaA ? -1 : wpaB ? 1 : a.meta.n.localeCompare(b.meta.n, 'ru');
      return wpaB.wpa - wpaA.wpa || a.meta.n.localeCompare(b.meta.n, 'ru');
    }
    const statA = stats.get(a.id);
    const statB = stats.get(b.id);
    // Предметы без статистики всегда в конце списка.
    if (!statA || !statB) return statA ? -1 : statB ? 1 : a.meta.n.localeCompare(b.meta.n, 'ru');
    const valueA = sort === 'winrate' ? statA.winrate : statA.matches;
    const valueB = sort === 'winrate' ? statB.winrate : statB.matches;
    return valueB - valueA || a.meta.n.localeCompare(b.meta.n, 'ru');
  });
}

export interface MetaItemRow {
  id: number;
  name: string;
  slot: string;
  image: string;
  winrate: number;
  matches: number;
  avgBuyRelative: number;
}

/** Тир-лист предметов: только магазинные предметы с достаточной выборкой. */
export function buildItemMeta(
  stats: ItemStat[],
  catalog: ItemCatalog = ITEM_CATALOG,
  minMatches = 50000,
): MetaItemRow[] {
  const rows: MetaItemRow[] = [];
  for (const stat of stats) {
    if (stat.matches < minMatches) continue;
    const meta = catalog[String(stat.item_id)];
    if (!meta || meta.sh !== 1) continue;
    rows.push({
      id: stat.item_id,
      name: meta.n,
      slot: meta.s,
      image: meta.i,
      winrate: stat.wins / stat.matches,
      matches: stat.matches,
      avgBuyRelative: stat.avg_buy_time_relative ?? 0,
    });
  }
  return rows.sort((a, b) => b.winrate - a.winrate || b.matches - a.matches);
}

export interface HeroItemUsage {
  id: number;
  name: string;
  slot: string;
  tier: number;
  cost: number;
  image: string;
  winrate: number;
  matches: number;
  avgBuyRelative: number;
}

/** Что чаще всего покупают на герое: только магазинные предметы, по числу матчей. */
export function buildHeroItemUsage(
  stats: ItemStat[],
  catalog: ItemCatalog = ITEM_CATALOG,
  limit = 12,
): HeroItemUsage[] {
  const rows: HeroItemUsage[] = [];
  for (const stat of stats) {
    if ((stat.matches ?? 0) <= 0) continue;
    const meta = catalog[String(stat.item_id)];
    if (!meta || meta.sh !== 1) continue;
    rows.push({
      id: stat.item_id,
      name: meta.n,
      slot: meta.s,
      tier: meta.t,
      cost: meta.c,
      image: meta.i,
      winrate: (stat.wins ?? 0) / stat.matches,
      matches: stat.matches,
      avgBuyRelative: stat.avg_buy_time_relative ?? 0,
    });
  }
  return rows.sort((a, b) => b.matches - a.matches || b.winrate - a.winrate).slice(0, limit);
}

export interface UpgradeRef {
  id: number;
  name: string;
  shopable: boolean;
}

export interface UpgradeTree {
  /** Что нужно купить до этого предмета. */
  components: UpgradeRef[];
  /** Во что этот предмет улучшается. */
  upgradesTo: UpgradeRef[];
}

export function buildUpgradeTree(
  item: ShopItem,
  catalog: ItemCatalog = ITEM_CATALOG,
): UpgradeTree {
  const byClass = new Map<string, UpgradeRef>();
  for (const [id, meta] of Object.entries(catalog)) {
    if (!meta.cl) continue;
    byClass.set(meta.cl, { id: Number(id), name: meta.n, shopable: meta.sh === 1 });
  }
  const components = (item.meta.comp ?? [])
    .map((className) => byClass.get(className))
    .filter((ref): ref is UpgradeRef => Boolean(ref));
  const upgradesTo: UpgradeRef[] = [];
  if (item.meta.cl) {
    for (const [id, meta] of Object.entries(catalog)) {
      if (meta.sh !== 1 || !meta.comp?.includes(item.meta.cl)) continue;
      upgradesTo.push({ id: Number(id), name: meta.n, shopable: true });
    }
  }
  upgradesTo.sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  return { components, upgradesTo };
}

export interface TierGroup {
  tier: number;
  cost: number;
  items: ShopItem[];
}

export function groupItemsByTier(items: ShopItem[]): TierGroup[] {
  const groups = new Map<number, TierGroup>();
  for (const item of items) {
    const tier = item.meta.t;
    const group = groups.get(tier) ?? { tier, cost: item.meta.c, items: [] };
    group.items.push(item);
    groups.set(tier, group);
  }
  return [...groups.values()].sort((a, b) => a.tier - b.tier);
}
