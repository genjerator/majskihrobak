import type { Random } from './random.ts';
import type { RulesConfig } from './rules.ts';
import type { Box, Hazard, Hole, MoverOrigin, Platform } from './types.ts';

/**
 * The playfield: lines, sliding holes and hazards (Game Rules note). Pure functions over
 * plain data so the engine stays deterministic.
 *
 * Holes and hazards don't store a "current position" that is stepped forward. Instead each
 * has an origin (where it was at some world tick) and its position at any tick is
 * computed in closed form. That's what lets every client in a room see the same holes:
 * they share the origins (from the server) and a synchronised clock.
 */

/** World ticks per second (the fixed simulation rate). */
export const TICKS_PER_SECOND = 60;

export interface LineRange {
  min: number;
  max: number;
}

/** Lines that can have holes: everything above the floor. */
export function holeLines(rules: RulesConfig): LineRange {
  return { min: 1, max: rules.lineCount - 1 };
}

/**
 * Lines hazards travel on: line 1 up to two below the top line. The floor (where players
 * start) and the row just under the top line stay hazard-free.
 */
export function hazardLines(rules: RulesConfig): LineRange {
  return { min: 1, max: rules.lineCount - 3 };
}

export function lineY(rules: RulesConfig, index: number): number {
  return rules.floorY - index * rules.lineSpacing;
}

/** Builds the empty lines, index 0 (floor) to the top. */
export function buildLines(rules: RulesConfig, worldWidth: number): Platform[] {
  return Array.from({ length: rules.lineCount }, (_, index) => ({
    id: `line-${index}`,
    x: 0,
    y: lineY(rules, index),
    width: worldWidth,
    height: rules.lineThickness,
    holes: [],
  }));
}

function cycle(line: number, range: LineRange): number {
  const count = range.max - range.min + 1;
  return range.min + ((((line - range.min) % count) + count) % count);
}

/**
 * Where a mover is at `tick`. It slides at `speed` px/s; after leaving the screen it
 * re-enters from the opposite edge — on the same line, or (next-line mode) one line down
 * when moving right / one line up when moving left, cycling within `range`.
 *
 * Think of all lines laid end to end as one loop: each line is a stretch of
 * `worldWidth + width` (the mover is fully off-screen at the ends), so position and line
 * follow from the distance travelled.
 */
export function moverAt(
  origin: MoverOrigin,
  speed: number,
  width: number,
  tick: number,
  worldWidth: number,
  range: LineRange,
  mode: RulesConfig['holeWrap'],
): { x: number; line: number } {
  const span = worldWidth + width;
  const travelled = origin.x + width + (speed * (tick - origin.tick)) / TICKS_PER_SECOND;
  const wraps = Math.floor(travelled / span);
  const x = travelled - wraps * span - width;
  const line = mode === 'next-line' ? cycle(origin.line - wraps, range) : origin.line;
  return { x, line };
}

/** All holes on the lines, in a flat list. */
export function allHoles(platforms: readonly Platform[]): Hole[] {
  return platforms.flatMap((platform) => platform.holes);
}

export function countHoles(platforms: readonly Platform[]): number {
  return platforms.reduce((total, platform) => total + platform.holes.length, 0);
}

/** Positions `holes` for `tick` and puts each on the line it's currently on. */
export function placeHoles(
  lines: readonly Platform[],
  holes: readonly Hole[],
  tick: number,
  rules: RulesConfig,
  worldWidth: number,
): Platform[] {
  const range = holeLines(rules);
  const byLine: Hole[][] = lines.map(() => []);
  for (const hole of holes) {
    const at = moverAt(
      hole.origin,
      hole.speed,
      hole.width,
      tick,
      worldWidth,
      range,
      rules.holeWrap,
    );
    byLine[at.line]?.push({ ...hole, x: at.x });
  }
  return lines.map((line, index) => ({ ...line, holes: byLine[index] ?? [] }));
}

/** Positions `hazards` for `tick`. */
export function placeHazards(
  hazards: readonly Hazard[],
  tick: number,
  rules: RulesConfig,
  worldWidth: number,
): Hazard[] {
  const range = hazardLines(rules);
  return hazards.map((hazard) => {
    const at = moverAt(
      hazard.origin,
      hazard.speed,
      hazard.width,
      tick,
      worldWidth,
      range,
      rules.holeWrap,
    );
    return { ...hazard, x: at.x, line: at.line };
  });
}

/**
 * Creates a hole on a random line at world tick `tick`. `entering` places it just
 * off-screen so it slides in (never appears under a player); otherwise anywhere on screen.
 * `direction` (1 = right, −1 = left) fixes which way it slides; random if left out.
 */
export function createHole(
  random: Random,
  id: string,
  rules: RulesConfig,
  worldWidth: number,
  entering: boolean,
  tick: number,
  direction?: number,
): Hole {
  const range = holeLines(rules);
  const line = random.int(range.min, range.max);
  const speed = (direction ?? random.sign()) * rules.holeSpeed;
  const width = rules.holeWidth;
  const x = entering ? (speed > 0 ? -width : worldWidth) : random.range(0, worldWidth - width);
  return { id, x, width, isOpen: true, speed, origin: { line, x, tick } };
}

/**
 * Creates a hazard of look `kind` on a random hazard line and position at world tick
 * `tick`. Hazards never use the floor, so nothing starts on top of the players.
 */
export function createHazard(
  random: Random,
  id: string,
  rules: RulesConfig,
  worldWidth: number,
  tick: number,
  kind: number,
): Hazard {
  const range = hazardLines(rules);
  const line = random.int(range.min, range.max);
  const width = rules.hazardWidth;
  const x = random.range(0, worldWidth - width);
  return {
    id,
    line,
    x,
    width,
    height: rules.hazardHeight,
    // Hazards always walk right to left (and so wrap one line up, see moverAt).
    speed: -random.range(rules.hazardSpeedMin, rules.hazardSpeedMax),
    kind,
    origin: { line, x, tick },
  };
}

/** How many hazards level `level` has: one more per level, up to `maxHazards`. */
export function hazardCount(level: number, rules: RulesConfig): number {
  return Math.min(rules.hazardsOnFirstLevel + level - 1, rules.maxHazards);
}

/**
 * The first level that has `hazards` hazards, clamped to the levels that exist (asking for
 * more than `maxHazards` gives the first level with the most).
 */
export function levelWithHazards(hazards: number, rules: RulesConfig): number {
  const wanted = Math.max(0, Math.min(Math.floor(hazards), rules.maxHazards));
  const level = wanted - rules.hazardsOnFirstLevel + 1;
  return Math.max(1, Math.min(level, rules.levels));
}

/** Points for climbing one line: `pointsPerJump` × (hazards on the level + 1). */
export function jumpPoints(hazards: number, rules: RulesConfig): number {
  return rules.pointsPerJump * (hazards + 1);
}

/**
 * The starting holes and hazards of `level`, created at world tick `tick`. Used by the
 * single-player engine and by the server for shared games.
 */
export function buildLevelContents(
  level: number,
  rules: RulesConfig,
  random: Random,
  worldWidth: number,
  tick: number,
  nextId: number,
): { holes: Hole[]; hazards: Hazard[]; nextId: number } {
  let id = nextId;
  // The starting holes alternate direction (one left, one right, …); which way the first
  // one goes is random.
  const firstDirection = random.sign();
  const holes = Array.from({ length: rules.initialHoles }, (_, i) =>
    createHole(
      random,
      `hole-${id++}`,
      rules,
      worldWidth,
      false,
      tick,
      i % 2 === 0 ? firstDirection : -firstDirection,
    ),
  );
  // Hazards take the looks in turn, so any 3 in a row are all different; the level picks
  // at random which look comes first.
  const firstKind = random.int(0, rules.hazardKinds - 1);
  const hazards = Array.from({ length: hazardCount(level, rules) }, (_, i) =>
    createHazard(
      random,
      `hazard-${id++}`,
      rules,
      worldWidth,
      tick,
      (firstKind + i) % rules.hazardKinds,
    ),
  );
  return { holes, hazards, nextId: id };
}

/** A hazard's bounding box: it sits on top of its line. */
export function hazardBox(hazard: Hazard, platforms: readonly Platform[]): Box {
  const platform = platforms[hazard.line];
  const y = (platform?.y ?? 0) - hazard.height;
  return { x: hazard.x, y, width: hazard.width, height: hazard.height };
}

export function boxesOverlap(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}
