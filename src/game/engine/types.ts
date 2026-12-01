/**
 * Core game data types (spec §3, §8), extended with the Phase 2 rules (see Game Rules note).
 * Plain data only, so state can be cloned, compared and later sent over the network.
 */

export type Direction = 'left' | 'right';

/**
 * Where a sliding thing (hole or hazard) was at a given world tick. Its position at any
 * other tick is computed from this (World.moverAt), so every client that knows the origin
 * and the shared clock sees it in exactly the same place.
 */
export interface MoverOrigin {
  line: number;
  x: number;
  tick: number;
}

/**
 * An opening in a platform (spec §3.3). `x` is in world coordinates and may lie partly
 * off-screen while the hole slides in or out.
 */
export interface Hole {
  id: string;
  x: number;
  width: number;
  isOpen: boolean;
  createdBy?: string;
  /** Sliding speed in px/s; negative moves left. */
  speed: number;
  origin: MoverOrigin;
}

/** A horizontal platform; solid everywhere except its open holes (spec §3.2). */
export interface Platform {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  holes: Hole[];
}

/** A character (spec §3.4). `x`/`y` is the top-left corner of its bounding box. */
export interface Player {
  id: string;
  name: string;

  x: number;
  y: number;

  width: number;
  height: number;

  velocityX: number;
  velocityY: number;

  direction: Direction;

  isJumping: boolean;
  isFalling: boolean;
  isGrounded: boolean;

  /** Index of the line the player last stood on (0 = floor). */
  line: number;
  /** Seconds of stun left; a stunned player ignores input. */
  stunTime: number;
  /** Seconds left in which hazards can't stun the player. */
  safeTime: number;
  score: number;
  lives: number;
}

/** Something moving along a line that stuns players on contact. */
export interface Hazard {
  id: string;
  /** Index of the line it travels on. */
  line: number;
  x: number;
  width: number;
  height: number;
  /** px/s; negative moves left. */
  speed: number;
  /** Visual variant, for the renderer only. */
  kind: number;
  origin: MoverOrigin;
}

export type GameStatus = 'waiting' | 'playing' | 'finished';

/**
 * Game flow. `status` (spec §8) is derived from this:
 * ready/countdown → waiting, playing/levelComplete → playing, gameOver/won → finished.
 * `countdown` is only used in shared (multiplayer) games before the first level starts.
 */
export type GamePhase = 'ready' | 'countdown' | 'playing' | 'levelComplete' | 'gameOver' | 'won';

/** The whole game at one simulation tick (spec §8). */
export interface GameState {
  roomId: string;
  status: GameStatus;
  phase: GamePhase;
  width: number;
  height: number;
  players: Player[];
  /** The lines, bottom (floor, index 0) to top. */
  platforms: Platform[];
  hazards: Hazard[];
  currentLevel: number;
  /** Simulation steps run by this engine. */
  tick: number;
  /** Tick of the shared world clock that holes and hazards are laid out for. */
  worldTick: number;
  /** World tick at which the current level starts (shared games count down to it). */
  levelStartTick: number;
  /** Seconds left on the "level complete" pause. */
  phaseTimer: number;
  /** Seeded random generator state, so every client produces the same game. */
  rng: number;
  /** Counter for unique hole / hazard ids. */
  nextId: number;
}

/**
 * The part of the game every player in a room shares (holes, hazards, level), as sent by
 * the server. Positions come from each mover's origin and the shared clock.
 */
export interface SharedWorld {
  level: number;
  /** World tick at which this level's play starts. */
  startsAtTick: number;
  holes: Hole[];
  hazards: Hazard[];
  /** Who completed the previous level (shown during the pause before this one). */
  completedBy?: string;
  /** This player has cleared the last level and is watching. */
  finished?: boolean;
}

/** Things that happened to a player during a step; shared games report them to the server. */
export type StepEvent =
  | { type: 'climbed'; playerId: string; line: number }
  | { type: 'reachedTop'; playerId: string }
  | { type: 'fell'; playerId: string; line: number }
  | { type: 'lostLife'; playerId: string; lives: number }
  | { type: 'hazardHit'; playerId: string }
  | { type: 'headBump'; playerId: string };

/** One player's controls for a single simulation step. */
export interface PlayerInput {
  left: boolean;
  right: boolean;
  /** True on the step a jump was requested (edge-triggered, not "held"). */
  jump: boolean;
}

export const NO_INPUT: Readonly<PlayerInput> = Object.freeze({
  left: false,
  right: false,
  jump: false,
});

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A horizontal span [start, end) in world coordinates. */
export interface Interval {
  start: number;
  end: number;
}
