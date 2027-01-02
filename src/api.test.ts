import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getCrosshairCode,
  getCrosshairImageUrl,
  getCrosshairSettingsFromCode,
  getHeroMetricDistribution,
  getHeroStatsFiltered,
  getItemWpaStats,
} from './api';
import { CROSSHAIR_DEFAULTS } from './lib/crosshair';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('crosshair api', () => {
  it('собирает URL картинки прицела с настройками и масштабом', () => {
    const url = new URL(
      getCrosshairImageUrl({ ...CROSSHAIR_DEFAULTS, pip_width: 5 }, 1440, 4),
    );
    expect(`${url.origin}${url.pathname}`).toBe('https://api.deadlock-api.com/v1/crosshair/settings/image');
    expect(url.searchParams.get('pip_width')).toBe('5');
    expect(url.searchParams.get('pip_height')).toBe('16');
    expect(url.searchParams.get('screen_height')).toBe('1440');
    expect(url.searchParams.get('scale')).toBe('4');
  });

  it('кэширует разбор кода и генерацию кода до повторного запроса', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify(CROSSHAIR_DEFAULTS), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ code: 'DL.cached' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );
    vi.stubGlobal('fetch', fetchMock);

    const first = await getCrosshairSettingsFromCode('DL.cached-source');
    const second = await getCrosshairSettingsFromCode('DL.cached-source');
    expect(first.pip_width).toBe(2);
    expect(second).toBe(first);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const code = await getCrosshairCode(CROSSHAIR_DEFAULTS);
    const codeAgain = await getCrosshairCode(CROSSHAIR_DEFAULTS);
    expect(code).toBe('DL.cached');
    expect(codeAgain).toBe('DL.cached');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe('analytics api', () => {
  it('передаёт фильтры винрейта по длительности и кэширует запрос', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await getHeroStatsFiltered({ gameMode: 'normal', minBadge: 91, minDurationS: 1500, maxDurationS: 2100 });
    await getHeroStatsFiltered({ gameMode: 'normal', minBadge: 91, minDurationS: 1500, maxDurationS: 2100 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const url = new URL(fetchMock.mock.calls[0][0] as string);
    expect(url.pathname).toBe('/v1/analytics/hero-stats');
    expect(url.searchParams.get('game_mode')).toBe('normal');
    expect(url.searchParams.get('min_average_badge')).toBe('91');
    expect(url.searchParams.get('min_duration_s')).toBe('1500');
    expect(url.searchParams.get('max_duration_s')).toBe('2100');
  });

  it('кэширует WPA и выбирает распределение героя из ответа метрик', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            { bucket: 1, kills: { avg: 1 } },
            { bucket: 9998, kills: { avg: 5 } },
          ]),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      );
    vi.stubGlobal('fetch', fetchMock);

    await getItemWpaStats();
    await getItemWpaStats();
    const bucket = await getHeroMetricDistribution(9998);
    expect(bucket?.bucket).toBe(9998);
    expect(bucket?.kills?.avg).toBe(5);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
