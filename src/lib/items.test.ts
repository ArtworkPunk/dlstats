import { describe, expect, it } from 'vitest';
import {
  ITEM_SORTS,
  buildHeroItemUsage,
  buildItemMeta,
  buildUpgradeTree,
  filterShopItems,
  groupItemsByTier,
  shopItems,
  sortShopItems,
  summarizeItemStats,
  summarizeItemWpa,
} from './items';
import { buildCategoryLabel, modsCost, rankHighTierBuilds } from './builds';
import type { HeroBuildStat, ItemCatalog } from '../types';

const catalog: ItemCatalog = {
  '1': { n: 'Крепость', i: '', t: 1, s: 'vitality', c: 800, sh: 1, cl: 'upgrade_grit' },
  '2': { n: 'Разрывник', i: '', t: 3, s: 'weapon', c: 3200, sh: 1, cl: 'upgrade_hollow_point' },
  '3': { n: 'Подарок', i: '', t: 1, s: 'weapon', c: 800, sh: 0, cl: 'upgrade_gift' },
  '4': { n: 'Бронебой', i: '', t: 4, s: 'weapon', c: 6400, sh: 1, cl: 'upgrade_aprounds' },
  '5': { n: 'Скоростные патроны', i: '', t: 1, s: 'weapon', c: 800, sh: 1, cl: 'upgrade_speed' },
};

describe('items catalog', () => {
  it('оставляет только предметы магазина и не берёт сезонные', () => {
    expect(shopItems(catalog).map((item) => item.id)).toEqual([1, 5, 2, 4]);
  });

  it('фильтрует по категории и запросу (в том числе по class_name)', () => {
    const all = shopItems(catalog);
    expect(filterShopItems(all, '', 'weapon').map((item) => item.meta.n)).toEqual([
      'Скоростные патроны',
      'Разрывник',
      'Бронебой',
    ]);
    expect(filterShopItems(all, 'крепость', 'all').map((item) => item.id)).toEqual([1]);
    expect(filterShopItems(all, 'upgrade_aprounds', 'all').map((item) => item.id)).toEqual([4]);
    expect(filterShopItems(all, 'нет такого', 'all')).toEqual([]);
  });

  it('группирует по тирам по возрастанию', () => {
    const groups = groupItemsByTier(shopItems(catalog));
    expect(groups.map((group) => [group.tier, group.cost, group.items.length])).toEqual([
      [1, 800, 2],
      [3, 3200, 1],
      [4, 6400, 1],
    ]);
  });

  it('фильтрует по тиру, сортирует по статистике и строит дерево апгрейдов', () => {
    const all = shopItems(catalog);
    expect(filterShopItems(all, '', 'all', 1).map((item) => item.id)).toEqual([1, 5]);

    const stats = summarizeItemStats([
      { item_id: 1, bucket: 0, wins: 6, losses: 4, matches: 10, players: 10, avg_buy_time_s: 100, avg_sell_time_s: 0, sold: 0 },
      { item_id: 4, bucket: 0, wins: 7, losses: 3, matches: 10, players: 10, avg_buy_time_s: 200, avg_sell_time_s: 0, sold: 0 },
    ]);
    expect(stats.get(1)?.winrate).toBeCloseTo(0.6);
    expect(sortShopItems(all, 'winrate', stats).map((item) => item.id)).toEqual([4, 1, 2, 5]);
    expect(sortShopItems(all, 'name', stats).map((item) => item.meta.n)).toEqual([
      'Бронебой',
      'Крепость',
      'Разрывник',
      'Скоростные патроны',
    ]);

    const tree = buildUpgradeTree(
      { id: 4, meta: { ...catalog['4'], comp: ['upgrade_base'] } },
      {
        ...catalog,
        6: { n: 'База', i: '', t: 1, s: 'weapon', c: 800, cl: 'upgrade_base' },
      },
    );
    expect(tree.components).toEqual([{ id: 6, name: 'База', shopable: false }]);
    expect(tree.upgradesTo).toEqual([]);
  });

  it('строит тир-лист предметов с порогом выборки и без не-магазинных', () => {
    const meta = buildItemMeta(
      [
        { item_id: 1, bucket: 0, wins: 600, losses: 400, matches: 1000, players: 10, avg_buy_time_s: 1, avg_sell_time_s: 0, avg_buy_time_relative: 30, sold: 0 },
        { item_id: 2, bucket: 0, wins: 700, losses: 300, matches: 1000, players: 10, avg_buy_time_s: 1, avg_sell_time_s: 0, avg_buy_time_relative: 35, sold: 0 },
        { item_id: 3, bucket: 0, wins: 900, losses: 100, matches: 1000, players: 10, avg_buy_time_s: 1, avg_sell_time_s: 0, avg_buy_time_relative: 20, sold: 0 },
      ],
      catalog,
      500,
    );
    expect(meta.map((row) => row.id)).toEqual([2, 1]);
    expect(meta[0].winrate).toBeCloseTo(0.7);
  });

  it('сводит WPA по предметам, сортирует по WPA и переводит оценки', () => {
    const wpa = summarizeItemWpa([
      {
        item_id: 1,
        bucket: 0,
        wpa: 1.5,
        wpa_low: 1,
        wpa_high: 2,
        standard_error: 0.2,
        grade: 'better',
        purchases: 100,
        effective_purchases: 90,
      },
      {
        item_id: 4,
        bucket: 0,
        wpa: 5.2,
        wpa_low: 4.5,
        wpa_high: 6,
        standard_error: 0.3,
        grade: 'clearly_better',
        purchases: 500,
        effective_purchases: 480,
      },
    ]);
    expect(wpa.get(4)?.gradeLabel).toBe('Заметно лучше');
    expect(wpa.get(1)?.gradeLabel).toBe('Лучше');
    expect(ITEM_SORTS.some((option) => option.id === 'wpa')).toBe(true);
    expect(sortShopItems(shopItems(catalog), 'wpa', new Map(), wpa).map((item) => item.id)).toEqual([4, 1, 2, 5]);
  });

  it('собирает топ предметов героя по числу матчей без не-магазинных', () => {
    const usage = buildHeroItemUsage(
      [
        { item_id: 1, bucket: 1, wins: 60, losses: 40, matches: 100, players: 10, avg_buy_time_s: 1, avg_sell_time_s: 0, avg_buy_time_relative: 20, sold: 0 },
        { item_id: 2, bucket: 1, wins: 210, losses: 90, matches: 300, players: 10, avg_buy_time_s: 1, avg_sell_time_s: 0, avg_buy_time_relative: 30, sold: 0 },
        { item_id: 3, bucket: 1, wins: 90, losses: 10, matches: 1000, players: 10, avg_buy_time_s: 1, avg_sell_time_s: 0, avg_buy_time_relative: 20, sold: 0 },
      ],
      catalog,
      5,
    );
    expect(usage.map((row) => row.id)).toEqual([2, 1]);
    expect(usage[0].winrate).toBeCloseTo(0.7);
    expect(usage[0].avgBuyRelative).toBe(30);
  });
});

function stat(overrides: Partial<HeroBuildStat> = {}): HeroBuildStat {
  return {
    hero_id: 12,
    hero_build_id: 1,
    bucket: 0,
    wins: 50,
    losses: 50,
    matches: 100,
    players: 10,
    avg_average_badge: 95.4,
    ...overrides,
  };
}

describe('high tier builds', () => {
  it('отбрасывает сборки с малым числом матчей и сортирует по винрейту, затем по числу матчей', () => {
    const ranked = rankHighTierBuilds([
      stat({ hero_build_id: 1, wins: 10, losses: 10, matches: 20 }), // 50%
      stat({ hero_build_id: 2, wins: 60, losses: 40, matches: 100 }), // 60%, 100 матчей
      stat({ hero_build_id: 3, wins: 30, losses: 20, matches: 50 }), // 60%, 50 матчей
      stat({ hero_build_id: 4, wins: 19, losses: 0, matches: 19 }), // мало матчей
    ]);
    expect(ranked.map((item) => [item.hero_build_id, item.matches, item.avgBadge])).toEqual([
      [2, 100, 95],
      [3, 50, 95],
      [1, 20, 95],
    ]);
  });

  it('фильтрует по званию до обрезки списка', () => {
    const stats = [
      stat({ hero_build_id: 1, wins: 70, losses: 30, matches: 100, avg_average_badge: 93 }), // Фантом
      stat({ hero_build_id: 2, wins: 65, losses: 35, matches: 100, avg_average_badge: 105 }), // Владыка
      stat({ hero_build_id: 3, wins: 60, losses: 40, matches: 100, avg_average_badge: 112 }), // Этернус
    ];
    expect(rankHighTierBuilds(stats, 2, 11).map((item) => item.hero_build_id)).toEqual([3]);
    expect(rankHighTierBuilds(stats, 2, 10).map((item) => item.hero_build_id)).toEqual([2]);
    expect(rankHighTierBuilds(stats, 2, 9).map((item) => item.hero_build_id)).toEqual([1]);
    expect(rankHighTierBuilds(stats, 8, 8)).toEqual([]);
  });

  it('переводит служебные названия категорий сборок', () => {
    expect(buildCategoryLabel('#Citadel_HeroBuilds_Mid', 0)).toBe('Середина игры');
    expect(buildCategoryLabel('Utility', 1)).toBe('Утилити');
    expect(buildCategoryLabel('  ', 2)).toBe('Блок 3');
    expect(buildCategoryLabel('Моя категория', 3)).toBe('Моя категория');
    expect(modsCost([{ ability_id: 1 }, { ability_id: 4 }, { ability_id: 999 }], catalog)).toBe(800 + 6400);
  });
});
