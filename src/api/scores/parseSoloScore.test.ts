import { describe, expect, it, vi } from 'vitest';

// The scores module also defines a Meteor collection; stub Meteor for this pure test.
vi.mock('meteor/meteor', () => ({ Meteor: { callAsync: vi.fn() } }));
vi.mock('meteor/mongo', () => ({ Mongo: { Collection: class {} } }));

const { parseSoloScore, MAX_PLAUSIBLE_SCORE } = await import('./scores.ts');

describe('parseSoloScore', () => {
  it('accepts a sensible result', () => {
    expect(parseSoloScore({ score: 135, level: 3, extra: 'x' })).toEqual({ score: 135, level: 3 });
  });

  it.each([
    ['zero score', { score: 0, level: 1 }],
    ['fractional', { score: 1.5, level: 1 }],
    ['level 0', { score: 10, level: 0 }],
    ['level beyond the last', { score: 10, level: 21 }],
    ['impossibly high', { score: MAX_PLAUSIBLE_SCORE + 1, level: 20 }],
    ['strings', { score: '100', level: '2' }],
    ['not an object', 42],
  ])('rejects %s', (_, raw) => {
    expect(parseSoloScore(raw)).toBeNull();
  });

  it('the plausibility cap is the full game: every line and bonus of all 20 levels', () => {
    // Per line 5 × (hazards + 1) = 5 × min(level, 13); 8 lines; bonus 100 × level.
    // Σ min(level, 13) for 1..20 = 91 + 7 × 13 = 182 → 8 × 5 × 182 + 100 × 210
    expect(MAX_PLAUSIBLE_SCORE).toBe(8 * 5 * 182 + 100 * 210);
  });
});
