import { useMemo, useState } from 'react';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { heroImage } from '../../components/MatchBits';
import { heroPool, kdaRatio } from '../../lib/account';
import {
  fmtDecimal,
  fmtInt,
  fmtKda,
  fmtMatches,
  fmtPercent,
  fmtRelative,
} from '../../lib/format';
import type { PlayerTabProps } from './shared';

type SortKey = 'matches' | 'winrate' | 'kda' | 'damage';

const SORT_LABELS: Record<SortKey, string> = {
  matches: 'По количеству матчей',
  winrate: 'По винрейту',
  kda: 'По KDA',
  damage: 'По урону в минуту',
};

const HERO_TYPES: Record<string, string> = {
  mystic: 'Мистик',
  marksman: 'Стрелок',
  brawler: 'Боец',
  healer: 'Целитель',
  assassin: 'Убийца',
};

interface HeroesTabProps extends PlayerTabProps {
  onShowMatches: (heroId: number) => void;
}

export function HeroesTab({ bundle, heroMap, onShowMatches }: HeroesTabProps) {
  const [sort, setSort] = useState<SortKey>('matches');

  const heroStats = useMemo(() => {
    const list = heroPool(bundle.heroStats);
    const winrate = (wins: number, matches: number) => (matches ? wins / matches : 0);
    return [...list].sort((a, b) => {
      if (sort === 'winrate') return winrate(b.wins, b.matches_played) - winrate(a.wins, a.matches_played);
      if (sort === 'kda') return kdaRatio(b.kills, b.deaths, b.assists) - kdaRatio(a.kills, a.deaths, a.assists);
      if (sort === 'damage') return b.damage_per_min - a.damage_per_min;
      return b.matches_played - a.matches_played || b.wins - a.wins;
    });
  }, [bundle.heroStats, sort]);

  const totalMatches = heroStats.reduce((sum, item) => sum + item.matches_played, 0);

  if (!heroStats.length) {
    return (
      <div className="panel empty-panel">
        <span className="empty-panel__sigil">∅</span>
        <h3>Статистики по героям пока нет</h3>
        <p>Она появится, когда Deadlock API получит данные хотя бы об одном завершённом матче.</p>
      </div>
    );
  }

  return (
    <div className="tab-stack">
      <div className="tab-toolbar">
        <p className="tab-toolbar__summary">
          <strong>{heroStats.length}</strong> {heroStats.length === 1 ? 'герой' : 'героев'} ·{' '}
          <strong>{fmtMatches(totalMatches)}</strong> во всех режимах
        </p>
        <label className="filter filter--inline">
          <span>Сортировка</span>
          <div className="select-wrap">
            <select value={sort} onChange={(event) => setSort(event.target.value as SortKey)}>
              {Object.entries(SORT_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <ChevronDown size={16} aria-hidden />
          </div>
        </label>
      </div>

      <div className="hero-grid">
        {heroStats.map((stat, index) => {
          const hero = heroMap.get(stat.hero_id);
          const name = hero?.name ?? `Герой #${stat.hero_id}`;
          const winrate = stat.matches_played ? stat.wins / stat.matches_played : 0;
          const bg = heroImage(hero, 'card');
          const typeLabel = HERO_TYPES[hero?.hero_type ?? ''] ?? 'Герой';
          const mvp = stat.mvp_rank_counts?.[0] ?? 0;
          const losses = Math.max(0, stat.matches_played - stat.wins);
          return (
            <article className="hero-card" key={stat.hero_id}>
              <div className="hero-card__banner" style={bg ? { backgroundImage: `url(${bg})` } : undefined}>
                <div className="hero-card__shade" />
                <div className="hero-card__top">
                  <span className="hero-card__index">#{String(index + 1).padStart(2, '0')}</span>
                  <span className="hero-card__type">{typeLabel}</span>
                </div>
                <div className="hero-card__title">
                  <h3>{name}</h3>
                  {hero?.description?.role && <p>{hero.description.role}</p>}
                </div>
              </div>

              <div className="hero-card__body">
                <div className="hero-card__win">
                  <div>
                    <strong>{fmtPercent(winrate, 1)}</strong>
                    <small>
                      {stat.wins} W · {losses} L
                    </small>
                  </div>
                  <div className="win-bar" aria-hidden>
                    <i style={{ width: `${Math.round(winrate * 100)}%` }} />
                  </div>
                </div>

                <dl className="hero-stats">
                  <div>
                    <dt>Матчи</dt>
                    <dd>{fmtInt(stat.matches_played)}</dd>
                  </div>
                  <div>
                    <dt>KDA</dt>
                    <dd>{fmtKda(kdaRatio(stat.kills, stat.deaths, stat.assists))}</dd>
                  </div>
                  <div>
                    <dt>Урон / мин</dt>
                    <dd>{fmtInt(stat.damage_per_min)}</dd>
                  </div>
                  <div>
                    <dt>Души / мин</dt>
                    <dd>{fmtInt(stat.networth_per_min)}</dd>
                  </div>
                  <div>
                    <dt>Точность</dt>
                    <dd>{fmtPercent(stat.accuracy, 1)}</dd>
                  </div>
                  <div>
                    <dt>MVP</dt>
                    <dd>
                      {fmtInt(mvp)} <span>из {fmtInt(stat.mvp_rated_matches)}</span>
                    </dd>
                  </div>
                </dl>

                <div className="hero-card__foot">
                  <small title={`Последний матч: ${fmtDecimal(stat.time_played / 3600, 1)} ч наиграно`}>
                    Последний матч {fmtRelative(stat.last_played)}
                  </small>
                  <button type="button" className="link-btn" onClick={() => onShowMatches(stat.hero_id)}>
                    Матчи <ArrowRight size={14} aria-hidden />
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>

    </div>
  );
}
