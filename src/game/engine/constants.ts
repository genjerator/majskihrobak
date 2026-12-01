/** Logical world size in pixels, independent of the browser window (spec §3.1). */
export const WORLD = {
  width: 640,
  height: 480,
} as const;

export interface PhysicsConfig {
  /** Downward acceleration, px/s². */
  gravity: number;
  /** Initial vertical velocity of a jump, px/s (negative = up). */
  jumpVelocity: number;
  /** Walking speed, px/s. */
  horizontalSpeed: number;
  /** Whether left/right steer the character while airborne (spec §13 open question #1). */
  airControl: boolean;
  /** Jumps go straight up: horizontal speed drops to 0 on take-off. */
  verticalJump: boolean;
  /** Leaving one side of the world re-enters on the other instead of stopping at the edge. */
  wrapX: boolean;
}

/**
 * Tuned for the Phase 2 rules (Game Rules note): lines 56 px apart, a jump rises ~63 px —
 * enough to pass one line, not two. Spec §4.2 values were gravity 900 / jump −420 / 180.
 */
export const PHYSICS: Readonly<PhysicsConfig> = Object.freeze({
  gravity: 1200,
  jumpVelocity: -400,
  horizontalSpeed: 70, // matches the hole/hazard slide speed (rules.holeSpeed)
  airControl: false,
  verticalJump: true,
  wrapX: true,
});

/** Character bounding box (matches `.player` in spec §5.3). */
export const PLAYER_SIZE = {
  width: 24,
  height: 32,
} as const;

/** Fixed simulation timestep in seconds (spec §7.2). */
export const TIMESTEP = 1 / 60;

/**
 * Longest frame the loop will simulate, in seconds. After a stall (tab in background,
 * breakpoint) the game slows down instead of running hundreds of catch-up steps.
 */
export const MAX_FRAME_TIME = 0.25;
