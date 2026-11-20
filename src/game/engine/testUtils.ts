import { PLAYER_SIZE } from './constants.ts';
import type { Hole, Platform, Player } from './types.ts';

/** Test helpers. Not used by the game itself. */

export function makePlatform(
  id: string,
  y: number,
  holes: Array<Pick<Hole, 'x' | 'width'> & Partial<Hole>> = [],
  height = 12,
): Platform {
  return {
    id,
    x: 0,
    y,
    width: 640,
    height,
    holes: holes.map((hole, i) => ({
      id: `${id}-h${i}`,
      isOpen: true,
      speed: 0,
      origin: { line: 0, x: hole.x, tick: 0 },
      ...hole,
    })),
  };
}

/** A player standing on top of `platform` at `x`. */
export function playerOn(platform: Platform, x: number, overrides: Partial<Player> = {}): Player {
  return {
    id: 'p',
    name: 'Test',
    x,
    y: platform.y - PLAYER_SIZE.height,
    width: PLAYER_SIZE.width,
    height: PLAYER_SIZE.height,
    velocityX: 0,
    velocityY: 0,
    direction: 'right',
    isJumping: false,
    isFalling: false,
    isGrounded: true,
    line: 0,
    stunTime: 0,
    safeTime: 0,
    score: 0,
    lives: 6,
    ...overrides,
  };
}
