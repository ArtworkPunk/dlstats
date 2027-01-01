import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Crown, RefreshCw } from 'lucide-react';
import {
  getHeroBuild,
  getHeroBuildStats,
  getHeroItemStats,
  getSteamProfiles,
  loadHeroes,
  loadRanks,
  searchHeroBuilds,
} from '../api';
import { MoreTools, PageHead, PageShell } from '../components/Layout';
import { HeroAvatar } from '../components/MatchBits';
import {
  buildCategoryLabel,
  HIGH_TIER_LIMIT,
  HIGH_TIER_MIN_BADGE,
  modsCost,
  rankHighTierBuilds,
  type RankedBuild,
} from '../lib/builds';
import { fmtDate, fmtDecimal, fmtInt, fmtPercent, rankName } from '../lib/format';
import { buildHeroItemUsage, ITEM_CATALOG, ITEMS, SLOT_LABELS, type HeroItemUsage } from '../lib/items';
import type { BuildSearchResult, Hero, Rank, SteamProfile } from '../types';

interface LoadedBuild {
  stat: RankedBuild | null;
  payload: BuildSearchResult;
}

function fmtUpdated(ts: number | null | undefined): string {
  if (!ts) return '—';
  const date = new Date(ts * 1000);
  return Number.isNaN(date.getTime()) ? '—' : fmtDate(ts);
}

const RANK_TIER_FALLBACK: Array<[number, string]> = [
  [9, 'Фантом'],
  [10, 'Владыка'],
  [11, 'Этернус'],
];

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback для браузеров без Clipboard API.
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

function BuildDetail({ payload, stat, ranks }: { payload: BuildSearchResult; stat: RankedBuild | null; ranks: Rank[] }) {
  const [copied, setCopied] = useState<'idle' | 'ok' | 'fail'>('idle');
  const build = payload.hero_build;
  const categories = (build.details.mod_categories ?? []).filter(
    (category) => (category.mods?.length ?? 0) > 0 || category.description?.trim(),
  );
  const badge = stat?.avgBadge ?? null;
  const totalCost = modsCost(categories.flatMap((category) => category.mods ?? []));

  useEffect(() => {
    if (copied === 'idle') return;
    const timer = window.setTimeout(() => setCopied('idle'), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const copyId = async () => {
    const ok = await copyToClipboard(String(build.hero_build_id));
    setCopied(ok ? 'ok' : 'fail');
  };

  return (
    <div className="build-detail">
      <div className="build-detail__head">
        <div>
          <p className="panel__eyebrow">Сборка #{build.hero_build_id}</p>
          <h3>{build.name || 'Без названия'}</h3>
          {build.description && build.description.trim() && build.description.trim() !== '1' && (
            <p className="build-detail__desc">{build.description.trim()}</p>
          )}
        </div>
        <div className="build-detail__idbox">
          <button
            type="button"
            className={`build-copy ${copied === 'ok' ? 'is-copied' : ''}`}
            onClick={copyId}
            title="Скопировать ID сборки"
          >
            {copied === 'ok' ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
            <span>{copied === 'ok' ? 'ID скопирован' : copied === 'fail' ? 'Не удалось' : `Копировать ID ${build.hero_build_id}`}</span>
          </button>
          <small className="build-detail__hint">Вставьте этот ID в игре в поиске сборок — получите тот же билд.</small>
        </div>
      </div>

      <div className="build-detail__meta">
        {stat && (
          <>
            <span>
              <small>Винрейт</small>
              <strong>{fmtPercent(stat.winrate, 1)}</strong>
            </span>
            <span>
              <small>Матчей</small>
              <strong>{fmtInt(stat.matches)}</strong>
            </span>
            <span>
              <small>Игроков</small>
              <strong>{fmtInt(stat.players)}</strong>
            </span>
          </>
        )}
        {badge != null && badge > 0 && (
          <span>
            <small>Средний ранг</small>
            <strong>{rankName(badge, ranks)}</strong>
          </span>
        )}
        <span>
          <small>Стоимость сборки</small>
          <strong>{fmtInt(totalCost)} душ</strong>
        </span>
        <span>
          <small>Обновлена</small>
          <strong>{fmtUpdated(build.last_updated_timestamp)}</strong>
        </span>
        {payload.num_weekly_favorites != null && (
          <span>
            <small>В избранном за неделю</small>
            <strong>{fmtInt(payload.num_weekly_favorites)}</strong>
          </span>
        )}
      </div>

      <div className="build-cats">
        {categories.map((category, index) => {
          const mods = category.mods ?? [];
          return (
            <section className={`build-cat ${category.optional ? 'build-cat--optional' : ''}`} key={`${category.name}-${index}`}>
              <header className="build-cat__head">
                <h4>{buildCategoryLabel(category.name, index)}</h4>
                {category.optional && <em>опционально</em>}
                {mods.length > 0 && (
                  <span className="build-cat__cost">{fmtInt(modsCost(mods))} душ</span>
                )}
              </header>
              {category.description?.trim() && <p className="build-cat__desc">{category.description.trim()}</p>}
              {mods.length > 0 && (
                <div className="build-tiles">
                  {mods.map((mod, modIndex) => {
                    const meta = ITEMS[String(mod.ability_id)];
                    const label = meta?.n ?? `Предмет #${mod.ability_id}`;
                    return (
                      <span className={`build-tile build-tile--${meta?.s ?? 'weapon'}`} key={`${mod.ability_id}-${modIndex}`} title={label}>
                        <span className="build-tile__art">
                          {meta?.i ? (
                            <img src={meta.i} alt="" loading="lazy" referrerPolicy="no-referrer" />
                          ) : (
                            <i>{label.slice(0, 1)}</i>
                          )}
                        </span>
                        <small>{label}</small>
                      </span>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}
        {categories.length === 0 && <p className="panel__note">В этой сборке нет предметов.</p>}
      </div>
    </div>
  );
}

export function BuildsPage() {
  const [heroes, setHeroes] = useState<Hero[]>([]);
  const [ranks, setRanks] = useState<Rank[]>([]);
  const [heroId, setHeroId] = useState<number | null>(null);
  const [heroQuery, setHeroQuery] = useState('');
  const [rankTier, setRankTier] = useState<number | null>(null);
  const [sortOrder, setSortOrder] = useState<'winrate' | 'matches'>('winrate');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [builds, setBuilds] = useState<LoadedBuild[]>([]);
  const [fallback, setFallback] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [profiles, setProfiles] = useState<Map<number, SteamProfile>>(new Map());
  const [heroItems, setHeroItems] = useState<HeroItemUsage[]>([]);
  const [heroItemsFailed, setHeroItemsFailed] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    window.scrollTo(0, 0);
    let alive = true;
    Promise.all([loadHeroes().catch(() => [] as Hero[]), loadRanks().catch(() => [] as Rank[])]).then(
      ([heroList, rankList]) => {
        if (!alive) return;
        setHeroes(heroList);
        setRanks(rankList);
        const first = heroList.find((hero) => hero.player_selectable !== false) ?? heroList[0];
        if (first) setHeroId((current) => current ?? first.id);
      },
    );
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (heroId == null) return;
    let alive = true;
    setLoading(true);
    setError(null);
    setBuilds([]);
    setFallback(false);
    setSelectedId(null);
    setProfiles(new Map());

    (async () => {
      const stats = await getHeroBuildStats(heroId, HIGH_TIER_MIN_BADGE);
      const ranked = rankHighTierBuilds(stats, HIGH_TIER_LIMIT, rankTier);
      if (!alive) return;
      if (rankHighTierBuilds(stats, 1).length === 0) {
        const popular = await searchHeroBuilds(heroId);
        if (!alive) return;
        setFallback(true);
        setBuilds(popular.map((payload) => ({ stat: null, payload })));
        setSelectedId(popular[0]?.hero_build.hero_build_id ?? null);
        return;
      }
      if (ranked.length === 0) {
        setBuilds([]);
        setSelectedId(null);
        return;
      }
      const loaded = await Promise.all(
        ranked.map(async (stat): Promise<LoadedBuild | null> => {
          try {
            const payload = await getHeroBuild(heroId, stat.hero_build_id);
            return { stat, payload };
          } catch {
            return null;
          }
        }),
      );
      if (!alive) return;
      const ready = loaded.filter((item): item is LoadedBuild => item !== null);
      setBuilds(ready);
      setSelectedId(ready[0]?.payload.hero_build.hero_build_id ?? null);
      const authorIds = ready.map((item) => item.payload.hero_build.author_account_id).filter((id) => id > 0);
      if (authorIds.length) {
        try {
          const list = await getSteamProfiles(authorIds);
          if (!alive) return;
          setProfiles(new Map(list.map((profile) => [profile.account_id, profile])));
        } catch {
          // Имена авторов необязательны — покажем SteamID3.
        }
      }
    })()
      .catch((caught: unknown) => {
        if (!alive) return;
        setError(caught instanceof Error ? caught.message : 'Не удалось загрузить сборки героя.');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [heroId, refreshKey, rankTier]);

  useEffect(() => {
    if (heroId == null) return;
    let alive = true;
    setHeroItems([]);
    setHeroItemsFailed(false);
    getHeroItemStats(heroId)
      .then((list) => {
        if (alive) setHeroItems(buildHeroItemUsage(list, ITEM_CATALOG, 12));
      })
      .catch(() => {
        if (alive) setHeroItemsFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [heroId]);

  const heroMap = useMemo(() => new Map(heroes.map((hero) => [hero.id, hero])), [heroes]);
  const selectedHero = heroId != null ? heroMap.get(heroId) : undefined;
  const visibleHeroes = useMemo(() => {
    const needle = heroQuery.trim().toLowerCase();
    const list = heroes.filter((hero) => hero.player_selectable !== false);
    if (!needle) return list;
    return list.filter((hero) => hero.name.toLowerCase().includes(needle));
  }, [heroes, heroQuery]);

  const selected = builds.find((item) => item.payload.hero_build.hero_build_id === selectedId) ?? null;
  const visibleBuilds = useMemo(() => {
    if (sortOrder === 'winrate') return builds;
    return [...builds].sort(
      (a, b) =>
        (b.stat?.matches ?? 0) - (a.stat?.matches ?? 0) ||
        (b.stat?.winrate ?? 0) - (a.stat?.winrate ?? 0),
    );
  }, [builds, sortOrder]);

  const authorName = (accountId: number) => profiles.get(accountId)?.personaname || `SteamID3 ${accountId}`;
  const rankOptions = RANK_TIER_FALLBACK.map(([tier, fallbackName]) => ({
    tier,
    name: ranks.find((rank) => rank.tier === tier)?.name ?? fallbackName,
  }));
  const rankTierName = rankOptions.find((option) => option.tier === rankTier)?.name ?? '';

  return (
    <PageShell>
      <PageHead
        eyebrow="Что собирают сильные игроки"
        title={
          <>
            Сбор<span>ки</span>
          </>
        }
        lead="Выберите героя и посмотрите сборки, с которыми играют в высоких рангах: винрейт, число матчей, порядок предметов по блокам. Если у героя пока нет статистики хай-тира, покажем популярные публичные сборки."
        updated="Сборки хай-тир игроков (Фантом+) · Deadlock API"
      />

      <div className="container page-container builds-content">
        <section className="panel builds-picker">
          <div className="panel__head">
            <div>
              <p className="panel__eyebrow">Шаг 1</p>
              <h3>Выберите героя</h3>
            </div>
            <label className="items-search items-search--sm">
              <input
                type="search"
                value={heroQuery}
                onChange={(event) => setHeroQuery(event.target.value)}
                placeholder="Поиск героя…"
                aria-label="Поиск героя"
              />
            </label>
          </div>
          <div className="builds-hero-grid">
            {visibleHeroes.map((hero) => (
              <button
                key={hero.id}
                type="button"
                className={`builds-hero ${hero.id === heroId ? 'is-active' : ''}`}
                onClick={() => setHeroId(hero.id)}
                title={hero.name}
              >
                <HeroAvatar hero={hero} />
                <span>{hero.name}</span>
              </button>
            ))}
          </div>
        </section>

        <div className="builds-layout">
          <section className="panel builds-list">
            <div className="panel__head">
              <div>
                <p className="panel__eyebrow">Шаг 2 · {selectedHero?.name ?? 'Герой'}</p>
                <h3>
                  {fallback
                    ? 'Популярные сборки'
                    : rankTier != null
                      ? `Лучшие сборки: ${rankTierName}`
                      : 'Лучшие сборки Фантом+'}
                </h3>
              </div>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setRefreshKey((key) => key + 1)}
                disabled={loading || heroId == null}
              >
                <RefreshCw size={14} className={loading ? 'spin' : ''} aria-hidden /> Обновить
              </button>
            </div>

            {!loading && !error && !fallback && (
              <div className="builds-rank-filter" role="group" aria-label="Звание игроков">
                <button
                  type="button"
                  className={`builds-rank-chip ${rankTier === null ? 'is-active' : ''}`}
                  aria-pressed={rankTier === null}
                  onClick={() => setRankTier(null)}
                >
                  Все · Фантом+
                </button>
                {rankOptions.map((option) => (
                  <button
                    key={option.tier}
                    type="button"
                    className={`builds-rank-chip ${rankTier === option.tier ? 'is-active' : ''}`}
                    aria-pressed={rankTier === option.tier}
                    onClick={() => setRankTier(option.tier)}
                  >
                    {option.name}
                  </button>
                ))}
                {!fallback && builds.length > 1 && (
                  <span className="builds-sort-filter" role="group" aria-label="Сортировка сборок">
                    <button
                      type="button"
                      className={`builds-rank-chip ${sortOrder === 'winrate' ? 'is-active' : ''}`}
                      aria-pressed={sortOrder === 'winrate'}
                      onClick={() => setSortOrder('winrate')}
                    >
                      По винрейту
                    </button>
                    <button
                      type="button"
                      className={`builds-rank-chip ${sortOrder === 'matches' ? 'is-active' : ''}`}
                      aria-pressed={sortOrder === 'matches'}
                      onClick={() => setSortOrder('matches')}
                    >
                      По матчам
                    </button>
                  </span>
                )}
              </div>
            )}

            {loading ? (
              <p className="replay-note">Считаем сборки героя и подтягиваем детали…</p>
            ) : error ? (
              <div className="notice notice--warning" role="status">
                <span>{error}</span>
              </div>
            ) : builds.length === 0 ? (
              <p className="replay-note">
                {fallback
                  ? 'Для этого героя не нашлось сборок. Попробуйте другого героя.'
                  : `Для звания «${rankTierName}» пока нет сборок с 20+ матчами. Выберите другое звание или героя.`}
              </p>
            ) : (
              <>
                <p className="panel__note">
                  {fallback
                    ? 'У героя пока нет сборок с 20+ матчами в Фантом+, поэтому показаны публичные сборки по избранному за неделю.'
                    : `Сборки с 20+ матчами${rankTier != null ? ` у игроков звания «${rankTierName}»` : ` у игроков ранга Фантом+ (бейдж ${HIGH_TIER_MIN_BADGE}+)`}, отсортированы по винрейту.`}
                </p>
                <div className="builds-list__rows" role="list">
                  {visibleBuilds.map((item) => {
                    const build = item.payload.hero_build;
                    const isActive = build.hero_build_id === selectedId;
                    return (
                      <button
                        key={build.hero_build_id}
                        type="button"
                        role="listitem"
                        className={`build-row ${isActive ? 'is-active' : ''}`}
                        onClick={() => setSelectedId(build.hero_build_id)}
                      >
                        <span className="build-row__main">
                          <strong>{build.name || `Сборка #${build.hero_build_id}`}</strong>
                          <small>
                            {authorName(build.author_account_id)} · обновлена {fmtUpdated(build.last_updated_timestamp)}
                          </small>
                        </span>
                        {item.stat ? (
                          <>
                            <span className="build-row__wr">
                              <strong>{fmtPercent(item.stat.winrate, 1)}</strong>
                              <small>{fmtInt(item.stat.matches)} матчей</small>
                            </span>
                            <span className="build-row__rank">
                              <Crown size={14} aria-hidden />
                              <small>{rankName(item.stat.avgBadge ?? 0, ranks)}</small>
                            </span>
                          </>
                        ) : (
                          <span className="build-row__wr">
                            <strong>{fmtInt(item.payload.num_weekly_favorites ?? 0)}</strong>
                            <small>в избранном</small>
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </section>

          <section className="panel builds-detail">
            {selected ? (
              <BuildDetail payload={selected.payload} stat={selected.stat} ranks={ranks} />
            ) : (
              <p className="replay-note">Выберите сборку из списка — здесь появятся предметы и блоки.</p>
            )}
          </section>
        </div>

        <section className="panel hero-items-panel" aria-label="Что покупают на герое">
          <div className="panel__head">
            <div>
              <p className="panel__eyebrow">Статистика покупок · {selectedHero?.name ?? 'Герой'}</p>
              <h3>Что чаще всего покупают на этом герое</h3>
            </div>
            <span className="panel__stamp">analytics / item-stats · bucket=hero</span>
          </div>
          {heroItemsFailed ? (
            <p className="panel__note">Статистика покупок по герою временно недоступна — попробуйте обновить позже.</p>
          ) : heroItems.length === 0 ? (
            <p className="panel__note">{heroId == null ? 'Выберите героя.' : 'Загружаем популярные предметы героя…'}</p>
          ) : (
            <div className="hero-items-grid">
              {heroItems.map((item, index) => (
                <div className={`hero-item hero-item--${item.slot}`} key={item.id} title={`${item.name} · ${SLOT_LABELS[item.slot] ?? item.slot}`}>
                  <span className="hero-item__rank">{String(index + 1).padStart(2, '0')}</span>
                  <span className="hero-item__art">
                    {item.image ? <img src={item.image} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <i>{item.name.slice(0, 1)}</i>}
                  </span>
                  <span className="hero-item__main">
                    <strong>{item.name}</strong>
                    <small>
                      {fmtInt(item.matches)} матчей · покупка на {fmtDecimal(item.avgBuyRelative)}% матча
                    </small>
                  </span>
                  <strong className={item.winrate >= 0.5 ? 'is-positive' : 'is-negative'}>{fmtPercent(item.winrate, 1)}</strong>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
      <MoreTools current="#/builds" />
    </PageShell>
  );
}
