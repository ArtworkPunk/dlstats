import { describe, expect, it } from 'vitest';
import { parseHash } from './router';

describe('router', () => {
  it('разбирает маршрут прицелов с query-параметрами', () => {
    expect(parseHash('#/crosshair')).toEqual({ name: 'crosshair' });
    expect(parseHash('#/crosshair?pip_width=7&themed=true')).toEqual({ name: 'crosshair' });
  });
});
