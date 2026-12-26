import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, ExternalLink, Flame, RefreshCw, Users } from 'lucide-react';
import { getActiveMatches, getLiveUrls, loadHeroes } from '../api';
import { ErrorState, PageShell } from '../components/Layout';
import { HeroAvatar } from '../components/MatchBits';
import { TEAM_NAMES } from '../lib/account';
import {
  LIVE_FILTERS,
  filterLiveMatches,
  isStreetBrawl,
  liveMatchKind,
  liveModeLabel,
  liveNetWorth,
  livePulse,
  liveRegionLabel,
  matchElapsedSeconds,
  spectateLink,
  type LiveFilter,
} from '../lib/arena';
import { fmtCompact, fmtDuration, fmtInt, fmtMatches } from '../lib/format';
import { matchPath } from '../lib/router';
import type { ActiveMatch, Hero, LiveUrl } from '../types';
import { heroName } from './player/shared';

export function LiveArenaPage() {
  const [matches, setMatches] = useState<ActiveMatch[]>([]);
  const [urls, setUrls] = useState<LiveUrl[]>([]);
  const [heroes, setHeroes] = useState<Hero[]>([]);
  const [filter, setFilter] = useState<LiveFilter>('all');
  const [limit, setLimit] = useState(36);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loadedAt, setLoadedAt] = useState(0);
  const [refreshKey, setRefreshKey] = useState(0);
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setRefreshKey((key) => key + 1), 15000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    Promise.all([
      getActiveMatches(),
      getLiveUrls().catch(() => [] as LiveUrl[]),
      loadHeroes().catch(() => [] as Hero[]),
    ])
      .then(([active, liveUrls, heroList]) => {
        if (!alive) return;
        setMatches(active);
        setUrls(liveUrls);
        setHeroes(heroList);
        setLoadedAt(Date.now());
        setError(null);
      })
      .catch((caught: unknown) => {
        if (!alive) return;
        setError(caught instanceof Error ? caught.message : 'Не удалось получить список живых матчей.');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [refreshKey]);

  const heroMap = useMemo(() => new Map(heroes.map((hero) => [hero.id, hero])), [heroes]);
  const urlByMatch = useMemo(() => new Map(urls.map((url) => [url.match_id, url])), [urls]);

  const counts = useMemo(
    () => ({
      all: matches.length,
      ranked: filterLiveMatches(matches, 'ranked').length,
      street_brawl: filterLiveMatches(matches, 'street_brawl').length,
    }),
    [matches],
  );

  const visible = useMemo(() => {
    const list = filterLiveMatches(matches, filter).map((match) => ({
      match,
      pulse: livePulse(match),
      live: urlByMatch.get(match.match_id) ?? null,
    }));
    return list.sort(
      (a, b) => b.pulse - a.pulse || (b.match.spectators ?? 0) - (a.match.spectators ?? 0) || a.match.match_id - b.match.match_id,
    );
  }, [matches, filter, urlByMatch]);

  const totalSpectators = matches.reduce((sum, match) => sum + (match.spectators ?? 0), 0);
  const liveStreams = matches.filter((match) => urlByMatch.has(match.match_id)).length;
  const averagePulse = matches.length
    ? Math.round(matches.reduce((sum, match) => sum + livePulse(match), 0) / matches.length)
    : 0;

  const changeFilter = (next: LiveFilter) => {
    setFilter(next);
    setLimit(36);
  };

  return (
    <PageShell>
      <section className="arena-hero">
        <div className="container">
          <div className="arena-hero__bar">
            <a className="crumb" href="#/">
              На главную
            </a>
            <div className="arena-hero__actions">
              <span className="live-updated">
                {loadedAt ? `обновлено ${fmtRelativeTime(loadedAt)} · автообновление каждые 15 с` : 'автообновление каждые 15 с'}
              </span>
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
            Пульс Арены · живые матчи Deadlock
          </p>
          <div className="arena-hero__title">
            <div>
              <h1>
                Сейчас <span>в игре</span>
              </h1>
              <p className="arena-hero__lead">
                {fmtMatches(matches.length)} прямо сейчас. Накал — наша метрика: 100, когда команды идут душа в душу, и
                падает, когда одна сторона уходит в отрыв. Обновляется автоматически.
              </p>
            </div>
            <dl className="arena-kpi">
              <div>
                <dt>Матчей в игре</dt>
                <dd>{fmtInt(matches.length)}</dd>
              </div>
              <div>
                <dt>Прямых эфиров</dt>
                <dd>{fmtInt(liveStreams)}</dd>
              </div>
              <div>
                <dt>Зрителей сейчас</dt>
                <dd>{fmtInt(totalSpectators)}</dd>
              </div>
              <div>
                <dt>Средний накал</dt>
                <dd>{averagePulse}</dd>
              </div>
            </dl>
          </div>
        </div>
      </section>

      <div className="container page-container arena-content">
        <div className="arena-toolbar">
          <div className="arena-filters" role="tablist" aria-label="Фильтр живых матчей">
            {LIVE_FILTERS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={filter === item.id}
                className={`arena-filter ${filter === item.id ? 'is-active' : ''}`}
                onClick={() => changeFilter(item.id)}
              >
                {item.label} <em>{counts[item.id]}</em>
              </button>
            ))}
          </div>
          <p className="tab-toolbar__summary">
            Показаны <strong>{Math.min(limit, visible.length)}</strong> из <strong>{visible.length}</strong> · сортировка по
            накалу
          </p>
        </div>

        {error && matches.length > 0 && (
          <div className="notice notice--warning" role="status">
            <Flame size={16} aria-hidden />
            <span>Не удалось обновить ленту: {error} Показаны последние загруженные данные.</span>
          </div>
        )}

        {error && matches.length === 0 ? (
          <ErrorState
            title="Пульс Арены недоступен"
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
        ) : loading && matches.length === 0 ? (
          <div className="arena-loading" role="status">
            <span className="loader-dot" aria-hidden /> Слушаем Арену и собираем живые матчи…
          </div>
        ) : visible.length === 0 ? (
          <div className="panel empty-panel">
            <span className="empty-panel__sigil">∅</span>
            <h3>Сейчас нет активных матчей в этой категории</h3>
            <p>Загляните через пару минут или снимите фильтр — Арена обновляется каждые 15 секунд.</p>
          </div>
        ) : (
          <>
            <div className="arena-grid">
              {visible.slice(0, limit).map(({ match, pulse, live }) => (
                <ArenaCard
                  key={match.match_id}
                  match={match}
                  pulse={pulse}
                  live={live}
                  now={now}
                  heroMap={heroMap}
                />
              ))}
            </div>
            {limit < visible.length && (
              <div className="arena-more">
                <button type="button" className="btn btn--ghost" onClick={() => setLimit((value) => value + 36)}>
                  Показать ещё 36 матчей <ChevronRight size={15} aria-hidden />
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </PageShell>
  );
}

function fmtRelativeTime(updatedAt: number): string {
  const seconds = Math.max(0, Math.round((Date.now() - updatedAt) / 1000));
  if (seconds < 5) return 'только что';
  if (seconds < 60) return `${seconds} с назад`;
  return `${Math.round(seconds / 60)} мин назад`;
}

function ArenaCard({
  match,
  pulse,
  live,
  now,
  heroMap,
}: {
  match: ActiveMatch;
  pulse: number;
  live: LiveUrl | null;
  now: number;
  heroMap: Map<number, Hero>;
}) {
  const [netWorth0, netWorth1] = liveNetWorth(match);
  const total = Math.max(1, netWorth0 + netWorth1);
  const share0 = netWorth0 / total;
  const elapsed = matchElapsedSeconds(match, now);
  const kind = liveMatchKind(match);
  const brawl = isStreetBrawl(match);
  const spectate = spectateLink(match, live);
  const href = `#${matchPath(match.match_id)}`;

  return (
    <article className={`arena-card arena-card--${kind}`}>
      <div className="arena-card__top">
        <span className={`arena-mode arena-mode--${kind}`}>{liveModeLabel(match)}</span>
        <span className="arena-card__meta">
          {liveRegionLabel(match.region_mode_parsed)} · {fmtDuration(elapsed)}
        </span>
        {live && (
          <span className="live-badge live-badge--sm">
            <i aria-hidden /> эфир
          </span>
        )}
      </div>

      <a className="arena-card__main" href={href} aria-label={`Открыть живой матч #${match.match_id}`}>
        <div className="arena-card__teams">
          <span className="team-name team-name--gold">{TEAM_NAMES[0]}</span>
          <span className="arena-card__id">#{match.match_id}</span>
          <span className="team-name team-name--blue">{TEAM_NAMES[1]}</span>
        </div>
        <div className="arena-card__worth">
          <strong>{fmtCompact(netWorth0)}</strong>
          <span className="arena-tug" aria-hidden>
            <i style={{ width: `${share0 * 100}%` }} />
            <i style={{ width: `${(1 - share0) * 100}%` }} />
          </span>
          <strong>{fmtCompact(netWorth1)}</strong>
        </div>
        <div className="arena-lineups">
          {[0, 1].map((team) => (
            <div className={`arena-lineup arena-lineup--${team}`} key={team}>
              {match.players
                .filter((player) => player.team === team)
                .map((player) => (
                  <span key={player.account_id} title={heroName(heroMap, player.hero_id)}>
                    <HeroAvatar hero={heroMap.get(player.hero_id)} heroId={player.hero_id} size="sm" />
                  </span>
                ))}
            </div>
          ))}
        </div>
      </a>

      <div className="arena-card__foot">
        <span className="arena-pulse" title="Накал: чем ближе команды по душам, тем выше">
          <Flame size={13} aria-hidden /> Накал <strong>{pulse}</strong>
        </span>
        <span className="arena-card__stats">
          <Users size={13} aria-hidden /> {fmtInt(match.spectators ?? 0)}
          {brawl && ' · бравл'}
        </span>
        {spectate ? (
          <a className="link-btn" href={spectate.url} target="_blank" rel="noreferrer">
            Смотреть <ExternalLink size={13} aria-hidden />
          </a>
        ) : (
          <a className="link-btn" href={href}>
            Открыть <ChevronRight size={14} aria-hidden />
          </a>
        )}
      </div>
    </article>
  );
}
