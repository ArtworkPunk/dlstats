import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { ChevronDown, RefreshCw } from 'lucide-react';
import {
  getBadgeDistribution,
  getGameStats,
  getHeroBadgeStats,
  getHeroMetaStats,
  getHeroScoreboard,
  getHeroWeeklyStats,
  getItemStats,
  getRankDistribution,
  loadHeroes,
  loadRanks,
} from '../api';
import { ErrorState, MoreTools, PageHead, PageShell } from '../components/Layout';
import { LoadingBanner } from '../components/LoadingBanner';
import { HeroAvatar } from '../components/MatchBits';
import {
  HERO_SCOREBOARDS,
  META_RANK_FILTERS,
  TIER_LETTERS,
  assignWinrateTiers,
  buildBadgeTierDistribution,
  buildHeroMeta,
  buildRankDistribution,
  buildTierMeta,
  buildWeekMovers,
  formatScoreboardValue,
  type HeroMetaRow,
  type HeroScoreboardMetric,
  type MetaRankTier,
  type TierLetter,
  type WeekMovers,
} from '../lib/arena';
import { heroPath } from '../lib/heroes';
import { buildItemMeta, type MetaItemRow } from '../lib/items';
import { fmtCompact, fmtDate, fmtDecimal, fmtDuration, fmtInt, fmtKda, fmtMatches, fmtPercent } from '../lib/format';
import type {
  AnalyticsGameStats,
  AnalyticsHeroStats,
  BadgeDistributionEntry,
  Hero,
  HeroScoreboardEntry,
  Rank,
} from '../types';

type SortKey = 'winrate' | 'pickrate' | 'kda' | 'damage';

const TIER_TITLES: Record<TierLetter, string> = {
  S: 'Сильнейшие',
  A: 'Сильные',
  B: 'Ровные',
  C: 'Слабые',
};

const SORTS: { id: SortKey; label: string }[] = [
  { id: 'winrate', label: 'По винрейту' },
  { id: 'pickrate', label: 'По частоте выбора' },
  { id: 'kda', label: 'По KDA' },
  { id: 'damage', label: 'По урону за матч' },
];

const ROLE_LABELS: Record<string, string> = {
  mystic: 'Мистик',
  marksman: 'Стрелок',
  brawler: 'Боец',
  healer: 'Целитель',
  assassin: 'Убийца',
};

function sortHeroes(rows: HeroMetaRow[], sort: SortKey): HeroMetaRow[] {
  return [...rows].sort((a, b) => {
    if (sort === 'pickrate') return b.pickrate - a.pickrate;
    if (sort === 'kda') return b.kda - a.kda;
    if (sort === 'damage') return b.avgDamage - a.avgDamage;
    return b.winrate - a.winrate;
  });
}

export function MetaPage() {
  const [rows, setRows] = useState<HeroMetaRow[]>([]);
  const [distribution, setDistribution] = useState<{ rank: number; players: number; share: number }[]>([]);
  const [heroes, setHeroes] = useState<Hero[]>([]);
  const [ranks, setRanks] = useState<Rank[]>([]);
  const [sort, setSort] = useState<SortKey>('winrate');
  const [rankTier, setRankTier] = useState<MetaRankTier | 'all'>('all');
  const [badgeRows, setBadgeRows] = useState<AnalyticsHeroStats[] | null>(null);
  const [badgeLoading, setBadgeLoading] = useState(false);
  const [badgeError, setBadgeError] = useState<string | null>(null);
  const [itemRows, setItemRows] = useState<MetaItemRow[]>([]);
  const [movers, setMovers] = useState<WeekMovers | null>(null);
  const [gameStats, setGameStats] = useState<AnalyticsGameStats | null>(null);
  const [gameStatsLoading, setGameStatsLoading] = useState(true);
  const [gameStatsError, setGameStatsError] = useState(false);
  const [scoreMetric, setScoreMetric] = useState<HeroScoreboardMetric>('winrate');
  const [scoreRows, setScoreRows] = useState<HeroScoreboardEntry[] | null>(null);
  const [scoreLoading, setScoreLoading] = useState(true);
  const [scoreError, setScoreError] = useState(false);
  const [badgeDist, setBadgeDist] = useState<BadgeDistributionEntry[] | null>(null);
  const [badgeDistLoading, setBadgeDistLoading] = useState(true);
  const [badgeDistError, setBadgeDistError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loadedAt, setLoadedAt] = useState(0);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    Promise.all([
      getHeroMetaStats(),
      getRankDistribution(),
      loadHeroes().catch(() => [] as Hero[]),
      loadRanks().catch(() => [] as Rank[]),
    ])
      .then(([stats, dist, heroList, rankList]) => {
        if (!alive) return;
        setRows(buildHeroMeta(stats));
        setDistribution(buildRankDistribution(dist));
        setHeroes(heroList);
        setRanks(rankList);
        setLoadedAt(Date.now());
      })
      .catch((caught: unknown) => {
        if (!alive) return;
        setError(caught instanceof Error ? caught.message : 'Не удалось загрузить мету Арены.');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [refreshKey]);

  useEffect(() => {
    let alive = true;
    if (rankTier === 'all' || badgeRows || badgeError) return;
    setBadgeLoading(true);
    getHeroBadgeStats()
      .then((list) => {
        if (alive) setBadgeRows(list);
      })
      .catch((caught: unknown) => {
        if (alive) setBadgeError(caught instanceof Error ? caught.message : 'Не удалось загрузить статистику звания.');
      })
      .finally(() => {
        if (alive) setBadgeLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [rankTier, badgeRows, badgeError]);

  useEffect(() => {
    let alive = true;
    getHeroWeeklyStats()
      .then((list) => {
        if (alive) setMovers(buildWeekMovers(list));
      })
      .catch(() => {
        // Панель динамики необязательна: без неё мета остаётся рабочей.
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    let alive = true;
    getItemStats()
      .then((list) => {
        if (alive) setItemRows(buildItemMeta(list));
      })
      .catch(() => {
        // Тир-лист предметов необязателен: без него страница меты остаётся рабочей.
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    let alive = true;
    setGameStatsLoading(true);
    setGameStatsError(false);
    getGameStats()
      .then((list) => {
        if (alive) setGameStats(list[0] ?? null);
      })
      .catch(() => {
        if (alive) setGameStatsError(true);
      })
      .finally(() => {
        if (alive) setGameStatsLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [refreshKey]);

  useEffect(() => {
    let alive = true;
    setScoreRows(null);
    setScoreLoading(true);
    setScoreError(false);
    getHeroScoreboard(scoreMetric)
      .then((list) => {
        if (alive) setScoreRows(list);
      })
      .catch(() => {
        if (alive) setScoreError(true);
      })
      .finally(() => {
        if (alive) setScoreLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [scoreMetric, refreshKey]);

  useEffect(() => {
    let alive = true;
    setBadgeDistLoading(true);
    setBadgeDistError(false);
    getBadgeDistribution()
      .then((list) => {
        if (alive) setBadgeDist(list);
      })
      .catch(() => {
        if (alive) setBadgeDistError(true);
      })
      .finally(() => {
        if (alive) setBadgeDistLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [refreshKey]);

  const heroMap = useMemo(() => new Map(heroes.map((hero) => [hero.id, hero])), [heroes]);
  const rankMap = useMemo(() => new Map(ranks.map((rank) => [rank.tier, rank])), [ranks]);
  const badgeTierRows = useMemo(
    () => (badgeDist ? buildBadgeTierDistribution(badgeDist) : []),
    [badgeDist],
  );
  const metaRows = useMemo(() => {
    if (rankTier === 'all') return rows;
    return badgeRows ? buildTierMeta(badgeRows, rankTier) : [];
  }, [rows, rankTier, badgeRows]);
  const sorted = useMemo(() => sortHeroes(metaRows, sort), [metaRows, sort]);
  const tiers = useMemo(() => assignWinrateTiers(metaRows), [metaRows]);
  const topWin = useMemo(() => sortHeroes(metaRows, 'winrate')[0], [metaRows]);
  const topPick = useMemo(() => sortHeroes(metaRows, 'pickrate')[0], [metaRows]);
  const totalMatches = metaRows.reduce((sum, row) => sum + row.matches, 0);
  const totalPlayers = distribution.reduce((sum, row) => sum + row.players, 0);
  const rankFilterLabel = (id: MetaRankTier | 'all') =>
    id === 'all'
      ? 'Все звания'
      : rankMap.get(id)?.name ?? META_RANK_FILTERS.find((item) => item.id === id)?.fallback ?? `Звание ${id}`;

  const heroLabel = (row: HeroMetaRow | undefined) =>
    row ? heroMap.get(row.heroId)?.name ?? `Герой #${row.heroId}` : '—';

  return (
    <PageShell>
      <PageHead
        className="meta-hero"
        eyebrow="Мета Арены · глобальная статистика"
        title={
          <>
            Мета <span>Арены</span>
          </>
        }
        lead="Винрейт и популярность всех героев Deadlock плюс то, как игроки распределены по рейтинговым рангам. Один срез — чтобы понять, кто сейчас тащит, а кто ждёт патча."
        updated={loadedAt ? 'данные Deadlock API' : 'загружаем…'}
        actions={
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={() => setRefreshKey((key) => key + 1)}
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? 'spin' : ''} aria-hidden /> Обновить
          </button>
        }
        kpi={
          <dl className="arena-kpi">
            <div>
              <dt>Матчей в выборке</dt>
              <dd>{fmtInt(totalMatches)}</dd>
            </div>
            <div>
              <dt>Игроков с рангом</dt>
              <dd>{fmtInt(totalPlayers)}</dd>
            </div>
            <div>
              <dt>Лидер по винрейту</dt>
              <dd className="arena-kpi__text">
                {heroLabel(topWin)} · {topWin ? fmtPercent(topWin.winrate, 1) : '—'}
              </dd>
            </div>
            <div>
              <dt>Чаще всех пикают</dt>
              <dd className="arena-kpi__text">
                {heroLabel(topPick)} · {topPick ? fmtPercent(topPick.pickrate, 1) : '—'}
              </dd>
            </div>
          </dl>
        }
      />

      <div className="container page-container meta-content">
        {loading && rows.length === 0 ? (
          <div className="arena-loading" role="status">
            <span className="loader-dot" aria-hidden /> Считаем мету Арены…
          </div>
        ) : error && rows.length === 0 ? (
          <ErrorState
            title="Мета Арены недоступна"
            message={error}
            action={
              <div className="state-card__actions">
                <button type="button" className="btn btn--primary" onClick={() => setRefreshKey((key) => key + 1)}>
                  <RefreshCw size={16} aria-hidden /> Повторить
                </button>
                <a className="btn btn--ghost" href="#/">
                  На главную
                </a>
              </div>
            }
          />
        ) : (
          <>
            {error && (
              <div className="notice notice--warning" role="status">
                <span>Не удалось обновить мету: {error} Показаны последние загруженные данные.</span>
              </div>
            )}

            <div className="tab-toolbar meta-toolbar">
              <p className="tab-toolbar__summary">
                <strong>{metaRows.length}</strong> героев · <strong>{fmtMatches(totalMatches)}</strong> в выборке
              </p>
              <div className="arena-filters" role="tablist" aria-label="Фильтр по званию">
                <button
                  type="button"
                  role="tab"
                  aria-selected={rankTier === 'all'}
                  className={`arena-filter ${rankTier === 'all' ? 'is-active' : ''}`}
                  onClick={() => setRankTier('all')}
                >
                  Все звания
                </button>
                {META_RANK_FILTERS.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    role="tab"
                    aria-selected={rankTier === option.id}
                    className={`arena-filter ${rankTier === option.id ? 'is-active' : ''}`}
                    onClick={() => setRankTier(option.id)}
                  >
                    {rankFilterLabel(option.id)}
                  </button>
                ))}
              </div>
              <label className="filter filter--inline">
                <span>Сортировка</span>
                <div className="select-wrap">
                  <select value={sort} onChange={(event) => setSort(event.target.value as SortKey)}>
                    {SORTS.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={16} aria-hidden />
                </div>
              </label>
            </div>

            {rankTier !== 'all' && badgeError && (
              <div className="notice notice--warning" role="status">
                <span>Не удалось загрузить статистику звания: {badgeError}</span>
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => setBadgeError(null)}>
                  Повторить
                </button>
              </div>
            )}

            {rankTier !== 'all' && badgeLoading && metaRows.length === 0 && !badgeError && (
              <div className="arena-loading" role="status">
                <span className="loader-dot" aria-hidden /> Считаем героев звания «{rankFilterLabel(rankTier)}»…
              </div>
            )}

            {metaRows.length > 0 && (
              <section className="panel meta-panel">
                <div className="panel__head">
                  <div>
                    <p className="panel__eyebrow">Тир-лист · {rankFilterLabel(rankTier)}</p>
                    <h3>Кто сильнее в выборке</h3>
                  </div>
                  <span className="panel__stamp">S / A / B / C по винрейту</span>
                </div>
                <p className="panel__note">
                  Тиры считаются от среднего винрейта выборки: S — заметно выше среднего, C — заметно ниже. Винрейт
                  взвешен по числу матчей героя.
                </p>
                <div className="meta-tiers">
                  {TIER_LETTERS.map((letter) => (
                    <div className={`meta-tier meta-tier--${letter.toLowerCase()}`} key={letter}>
                      <header>
                        <strong>{letter}</strong>
                        <span>{TIER_TITLES[letter]}</span>
                      </header>
                      <ul>
                        {tiers[letter].map((row) => (
                          <li key={row.heroId}>
                            <HeroAvatar hero={heroMap.get(row.heroId)} heroId={row.heroId} size="sm" />
                            <a href={`#${heroPath(heroMap.get(row.heroId))}`}>{heroLabel(row)}</a>
                            <em>{fmtPercent(row.winrate, 1)}</em>
                          </li>
                        ))}
                        {tiers[letter].length === 0 && <li className="meta-tier__empty">Нет героев</li>}
                      </ul>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {movers && (movers.risers.length > 0 || movers.fallers.length > 0) && (
              <section className="panel meta-panel">
                <div className="panel__head">
                  <div>
                    <p className="panel__eyebrow">Динамика за неделю</p>
                    <h3>Кто на подъёме, а кто просел</h3>
                  </div>
                  <span className="panel__stamp">
                    {movers.prevStart && movers.weekStart
                      ? `${fmtDate(movers.prevStart)} → ${fmtDate(movers.weekStart)}`
                      : 'analytics / hero-stats'}
                  </span>
                </div>
                <p className="panel__note">
                  Разница винрейта между последней полной неделей и предыдущей. В расчёт попадают герои с не менее 1000
                  решённых матчей в каждой из двух недель.
                </p>
                <div className="meta-movers">
                  {[
                    { key: 'risers', title: 'На подъёме', rows: movers.risers },
                    { key: 'fallers', title: 'Просели', rows: movers.fallers },
                  ].map((column) => (
                    <div className={`meta-mover-col meta-mover-col--${column.key}`} key={column.key}>
                      <h4>{column.title}</h4>
                      <ul>
                        {column.rows.map((row) => (
                          <li key={row.heroId}>
                            <HeroAvatar hero={heroMap.get(row.heroId)} heroId={row.heroId} size="sm" />
                            <span className="meta-mover__name">
                              <strong>{heroMap.get(row.heroId)?.name ?? `Герой #${row.heroId}`}</strong>
                              <small>
                                {fmtPercent(row.prevWinrate, 1)} → {fmtPercent(row.winrate, 1)}
                              </small>
                            </span>
                            <strong className={row.delta >= 0 ? 'is-positive' : 'is-negative'}>
                              {row.delta >= 0 ? '+' : '−'}
                              {fmtDecimal(Math.abs(row.delta) * 100, 1)}%
                            </strong>
                          </li>
                        ))}
                        {column.rows.length === 0 && <li className="meta-tier__empty">Нет данных</li>}
                      </ul>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section className="panel meta-panel">
              <div className="panel__head">
                <div>
                  <p className="panel__eyebrow">Глобальный винрейт</p>
                  <h3>Герои Арены</h3>
                </div>
                <span className="panel__stamp">analytics / hero-stats</span>
              </div>
              <p className="panel__note">
                Все обработанные матчи из выборки Deadlock API. Винрейт — доля побед среди решённых матчей, выбор — доля
                матчей героя от всех матчей выборки.
              </p>
              <div className="meta-table-wrap">
                <table className="meta-table">
                  <thead>
                    <tr>
                      <th scope="col">#</th>
                      <th scope="col">Герой</th>
                      <th scope="col">Винрейт</th>
                      <th scope="col" className="num">
                        Матчи
                      </th>
                      <th scope="col" className="num">
                        Выбор
                      </th>
                      <th scope="col" className="num">
                        KDA
                      </th>
                      <th scope="col" className="num">
                        Души / матч
                      </th>
                      <th scope="col" className="num">
                        Урон / матч
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {sorted.map((row, index) => {
                      const hero = heroMap.get(row.heroId);
                      const role = hero?.description?.role ?? ROLE_LABELS[hero?.hero_type ?? ''] ?? 'Герой';
                      return (
                        <tr key={row.heroId}>
                          <td className="meta-rank">{String(index + 1).padStart(2, '0')}</td>
                          <td>
                            <div className="meta-hero-cell">
                              <HeroAvatar hero={hero} heroId={row.heroId} size="sm" />
                              <span>
                                <strong>
                                  <a href={`#${heroPath(hero)}`}>{heroLabel(row)}</a>
                                </strong>
                                <small>{role}</small>
                              </span>
                            </div>
                          </td>
                          <td className="meta-win">
                            <strong>{fmtPercent(row.winrate, 1)}</strong>
                            <span className="meta-winbar" aria-hidden>
                              <i style={{ width: `${row.winrate * 100}%` }} />
                            </span>
                          </td>
                          <td className="num">{fmtInt(row.matches)}</td>
                          <td className="num">{fmtPercent(row.pickrate, 1)}</td>
                          <td className="num">{fmtKda(row.kda)}</td>
                          <td className="num">{fmtCompact(row.avgSouls)}</td>
                          <td className="num">{fmtCompact(row.avgDamage)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="panel meta-panel">
              <div className="panel__head">
                <div>
                  <p className="panel__eyebrow">Рейтинговая лестница</p>
                  <h3>Распределение игроков по рангам</h3>
                </div>
                <span className="panel__stamp">players / rank / distribution</span>
              </div>
              <p className="panel__note">
                По последнему рейтинговому матчу каждого игрока в выборке. Игроки без ранга и на калибровке сюда не
                попадают, поэтому сумма меньше всей базы.
              </p>
              <ol className="rank-dist">
                {distribution.map((row) => {
                  const rank = rankMap.get(row.rank);
                  return (
                    <li
                      key={row.rank}
                      className="rank-row"
                      style={{ '--rank-color': rank?.color ?? '#9c8be6' } as CSSProperties}
                    >
                      <div className="rank-row__head">
                        <span className="rank-row__name">
                          <i aria-hidden /> {rank?.name ?? `Ранг ${row.rank}`}
                        </span>
                        <strong>{fmtPercent(row.share, 1)}</strong>
                      </div>
                      <div className="rank-row__bar" aria-hidden>
                        <i style={{ width: `${row.share * 100}%` }} />
                      </div>
                      <small>{fmtInt(row.players)} игроков</small>
                    </li>
                  );
                })}
              </ol>
            </section>

            <section className="panel meta-panel" aria-label="Мир игры">
              <div className="panel__head">
                <div>
                  <p className="panel__eyebrow">Мир игры</p>
                  <h3>Средний матч Deadlock</h3>
                </div>
                <span className="panel__stamp">analytics / game-stats</span>
              </div>
              <p className="panel__note">
                Агрегаты по всем обработанным матчам за доступный период. Показатели — в среднем на игрока за матч.
              </p>
              {gameStatsLoading ? (
                <LoadingBanner compact label="Собираем статистику матчей…" />
              ) : gameStatsError || !gameStats ? (
                <p className="panel__note">Статистика матчей временно недоступна.</p>
              ) : (
                <dl className="arena-kpi meta-game-kpi">
                  <div>
                    <dt>Матчей</dt>
                    <dd>{fmtInt(gameStats.total_matches)}</dd>
                  </div>
                  <div>
                    <dt>Игроков</dt>
                    <dd>{fmtInt(gameStats.total_players)}</dd>
                  </div>
                  <div>
                    <dt>Длительность</dt>
                    <dd>{fmtDuration(gameStats.avg_duration_s)}</dd>
                  </div>
                  <div>
                    <dt>Убийства / смерти / помощь</dt>
                    <dd>
                      {fmtDecimal(gameStats.avg_kills, 1)} / {fmtDecimal(gameStats.avg_deaths, 1)} /{' '}
                      {fmtDecimal(gameStats.avg_assists, 1)}
                    </dd>
                  </div>
                  <div>
                    <dt>K/D</dt>
                    <dd>{fmtDecimal(gameStats.avg_kd_ratio, 2)}</dd>
                  </div>
                  <div>
                    <dt>Души за матч</dt>
                    <dd>{fmtCompact(gameStats.avg_net_worth)}</dd>
                  </div>
                  <div>
                    <dt>Урон игрокам</dt>
                    <dd>{fmtCompact(gameStats.avg_player_damage)}</dd>
                  </div>
                  <div>
                    <dt>Урон по боссам</dt>
                    <dd>{fmtCompact(gameStats.avg_boss_damage)}</dd>
                  </div>
                  <div>
                    <dt>Лечение</dt>
                    <dd>{fmtCompact(gameStats.avg_player_healing)}</dd>
                  </div>
                  <div>
                    <dt>Точность</dt>
                    <dd>{fmtPercent(gameStats.avg_accuracy, 1)}</dd>
                  </div>
                  <div>
                    <dt>Крит. выстрелы</dt>
                    <dd>{fmtPercent(gameStats.avg_crit_rate, 1)}</dd>
                  </div>
                  <div>
                    <dt>Крипы / нейтралы</dt>
                    <dd>
                      {fmtDecimal(gameStats.avg_creep_kills, 1)} / {fmtDecimal(gameStats.avg_neutral_kills, 1)}
                    </dd>
                  </div>
                  <div>
                    <dt>Первый босс середины</dt>
                    <dd>{fmtDuration(gameStats.avg_first_mid_boss_time_s)}</dd>
                  </div>
                  <div>
                    <dt>Босс середины убит</dt>
                    <dd>{fmtPercent(gameStats.mid_boss_kill_rate, 1)}</dd>
                  </div>
                  <div>
                    <dt>Заброшенные матчи</dt>
                    <dd>{fmtPercent(gameStats.abandon_rate, 1)}</dd>
                  </div>
                  <div>
                    <dt>Первый бафф</dt>
                    <dd>{fmtDuration(gameStats.avg_first_permanent_buff_time_s)}</dd>
                  </div>
                </dl>
              )}
            </section>

            <section className="panel meta-panel" aria-label="Рекорды героев">
              <div className="panel__head">
                <div>
                  <p className="panel__eyebrow">Рекорды героев</p>
                  <h3>Лучшие по метрике</h3>
                </div>
                <label className="filter filter--inline">
                  <span>Метрика</span>
                  <div className="select-wrap">
                    <select
                      value={scoreMetric}
                      onChange={(event) => setScoreMetric(event.target.value as HeroScoreboardMetric)}
                      aria-label="Метрика рекордов героев"
                    >
                      {HERO_SCOREBOARDS.map((option) => (
                        <option key={option.id} value={option.id}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown size={16} aria-hidden />
                  </div>
                </label>
              </div>
              <p className="panel__note">Топ-10 героев по выбранной метрике среди всех обработанных матчей.</p>
              {scoreLoading ? (
                <LoadingBanner compact label="Считаем рекорды героев…" />
              ) : scoreError || !scoreRows ? (
                <p className="panel__note">Рекорды героев временно недоступны — попробуйте позже.</p>
              ) : scoreRows.length === 0 ? (
                <p className="panel__note">Нет данных.</p>
              ) : (
                <div className="meta-table-wrap">
                  <table className="meta-table meta-table--compact">
                    <thead>
                      <tr>
                        <th scope="col">#</th>
                        <th scope="col">Герой</th>
                        <th scope="col" className="num">
                          Значение
                        </th>
                        <th scope="col" className="num">
                          Матчи
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {scoreRows.slice(0, 10).map((row) => {
                        const hero = heroMap.get(row.hero_id);
                        return (
                          <tr key={row.hero_id}>
                            <td className="meta-rank">{String(row.rank).padStart(2, '0')}</td>
                            <td>
                              <div className="meta-hero-cell">
                                <HeroAvatar hero={hero} heroId={row.hero_id} size="sm" />
                                <span>
                                  <strong>
                                    <a href={`#${heroPath(hero)}`}>
                                      {hero?.name ?? `Герой #${row.hero_id}`}
                                    </a>
                                  </strong>
                                </span>
                              </div>
                            </td>
                            <td className="num">
                              <strong>{formatScoreboardValue(scoreMetric, row.value)}</strong>
                            </td>
                            <td className="num">{fmtInt(row.matches)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="panel meta-panel" aria-label="Распределение по бейджам">
              <div className="panel__head">
                <div>
                  <p className="panel__eyebrow">Бейджи</p>
                  <h3>Игроки по тирам званий</h3>
                </div>
                <span className="panel__stamp">analytics / badge-distribution</span>
              </div>
              <p className="panel__note">
                Игроки — по званию из последнего рейтингового матча, матчи — по среднему бейджу матча. Доли считаются
                среди игроков с рангом.
              </p>
              {badgeDistLoading ? (
                <LoadingBanner compact label="Считаем распределение по бейджам…" />
              ) : badgeDistError || !badgeDist ? (
                <p className="panel__note">Распределение по бейджам временно недоступно.</p>
              ) : (
                <ol className="rank-dist badge-dist">
                  {badgeTierRows.map((row) => {
                    const rank = rankMap.get(row.tier);
                    return (
                      <li
                        key={row.tier}
                        className="rank-row"
                        style={{ '--rank-color': rank?.color ?? '#9c8be6' } as CSSProperties}
                      >
                        <div className="rank-row__head">
                          <span className="rank-row__name">
                            <i aria-hidden /> {rank?.name ?? `Тир ${row.tier}`}
                          </span>
                          <strong>{fmtPercent(row.share, 1)}</strong>
                        </div>
                        <div className="rank-row__bar" aria-hidden>
                          <i style={{ width: `${row.share * 100}%` }} />
                        </div>
                        <small>
                          {fmtInt(row.players)} игроков · {fmtInt(row.matches)} матчей
                        </small>
                      </li>
                    );
                  })}
                </ol>
              )}
            </section>

            {itemRows.length > 0 && (
              <section className="panel meta-panel">
                <div className="panel__head">
                  <div>
                    <p className="panel__eyebrow">Тир-лист предметов</p>
                    <h3>Что чаще приносит победы</h3>
                  </div>
                  <span className="panel__stamp">analytics / item-stats · от 50 тыс. матчей</span>
                </div>
                <p className="panel__note">
                  Винрейт предмета считается по матчам, где его купили. Популярность и дерево улучшений — на странице
                  предметов. Высокий винрейт не гарантирует пользу в каждой сборке: предметы покупают под ситуацию.
                </p>
                <div className="meta-table-wrap">
                  <table className="meta-table">
                    <thead>
                      <tr>
                        <th scope="col">#</th>
                        <th scope="col">Предмет</th>
                        <th scope="col">Винрейт</th>
                        <th scope="col" className="num">
                          Матчи
                        </th>
                        <th scope="col" className="num">
                          Покупка
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {itemRows.slice(0, 12).map((row, index) => (
                        <tr key={row.id}>
                          <td className="meta-rank">{String(index + 1).padStart(2, '0')}</td>
                          <td>
                            <a className="meta-item-link" href="#/items">
                              <span className={`shop-art meta-item-art shop-art--${row.slot}`}>
                                {row.image ? (
                                  <img src={row.image} alt="" loading="lazy" referrerPolicy="no-referrer" />
                                ) : (
                                  <i>{row.name.slice(0, 1)}</i>
                                )}
                              </span>
                              {row.name}
                            </a>
                          </td>
                          <td className="meta-win">
                            <strong>{fmtPercent(row.winrate, 1)}</strong>
                            <span className="meta-winbar" aria-hidden>
                              <i style={{ width: `${row.winrate * 100}%` }} />
                            </span>
                          </td>
                          <td className="num">{fmtInt(row.matches)}</td>
                          <td className="num">{fmtDecimal(row.avgBuyRelative)}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </>
        )}
      </div>
      <MoreTools current="#/meta" />
    </PageShell>
  );
}
