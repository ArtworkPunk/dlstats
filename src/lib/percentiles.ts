import { fmtDecimal, fmtInt, fmtKda, fmtPercent } from './format';
import type { HeroStats, MetricValues, PlayerMetricsBucket } from '../types';

type PercentileMetricKey =
  | 'player_damage_per_min'
  | 'net_worth_per_min'
  | 'kda'
  | 'kills'
  | 'assists'
  | 'player_damage_taken_per_min'
  | 'accuracy'
  | 'denies';

type PercentileFormat = 'int' | 'decimal' | 'kda' | 'percent';

interface PercentileMetricDef {
  key: PercentileMetricKey;
  label: string;
  format: PercentileFormat;
  extract: (hero: HeroStats) => number | null;
}

const PERCENTILE_METRICS: PercentileMetricDef[] = [
  { key: 'player_damage_per_min', label: 'Урон по игрокам в минуту', format: 'int', extract: (hero) => hero.damage_per_min },
  { key: 'net_worth_per_min', label: 'Души в минуту', format: 'int', extract: (hero) => hero.networth_per_min },
  {
    key: 'kda',
    label: 'KDA',
    format: 'kda',
    extract: (hero) => (hero.kills + hero.assists) / Math.max(1, hero.deaths),
  },
  {
    key: 'kills',
    label: 'Убийства за матч',
    format: 'decimal',
    extract: (hero) => (hero.matches_played > 0 ? hero.kills / hero.matches_played : null),
  },
  {
    key: 'assists',
    label: 'Помощь за матч',
    format: 'decimal',
    extract: (hero) => (hero.matches_played > 0 ? hero.assists / hero.matches_played : null),
  },
  {
    key: 'player_damage_taken_per_min',
    label: 'Полученный урон в минуту',
    format: 'int',
    extract: (hero) => hero.damage_taken_per_min,
  },
  { key: 'accuracy', label: 'Точность стрельбы', format: 'percent', extract: (hero) => hero.accuracy },
  { key: 'denies', label: 'Отнятые крипы за матч', format: 'decimal', extract: (hero) => hero.denies_per_match },
];

const LADDER: [number, keyof MetricValues][] = [
  [1, 'percentile1'],
  [5, 'percentile5'],
  [10, 'percentile10'],
  [25, 'percentile25'],
  [50, 'percentile50'],
  [75, 'percentile75'],
  [90, 'percentile90'],
  [95, 'percentile95'],
  [99, 'percentile99'],
];

/** Оценка перцентиля значения по лестнице распределения одиночных матчей (0–100). */
export function percentileRank(ladder: MetricValues | null | undefined, value: number): number | null {
  if (!ladder || !Number.isFinite(value)) return null;
  const points = LADDER.map(([percentile, key]) => [percentile, ladder[key]] as const).filter(
    (point): point is readonly [number, number] => typeof point[1] === 'number' && Number.isFinite(point[1]),
  );
  if (points.length === 0) return null;
  if (value <= points[0][1]) return 0;
  if (value >= points[points.length - 1][1]) return 100;
  for (let index = 1; index < points.length; index += 1) {
    const [prevPercentile, prevValue] = points[index - 1];
    const [curPercentile, curValue] = points[index];
    if (value <= curValue) {
      if (curValue === prevValue) return curPercentile;
      const fraction = (value - prevValue) / (curValue - prevValue);
      return prevPercentile + fraction * (curPercentile - prevPercentile);
    }
  }
  return 100;
}

export interface PercentileRow {
  key: PercentileMetricKey;
  label: string;
  value: number;
  formatted: string;
  percentile: number;
  phrase: string;
  medianFormatted: string;
  positive: boolean;
}

function formatMetric(format: PercentileFormat, value: number): string {
  if (format === 'int') return fmtInt(value);
  if (format === 'percent') return fmtPercent(value, 1);
  if (format === 'kda') return fmtKda(value);
  return fmtDecimal(value, 1);
}

/** Строки сравнения средних показателей героя с распределением одиночных матчей. */
export function buildPlayerPercentiles(hero: HeroStats, distribution: PlayerMetricsBucket): PercentileRow[] {
  const rows: PercentileRow[] = [];
  for (const metric of PERCENTILE_METRICS) {
    const ladder = distribution[metric.key];
    if (!ladder) continue;
    const value = metric.extract(hero);
    if (value == null || !Number.isFinite(value)) continue;
    const rank = percentileRank(ladder, value);
    if (rank == null) continue;
    const percentile = Math.min(100, Math.max(0, Math.round(rank)));
    const median = ladder.percentile50;
    rows.push({
      key: metric.key,
      label: metric.label,
      value,
      formatted: formatMetric(metric.format, value),
      percentile,
      phrase:
        percentile >= 50
          ? `Ваш средний показатель выше, чем у ${percentile}% матчей`
          : `Ваш средний показатель ниже, чем у ${100 - percentile}% матчей`,
      medianFormatted: median == null || !Number.isFinite(median) ? '—' : formatMetric(metric.format, median),
      positive: percentile >= 50,
    });
  }
  return rows;
}
