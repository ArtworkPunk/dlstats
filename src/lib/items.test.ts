import { describe, expect, it } from 'vitest';
import { filterShopItems, groupItemsByTier, shopItems } from './items';
import { buildCategoryLabel, rankHighTierBuilds } from './builds';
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
  });
});
