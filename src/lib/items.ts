import itemsJson from '../data/items.json';
import type { ItemCatalog, ItemMeta } from '../types';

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
): ShopItem[] {
  const needle = query.trim().toLowerCase();
  return items.filter(({ meta }) => {
    if (slot !== 'all' && meta.s !== slot) return false;
    if (!needle) return true;
    return meta.n.toLowerCase().includes(needle) || (meta.cl ?? '').toLowerCase().includes(needle);
  });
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
