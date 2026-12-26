import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { ChevronDown, RefreshCw } from 'lucide-react';
import { getHeroMetaStats, getRankDistribution, loadHeroes, loadRanks } from '../api';
import { ErrorState, PageShell } from '../components/Layout';
import { HeroAvatar } from '../components/MatchBits';
import { buildHeroMeta, buildRankDistribution, type HeroMetaRow } from '../lib/arena';
import { fmtCompact, fmtInt, fmtKda, fmtMatches, fmtPercent } from '../lib/format';
import type { Hero, Rank } from '../types';

type SortKey = 'winrate' | 'pickrate' | 'kda' | 'damage';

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

  const heroMap = useMemo(() => new Map(heroes.map((hero) => [hero.id, hero])), [heroes]);
  const rankMap = useMemo(() => new Map(ranks.map((rank) => [rank.tier, rank])), [ranks]);
  const sorted = useMemo(() => sortHeroes(rows, sort), [rows, sort]);
  const topWin = useMemo(() => sortHeroes(rows, 'winrate')[0], [rows]);
  const topPick = useMemo(() => sortHeroes(rows, 'pickrate')[0], [rows]);
  const totalMatches = rows.reduce((sum, row) => sum + row.matches, 0);
  const totalPlayers = distribution.reduce((sum, row) => sum + row.players, 0);

  const heroLabel = (row: HeroMetaRow | undefined) =>
    row ? heroMap.get(row.heroId)?.name ?? `Герой #${row.heroId}` : '—';

  return (
    <PageShell>
      <section className="arena-hero meta-hero">
        <div className="container">
          <div className="arena-hero__bar">
            <a className="crumb" href="#/">
              На главную
            </a>
            <div className="arena-hero__actions">
              <span className="live-updated">{loadedAt ? 'данные Deadlock API' : 'загружаем…'}</span>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setRefreshKey((key) => key + 1)}
                disabled={loading}
              >
                <RefreshCw size={14} className={loading ? 'spin' : ''} aria-hidden /> Обновить
              </button>
            </div>
          </div>

          <p className="eyebrow">
            <span className="eyebrow__line" aria-hidden />
            Мета Арены · глобальная статистика
          </p>
          <div className="arena-hero__title">
            <div>
              <h1>
                Мета <span>Арены</span>
              </h1>
              <p className="arena-hero__lead">
                Винрейт и популярность всех героев Deadlock плюс то, как игроки распределены по рейтинговым рангам. Один
                срез — чтобы понять, кто сейчас тащит, а кто ждёт патча.
              </p>
            </div>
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
          </div>
        </div>
      </section>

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
                <strong>{rows.length}</strong> героев · <strong>{fmtMatches(totalMatches)}</strong> в выборке
              </p>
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
                                <strong>{heroLabel(row)}</strong>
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
          </>
        )}
      </div>
    </PageShell>
  );
}
