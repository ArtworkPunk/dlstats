import { useCallback, useEffect, useId, useMemo, useState, type ReactNode } from 'react';
import { fmtInt } from '../lib/format';

export interface LinePoint {
  label: string;
  value: number;
  tooltip?: ReactNode;
}

interface LineChartProps {
  points: LinePoint[];
  color?: string;
  height?: number;
  formatY?: (value: number) => string;
  includeZero?: boolean;
  ariaLabel: string;
  empty?: ReactNode;
}

function niceScale(values: number[], includeZero: boolean, tickTarget = 4) {
  let low = Math.min(...values);
  let high = Math.max(...values);
  if (includeZero) {
    low = Math.min(low, 0);
    high = Math.max(high, 0);
  }
  if (low === high) {
    const pad = Math.abs(low) > 1 ? Math.abs(low) * 0.1 : 1;
    low -= pad;
    high += pad;
  }
  const roughStep = (high - low) / tickTarget;
  const magnitude = 10 ** Math.floor(Math.log10(roughStep));
  const normalized = roughStep / magnitude;
  const step = (normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10) * magnitude;
  const min = Math.floor(low / step) * step;
  const max = Math.ceil(high / step) * step;
  const ticks: number[] = [];
  for (let value = min; value <= max + step * 0.001; value += step) ticks.push(Number(value.toFixed(10)));
  return { min, max, ticks };
}

function useElementWidth<T extends HTMLElement>() {
  const [element, setElement] = useState<T | null>(null);
  // Ширина неизвестна до первого замера: svg с фиксированной шириной растягивал бы узкие колонки.
  const [width, setWidth] = useState(0);
  const ref = useCallback((node: T | null) => setElement(node), []);
  useEffect(() => {
    if (!element) return;
    const update = () => setWidth(Math.max(200, element.clientWidth));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);
  return { ref, width };
}

export function LineChart({
  points,
  color = '#e3aa4b',
  height = 230,
  formatY = (value) => fmtInt(value),
  includeZero = false,
  ariaLabel,
  empty = 'Пока нет данных для графика.',
}: LineChartProps) {
  const { ref, width } = useElementWidth<HTMLDivElement>();
  const gradientId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const [active, setActive] = useState<number | null>(null);

  const pad = { top: 16, right: 14, bottom: 28, left: 46 };
  const innerWidth = Math.max(10, width - pad.left - pad.right);
  const innerHeight = Math.max(10, height - pad.top - pad.bottom);

  const scale = useMemo(
    () => niceScale(points.map((point) => point.value), includeZero),
    [points, includeZero],
  );

  if (!points.length) {
    return <div className="chart-empty">{empty}</div>;
  }

  if (width === 0) {
    return <div className="chart" ref={ref} style={{ height }} aria-hidden />;
  }

  const xAt = (index: number) =>
    points.length === 1 ? pad.left + innerWidth / 2 : pad.left + (index / (points.length - 1)) * innerWidth;
  const yAt = (value: number) =>
    pad.top + innerHeight - ((value - scale.min) / (scale.max - scale.min || 1)) * innerHeight;

  const linePath = points.map((point, index) => `${index === 0 ? 'M' : 'L'}${xAt(index).toFixed(1)},${yAt(point.value).toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L${xAt(points.length - 1).toFixed(1)},${(pad.top + innerHeight).toFixed(1)} L${xAt(0).toFixed(1)},${(pad.top + innerHeight).toFixed(1)} Z`;

  const labelEvery = Math.max(1, Math.ceil(points.length / 5));
  const showZero = scale.min < 0 && scale.max > 0;
  const activePoint = active != null ? points[active] : null;

  const pick = (clientX: number, rect: DOMRect) => {
    if (points.length === 1) return setActive(0);
    const relative = (clientX - rect.left - pad.left) / innerWidth;
    const index = Math.round(relative * (points.length - 1));
    setActive(Math.min(points.length - 1, Math.max(0, index)));
  };

  return (
    <div className="chart" ref={ref} style={{ height }}>
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={ariaLabel}
        onPointerMove={(event) => pick(event.clientX, event.currentTarget.getBoundingClientRect())}
        onPointerDown={(event) => pick(event.clientX, event.currentTarget.getBoundingClientRect())}
        onPointerLeave={() => setActive(null)}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.34" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>

        {scale.ticks.map((tick) => (
          <g key={tick}>
            <line
              x1={pad.left}
              x2={width - pad.right}
              y1={yAt(tick)}
              y2={yAt(tick)}
              stroke="rgba(240, 228, 204, 0.09)"
              strokeDasharray={tick === 0 && showZero ? '4 5' : undefined}
            />
            <text x={pad.left - 10} y={yAt(tick) + 4} textAnchor="end" className="chart__tick">
              {formatY(tick)}
            </text>
          </g>
        ))}

        <path d={areaPath} fill={`url(#${gradientId})`} />
        <path d={linePath} fill="none" stroke={color} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />

        {points.map((point, index) =>
          index % labelEvery === 0 || index === points.length - 1 ? (
            <text key={`${point.label}-${index}`} x={xAt(index)} y={height - 7} textAnchor="middle" className="chart__tick">
              {point.label}
            </text>
          ) : null,
        )}

        {active != null && activePoint && (
          <g pointerEvents="none">
            <line
              x1={xAt(active)}
              x2={xAt(active)}
              y1={pad.top}
              y2={pad.top + innerHeight}
              stroke="rgba(240, 228, 204, 0.3)"
              strokeDasharray="3 4"
            />
            <circle cx={xAt(active)} cy={yAt(activePoint.value)} r="5" fill="#0d0d12" stroke={color} strokeWidth="2.5" />
          </g>
        )}
        {points.length === 1 && active == null && (
          <circle cx={xAt(0)} cy={yAt(points[0].value)} r="4" fill={color} pointerEvents="none" />
        )}
      </svg>

      {activePoint && active != null && (
        <div
          className="chart__tooltip"
          style={{ left: Math.min(Math.max(xAt(active), 86), width - 86) }}
          role="status"
        >
          {activePoint.tooltip ?? `${activePoint.label}: ${formatY(activePoint.value)}`}
        </div>
      )}
    </div>
  );
}
