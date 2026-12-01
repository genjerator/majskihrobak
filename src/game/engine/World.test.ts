import { describe, expect, it } from 'vitest';
import { solidSegments } from './CollisionDetector.ts';
import { Random } from './random.ts';
import { RULES } from './rules.ts';
import {
  buildLevelContents,
  buildLines,
  createHazard,
  createHole,
  holeLines,
  moverAt,
  placeHoles,
} from './World.ts';
import type { Hole } from './types.ts';

const range = holeLines(RULES); // lines 1..7
const at = (line: number, x: number, tick = 0) => ({ line, x, tick });

describe('moverAt', () => {
  it('moves by speed × elapsed time', () => {
    expect(moverAt(at(3, 100), 60, 48, 30, 640, range, 'next-line')).toEqual({ x: 130, line: 3 });
  });

  it('is the same whenever you ask (no stepping, no drift)', () => {
    const direct = moverAt(at(3, 100), 70, 48, 5000, 640, range, 'next-line');
    let x = 100;
    for (let t = 0; t < 5000; t++) x += 70 / 60;
    expect(direct.x).toBeCloseTo(((x + 48) % 688) - 48, 6);
  });

  it('moving right off-screen re-enters on the left, one line down', () => {
    const moved = moverAt(at(3, 639), 120, 48, 6, 640, range, 'next-line');
    expect(moved.line).toBe(2);
    expect(moved.x).toBeCloseTo(651 - 688);
  });

  it('moving left off-screen re-enters on the right, one line up', () => {
    const moved = moverAt(at(3, -47), -120, 48, 6, 640, range, 'next-line');
    expect(moved.line).toBe(4);
    expect(moved.x).toBeGreaterThan(600);
  });

  it('cycles from the lowest hole line to the top and back', () => {
    expect(moverAt(at(1, 639), 120, 48, 6, 640, range, 'next-line').line).toBe(7);
    expect(moverAt(at(7, -47), -120, 48, 6, 640, range, 'next-line').line).toBe(1);
  });

  it('wraps several lines over a long time', () => {
    // 688 px per line at 68.8 px/s = 10 s per line; after 25 s it's 2 lines further.
    expect(moverAt(at(5, -48), 68.8, 48, 25 * 60, 640, range, 'next-line').line).toBe(3);
  });

  it('stays on its line in same-line mode', () => {
    expect(moverAt(at(3, 639), 120, 48, 6, 640, range, 'same-line').line).toBe(3);
  });
});

describe('placeHoles', () => {
  const hole = (id: string, line: number, x: number, speed: number): Hole => ({
    id,
    x,
    width: 48,
    isOpen: true,
    speed,
    origin: at(line, x),
  });

  it('puts holes on the line they are on at that tick', () => {
    const lines = buildLines(RULES, 640);
    const placed = placeHoles(lines, [hole('h', 3, 639, 120)], 6, RULES, 640);
    expect(placed[3]!.holes).toHaveLength(0);
    expect(placed[2]!.holes.map((h) => h.id)).toEqual(['h']);
  });

  it('a hole partly off-screen only removes the visible part of the line', () => {
    const lines = buildLines(RULES, 640);
    const placed = placeHoles(lines, [hole('h', 3, -20, 60)], 0, RULES, 640);
    expect(solidSegments(placed[3]!)).toEqual([{ start: 28, end: 640 }]);
  });
});

describe('createHole / createHazard / buildLevelContents', () => {
  it('entering holes start just off-screen on a hole line, anchored at the given tick', () => {
    const random = new Random(3);
    for (let i = 0; i < 20; i++) {
      const hole = createHole(random, `h${i}`, RULES, 640, true, 500);
      expect(hole.origin.line).toBeGreaterThanOrEqual(1);
      expect(hole.origin.line).toBeLessThanOrEqual(7);
      expect(hole.origin.tick).toBe(500);
      expect(hole.speed > 0 ? hole.x === -hole.width : hole.x === 640).toBe(true);
    }
  });

  it('hazards never start on the top line or on the players at the floor', () => {
    const random = new Random(11);
    for (let i = 0; i < 50; i++) {
      const hazard = createHazard(random, `z${i}`, RULES, 640, { x: 320, radius: 100 }, 0);
      expect(hazard.line).toBeLessThanOrEqual(6);
      if (hazard.line === 0)
        expect(Math.abs(hazard.x + hazard.width / 2 - 320)).toBeGreaterThanOrEqual(100);
    }
  });

  it('adds one more hazard per level, starting from none on level 1', () => {
    const level4 = RULES.hazardsOnFirstLevel + 3;
    const contents = buildLevelContents(4, RULES, new Random(1), 640, 0, 10);
    expect(contents.holes).toHaveLength(RULES.initialHoles);
    expect(contents.hazards).toHaveLength(level4);
    expect(contents.nextId).toBe(10 + RULES.initialHoles + level4);
    expect(buildLevelContents(1, RULES, new Random(1), 640, 0, 1).hazards).toHaveLength(
      RULES.hazardsOnFirstLevel,
    );
  });
});

describe('Random', () => {
  it('is deterministic for a seed', () => {
    const a = new Random(1);
    const b = new Random(1);
    const seqA = Array.from({ length: 5 }, () => a.next());
    const seqB = Array.from({ length: 5 }, () => b.next());
    expect(seqA).toEqual(seqB);
    expect(seqA.every((v) => v >= 0 && v < 1)).toBe(true);
  });

  it('int is inclusive on both ends', () => {
    const random = new Random(2);
    const values = new Set(Array.from({ length: 200 }, () => random.int(1, 3)));
    expect([...values].sort()).toEqual([1, 2, 3]);
  });
});
