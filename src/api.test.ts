import { afterEach, describe, expect, it, vi } from 'vitest';
import { getCrosshairCode, getCrosshairImageUrl, getCrosshairSettingsFromCode } from './api';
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
