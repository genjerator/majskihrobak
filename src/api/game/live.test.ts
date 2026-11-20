import { describe, expect, it } from 'vitest';
import { parseGameReport, parsePlayerUpdate, worldTickAt } from './live.ts';

const valid = {
  x: 100,
  y: 200,
  direction: 'left',
  anim: 'walk',
  line: 2,
  score: 15,
  lives: 6,
  safe: false,
};

describe('parsePlayerUpdate', () => {
  it('accepts a well-formed update and drops unknown fields', () => {
    expect(parsePlayerUpdate({ ...valid, admin: true }, 7)).toEqual(valid);
  });

  it.each([
    ['missing field', { ...valid, x: undefined }],
    ['NaN', { ...valid, y: Number.NaN }],
    ['far outside the world', { ...valid, x: 99_999 }],
    ['line out of range', { ...valid, line: 8 }],
    ['fractional line', { ...valid, line: 1.5 }],
    ['negative lives', { ...valid, lives: -1 }],
    ['bad direction', { ...valid, direction: 'up' }],
    ['bad animation', { ...valid, anim: 'fly' }],
    ['non-boolean safe', { ...valid, safe: 'yes' }],
    ['not an object', 'hello'],
  ])('rejects %s', (_, raw) => {
    expect(parsePlayerUpdate(raw, 7)).toBeNull();
  });
});

describe('parseGameReport', () => {
  it('accepts the known reports', () => {
    expect(parseGameReport({ type: 'climbed', line: 3 }, 7)).toEqual({ type: 'climbed', line: 3 });
    expect(parseGameReport({ type: 'reachedTop' }, 7)).toEqual({ type: 'reachedTop' });
    expect(parseGameReport({ type: 'out', extra: 1 }, 7)).toEqual({ type: 'out' });
  });

  it('rejects anything else', () => {
    expect(parseGameReport({ type: 'climbed', line: 0 }, 7)).toBeNull();
    expect(parseGameReport({ type: 'climbed' }, 7)).toBeNull();
    expect(parseGameReport({ type: 'win' }, 7)).toBeNull();
    expect(parseGameReport(null, 7)).toBeNull();
  });
});

describe('worldTickAt', () => {
  it('counts 60 ticks per second from t0', () => {
    expect(worldTickAt(1_000, 1_000)).toBe(0);
    expect(worldTickAt(2_000, 1_000)).toBe(60);
    expect(worldTickAt(1_016, 1_000)).toBe(0);
    expect(worldTickAt(1_017, 1_000)).toBe(1);
  });
});
