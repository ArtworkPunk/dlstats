import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, RotateCcw } from 'lucide-react';
import { HeroAvatar, ResultPill } from '../../components/MatchBits';
import {
  DEFAULT_MATCH_FILTERS,
  MODE_CATEGORY_LABELS,
  filterMatches,
  kdaRatio,
  modeLabel,
  outcomeKind,
  sortByNewest,
  summarizeMatches,
  type MatchFilters,
  type ModeCategory,
} from '../../lib/account';
import {
  fmtCompact,
  fmtDate,
  fmtDateTime,
  fmtInt,
  fmtKda,
  fmtMatches,
  fmtPercent,
  fmtRelative,
  fmtSigned,
} from '../../lib/format';
import { matchPath, navigate } from '../../lib/router';
import type { PlayerTabProps } from './shared';
import { EmptyInline } from './shared';

const PAGE_SIZE = 20;
const MODE_OPTIONS: (ModeCategory | 'all')[] = ['all', 'ranked', 'unranked', 'street_brawl', 'other'];

interface MatchesTabProps extends PlayerTabProps {
  initialHeroId?: number;
}

export function MatchesTab({ bundle, heroMap, initialHeroId }: MatchesTabProps) {
  const [filters, setFilters] = useState<MatchFilters>({
    ...DEFAULT_MATCH_FILTERS,
    heroId: initialHeroId ?? 'all',
  });
  const [visible, setVisible] = useState(PAGE_SIZE);

  const history = useMemo(() => sortByNewest(bundle.history), [bundle.history]);
  const filtered = useMemo(() => filterMatches(history, filters), [history, filters]);
  const summary = useMemo(() => summarizeMatches(filtered), [filtered]);

  const heroOptions = useMemo(() => {
    const counts = new Map<number, number>();
    for (const match of history) counts.set(match.hero_id, (counts.get(match.hero_id) ?? 0) + 1);
    return [...counts.entries()]
      .map(([heroId, count]) => ({ heroId, count, name: heroMap.get(heroId)?.name ?? `Герой #${heroId}` }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ru'));
  }, [history, heroMap]);

  const usedModes = useMemo(() => {
    const present = new Set(history.map((match) => modeLabel(match)));
    return MODE_OPTIONS.filter((mode) => {
      if (mode === 'all') return true;
      if (mode === 'ranked') return present.has('Ranked');
      if (mode === 'unranked') return present.has('Unranked');
      if (mode === 'street_brawl') return present.has('Street Brawl');
      return [...present].some((label) => !['Ranked', 'Unranked', 'Street Brawl'].includes(label));
    });
  }, [history]);

  useEffect(() => {
    setVisible(PAGE_SIZE);
  }, [filters]);

  const activeFilter = JSON.stringify(filters) !== JSON.stringify(DEFAULT_MATCH_FILTERS);
  const reset = () => setFilters(DEFAULT_MATCH_FILTERS);
  const shown = filtered.slice(0, visible);

  return (
    <div className="tab-stack">
      <div className="filters">
        <label className="filter">
          <span>Режим</span>
          <div className="select-wrap">
            <select
              value={filters.mode}
              onChange={(event) => setFilters((current) => ({ ...current, mode: event.target.value as MatchFilters['mode'] }))}
            >
              {usedModes.map((mode) => (
                <option key={mode} value={mode}>
                  {MODE_CATEGORY_LABELS[mode]}
                </option>
              ))}
            </select>
            <ChevronDown size={16} aria-hidden />
          </div>
        </label>

        <label className="filter">
          <span>Герой</span>
          <div className="select-wrap">
            <select
              value={filters.heroId === 'all' ? 'all' : String(filters.heroId)}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  heroId: event.target.value === 'all' ? 'all' : Number(event.target.value),
                }))
              }
            >
              <option value="all">Все герои</option>
              {heroOptions.map((option) => (
                <option key={option.heroId} value={option.heroId}>
                  {option.name} · {option.count}
                </option>
              ))}
            </select>
            <ChevronDown size={16} aria-hidden />
          </div>
        </label>

        <label className="filter">
          <span>Результат</span>
          <div className="select-wrap">
            <select
              value={filters.result}
              onChange={(event) =>
                setFilters((current) => ({ ...current, result: event.target.value as MatchFilters['result'] }))
              }
            >
              <option value="all">Любой</option>
              <option value="win">Только победы</option>
              <option value="loss">Только поражения</option>
            </select>
            <ChevronDown size={16} aria-hidden />
          </div>
        </label>

        <button type="button" className="filter-reset" onClick={reset} disabled={!activeFilter}>
          <RotateCcw size={14} aria-hidden /> Сбросить
        </button>
      </div>

      <div className="list-summary" aria-live="polite">
        <span>
          <strong>{fmtMatches(summary.total)}</strong>
          <small>{activeFilter ? 'по фильтрам' : 'в истории'}</small>
        </span>
        <span>
          <strong className="is-positive">{summary.wins} W</strong>
          <small>побед</small>
        </span>
        <span>
          <strong className="is-negative">{summary.losses} L</strong>
          <small>поражений</small>
        </span>
        <span>
          <strong>{fmtPercent(summary.winrate, 1)}</strong>
          <small>винрейт</small>
        </span>
        <span>
          <strong>{fmtKda(summary.kda)}</strong>
          <small>средний KDA</small>
        </span>
      </div>

      {filtered.length === 0 ? (
        <div className="panel empty-panel empty-panel--compact">
          <h3>Ничего не найдено</h3>
          <p>Под выбранные фильтры матчей нет. Попробуйте ослабить условия.</p>
          <button type="button" className="btn btn--ghost btn--sm" onClick={reset}>
            Сбросить фильтры
          </button>
        </div>
      ) : (
        <div className="panel table-panel">
          <div className="match-table-wrap">
            <table className="match-table">
              <thead>
                <tr>
                  <th aria-label="Результат" />
                  <th>Герой</th>
                  <th>K / D / A</th>
                  <th>Души</th>
                  <th className="hide-md">Добивания</th>
                  <th className="hide-sm">Режим</th>
                  <th>Рейтинг</th>
                  <th className="hide-sm">Дата</th>
                  <th aria-label="Открыть" />
                </tr>
              </thead>
              <tbody>
                {shown.map((match) => {
                  const hero = heroMap.get(match.hero_id);
                  const outcome = outcomeKind(match);
                  const href = `#${matchPath(match.match_id, match.account_id)}`;
                  const hasDelta = typeof match.ranked_delta === 'number' && match.ranked_delta !== 0;
                  return (
                    <tr
                      key={match.match_id}
                      className={`match-row match-row--${outcome}`}
                      onClick={(event) => {
                        if ((event.target as HTMLElement).closest('a')) return;
                        navigate(matchPath(match.match_id, match.account_id));
                      }}
                    >
                      <td>
                        <ResultPill outcome={outcome} />
                      </td>
                      <td>
                        <a className="match-row__hero" href={href}>
                          <HeroAvatar hero={hero} heroId={match.hero_id} />
                          <span>
                            <strong>{hero?.name ?? `Герой #${match.hero_id}`}</strong>
                            <small>Ур. {match.hero_level}</small>
                          </span>
                        </a>
                      </td>
                      <td>
                        <strong className="mono">
                          {match.player_kills} / {match.player_deaths} / {match.player_assists}
                        </strong>
                        <small className="cell-sub">KDA {fmtKda(kdaRatio(match.player_kills, match.player_deaths, match.player_assists))}</small>
                      </td>
                      <td>
                        <strong>{fmtCompact(match.net_worth)}</strong>
                      </td>
                      <td className="hide-md">
                        <strong>
                          {fmtInt(match.last_hits)} <span className="cell-dim">/ {fmtInt(match.denies)}</span>
                        </strong>
                        <small className="cell-sub">крипы / отнято</small>
                      </td>
                      <td className="hide-sm">
                        <span className="mode-tag">{modeLabel(match)}</span>
                      </td>
                      <td>
                        {hasDelta ? (
                          <strong className={match.ranked_delta! > 0 ? 'is-positive' : 'is-negative'}>
                            {fmtSigned(match.ranked_delta)}
                          </strong>
                        ) : (
                          <span className="cell-dim">—</span>
                        )}
                        {match.ranked_used_demotion_protection && (
                          <small className="cell-sub" title="Сработала защита от понижения">
                            защита
                          </small>
                        )}
                      </td>
                      <td className="hide-sm">
                        <strong>{fmtDate(match.start_time)}</strong>
                        <small className="cell-sub" title={fmtDateTime(match.start_time)}>
                          {fmtRelative(match.start_time)}
                        </small>
                      </td>
                      <td>
                        <ChevronDown className="match-row__chevron" size={17} aria-hidden />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="table-foot">
            <span>
              Показано {shown.length} из {filtered.length}
            </span>
            {visible < filtered.length && (
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => setVisible((value) => value + PAGE_SIZE)}>
                Показать ещё {Math.min(PAGE_SIZE, filtered.length - visible)}
              </button>
            )}
          </div>
        </div>
      )}

      {history.length > 0 && filtered.length > 0 && shown.length === 0 && (
        <EmptyInline>Нет матчей для отображения.</EmptyInline>
      )}
    </div>
  );
}
