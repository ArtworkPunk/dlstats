import { useEffect, useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { getHeroMetricDistribution } from '../../api';
import { LoadingBanner } from '../../components/LoadingBanner';
import { heroPool } from '../../lib/account';
import { fmtMatches } from '../../lib/format';
import { buildPlayerPercentiles } from '../../lib/percentiles';
import type { Hero, PlayerBundle, PlayerMetricsBucket } from '../../types';

interface PercentilePanelProps {
  bundle: PlayerBundle;
  heroMap: Map<number, Hero>;
}

export function PercentilePanel({ bundle, heroMap }: PercentilePanelProps) {
  const heroes = useMemo(
    () => heroPool(bundle.heroStats).filter((hero) => hero.matches_played > 0),
    [bundle.heroStats],
  );
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const selected = useMemo(
    () => heroes.find((hero) => hero.hero_id === selectedId) ?? heroes[0],
    [heroes, selectedId],
  );
  const [distribution, setDistribution] = useState<PlayerMetricsBucket | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!selected) return;
    let alive = true;
    setDistribution(null);
    setLoading(true);
    setError(false);
    getHeroMetricDistribution(selected.hero_id)
      .then((result) => {
        if (alive) setDistribution(result);
      })
      .catch(() => {
        if (alive) setError(true);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [selected]);

  const rows = useMemo(
    () =>
      selected && distribution && distribution.bucket === selected.hero_id
        ? buildPlayerPercentiles(selected, distribution)
        : [],
    [selected, distribution],
  );

  if (!heroes.length) return null;
  const heroLabel = (heroId: number) => heroMap.get(heroId)?.name ?? `Герой #${heroId}`;

  return (
    <section className="panel percentile-panel" aria-label="Перцентили игрока">
      <div className="panel__head">
        <div>
          <p className="panel__eyebrow">Перцентили</p>
          <h3>Ваш средний уровень на герое</h3>
        </div>
        <label className="filter filter--inline">
          <span>Герой</span>
          <div className="select-wrap">
            <select
              value={selected?.hero_id}
              onChange={(event) => setSelectedId(Number(event.target.value))}
              aria-label="Герой для сравнения"
            >
              {heroes.map((hero) => (
                <option key={hero.hero_id} value={hero.hero_id}>
                  {heroLabel(hero.hero_id)} · {fmtMatches(hero.matches_played)}
                </option>
              ))}
            </select>
            <ChevronDown size={16} aria-hidden />
          </div>
        </label>
      </div>
      <p className="panel__note">
        Ваши средние показатели за все обычные и рейтинговые матчи на герое сравниваются с распределением
        одиночных матчей на этом герое по всем игрокам. Street Brawl не учитывается. Это не сравнение с другими
        игроками: средние по многим матчам выглядят менее экстремально, чем отдельные матчи.
      </p>
      {loading ? (
        <LoadingBanner compact label="Считаем перцентили по матчам…" />
      ) : error ? (
        <p className="panel__note">Распределение показателей по герою временно недоступно — попробуйте позже.</p>
      ) : rows.length === 0 ? (
        <p className="panel__note">Для этого героя пока нет данных для сравнения.</p>
      ) : (
        <div className="percentile-list">
          {rows.map((row) => (
            <div className="percentile-row" key={row.key}>
              <div className="percentile-row__head">
                <span className="percentile-row__label">{row.label}</span>
                <strong>{row.formatted}</strong>
              </div>
              <div className="percentile-row__bar" aria-hidden>
                <i style={{ width: `${row.percentile}%` }} />
                <span className="percentile-row__median" />
              </div>
              <div className="percentile-row__foot">
                <span>{row.phrase}</span>
                <small>медиана матчей: {row.medianFormatted}</small>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
