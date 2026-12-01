import { describe, expect, it } from 'vitest';
import { PHYSICS, TIMESTEP, WORLD, type PhysicsConfig } from './constants.ts';
import { stepPlayer, stepPlayerDetailed } from './Physics.ts';
import { makePlatform, playerOn } from './testUtils.ts';
import { NO_INPUT, type Platform, type Player, type PlayerInput } from './types.ts';

const JUMP: PlayerInput = { ...NO_INPUT, jump: true };
const RIGHT: PlayerInput = { ...NO_INPUT, right: true };
const LEFT: PlayerInput = { ...NO_INPUT, left: true };

/** Free-movement physics (air control, no wrap) for the generic behaviour tests. */
const FREE: PhysicsConfig = { ...PHYSICS, airControl: true, verticalJump: false, wrapX: false };

function run(
  player: Player,
  platforms: Platform[],
  steps: number,
  input: (step: number) => PlayerInput = () => NO_INPUT,
  config: PhysicsConfig = FREE,
): Player[] {
  const history: Player[] = [];
  let current = player;
  for (let i = 0; i < steps; i++) {
    current = stepPlayer(current, input(i), platforms, WORLD, config, TIMESTEP);
    history.push(current);
  }
  return history;
}

const last = (history: Player[]): Player => history[history.length - 1]!;

describe('stepPlayer (free movement)', () => {
  const ground = makePlatform('ground', 400);

  it('stays put when standing still', () => {
    const start = playerOn(ground, 100);
    const end = last(run(start, [ground], 120));
    expect(end).toMatchObject({ x: 100, y: start.y, isGrounded: true, velocityY: 0 });
  });

  it('walks left and right at horizontalSpeed', () => {
    const start = playerOn(ground, 100);
    expect(last(run(start, [ground], 60, () => RIGHT)).x).toBeCloseTo(
      100 + PHYSICS.horizontalSpeed,
    );
    expect(last(run(start, [ground], 30, () => LEFT)).x).toBeCloseTo(
      100 - PHYSICS.horizontalSpeed / 2,
    );
  });

  it('faces the direction it last moved', () => {
    const start = playerOn(ground, 100);
    const end = last(run(start, [ground], 10, (i) => (i < 5 ? LEFT : NO_INPUT)));
    expect(end.direction).toBe('left');
  });

  it('cannot leave the world horizontally', () => {
    expect(last(run(playerOn(ground, 10), [ground], 60, () => LEFT)).x).toBe(0);
    expect(last(run(playerOn(ground, 600), [ground], 60, () => RIGHT)).x).toBe(WORLD.width - 24);
  });

  it('jumps to about v²/2g and lands back on the same platform', () => {
    const start = playerOn(ground, 100);
    const history = run(start, [ground], 120, (i) => (i === 0 ? JUMP : NO_INPUT));
    const apex = Math.min(...history.map((p) => p.y));
    const expected = PHYSICS.jumpVelocity ** 2 / (2 * PHYSICS.gravity); // continuous-time apex
    expect(start.y - apex).toBeGreaterThan(expected * 0.9);
    expect(start.y - apex).toBeLessThanOrEqual(expected);
    expect(last(history)).toMatchObject({ y: start.y, isGrounded: true });
  });

  it('reports jumping, then falling, then grounded', () => {
    const history = run(playerOn(ground, 100), [ground], 120, (i) => (i === 0 ? JUMP : NO_INPUT));
    expect(history[1]).toMatchObject({ isJumping: true, isFalling: false, isGrounded: false });
    expect(history[30]).toMatchObject({ isJumping: false, isFalling: true, isGrounded: false });
    expect(last(history)).toMatchObject({ isJumping: false, isFalling: false, isGrounded: true });
  });

  it('cannot jump in mid-air', () => {
    const history = run(playerOn(ground, 100), [ground], 30, (i) =>
      i === 0 || i === 10 ? JUMP : NO_INPUT,
    );
    // Second jump request ignored: velocity keeps increasing (toward falling) after step 10.
    expect(history[11]!.velocityY).toBeGreaterThan(history[10]!.velocityY);
  });

  it('falls through a hole and lands on the platform below', () => {
    const upper = makePlatform('upper', 272, [{ x: 300, width: 48 }]);
    const lower = makePlatform('lower', 356);
    const end = last(run(playerOn(upper, 200), [upper, lower], 180, () => RIGHT));
    expect(end).toMatchObject({ y: lower.y - 32, isGrounded: true });
    // Got stopped by the far edge of the hole while dropping, so it's right under it.
    expect(end.x).toBeGreaterThan(300);
  });

  it('walks over a hole it is only partly above', () => {
    const upper = makePlatform('upper', 272, [{ x: 300, width: 20 }]); // narrower than the player
    const end = last(run(playerOn(upper, 200), [upper], 150, () => RIGHT));
    expect(end).toMatchObject({ y: upper.y - 32, isGrounded: true });
    expect(end.x).toBeGreaterThan(320); // walked clear past the hole's right edge
  });

  it('bumps its head on solid platform above', () => {
    const ceiling = makePlatform('ceiling', 272);
    const floor = makePlatform('floor', 356);
    const history = run(playerOn(floor, 100), [ceiling, floor], 120, (i) =>
      i === 0 ? JUMP : NO_INPUT,
    );
    const highest = Math.min(...history.map((p) => p.y));
    expect(highest).toBe(ceiling.y + ceiling.height);
    expect(last(history)).toMatchObject({ y: floor.y - 32, isGrounded: true });
  });

  it('jumps up through a hole and lands on the platform above by steering sideways', () => {
    const upper = makePlatform('upper', 300, [{ x: 300, width: 48 }]); // 56 px above
    const lower = makePlatform('lower', 356);
    const start = playerOn(lower, 312); // centred under the hole
    const history = run(start, [upper, lower], 90, (i) => {
      if (i === 0) return JUMP;
      return i > 13 ? RIGHT : NO_INPUT; // steer once the feet are above the upper platform
    });
    expect(last(history)).toMatchObject({ y: upper.y - 32, isGrounded: true });
  });

  it('keeps take-off momentum in the air when air control is off', () => {
    const config = { ...FREE, airControl: false };
    const history = run(
      playerOn(ground, 100),
      [ground],
      20,
      (i) => (i === 0 ? { ...JUMP, right: true } : LEFT),
      config,
    );
    expect(history[10]!.velocityX).toBe(FREE.horizontalSpeed);
  });
});

describe('stepPlayer (game rules physics)', () => {
  const ground = makePlatform('ground', 400);

  it('jumps straight up, ignoring left/right in the air', () => {
    const history = run(
      playerOn(ground, 100),
      [ground],
      60,
      (i) => (i === 0 ? { ...JUMP, right: true } : RIGHT),
      PHYSICS,
    );
    const airborne = history.filter((p) => !p.isGrounded);
    expect(airborne.length).toBeGreaterThan(10);
    expect(airborne.every((p) => p.x === 100)).toBe(true);
  });

  it('rises enough to pass one line (56 px) but not reach two', () => {
    const history = run(
      playerOn(ground, 100),
      [ground],
      90,
      (i) => (i === 0 ? JUMP : NO_INPUT),
      PHYSICS,
    );
    const rise = playerOn(ground, 100).y - Math.min(...history.map((p) => p.y));
    expect(rise).toBeGreaterThan(56);
    expect(rise + 32).toBeLessThan(2 * 56 - 8); // head stays below the line after next
  });

  it('wraps around the screen edges', () => {
    const left = last(run(playerOn(ground, 4), [ground], 30, () => LEFT, PHYSICS));
    expect(left.x).toBeGreaterThan(560);
    const right = last(run(playerOn(ground, 610), [ground], 30, () => RIGHT, PHYSICS));
    expect(right.x).toBeLessThan(80);
  });
});

describe('stepPlayerDetailed events', () => {
  const ground = makePlatform('ground', 400);

  it('reports hitting a ceiling', () => {
    const ceiling = makePlatform('ceiling', 344, [], 8);
    let player = playerOn(ground, 100);
    let hit = false;
    for (let i = 0; i < 30 && !hit; i++) {
      const result = stepPlayerDetailed(
        player,
        i === 0 ? JUMP : NO_INPUT,
        [ceiling, ground],
        WORLD,
        PHYSICS,
        TIMESTEP,
      );
      hit = result.hitCeiling;
      player = result.player;
    }
    expect(hit).toBe(true);
  });

  it('reports a landing only when coming down from the air', () => {
    const standing = stepPlayerDetailed(
      playerOn(ground, 100),
      NO_INPUT,
      [ground],
      WORLD,
      PHYSICS,
      TIMESTEP,
    );
    expect(standing.landedOn).toBeNull();

    let player = playerOn(ground, 100);
    const landings: string[] = [];
    for (let i = 0; i < 90; i++) {
      const result = stepPlayerDetailed(
        player,
        i === 0 ? JUMP : NO_INPUT,
        [ground],
        WORLD,
        PHYSICS,
        TIMESTEP,
      );
      if (result.landedOn) landings.push(result.landedOn.id);
      player = result.player;
    }
    expect(landings).toEqual(['ground']);
  });
});
