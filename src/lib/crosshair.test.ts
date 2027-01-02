import { describe, expect, it } from 'vitest';
import {
  CROSSHAIR_DEFAULTS,
  CROSSHAIR_LIMITS,
  CROSSHAIR_PRESETS,
  applyCrosshairQuery,
  crosshairLayout,
  crosshairSettingsParams,
  crosshairShareQuery,
  hexToRgb,
  initialCrosshairSettings,
  normalizeCrosshairSettings,
  rgbToHex,
} from './crosshair';

describe('crosshair helpers', () => {
  it('хранит дефолты игры по всем 20 настройкам', () => {
    expect(Object.keys(CROSSHAIR_DEFAULTS)).toHaveLength(20);
    expect(CROSSHAIR_DEFAULTS).toMatchObject({
      themed: false,
      pip_gap_static: false,
      pip_width: 2,
      pip_height: 16,
      pip_gap: 4,
      pip_opacity: 0.5,
      pip_outline_border: 1,
      pip_outline_opacity: 0.7,
      dot_size: 4,
      dot_opacity: 0.7,
      dot_outline_border: 2,
      dot_outline_opacity: 0.7,
      color_r: 255,
      color_g: 255,
      color_b: 255,
      outline_color_r: 0,
      outline_color_g: 0,
      outline_color_b: 0,
    });
  });

  it('нормализует строки, булевы значения и ограничивает диапазоны', () => {
    const settings = normalizeCrosshairSettings({
      pip_width: 999,
      pip_height: -5,
      pip_gap: -50,
      pip_opacity: 2,
      dot_outline_opacity: '0.25',
      color_r: 300,
      color_g: '12',
      themed: 'true',
      pip_gap_static: 1,
    });

    expect(settings.pip_width).toBe(CROSSHAIR_LIMITS.pip_width[1]);
    expect(settings.pip_height).toBe(0);
    expect(settings.pip_gap).toBe(CROSSHAIR_LIMITS.pip_gap[0]);
    expect(settings.pip_opacity).toBe(1);
    expect(settings.dot_outline_opacity).toBe(0.25);
    expect(settings.color_r).toBe(255);
    expect(settings.color_g).toBe(12);
    expect(settings.themed).toBe(true);
    expect(settings.pip_gap_static).toBe(true);
    expect(settings.dot_size).toBe(CROSSHAIR_DEFAULTS.dot_size);
  });

  it('собирает параметры для API и короткую ссылку только с отличиями', () => {
    const params = crosshairSettingsParams(CROSSHAIR_DEFAULTS);
    expect(params.get('pip_height')).toBe('16');
    expect(params.get('themed')).toBe('false');
    expect([...params.keys()]).toHaveLength(20);

    expect(crosshairShareQuery(CROSSHAIR_DEFAULTS)).toBe('share=1');
    expect(applyCrosshairQuery('share=1', CROSSHAIR_DEFAULTS)).toEqual(CROSSHAIR_DEFAULTS);
    const custom = normalizeCrosshairSettings({ ...CROSSHAIR_DEFAULTS, pip_width: 7, color_r: 12, themed: true });
    const query = crosshairShareQuery(custom);
    expect(query).toContain('pip_width=7');
    expect(query).toContain('themed=true');
    expect(query).not.toContain('pip_height=');
    expect(applyCrosshairQuery(query, CROSSHAIR_DEFAULTS)).toEqual(custom);
  });

  it('ссылка с query применяется к дефолтам, а не к сохранённым локально настройкам', () => {
    const stored = normalizeCrosshairSettings({ ...CROSSHAIR_DEFAULTS, pip_width: 9, dot_size: 8 });
    expect(initialCrosshairSettings(stored, null)).toEqual(stored);
    const shared = initialCrosshairSettings(stored, 'pip_width=7');
    expect(shared.pip_width).toBe(7);
    expect(shared.dot_size).toBe(CROSSHAIR_DEFAULTS.dot_size);
    expect(initialCrosshairSettings(stored, 'share=1')).toEqual(CROSSHAIR_DEFAULTS);
  });

  it('игнорирует мусор в ссылке и накладывает только валидные значения', () => {
    const settings = applyCrosshairQuery('pip_width=abc&dot_size=6&color_r=999&themed=1', CROSSHAIR_DEFAULTS);
    expect(settings.pip_width).toBe(CROSSHAIR_DEFAULTS.pip_width);
    expect(settings.dot_size).toBe(6);
    expect(settings.color_r).toBe(255);
    expect(settings.themed).toBe(true);
  });

  it('переводит цвета между RGB и HEX', () => {
    expect(rgbToHex(255, 0, 128)).toBe('#ff0080');
    expect(hexToRgb('#0a141e')).toEqual({ r: 10, g: 20, b: 30 });
    expect(hexToRgb('0a141e')).toEqual({ r: 10, g: 20, b: 30 });
    expect(hexToRgb('не-цвет')).toBeNull();
  });

  it('содержит уникальные пресеты, первый — дефолтный прицел', () => {
    expect(CROSSHAIR_PRESETS.length).toBeGreaterThanOrEqual(4);
    expect(new Set(CROSSHAIR_PRESETS.map((preset) => preset.id)).size).toBe(CROSSHAIR_PRESETS.length);
    expect(CROSSHAIR_PRESETS[0].settings).toEqual(CROSSHAIR_DEFAULTS);
  });

  it('раскладывает дефолтный прицел по геометрии игры на 1080p', () => {
    const layout = crosshairLayout(CROSSHAIR_DEFAULTS, 1080);
    expect(layout.size).toBe(52);
    expect(layout.shapes).toHaveLength(10);

    const topFill = layout.shapes.find((shape) => shape.type === 'rect' && shape.x === 25 && shape.y === 3);
    expect(topFill).toMatchObject({ w: 2, h: 16, color: 'rgb(255, 255, 255)', opacity: 0.5 });

    const topOutline = layout.shapes.find((shape) => shape.type === 'rect-ring' && shape.x === 24 && shape.y === 2);
    expect(topOutline).toMatchObject({ w: 4, h: 18, border: 1, color: 'rgb(0, 0, 0)', opacity: 0.7 });

    const dotRing = layout.shapes.find((shape) => shape.type === 'ring');
    expect(dotRing).toMatchObject({ x: 22, y: 22, w: 8, h: 8, border: 2, color: 'rgb(0, 0, 0)', opacity: 0.7 });
  });

  it('масштабирует холст под высоту экрана и умеет скрывать все элементы', () => {
    expect(crosshairLayout(CROSSHAIR_DEFAULTS, 1440).size).toBe(74);

    const invisible = normalizeCrosshairSettings({
      ...CROSSHAIR_DEFAULTS,
      pip_opacity: 0,
      pip_outline_opacity: 0,
      dot_opacity: 0,
      dot_outline_opacity: 0,
    });
    const layout = crosshairLayout(invisible, 1080);
    expect(layout.size).toBe(4);
    expect(layout.shapes).toHaveLength(0);
  });
});
