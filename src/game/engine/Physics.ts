import { findCeiling, findLanding, resolveHorizontal } from './CollisionDetector.ts';
import type { PhysicsConfig } from './constants.ts';
import type { Platform, Player, PlayerInput } from './types.ts';

export interface WorldBounds {
  width: number;
  height: number;
}

export interface StepResult {
  player: Player;
  /** The player's head hit a platform from below this step. */
  hitCeiling: boolean;
  /** The platform the player landed on this step, if it was airborne before. */
  landedOn: Platform | null;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** Keeps x inside the world: wraps by the box centre, or clamps at the edges. */
function constrainX(x: number, width: number, world: WorldBounds, wrap: boolean): number {
  if (!wrap) return clamp(x, 0, world.width - width);
  const centre = x + width / 2;
  if (centre >= world.width) return x - world.width;
  if (centre < 0) return x + world.width;
  return x;
}

/**
 * Advances one player by one fixed timestep (spec §4.1–4.3) and reports what happened.
 * Pure: returns a new Player.
 *
 * Order: input → jump → gravity → horizontal move + side collisions → vertical move +
 * landing / ceiling. Uses semi-implicit Euler (velocity first, then position).
 */
export function stepPlayerDetailed(
  player: Player,
  input: PlayerInput,
  platforms: readonly Platform[],
  world: WorldBounds,
  config: PhysicsConfig,
  dt: number,
): StepResult {
  const wasGrounded = player.isGrounded;
  const { width, height } = player;

  // Horizontal velocity: from input when grounded, or always if air control is on.
  let velocityX = player.velocityX;
  if (wasGrounded || config.airControl) {
    const axis = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    velocityX = axis * config.horizontalSpeed;
  }

  // Jump only from the ground (spec §4.2 step 1).
  let velocityY = player.velocityY;
  if (input.jump && wasGrounded) {
    velocityY = config.jumpVelocity;
    if (config.verticalJump) velocityX = 0;
  }

  velocityY += config.gravity * dt;

  // Horizontal move, kept inside the world (spec §4.1) and out of platform sides.
  let x = constrainX(player.x + velocityX * dt, width, world, config.wrapX);
  x = resolveHorizontal({ x, y: player.y, width, height }, velocityX, platforms);

  // Vertical move with swept landing / ceiling checks (spec §4.2 steps 3–6, §4.3).
  const previousTop = player.y;
  const previousBottom = player.y + height;
  let y = player.y + velocityY * dt;
  let isGrounded = false;
  let hitCeiling = false;
  let landedOn: Platform | null = null;

  if (velocityY > 0) {
    const ground = findLanding({ x, y, width, height }, previousBottom, platforms);
    if (ground) {
      y = ground.y - height;
      velocityY = 0;
      isGrounded = true;
      if (!wasGrounded) landedOn = ground;
    }
  } else if (velocityY < 0) {
    const ceiling = findCeiling({ x, y, width, height }, previousTop, platforms);
    if (ceiling) {
      y = ceiling.y + ceiling.height;
      velocityY = 0;
      hitCeiling = true;
    }
  }

  const direction = velocityX > 0 ? 'right' : velocityX < 0 ? 'left' : player.direction;

  return {
    player: {
      ...player,
      x,
      y,
      velocityX,
      velocityY,
      direction,
      isGrounded,
      isJumping: !isGrounded && velocityY < 0,
      isFalling: !isGrounded && velocityY >= 0,
    },
    hitCeiling,
    landedOn,
  };
}

/** Like `stepPlayerDetailed`, returning only the new player. */
export function stepPlayer(
  player: Player,
  input: PlayerInput,
  platforms: readonly Platform[],
  world: WorldBounds,
  config: PhysicsConfig,
  dt: number,
): Player {
  return stepPlayerDetailed(player, input, platforms, world, config, dt).player;
}
