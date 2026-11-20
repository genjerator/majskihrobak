import { describe, expect, it } from 'vitest';
import {
  findCeiling,
  findLanding,
  overlapsSolid,
  resolveHorizontal,
  solidSegments,
} from './CollisionDetector.ts';
import { makePlatform } from './testUtils.ts';

describe('solidSegments', () => {
  it('is one segment for a platform without holes', () => {
    expect(solidSegments(makePlatform('a', 100))).toEqual([{ start: 0, end: 640 }]);
  });

  it('splits around holes, in order', () => {
    const platform = makePlatform('a', 100, [
      { x: 400, width: 40 },
      { x: 100, width: 50 },
    ]);
    expect(solidSegments(platform)).toEqual([
      { start: 0, end: 100 },
      { start: 150, end: 400 },
      { start: 440, end: 640 },
    ]);
  });

  it('ignores closed holes', () => {
    const platform = makePlatform('a', 100, [{ x: 100, width: 50, isOpen: false }]);
    expect(solidSegments(platform)).toEqual([{ start: 0, end: 640 }]);
  });

  it('merges overlapping holes and clips holes at the platform edges', () => {
    const platform = makePlatform('a', 100, [
      { x: -20, width: 50 },
      { x: 100, width: 50 },
      { x: 120, width: 60 },
      { x: 620, width: 50 },
    ]);
    expect(solidSegments(platform)).toEqual([
      { start: 30, end: 100 },
      { start: 180, end: 620 },
    ]);
  });
});

describe('overlapsSolid', () => {
  const platform = makePlatform('a', 100, [{ x: 300, width: 48 }]);

  it('is solid away from the hole', () => {
    expect(overlapsSolid(40, 64, platform)).toBe(true);
  });

  it('is open when the box fits entirely inside the hole', () => {
    expect(overlapsSolid(310, 334, platform)).toBe(false);
    expect(overlapsSolid(300, 324, platform)).toBe(false); // flush with the left edge
    expect(overlapsSolid(324, 348, platform)).toBe(false); // flush with the right edge
  });

  it('is solid when the box only partly covers the hole (bounding box, not centre)', () => {
    expect(overlapsSolid(290, 314, platform)).toBe(true);
    expect(overlapsSolid(330, 354, platform)).toBe(true);
  });
});

describe('findLanding', () => {
  const upper = makePlatform('upper', 100);
  const lower = makePlatform('lower', 200);

  it('lands when the bottom crosses a platform top', () => {
    const box = { x: 50, y: 70, width: 24, height: 32 }; // bottom 102
    expect(findLanding(box, 98, [upper, lower])).toBe(upper);
  });

  it('lands even when one step moves far past a thin platform (no tunnelling)', () => {
    const box = { x: 50, y: 300, width: 24, height: 32 }; // bottom 332, far below both
    expect(findLanding(box, 90, [lower, upper])).toBe(upper);
  });

  it('does not land when already below the platform top', () => {
    const box = { x: 50, y: 75, width: 24, height: 32 };
    expect(findLanding(box, 101, [upper])).toBeNull();
  });

  it('falls through a hole the box fits into', () => {
    const holed = makePlatform('holed', 100, [{ x: 40, width: 48 }]);
    const box = { x: 50, y: 70, width: 24, height: 32 };
    expect(findLanding(box, 98, [holed])).toBeNull();
  });
});

describe('findCeiling', () => {
  const ceiling = makePlatform('ceiling', 100); // bottom at 112

  it('bumps into solid platform from below', () => {
    const box = { x: 50, y: 108, width: 24, height: 32 };
    expect(findCeiling(box, 115, [ceiling])).toBe(ceiling);
  });

  it('rises through a hole the box fits into', () => {
    const holed = makePlatform('holed', 100, [{ x: 40, width: 48 }]);
    const box = { x: 50, y: 108, width: 24, height: 32 };
    expect(findCeiling(box, 115, [holed])).toBeNull();
  });
});

describe('resolveHorizontal', () => {
  const holed = makePlatform('holed', 100, [{ x: 300, width: 48 }]);

  it('stops at the hole edge while inside the platform thickness', () => {
    const box = { x: 330, y: 90, width: 24, height: 32 }; // vertically inside platform
    expect(resolveHorizontal(box, 180, [holed])).toBe(324);
    expect(resolveHorizontal({ ...box, x: 295 }, -180, [holed])).toBe(300);
  });

  it('does nothing when standing on top of the platform', () => {
    const box = { x: 330, y: 68, width: 24, height: 32 }; // bottom exactly at top
    expect(resolveHorizontal(box, 180, [holed])).toBe(330);
  });
});
