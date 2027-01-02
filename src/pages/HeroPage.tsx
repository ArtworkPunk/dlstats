import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { ChevronDown, ExternalLink, RefreshCw } from 'lucide-react';
import {
  getAbilityMaxFirstStats,
  getHeroAbilities,
  getHeroBanStats,
  getHeroBuild,
  getHeroBuildStats,
  getHeroCounterStats,
  getHeroItemStats,
  getHeroLeaderboard,
  getHeroMetaStats,
  getHeroStatsFiltered,
  getHeroSwapStats,
  getHeroSynergyStats,
  getPatches,
  loadHeroes,
  searchHeroBuilds,
} from '../api';
import { ErrorState, MoreTools, PageHead, PageShell } from '../components/Layout';
import { LoadingBanner } from '../components/LoadingBanner';
import { HeroAvatar, heroImage } from '../components/MatchBits';
import { buildCategoryLabel, modsCost, rankHighTierBuilds, type RankedBuild } from '../lib/builds';
import { fmtCompact, fmtInt, fmtKda, fmtMatches, fmtPercent } from '../lib/format';
import {
  HERO_COMPLEXITY_LABELS,
  HERO_DURATION_BUCKETS,
  HERO_MODE_FILTERS,
  HERO_RANK_FILTERS,
  buildAbilityMaxFirst,
  buildAbilityView,
  buildBaseStats,
  buildHeroBanSwap,
  buildHeroDurationWinrate,
  buildHeroMatchups,
  buildHeroProfile,
  buildHeroSummary,
  findHeroBySlug,
  heroPath,
  heroRoleLabel,
  pickHeroPatch,
  stripAbilityHtml,
  type HeroBanSwapSummary,
  type HeroDurationWinrateRow,
  type HeroMatchupRow,
  type HeroModeFilter,
  type HeroProfile,
  type HeroRankFilterId,
} from '../lib/heroes';
import { ITEMS, ITEM_CATALOG, SLOT_LABELS, buildHeroItemUsage, type HeroItemUsage } from '../lib/items';
import { playerPath } from '../lib/router';
import type {
  AbilityMaxFirstStats,
  BuildSearchResult,
  Hero,
  HeroAssetItem,
  HeroCounterStat,
  HeroLeaderboardEntry,
  HeroSynergyStat,
} from '../types';

const REGIONS: { id: string; label: string }[] = [
  { id: 'Europe', label: 'Европа' },
  { id: 'NAmerica', label: 'Северная Америка' },
  { id: 'SAmerica', label: 'Южная Америка' },
  { id: 'Asia', label: 'Азия' },
  { id: 'Oceania', label: 'Океания' },
];

interface LoadedBuild {
  payload: BuildSearchResult;
  stat: RankedBuild | null;
}

function patchDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
}

function deltaLabel(delta: number): string {
  const abs = (Math.abs(delta) * 100).toFixed(1).replace('.', ',');
  return `${delta >= 0 ? '+' : '−'}${abs}%`;
}

function MatchupRow({
  row,
  heroes,
}: {
  row: HeroMatchupRow;
  heroes: Map<number, Hero>;
}) {
  const other = heroes.get(row.heroId);
  return (
    <a className="hero-matchup" href={`#${heroPath(other)}`}>
      <HeroAvatar hero={other} heroId={row.heroId} size="sm" />
      <span className="hero-matchup__name">
        <strong>{other?.name ?? `Герой #${row.heroId}`}</strong>
        <small>{fmtInt(row.matches)} матчей</small>
      </span>
      <span className="hero-matchup__nums">
        <strong>{fmtPercent(row.winrate, 1)}</strong>
        <small className={row.delta >= 0 ? 'is-positive' : 'is-negative'}>{deltaLabel(row.delta)}</small>
      </span>
    </a>
  );
}

function BuildBlock({ build }: { build: LoadedBuild }) {
  const payload = build.payload;
  const heroBuild = payload.hero_build;
  const categories = (heroBuild.details.mod_categories ?? []).filter(
    (category) => (category.mods?.length ?? 0) > 0 || category.description?.trim(),
  );
  const totalCost = modsCost(categories.flatMap((category) => category.mods ?? []));
  return (
    <div className="hero-build">
      <div className="hero-build__head">
        <div>
          <p className="panel__eyebrow">Сборка #{heroBuild.hero_build_id}</p>
          <h4>{heroBuild.name || `Сборка #${heroBuild.hero_build_id}`}</h4>
        </div>
        <div className="hero-build__meta">
          {build.stat ? (
            <>
              <span>
                <small>Винрейт</small>
                <strong>{fmtPercent(build.stat.winrate, 1)}</strong>
              </span>
              <span>
                <small>Матчей</small>
                <strong>{fmtInt(build.stat.matches)}</strong>
              </span>
            </>
          ) : (
            <span>
              <small>Популярная сборка</small>
              <strong>{fmtInt(payload.num_weekly_favorites ?? 0)} в избранном</strong>
            </span>
          )}
          <span>
            <small>Стоимость</small>
            <strong>{fmtInt(totalCost)} душ</strong>
          </span>
        </div>
      </div>
      {categories.length === 0 ? (
        <p className="panel__note">В этой сборке нет предметов.</p>
      ) : (
        <div className="build-cats">
          {categories.map((category, index) => {
            const mods = category.mods ?? [];
            return (
              <section className={`build-cat ${category.optional ? 'build-cat--optional' : ''}`} key={`${category.name}-${index}`}>
                <header className="build-cat__head">
                  <h4>{buildCategoryLabel(category.name, index)}</h4>
                  {category.optional && <em>опционально</em>}
                  {mods.length > 0 && <span className="build-cat__cost">{fmtInt(modsCost(mods))} душ</span>}
                </header>
                {category.description?.trim() && <p className="build-cat__desc">{category.description.trim()}</p>}
                {mods.length > 0 && (
                  <div className="build-tiles">
                    {mods.map((mod, modIndex) => {
                      const meta = ITEMS[String(mod.ability_id)];
                      const label = meta?.n ?? `Предмет #${mod.ability_id}`;
                      return (
                        <span
                          className={`build-tile build-tile--${meta?.s ?? 'weapon'}`}
                          key={`${mod.ability_id}-${modIndex}`}
                          title={label}
                        >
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
        </div>
      )}
      <p className="panel__note hero-build__foot">
        Сборки с 20+ матчами у игроков Фантом+ (бейдж 91+). <a href="#/builds">Все сборки героя →</a>
      </p>
    </div>
  );
}

function ItemUsageList({ items }: { items: HeroItemUsage[] }) {
  return (
    <div className="hero-items-grid">
      {items.map((item, index) => (
        <div
          className={`hero-item hero-item--${item.slot}`}
          key={item.id}
          title={`${item.name} · ${SLOT_LABELS[item.slot] ?? item.slot}`}
        >
          <span className="hero-item__rank">{String(index + 1).padStart(2, '0')}</span>
          <span className="hero-item__art">
            {item.image ? (
              <img src={item.image} alt="" loading="lazy" referrerPolicy="no-referrer" />
            ) : (
              <i>{item.name.slice(0, 1)}</i>
            )}
          </span>
          <span className="hero-item__main">
            <strong>{item.name}</strong>
            <small>
              {fmtInt(item.matches)} матчей · покупка на {item.avgBuyRelative.toFixed(1).replace('.', ',')}% матча
            </small>
          </span>
          <strong className={item.winrate >= 0.5 ? 'is-positive' : 'is-negative'}>{fmtPercent(item.winrate, 1)}</strong>
        </div>
      ))}
    </div>
  );
}

export function HeroPage({ slug }: { slug: string }) {
  const [hero, setHero] = useState<Hero | undefined>(undefined);
  const [allHeroes, setAllHeroes] = useState<Hero[]>([]);
  const [heroLoading, setHeroLoading] = useState(true);
  const [heroError, setHeroError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const [profile, setProfile] = useState<HeroProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [abilityAssets, setAbilityAssets] = useState<HeroAssetItem[] | null>(null);
  const [items, setItems] = useState<HeroItemUsage[] | null>(null);
  const [build, setBuild] = useState<LoadedBuild | null>(null);
  const [buildLoading, setBuildLoading] = useState(true);
  const [patch, setPatch] = useState<ReturnType<typeof pickHeroPatch> | undefined>(undefined);
  const [counters, setCounters] = useState<HeroCounterStat[] | null>(null);
  const [synergies, setSynergies] = useState<HeroSynergyStat[] | null>(null);
  const [matchupLoading, setMatchupLoading] = useState(true);
  const [matchupError, setMatchupError] = useState(false);

  const [region, setRegion] = useState('Europe');
  const [leaderboard, setLeaderboard] = useState<HeroLeaderboardEntry[] | null>(null);
  const [leaderboardLoading, setLeaderboardLoading] = useState(true);
  const [leaderboardError, setLeaderboardError] = useState(false);

  const [maxFirstRaw, setMaxFirstRaw] = useState<AbilityMaxFirstStats[] | null>(null);
  const [maxFirstError, setMaxFirstError] = useState(false);
  const [banSwap, setBanSwap] = useState<HeroBanSwapSummary | null>(null);
  const [banSwapLoading, setBanSwapLoading] = useState(true);
  const [banSwapError, setBanSwapError] = useState(false);
  const [durationMode, setDurationMode] = useState<HeroModeFilter>('normal');
  const [durationRank, setDurationRank] = useState<HeroRankFilterId>('all');
  const [durationRows, setDurationRows] = useState<HeroDurationWinrateRow[] | null>(null);
  const [durationLoading, setDurationLoading] = useState(true);
  const [durationError, setDurationError] = useState(false);
  const [durationPartial, setDurationPartial] = useState(false);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [slug]);

  useEffect(() => {
    let alive = true;
    setHeroLoading(true);
    setHeroError(null);
    setNotFound(false);
    setHero(undefined);
    loadHeroes()
      .then((list) => {
        if (!alive) return;
        setAllHeroes(list);
        const found = findHeroBySlug(list, slug);
        if (found) setHero(found);
        else setNotFound(true);
      })
      .catch((caught: unknown) => {
        if (!alive) return;
        setHeroError(caught instanceof Error ? caught.message : 'Не удалось загрузить справочник героев.');
      })
      .finally(() => {
        if (alive) setHeroLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [slug, refreshKey]);

  useEffect(() => {
    if (!hero) return;
    let alive = true;
    setProfile(null);
    setProfileLoading(true);
    setAbilityAssets(null);
    setItems(null);
    setBuild(null);
    setBuildLoading(true);
    setPatch(undefined);
    setCounters(null);
    setSynergies(null);
    setMatchupLoading(true);
    setMatchupError(false);
    setMaxFirstRaw(null);
    setMaxFirstError(false);
    setBanSwap(null);
    setBanSwapLoading(true);
    setBanSwapError(false);

    getAbilityMaxFirstStats(hero.id)
      .then((rows) => {
        if (alive) setMaxFirstRaw(rows);
      })
      .catch(() => {
        if (alive) setMaxFirstError(true);
      });

    Promise.allSettled([getHeroBanStats(), getHeroSwapStats()])
      .then(([banResult, swapResult]) => {
        if (!alive) return;
        if (banResult.status === 'rejected' && swapResult.status === 'rejected') {
          setBanSwapError(true);
          return;
        }
        const ban =
          banResult.status === 'fulfilled'
            ? banResult.value.find((row) => row.hero_id === hero.id)
            : undefined;
        const swap =
          swapResult.status === 'fulfilled'
            ? swapResult.value.find((row) => row.hero_id === hero.id)
            : undefined;
        setBanSwap(buildHeroBanSwap(ban, swap));
      })
      .finally(() => {
        if (alive) setBanSwapLoading(false);
      });

    getHeroMetaStats()
      .then((stats) => {
        if (alive) setProfile(buildHeroProfile(hero.id, stats));
      })
      .catch(() => {
        if (alive) setProfile(null);
      })
      .finally(() => {
        if (alive) setProfileLoading(false);
      });

    getHeroAbilities(hero)
      .then((list) => {
        if (alive) setAbilityAssets(list);
      })
      .catch(() => {
        if (alive) setAbilityAssets([]);
      });

    getHeroItemStats(hero.id)
      .then((list) => {
        if (alive) setItems(buildHeroItemUsage(list, ITEM_CATALOG, 8));
      })
      .catch(() => {
        if (alive) setItems([]);
      });

    (async (): Promise<LoadedBuild | null> => {
      const stats = await getHeroBuildStats(hero.id);
      const best = rankHighTierBuilds(stats, 1)[0];
      if (best) {
        const payload = await getHeroBuild(hero.id, best.hero_build_id);
        return { payload, stat: best };
      }
      const popular = await searchHeroBuilds(hero.id);
      const first = popular[0];
      return first ? { payload: first, stat: null } : null;
    })()
      .then((loaded) => {
        if (alive) setBuild(loaded);
      })
      .catch(() => {
        if (alive) setBuild(null);
      })
      .finally(() => {
        if (alive) setBuildLoading(false);
      });

    getPatches()
      .then((list) => {
        if (alive) setPatch(pickHeroPatch(list, hero));
      })
      .catch(() => {
        if (alive) setPatch(null);
      });

    Promise.allSettled([getHeroCounterStats(), getHeroSynergyStats()]).then(([counterResult, synergyResult]) => {
      if (!alive) return;
      const countersOk = counterResult.status === 'fulfilled';
      const synergiesOk = synergyResult.status === 'fulfilled';
      setCounters(countersOk ? counterResult.value : []);
      setSynergies(synergiesOk ? synergyResult.value : []);
      setMatchupError(!countersOk && !synergiesOk);
      setMatchupLoading(false);
    });

    return () => {
      alive = false;
    };
  }, [hero, refreshKey]);

  useEffect(() => {
    if (!hero) return;
    let alive = true;
    setLeaderboard(null);
    setLeaderboardLoading(true);
    setLeaderboardError(false);
    getHeroLeaderboard(hero.id, region)
      .then((list) => {
        if (alive) setLeaderboard(list);
      })
      .catch(() => {
        if (alive) setLeaderboardError(true);
      })
      .finally(() => {
        if (alive) setLeaderboardLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [hero, region, refreshKey]);

  useEffect(() => {
    if (!hero) return;
    let alive = true;
    setDurationRows(null);
    setDurationLoading(true);
    setDurationError(false);
    setDurationPartial(false);
    const rank = HERO_RANK_FILTERS.find((item) => item.id === durationRank);
    Promise.allSettled(
      HERO_DURATION_BUCKETS.map((bucket) =>
        getHeroStatsFiltered({
          gameMode: durationMode,
          // API не умеет фильтровать Street Brawl по среднему бейджу.
          minBadge: durationMode === 'normal' ? rank?.minBadge : undefined,
          minDurationS: bucket.minDurationS,
          maxDurationS: bucket.maxDurationS,
        }),
      ),
    )
      .then((results) => {
        if (!alive) return;
        const failed = results.filter((result) => result.status === 'rejected').length;
        if (failed === results.length) {
          setDurationError(true);
          return;
        }
        setDurationPartial(failed > 0);
        setDurationRows(
          buildHeroDurationWinrate(
            hero.id,
            results.map((result) => (result.status === 'fulfilled' ? result.value : [])),
          ),
        );
      })
      .finally(() => {
        if (alive) setDurationLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [hero, durationMode, durationRank, refreshKey]);

  const heroMap = useMemo(() => new Map(allHeroes.map((item) => [item.id, item])), [allHeroes]);
  const abilities = useMemo(() => (abilityAssets ?? []).map(buildAbilityView), [abilityAssets]);
  const abilityNames = useMemo(
    () => new Map((abilityAssets ?? []).map((asset) => [asset.id, asset.name])),
    [abilityAssets],
  );
  const maxFirst = useMemo(
    () => (maxFirstRaw ? buildAbilityMaxFirst(maxFirstRaw, abilityNames) : null),
    [maxFirstRaw, abilityNames],
  );
  const weapon = useMemo(() => abilityAssets?.find((asset) => asset.type === 'weapon') ?? null, [abilityAssets]);
  const baseStats = useMemo(() => (hero ? buildBaseStats(hero, weapon) : []), [hero, weapon]);

  const matchups = useMemo(() => {
    if (!hero || counters === null || synergies === null) return null;
    return buildHeroMatchups(counters, synergies, hero.id, profile?.row.winrate ?? 0.5);
  }, [hero, counters, synergies, profile]);

  const heroName = (id: number): string => heroMap.get(id)?.name ?? `Герой #${id}`;

  const worst = matchups?.counters[0];
  const best = matchups && matchups.counters.length > 0 ? matchups.counters[matchups.counters.length - 1] : undefined;
  const partner = matchups?.partners[0];

  const summary = useMemo(() => {
    if (!hero || !profile) return '';
    return buildHeroSummary({
      name: hero.name,
      role: heroRoleLabel(hero),
      tier: profile.tier,
      winrate: profile.row.winrate,
      pickrate: profile.row.pickrate,
      kda: profile.row.kda,
      avgDamage: profile.avgDamage,
      matches: profile.row.matches,
      worst: worst ? { ...worst, name: heroName(worst.heroId) } : undefined,
      best: best ? { ...best, name: heroName(best.heroId) } : undefined,
      partner: partner ? { ...partner, name: heroName(partner.heroId) } : undefined,
    });
    // heroName зависит от heroMap; добавляем его в зависимости, чтобы имена не залипали.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hero, profile, worst, best, partner, heroMap]);

  if (heroLoading) {
    return (
      <PageShell>
        <PageHead
          className="heroes-hero"
          eyebrow="Справочник героев"
          title={
            <>
              Загрузка <span>героя</span>
            </>
          }
          back={{ href: '#/heroes', label: 'Все герои' }}
        />
        <div className="container page-container heroes-content">
          <LoadingBanner label="Идёт загрузка информации о герое…" />
        </div>
      </PageShell>
    );
  }

  if (heroError) {
    return (
      <PageShell>
        <PageHead
          className="heroes-hero"
          eyebrow="Справочник героев"
          title={
            <>
              Герой <span>недоступен</span>
            </>
          }
          back={{ href: '#/heroes', label: 'Все герои' }}
        />
        <div className="container page-container heroes-content">
          <ErrorState
            title="Не удалось загрузить героя"
            message={heroError}
            action={
              <div className="state-card__actions">
                <button type="button" className="btn btn--primary" onClick={() => setRefreshKey((key) => key + 1)}>
                  <RefreshCw size={16} aria-hidden /> Повторить
                </button>
                <a className="btn btn--ghost" href="#/heroes">
                  Все герои
                </a>
              </div>
            }
          />
        </div>
      </PageShell>
    );
  }

  if (notFound || !hero) {
    return (
      <PageShell>
        <PageHead
          className="heroes-hero"
          eyebrow="Справочник героев"
          title={
            <>
              Герой <span>не найден</span>
            </>
          }
          back={{ href: '#/heroes', label: 'Все герои' }}
        />
        <div className="container page-container heroes-content">
          <ErrorState
            title="Герой не найден"
            message="Такого героя нет в справочнике. Возможно, ссылка устарела или в адресе опечатка."
            action={
              <a className="btn btn--primary" href="#/heroes">
                Все герои
              </a>
            }
          />
        </div>
      </PageShell>
    );
  }

  const role = heroRoleLabel(hero);
  const lore = stripAbilityHtml(hero.description?.lore);
  const playstyle = stripAbilityHtml(hero.description?.playstyle);
  const roleText = stripAbilityHtml(hero.description?.role);
  const complexity = hero.complexity ? HERO_COMPLEXITY_LABELS[hero.complexity] : undefined;
  const backgroundArt = heroImage(hero, 'background') || heroImage(hero, 'card');
  // vertical-арт в API 120×200, поэтому в постер берём card 280×380.
  const cutout = heroImage(hero, 'card') || heroImage(hero, 'vertical') || backgroundArt;
  const posterStyle = backgroundArt ? ({ '--hero-art': `url("${backgroundArt}")` } as CSSProperties) : undefined;
  const topCounters = matchups ? matchups.counters.slice(0, 3) : [];
  const bestCounters = matchups ? [...matchups.counters].reverse().slice(0, 3) : [];
  const topPartners = matchups ? matchups.partners.slice(0, 3) : [];

  return (
    <PageShell>
      <section className="hero-poster" style={posterStyle}>
        <div className="container hero-poster__inner">
          <div className="hero-poster__bar">
            <a className="crumb" href="#/heroes">
              ← Все герои
            </a>
            <div className="arena-hero__actions">
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setRefreshKey((key) => key + 1)}
              >
                <RefreshCw size={14} aria-hidden /> Обновить
              </button>
            </div>
          </div>
          <div className="hero-poster__main">
            <div className="hero-poster__copy">
              <p className="eyebrow">
                <span className="eyebrow__line" aria-hidden />
                Герой · {role}
              </p>
              <h1 className="hero-poster__name">{hero.name}</h1>
              {playstyle && <p className="hero-poster__lead">{playstyle}</p>}
              <div className="hero-poster__stats">
                <span>
                  <small>Тир</small>
                  <strong className={`hero-poster__tier hero-poster__tier--${profile ? profile.tier.toLowerCase() : 'c'}`}>
                    {profileLoading ? '…' : profile?.tier ?? '—'}
                  </strong>
                </span>
                <span>
                  <small>Место в мете</small>
                  <strong>{profileLoading ? '…' : profile ? `#${profile.rank} из ${profile.totalHeroes}` : '—'}</strong>
                </span>
                <span>
                  <small>Винрейт</small>
                  <strong>{profileLoading ? '…' : profile ? fmtPercent(profile.row.winrate, 1) : '—'}</strong>
                </span>
              </div>
              <div className="hero-poster__tags">
                <span className="hero-tag">{role}</span>
                {complexity && <span className="hero-tag">Сложность: {complexity}</span>}
                {(hero.tags ?? [])
                  .filter((tag) => tag.toLowerCase() !== role.toLowerCase())
                  .slice(0, 4)
                  .map((tag) => (
                  <span className="hero-tag hero-tag--ghost" key={tag}>
                    {tag}
                  </span>
                ))}
              </div>
            </div>
            {cutout && (
              <figure className="hero-poster__art">
                <img src={cutout} alt={`${hero.name} — арт героя`} referrerPolicy="no-referrer" />
              </figure>
            )}
          </div>
        </div>
      </section>

      <div className="container page-container hero-page">
        <section className="panel hero-block" aria-label="Ключевые показатели">
          <div className="panel__head">
            <div>
              <p className="panel__eyebrow">Цифры героя</p>
              <h3>Как играет {hero.name}</h3>
            </div>
            <span className="panel__stamp">analytics / hero-stats</span>
          </div>
          {profileLoading ? (
            <LoadingBanner compact label="Считаем статистику героя…" />
          ) : profile ? (
            <>
              <dl className="arena-kpi hero-kpi-grid">
                <div>
                  <dt>Винрейт</dt>
                  <dd>{fmtPercent(profile.row.winrate, 1)}</dd>
                </div>
                <div>
                  <dt>Частота выбора</dt>
                  <dd>{fmtPercent(profile.row.pickrate, 1)}</dd>
                </div>
                <div>
                  <dt>KDA</dt>
                  <dd>{fmtKda(profile.row.kda)}</dd>
                </div>
                <div>
                  <dt>Урон за матч</dt>
                  <dd>{fmtCompact(profile.avgDamage)}</dd>
                </div>
                <div>
                  <dt>Матчи в выборке</dt>
                  <dd>{fmtInt(profile.row.matches)}</dd>
                </div>
                <div>
                  <dt>Души за матч</dt>
                  <dd>{fmtCompact(profile.avgSouls)}</dd>
                </div>
                <div>
                  <dt>Место в мете</dt>
                  <dd>
                    #{profile.rank} из {profile.totalHeroes}
                  </dd>
                </div>
                <div>
                  <dt>Тир</dt>
                  <dd>{profile.tier}</dd>
                </div>
              </dl>
              {summary && (
                <aside className="hero-summary">
                  <span className="hero-summary__tape" aria-hidden />
                  <p className="hero-summary__eyebrow">Коротко о главном</p>
                  <p>{summary}</p>
                </aside>
              )}
            </>
          ) : (
            <p className="panel__note">Статистика героя временно недоступна — попробуйте обновить страницу позже.</p>
          )}
        </section>

        <section className="panel hero-block" aria-label="Способности и оружие">
          <div className="panel__head">
            <div>
              <p className="panel__eyebrow">Арсенал</p>
              <h3>Способности и оружие</h3>
            </div>
            <span className="panel__stamp">assets / items</span>
          </div>
          {abilityAssets === null ? (
            <LoadingBanner compact label="Загружаем способности…" />
          ) : abilities.length === 0 ? (
            <p className="panel__note">Ассеты способностей временно недоступны.</p>
          ) : (
            <div className="hero-abilities">
              {abilities.map((ability, index) => (
                <article
                  className={`hero-ability ${ability.isWeapon ? 'hero-ability--weapon' : ''}`}
                  key={`${ability.id}-${index}`}
                >
                  <header className="hero-ability__head">
                    <span className="hero-ability__icon" aria-hidden>
                      {ability.image ? (
                        <img src={ability.image} alt="" loading="lazy" referrerPolicy="no-referrer" />
                      ) : (
                        <i>{ability.name.slice(0, 1)}</i>
                      )}
                    </span>
                    <div>
                      <small>{ability.isWeapon ? 'Оружие' : `Способность ${index + 1}`}</small>
                      <h4>{ability.name}</h4>
                    </div>
                  </header>
                  {ability.description && <p className="hero-ability__desc">{ability.description}</p>}
                  {ability.stats.length > 0 && (
                    <ul className="hero-ability__stats">
                      {ability.stats.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  )}
                  {ability.tiers.length > 0 && (
                    <ul className="hero-ability__tiers">
                      {ability.tiers.map((tier) => (
                        <li key={tier.level}>
                          <b>{tier.level}</b>
                          <span>{tier.text}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>

        <div className="hero-two-col">
          <section className="panel hero-block" aria-label="Приоритет прокачки способностей">
            <div className="panel__head">
              <div>
                <p className="panel__eyebrow">Порядок прокачки</p>
                <h3>Какую способность качают первой</h3>
              </div>
              <span className="panel__stamp">ability-max-first-stats</span>
            </div>
            <p className="panel__note">
              Доля игроков, которые первыми довели способность до максимума. Винрейт — среди матчей этих игроков.
            </p>
            {maxFirstError ? (
              <p className="panel__note">Статистика приоритета способностей временно недоступна.</p>
            ) : maxFirst === null ? (
              <LoadingBanner compact label="Считаем порядок прокачки…" />
            ) : maxFirst.length === 0 ? (
              <p className="panel__note">Для этого героя пока нет данных о порядке прокачки.</p>
            ) : (
              <ol className="hero-maxfirst">
                {maxFirst.map((row) => (
                  <li className="hero-maxfirst__row" key={row.abilityId ?? 'none'}>
                    <span className="hero-maxfirst__name">
                      <strong>{row.name}</strong>
                      <small>
                        {fmtInt(row.players)} игроков · {fmtInt(row.matches)} матчей
                      </small>
                    </span>
                    <span className="hero-maxfirst__share" aria-hidden>
                      <i style={{ width: `${Math.round(row.share * 100)}%` }} />
                    </span>
                    <span className="hero-maxfirst__meta">
                      <strong>{fmtPercent(row.share, 1)}</strong>
                      <small>{fmtPercent(row.winrate, 1)} винрейт</small>
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </section>

          <section className="panel hero-block" aria-label="Баны и обмены героя">
            <div className="panel__head">
              <div>
                <p className="panel__eyebrow">Пик и бан</p>
                <h3>Баны и обмены</h3>
              </div>
              <span className="panel__stamp">hero-ban / hero-swap</span>
            </div>
            {banSwapLoading ? (
              <LoadingBanner compact label="Загружаем баны и обмены…" />
            ) : banSwapError || !banSwap ? (
              <p className="panel__note">Статистика банов и обменов временно недоступна.</p>
            ) : (
              <>
                <dl className="hero-bans">
                  <div>
                    <dt>Бан-рейт</dt>
                    <dd>{fmtPercent(banSwap.banRate, 1)}</dd>
                    <small>
                      {fmtCompact(banSwap.bans)} банов на {fmtCompact(banSwap.banSample)} матчей
                    </small>
                  </div>
                  <div>
                    <dt>Свап в героя</dt>
                    <dd>{fmtPercent(banSwap.swapInRate, 1)}</dd>
                    <small>
                      {fmtCompact(banSwap.swappedIn)} раз из {fmtCompact(banSwap.swapMatches)} матчей
                    </small>
                  </div>
                  <div>
                    <dt>Винрейт после свапа</dt>
                    <dd>{fmtPercent(banSwap.swapInWinrate, 1)}</dd>
                    <small>{fmtCompact(banSwap.swappedIn)} свапов в героя</small>
                  </div>
                  <div>
                    <dt>Свап из героя</dt>
                    <dd>{fmtPercent(banSwap.swapAwayRate, 1)}</dd>
                    <small>
                      {fmtCompact(banSwap.swappedAway)} из {fmtCompact(banSwap.pregamePicks)} пиков
                    </small>
                  </div>
                </dl>
                {banSwap.banSample === 0 && banSwap.swapMatches === 0 && (
                  <p className="panel__note">Для этого героя пока нет данных о банах и обменах.</p>
                )}
                <p className="panel__note">
                  Данные по разобранным демкам с 1 марта 2026 года: бан-рейт — доля матчей с известными банами, свапы
                  — доля игроков с известным предматчевым героем.
                </p>
              </>
            )}
          </section>
        </div>

        <section className="panel hero-block" aria-label="Винрейт по длине матча">
          <div className="panel__head">
            <div>
              <p className="panel__eyebrow">Длина матча</p>
              <h3>Когда герой сильнее</h3>
            </div>
            <div className="hero-duration__filters">
              <label className="filter filter--inline">
                <span>Режим</span>
                <div className="select-wrap">
                  <select
                    value={durationMode}
                    onChange={(event) => setDurationMode(event.target.value as HeroModeFilter)}
                    aria-label="Режим матчей"
                  >
                    {HERO_MODE_FILTERS.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={16} aria-hidden />
                </div>
              </label>
              <label className="filter filter--inline">
                <span>Звание</span>
                <div className="select-wrap">
                  <select
                    value={durationMode === 'street_brawl' ? 'all' : durationRank}
                    onChange={(event) => setDurationRank(event.target.value as HeroRankFilterId)}
                    aria-label="Минимальное звание"
                    disabled={durationMode === 'street_brawl'}
                    title={durationMode === 'street_brawl' ? 'В Street Brawl звание не учитывается' : undefined}
                  >
                    {HERO_RANK_FILTERS.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={16} aria-hidden />
                </div>
              </label>
            </div>
          </div>
          <p className="panel__note">
            Винрейт героя в матчах разной длительности по выбранному фильтру. Звание считается по среднему бейджу
            матча и учитывается только для обычных матчей.
          </p>
          {durationLoading ? (
            <LoadingBanner compact label="Считаем винрейт по длине матчей…" />
          ) : durationError || !durationRows ? (
            <p className="panel__note">
              Данные по длине матчей временно недоступны — попробуйте другой фильтр или обновите позже.
            </p>
          ) : (
            <>
              {durationPartial && (
                <p className="panel__note">Часть корзин не загрузилась — показаны доступные данные.</p>
              )}
              <div className="hero-duration">
                {durationRows.map((row) => (
                  <article className="hero-duration__row" key={row.id}>
                    <header>
                      <strong>{row.label}</strong>
                      <small>{fmtMatches(row.matches)}</small>
                    </header>
                    <div className="hero-duration__value">
                      <strong>{fmtPercent(row.winrate, 1)}</strong>
                      <small>винрейт</small>
                    </div>
                    <span className="hero-duration__bar" aria-hidden>
                      <i style={{ width: `${Math.round((row.winrate ?? 0) * 100)}%` }} />
                    </span>
                  </article>
                ))}
              </div>
            </>
          )}
        </section>

        <div className="hero-two-col">
          <section className="panel hero-block" aria-label="Лучшая сборка">
            <div className="panel__head">
              <div>
                <p className="panel__eyebrow">Что собирают сильные игроки</p>
                <h3>Лучшая сборка</h3>
              </div>
              <span className="panel__stamp">builds / high tier</span>
            </div>
            {buildLoading ? (
              <LoadingBanner compact label="Ищем лучшую сборку…" />
            ) : build ? (
              <BuildBlock build={build} />
            ) : (
              <p className="panel__note">Для этого героя пока нет сборок. Загляните в раздел «Сборки» позже.</p>
            )}
          </section>

          <section className="panel hero-block" aria-label="Популярные предметы">
            <div className="panel__head">
              <div>
                <p className="panel__eyebrow">Статистика покупок</p>
                <h3>Что чаще покупают</h3>
              </div>
              <span className="panel__stamp">item-stats · bucket=hero</span>
            </div>
            {items === null ? (
              <LoadingBanner compact label="Собираем популярные предметы…" />
            ) : items.length === 0 ? (
              <p className="panel__note">Статистика покупок по герою временно недоступна.</p>
            ) : (
              <ItemUsageList items={items} />
            )}
          </section>
        </div>

        <section className="panel hero-block" aria-label="Матчапы и синергии">
          <div className="panel__head">
            <div>
              <p className="panel__eyebrow">Матчапы</p>
              <h3>Против кого играть, а с кем — побеждать</h3>
            </div>
            <span className="panel__stamp">hero-counter / hero-synergy</span>
          </div>
          {matchupLoading ? (
            <LoadingBanner compact label="Считаем матчапы и синергии…" />
          ) : matchupError ? (
            <p className="panel__note">Статистика матчапов временно недоступна — попробуйте обновить страницу позже.</p>
          ) : (
            <>
              <p className="panel__note">
                Винрейт против конкретного врага и в паре с союзником. Дельта — разница с обычным винрейтом героя.
                Учитываются пары со 100+ матчами.
              </p>
              <div className="hero-matchups">
                <div className="hero-matchups__col">
                  <h4>Тяжелее всего против</h4>
                  {topCounters.length ? (
                    topCounters.map((row) => <MatchupRow key={row.heroId} row={row} heroes={heroMap} />)
                  ) : (
                    <p className="panel__note">Недостаточно данных.</p>
                  )}
                </div>
                <div className="hero-matchups__col">
                  <h4>Легче всего против</h4>
                  {bestCounters.length ? (
                    bestCounters.map((row) => <MatchupRow key={row.heroId} row={row} heroes={heroMap} />)
                  ) : (
                    <p className="panel__note">Недостаточно данных.</p>
                  )}
                </div>
                <div className="hero-matchups__col">
                  <h4>Лучшие напарники</h4>
                  {topPartners.length ? (
                    topPartners.map((row) => <MatchupRow key={row.heroId} row={row} heroes={heroMap} />)
                  ) : (
                    <p className="panel__note">Недостаточно данных.</p>
                  )}
                </div>
              </div>
            </>
          )}
        </section>

        <section className="panel hero-block" aria-label="Досье героя">
          <div className="panel__head">
            <div>
              <p className="panel__eyebrow">Досье</p>
              <h3>Лор и базовые показатели</h3>
            </div>
            <span className="panel__stamp">assets / heroes · starting_stats</span>
          </div>
          <div className="hero-dossier">
            <div className="hero-dossier__copy">
              {lore && <p>{lore}</p>}
              {roleText && (
                <p>
                  <strong>Роль:</strong> {roleText}
                </p>
              )}
              {playstyle && (
                <p>
                  <strong>Стиль игры:</strong> {playstyle}
                </p>
              )}
              {!lore && !roleText && !playstyle && (
                <p className="panel__note">Описание героя пока не переведено.</p>
              )}
            </div>
            <div className="hero-dossier__stats">
              <h4>Базовые показатели</h4>
              {baseStats.length ? (
                <dl className="hero-basestats">
                  {baseStats.map((line) => (
                    <div key={line.label}>
                      <dt>{line.label}</dt>
                      <dd>{line.value}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="panel__note">Базовые статы временно недоступны.</p>
              )}
            </div>
          </div>
        </section>

        <div className="hero-two-col hero-two-col--bottom">
          <section className="panel hero-block" aria-label="Последний патч">
            <div className="panel__head">
              <div>
                <p className="panel__eyebrow">Патчи</p>
                <h3>Последнее упоминание героя</h3>
              </div>
              <span className="panel__stamp">patches</span>
            </div>
            {patch === undefined ? (
              <LoadingBanner compact label="Ищем свежие патчи…" />
            ) : patch ? (
              <article className="hero-patch">
                <header className="hero-patch__head">
                  <h4>{patch.title}</h4>
                  <small>{patchDate(patch.pubDate)}</small>
                </header>
                <p className="hero-patch__snippet">{patch.snippet}</p>
                <div className="hero-patch__actions">
                  {patch.link && (
                    <a className="btn btn--ghost btn--sm" href={patch.link} target="_blank" rel="noreferrer">
                      Открыть патч <ExternalLink size={13} aria-hidden />
                    </a>
                  )}
                  <a className="btn btn--ghost btn--sm" href="#/patches">
                    Все патчи
                  </a>
                </div>
              </article>
            ) : (
              <p className="panel__note">В последних патчах герой не упоминается.</p>
            )}
          </section>

          <section className="panel hero-block" aria-label="Лучшие игроки">
            <div className="panel__head">
              <div>
                <p className="panel__eyebrow">Лидерборд</p>
                <h3>Лучшие игроки на герое</h3>
              </div>
              <label className="filter filter--inline">
                <span>Регион</span>
                <div className="select-wrap">
                  <select value={region} onChange={(event) => setRegion(event.target.value)} aria-label="Регион лидерборда">
                    {REGIONS.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={16} aria-hidden />
                </div>
              </label>
            </div>
            {leaderboardLoading ? (
              <LoadingBanner compact label="Загружаем лидерборд…" />
            ) : leaderboardError ? (
              <p className="panel__note">Лидерборд временно недоступен — попробуйте выбрать другой регион или обновить позже.</p>
            ) : !leaderboard || leaderboard.length === 0 ? (
              <p className="panel__note">В этом регионе пока нет данных лидерборда по герою.</p>
            ) : (
              <ol className="hero-leaderboard">
                {leaderboard.slice(0, 10).map((entry, index) => {
                  const accountId = entry.possible_account_ids?.[0];
                  const label = entry.account_name || `Игрок #${accountId ?? index + 1}`;
                  return (
                    <li key={`${entry.rank}-${entry.account_name}-${index}`}>
                      <span className="hero-leaderboard__rank">{String(entry.rank).padStart(2, '0')}</span>
                      {accountId ? (
                        <a href={`#${playerPath(accountId)}`}>{label}</a>
                      ) : (
                        <span>{label}</span>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </div>
      </div>
      <MoreTools current="#/heroes" />
    </PageShell>
  );
}
