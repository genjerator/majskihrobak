import { describe, expect, it } from 'vitest';
import { solidSegments } from './CollisionDetector.ts';
import { Random } from './random.ts';
import { RULES } from './rules.ts';
import {
  buildLevelContents,
  buildLines,
  createHazard,
  createHole,
  hazardCount,
  hazardLines,
  holeLines,
  levelWithHazards,
  moverAt,
  placeHoles,
} from './World.ts';
import type { Hole } from './types.ts';

const range = holeLines(RULES); // lines 1..8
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
    expect(moverAt(at(1, 639), 120, 48, 6, 640, range, 'next-line').line).toBe(8);
    expect(moverAt(at(8, -47), -120, 48, 6, 640, range, 'next-line').line).toBe(1);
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
      expect(hole.origin.line).toBeLessThanOrEqual(8);
      expect(hole.origin.tick).toBe(500);
      expect(hole.speed > 0 ? hole.x === -hole.width : hole.x === 640).toBe(true);
    }
  });

  it('hazards never start on the floor or just under the top line', () => {
    const random = new Random(11);
    for (let i = 0; i < 50; i++) {
      const hazard = createHazard(random, `z${i}`, RULES, 640, 0, 1);
      expect(hazard.line).toBeGreaterThanOrEqual(1);
      expect(hazard.line).toBeLessThanOrEqual(6);
      expect(hazard.speed).toBeLessThan(0); // always right to left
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

  it('hazards travel from line 1 up to two lines below the top, never on the floor', () => {
    const lines = hazardLines(RULES);
    expect(lines).toEqual({ min: 1, max: RULES.lineCount - 3 });
    // Wrapping up from the highest hazard line goes back to line 1, skipping the floor.
    expect(moverAt(at(6, -21), -120, 22, 6, 640, lines, 'next-line').line).toBe(1);
  });
});

describe('hazard looks', () => {
  it('hazards on a level each take the next look, so 3 hazards are all different', () => {
    const firstKinds = new Set<number>();
    for (let seed = 1; seed <= 30; seed++) {
      const { hazards } = buildLevelContents(4, RULES, new Random(seed), 640, 0, 1);
      expect(hazards).toHaveLength(3);
      expect(new Set(hazards.map((h) => h.kind)).size).toBe(RULES.hazardKinds);
      const first = hazards[0]!.kind;
      hazards.forEach((h, i) => expect(h.kind).toBe((first + i) % RULES.hazardKinds));
      firstKinds.add(first);
    }
    expect(firstKinds.size).toBe(RULES.hazardKinds); // the starting look is random
  });
});

describe('starting holes', () => {
  it('slide in opposite directions, the first one either way', () => {
    const firstDirections = new Set<number>();
    for (let seed = 1; seed <= 20; seed++) {
      const { holes } = buildLevelContents(1, RULES, new Random(seed), 640, 0, 1);
      expect(holes).toHaveLength(2);
      expect(Math.sign(holes[0]!.speed)).toBe(-Math.sign(holes[1]!.speed));
      firstDirections.add(Math.sign(holes[0]!.speed));
    }
    expect(firstDirections).toEqual(new Set([1, -1]));
  });
});

describe('levelWithHazards', () => {
  it('finds the level that starts with n hazards', () => {
    for (const n of [0, 1, 3, 12]) {
      expect(hazardCount(levelWithHazards(n, RULES), RULES)).toBe(n);
    }
    expect(levelWithHazards(3, RULES)).toBe(4);
  });

  it('clamps out-of-range counts', () => {
    expect(levelWithHazards(-2, RULES)).toBe(1);
    expect(levelWithHazards(99, RULES)).toBe(levelWithHazards(RULES.maxHazards, RULES));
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
