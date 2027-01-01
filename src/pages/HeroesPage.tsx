import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, RefreshCw, Search } from 'lucide-react';
import { getHeroMetaStats, loadHeroes } from '../api';
import { ErrorState, MoreTools, PageHead, PageShell } from '../components/Layout';
import { LoadingBanner } from '../components/LoadingBanner';
import { heroImage } from '../components/MatchBits';
import { fmtInt, fmtPercent } from '../lib/format';
import {
  HERO_COMPLEXITY_LABELS,
  HERO_ROLE_LABELS,
  buildHeroDirectory,
  heroPath,
  type HeroDirectoryRow,
} from '../lib/heroes';
import type { AnalyticsHeroStats, Hero } from '../types';

type SortKey = 'winrate' | 'pickrate' | 'kda' | 'matches' | 'name';

const SORTS: { id: SortKey; label: string }[] = [
  { id: 'winrate', label: 'По винрейту' },
  { id: 'pickrate', label: 'По частоте выбора' },
  { id: 'kda', label: 'По KDA' },
  { id: 'matches', label: 'По числу матчей' },
  { id: 'name', label: 'По имени' },
];

function sortDirectory(rows: HeroDirectoryRow[], sort: SortKey): HeroDirectoryRow[] {
  return [...rows].sort((a, b) => {
    if (sort === 'name') return a.hero.name.localeCompare(b.hero.name, 'ru');
    if (sort === 'pickrate') return b.pickrate - a.pickrate || b.matches - a.matches;
    if (sort === 'kda') return b.kda - a.kda || b.matches - a.matches;
    if (sort === 'matches') return b.matches - a.matches || b.winrate - a.winrate;
    return b.winrate - a.winrate || b.matches - a.matches;
  });
}

function DirectoryCard({ row }: { row: HeroDirectoryRow }) {
  const { hero } = row;
  // vertical-арт в API всего 120×200 — на карточке 300px он мылится; card 280×380 заметно чётче.
  const art = heroImage(hero, 'card') || heroImage(hero, 'vertical') || heroImage(hero, 'background');
  const hasStats = row.matches > 0;
  const complexity = hero.complexity ? HERO_COMPLEXITY_LABELS[hero.complexity] : undefined;
  return (
    <a className="hero-dir-card" href={`#${heroPath(hero)}`} aria-label={`${hero.name} — ${row.role}`}>
      <span className="hero-dir-card__art">
        {art ? (
          <img src={art} alt="" loading="lazy" referrerPolicy="no-referrer" />
        ) : (
          <span className="hero-dir-card__fallback">{hero.name.slice(0, 1)}</span>
        )}
      </span>
      <span className="hero-dir-card__top">
        <span className="hero-dir-card__rank">#{String(row.rank).padStart(2, '0')}</span>
        <span className={`hero-dir-card__tier hero-dir-card__tier--${row.tier.toLowerCase()}`}>{row.tier}</span>
      </span>
      <span className="hero-dir-card__body">
        <span className="hero-dir-card__name">
          <strong>{hero.name}</strong>
          <small>
            {row.role}
            {complexity ? ` · ${complexity}` : ''}
          </small>
        </span>
        <span className="hero-dir-card__stats">
          <span>
            <small>Винрейт</small>
            <strong>{hasStats ? fmtPercent(row.winrate, 1) : '—'}</strong>
          </span>
          <span>
            <small>Выбор</small>
            <strong>{hasStats ? fmtPercent(row.pickrate, 1) : '—'}</strong>
          </span>
          <span>
            <small>Матчи</small>
            <strong>{hasStats ? fmtInt(row.matches) : '—'}</strong>
          </span>
        </span>
      </span>
    </a>
  );
}

export function HeroesPage() {
  const [heroes, setHeroes] = useState<Hero[]>([]);
  const [stats, setStats] = useState<AnalyticsHeroStats[]>([]);
  const [query, setQuery] = useState('');
  const [role, setRole] = useState<string>('all');
  const [sort, setSort] = useState<SortKey>('winrate');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    Promise.all([loadHeroes(), getHeroMetaStats()])
      .then(([heroList, statsList]) => {
        if (!alive) return;
        setHeroes(heroList);
        setStats(statsList);
      })
      .catch((caught: unknown) => {
        if (!alive) return;
        setError(caught instanceof Error ? caught.message : 'Не удалось загрузить список героев.');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [refreshKey]);

  const directory = useMemo(() => buildHeroDirectory(heroes, stats), [heroes, stats]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const filtered = directory.filter((row) => {
      if (role !== 'all' && row.hero.hero_type !== role) return false;
      if (!needle) return true;
      return (
        row.hero.name.toLowerCase().includes(needle) ||
        row.hero.class_name.toLowerCase().includes(needle) ||
        row.role.toLowerCase().includes(needle)
      );
    });
    return sortDirectory(filtered, sort);
  }, [directory, query, role, sort]);

  const totalMatches = useMemo(() => directory.reduce((sum, row) => sum + row.matches, 0), [directory]);
  const topWin = useMemo(
    () => [...directory].filter((row) => row.matches > 0).sort((a, b) => b.winrate - a.winrate)[0],
    [directory],
  );
  const topPick = useMemo(
    () => [...directory].filter((row) => row.matches > 0).sort((a, b) => b.pickrate - a.pickrate)[0],
    [directory],
  );
  const roleOptions = Object.entries(HERO_ROLE_LABELS).filter(([id]) =>
    directory.some((row) => row.hero.hero_type === id),
  );

  return (
    <PageShell>
      <PageHead
        className="heroes-hero"
        eyebrow="Справочник героев · Deadlock API"
        title={
          <>
            Герои <span>Арены</span>
          </>
        }
        lead="Все играбельные герои Deadlock в одном каталоге: роль, сложность, винрейт, частота выбора и тир. Откройте карточку — внутри способности, лучшая сборка, матчапы, базовая статистика и свежие патчи."
        updated="данные Deadlock API"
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
              <dt>Героев в каталоге</dt>
              <dd>{loading && directory.length === 0 ? '…' : fmtInt(directory.length)}</dd>
            </div>
            <div>
              <dt>Матчей в выборке</dt>
              <dd>{loading && directory.length === 0 ? '…' : fmtInt(totalMatches)}</dd>
            </div>
            <div>
              <dt>Лидер по винрейту</dt>
              <dd className="arena-kpi__text">
                {topWin ? `${topWin.hero.name} · ${fmtPercent(topWin.winrate, 1)}` : '—'}
              </dd>
            </div>
            <div>
              <dt>Чаще всех пикают</dt>
              <dd className="arena-kpi__text">
                {topPick ? `${topPick.hero.name} · ${fmtPercent(topPick.pickrate, 1)}` : '—'}
              </dd>
            </div>
          </dl>
        }
      />

      <div className="container page-container heroes-content">
        {loading && directory.length === 0 ? (
          <LoadingBanner label="Идёт загрузка информации: собираем героев и статистику…" />
        ) : error && directory.length === 0 ? (
          <ErrorState
            title="Каталог героев недоступен"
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
                <span>Не удалось обновить данные: {error} Показаны последние загруженные данные.</span>
              </div>
            )}
            <div className="tab-toolbar heroes-toolbar">
              <label className="heroes-search">
                <Search size={16} aria-hidden />
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Поиск героя по имени…"
                  aria-label="Поиск героя"
                />
              </label>
              <div className="arena-filters" role="group" aria-label="Фильтр по роли">
                <button
                  type="button"
                  className={`arena-filter ${role === 'all' ? 'is-active' : ''}`}
                  aria-pressed={role === 'all'}
                  onClick={() => setRole('all')}
                >
                  Все роли
                </button>
                {roleOptions.map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    className={`arena-filter ${role === id ? 'is-active' : ''}`}
                    aria-pressed={role === id}
                    onClick={() => setRole(id)}
                  >
                    {label}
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

            <p className="heroes-count">
              Показано <strong>{visible.length}</strong> из {directory.length} героев
              {role !== 'all' ? ` · роль: ${HERO_ROLE_LABELS[role] ?? role}` : ''}
            </p>

            {visible.length === 0 ? (
              <p className="panel__note">По этому запросу героев нет. Очистите поиск или выберите другую роль.</p>
            ) : (
              <div className="heroes-grid">
                {visible.map((row) => (
                  <DirectoryCard key={row.hero.id} row={row} />
                ))}
              </div>
            )}

            <p className="heroes-footnote">
              В каталоге только герои, доступные для выбора в матчах. Статистика — все обработанные матчи Deadlock API; тир
              считается по винрейту относительно среднего.
            </p>
          </>
        )}
      </div>
      <MoreTools current="#/heroes" />
    </PageShell>
  );
}
