import type { CrosshairSettings } from '../types';

export const CROSSHAIR_DEFAULTS: CrosshairSettings = {
  themed: false,
  pip_gap_static: false,
  pip_width: 2,
  pip_height: 16,
  pip_gap: 4,
  pip_opacity: 0.5,
  pip_outline_border: 1,
  pip_outline_gap: 0,
  pip_outline_opacity: 0.7,
  dot_size: 4,
  dot_opacity: 0.7,
  dot_outline_border: 2,
  dot_outline_gap: 0,
  dot_outline_opacity: 0.7,
  color_r: 255,
  color_g: 255,
  color_b: 255,
  outline_color_r: 0,
  outline_color_g: 0,
  outline_color_b: 0,
};

export const CROSSHAIR_LIMITS: Record<Exclude<keyof CrosshairSettings, 'themed' | 'pip_gap_static'>, [number, number]> = {
  pip_width: [0, 20],
  pip_height: [0, 100],
  pip_gap: [-20, 50],
  pip_opacity: [0, 1],
  pip_outline_border: [0, 10],
  pip_outline_gap: [0, 10],
  pip_outline_opacity: [0, 1],
  dot_size: [0, 50],
  dot_opacity: [0, 1],
  dot_outline_border: [0, 10],
  dot_outline_gap: [0, 10],
  dot_outline_opacity: [0, 1],
  color_r: [0, 255],
  color_g: [0, 255],
  color_b: [0, 255],
  outline_color_r: [0, 255],
  outline_color_g: [0, 255],
  outline_color_b: [0, 255],
};

type NumericKey = keyof typeof CROSSHAIR_LIMITS;
type BooleanKey = 'themed' | 'pip_gap_static';

const KEYS = Object.keys(CROSSHAIR_DEFAULTS) as (keyof CrosshairSettings)[];
const BOOLEAN_KEYS = new Set<keyof CrosshairSettings>(['themed', 'pip_gap_static']);
const OPACITY_KEYS = new Set<keyof CrosshairSettings>([
  'pip_opacity',
  'pip_outline_opacity',
  'dot_opacity',
  'dot_outline_opacity',
]);

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function parseBoolean(value: unknown, fallback: boolean): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') {
    const text = value.trim().toLowerCase();
    if (text === 'true' || text === '1') return true;
    if (text === 'false' || text === '0' || text === '') return false;
  }
  return fallback;
}

function parseNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function normalizeCrosshairSettings(
  input: Partial<Record<keyof CrosshairSettings, unknown>>,
  base: CrosshairSettings = CROSSHAIR_DEFAULTS,
): CrosshairSettings {
  const result = { ...base };
  for (const key of KEYS) {
    const raw = input[key];
    if (raw === undefined) continue;
    if (BOOLEAN_KEYS.has(key)) {
      (result[key] as boolean) = parseBoolean(raw, base[key as BooleanKey]);
      continue;
    }
    if (OPACITY_KEYS.has(key)) {
      const parsed = parseNumber(raw);
      (result[key] as number) = parsed == null ? base[key as NumericKey] : Math.round(clamp(parsed, 0, 1) * 1000) / 1000;
      continue;
    }
    const [min, max] = CROSSHAIR_LIMITS[key as NumericKey];
    const parsed = parseNumber(raw);
    (result[key] as number) = parsed == null ? base[key as NumericKey] : clamp(Math.trunc(parsed), min, max);
  }
  return result;
}

function normalizeBase(base: CrosshairSettings): CrosshairSettings {
  return normalizeCrosshairSettings(base, CROSSHAIR_DEFAULTS);
}

export function crosshairSettingsParams(settings: CrosshairSettings): URLSearchParams {
  const normalized = normalizeBase(settings);
  const params = new URLSearchParams();
  for (const key of KEYS) params.set(key, String(normalized[key]));
  return params;
}

/** Query для шаринга: только поля, отличающиеся от дефолтов игры. */
export function crosshairShareQuery(settings: CrosshairSettings): string {
  const normalized = normalizeBase(settings);
  const params = new URLSearchParams();
  for (const key of KEYS) {
    if (normalized[key] !== CROSSHAIR_DEFAULTS[key]) params.set(key, String(normalized[key]));
  }
  // Маркер нужен, чтобы ссылка на дефолтный прицел не подхватила чужие локальные настройки.
  return params.toString() || 'share=1';
}

export function applyCrosshairQuery(query: string, base: CrosshairSettings = CROSSHAIR_DEFAULTS): CrosshairSettings {
  const params = new URLSearchParams(query);
  const raw: Partial<Record<keyof CrosshairSettings, unknown>> = {};
  for (const key of KEYS) {
    if (params.has(key)) raw[key] = params.get(key);
  }
  return normalizeCrosshairSettings(raw, normalizeBase(base));
}

/** Ссылка хранит только отличия от дефолтов, поэтому query накладывается на них, а не на локальные настройки. */
export function initialCrosshairSettings(
  stored: CrosshairSettings,
  hashQuery: string | null,
): CrosshairSettings {
  if (hashQuery === null) return normalizeBase(stored);
  return applyCrosshairQuery(hashQuery, CROSSHAIR_DEFAULTS);
}

export function rgbToHex(r: number, g: number, b: number): string {
  const hex = (value: number) =>
    clamp(Math.round(value), 0, 255).toString(16).padStart(2, '0');
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const match = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  if (!match) return null;
  return {
    r: Number.parseInt(match[1], 16),
    g: Number.parseInt(match[2], 16),
    b: Number.parseInt(match[3], 16),
  };
}

export interface CrosshairPreset {
  id: string;
  name: string;
  hint: string;
  settings: CrosshairSettings;
}

function preset(
  id: string,
  name: string,
  hint: string,
  overrides: Partial<CrosshairSettings>,
): CrosshairPreset {
  return { id, name, hint, settings: normalizeCrosshairSettings({ ...CROSSHAIR_DEFAULTS, ...overrides }) };
}

export const CROSSHAIR_PRESETS: CrosshairPreset[] = [
  preset('classic', 'Классика', 'Дефолтный прицел Deadlock', {}),
  preset('dot', 'Точка', 'Только точка по центру', {
    pip_width: 0,
    pip_height: 0,
    pip_opacity: 0,
    pip_outline_border: 0,
    pip_outline_opacity: 0,
    dot_size: 6,
    dot_opacity: 1,
    dot_outline_border: 2,
    dot_outline_opacity: 0.8,
  }),
  preset('cross', 'Крест', 'Длинные полоски без точки', {
    pip_width: 2,
    pip_height: 20,
    pip_gap: 2,
    pip_opacity: 0.85,
    pip_outline_border: 1,
    pip_outline_opacity: 0.8,
    dot_size: 0,
    dot_opacity: 0,
    dot_outline_border: 0,
    dot_outline_opacity: 0,
  }),
  preset('wide', 'Широкий', 'Зелёные полоски с большим зазором', {
    pip_width: 4,
    pip_height: 6,
    pip_gap: 8,
    pip_opacity: 0.9,
    pip_outline_border: 1,
    pip_outline_opacity: 0.85,
    dot_size: 0,
    dot_opacity: 0,
    dot_outline_border: 0,
    dot_outline_opacity: 0,
    color_r: 120,
    color_g: 255,
    color_b: 150,
  }),
  preset('contrast', 'Контраст', 'Жёлтый прицел в чёрной обводке', {
    pip_width: 2,
    pip_height: 14,
    pip_gap: 3,
    pip_opacity: 1,
    pip_outline_border: 2,
    pip_outline_opacity: 1,
    dot_size: 4,
    dot_opacity: 1,
    dot_outline_border: 2,
    dot_outline_opacity: 1,
    color_r: 255,
    color_g: 230,
    color_b: 80,
  }),
];

export type CrosshairShapeType = 'circle' | 'ring' | 'rect' | 'rect-ring';

export interface CrosshairShape {
  type: CrosshairShapeType;
  x: number;
  y: number;
  w: number;
  h: number;
  border: number;
  color: string;
  opacity: number;
}

export interface CrosshairLayout {
  size: number;
  scale: number;
  shapes: CrosshairShape[];
}

interface RawShape {
  cx: number;
  cy: number;
  w: number;
  h: number;
  border: number;
  round: boolean;
  color: string;
  opacity: number;
}

function roundTiesEven(value: number): number {
  const floor = Math.floor(value);
  const fraction = value - floor;
  if (fraction > 0.5) return floor + 1;
  if (fraction < 0.5) return floor;
  return floor % 2 === 0 ? floor : floor + 1;
}

const clampOpacity = (value: number) => clamp(value, 0, 1);

/** Повторяет раскладку HUD игры: 1/1080 высоты экрана, полоски вокруг точки. */
export function crosshairLayout(settings: CrosshairSettings, screenHeight: number): CrosshairLayout {
  const s = normalizeBase(settings);
  const scale = screenHeight / 1080;
  const mainColor = `rgb(${s.color_r}, ${s.color_g}, ${s.color_b})`;
  const outlineColor = `rgb(${s.outline_color_r}, ${s.outline_color_g}, ${s.outline_color_b})`;

  const dot = s.dot_size;
  const dotBorder = s.dot_outline_border;
  const dotRing = 2 * dotBorder + s.dot_outline_gap + dot;
  const base = roundTiesEven((3 * screenHeight) / 480);
  const gap = s.pip_gap;
  const offset =
    4 +
    (s.pip_gap_static
      ? Math.max(base + gap, base - 14)
      : base + Math.max(gap, -14));
  const pipBorder = s.pip_outline_border;
  const pipGrow = 2 * pipBorder + s.pip_outline_gap;

  const raw: RawShape[] = [];
  const dotOutlineOpacity = dotBorder > 0 ? clampOpacity(s.dot_outline_opacity) : 0;
  if (dotRing > 0) {
    raw.push({
      cx: 0,
      cy: 0,
      w: dotRing,
      h: dotRing,
      border: dotBorder,
      round: true,
      color: outlineColor,
      opacity: dotOutlineOpacity,
    });
  }
  if (dot > 0) {
    raw.push({
      cx: 0,
      cy: 0,
      w: dot,
      h: dot,
      border: 0,
      round: true,
      color: mainColor,
      opacity: clampOpacity(s.dot_opacity),
    });
  }

  const addPip = (cx: number, cy: number, horizontal: boolean) => {
    const w = horizontal ? s.pip_height : s.pip_width;
    const h = horizontal ? s.pip_width : s.pip_height;
    raw.push({ cx, cy, w, h, border: 0, round: false, color: mainColor, opacity: clampOpacity(s.pip_opacity) });
    raw.push({
      cx,
      cy,
      w: w + pipGrow,
      h: h + pipGrow,
      border: pipBorder,
      round: false,
      color: outlineColor,
      opacity: pipBorder > 0 ? clampOpacity(s.pip_outline_opacity) : 0,
    });
  };

  addPip(0, -offset, false);
  addPip(offset, 0, true);
  addPip(0, offset, false);
  addPip(-offset, 0, true);

  const extent = Math.ceil(
    raw
      .filter((shape) => shape.opacity > 0)
      .reduce(
        (max, shape) =>
          Math.max(
            max,
            Math.max(Math.abs(shape.cx) + shape.w / 2, Math.abs(shape.cy) + shape.h / 2) * scale,
          ),
        0,
      ),
  );
  const half = extent + 2;
  const size = half * 2;

  const shapes: CrosshairShape[] = raw
    .filter((shape) => shape.opacity > 0 && shape.w > 0 && shape.h > 0)
    .map((shape) => {
      const w = shape.w * scale;
      const h = shape.h * scale;
      const border = shape.border * scale;
      const hasHole = shape.border > 0 && shape.w > 2 * shape.border && shape.h > 2 * shape.border;
      const type: CrosshairShapeType = shape.round
        ? hasHole
          ? 'ring'
          : 'circle'
        : hasHole
          ? 'rect-ring'
          : 'rect';
      return {
        type,
        x: half + (shape.cx - shape.w / 2) * scale,
        y: half + (shape.cy - shape.h / 2) * scale,
        w,
        h,
        border,
        color: shape.color,
        opacity: shape.opacity,
      };
    });

  return { size, scale, shapes };
}
