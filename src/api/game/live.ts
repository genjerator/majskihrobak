import type { Direction, SharedWorld } from '../../game/engine/types.ts';
import { WORLD } from '../../game/engine/constants.ts';
import { TICKS_PER_SECOND } from '../../game/engine/World.ts';

/**
 * Live multiplayer data (spec §5.2–5.4): what clients send while playing and what the
 * server relays. None of this is stored in MongoDB; it lives in server memory and goes
 * out through the `game.live` publication.
 */

export const GameMethod = {
  time: 'game.time', // clock sync
  update: 'game.update', // player:move / player:jump → player:position
  report: 'game.report', // climbed (hole:create), reachedTop, out
} as const;

export const GamePublication = {
  live: 'game.live',
} as const;

/** Client-only collections filled by `game.live` (no MongoDB behind them). */
export const LiveCollection = {
  world: 'liveWorld',
  players: 'livePlayers',
} as const;

/** How many distinct colours remote players cycle through. */
export const PLAYER_COLOR_COUNT = 4;

/** Target rate for player updates (spec §5.3: ~15–20 per second). */
export const UPDATE_INTERVAL_MS = 66;

/** Remote players are drawn this far in the past so there are two updates to blend. */
export const INTERPOLATION_DELAY_MS = 120;

export const PLAYER_ANIMATIONS = ['idle', 'walk', 'jump', 'fall', 'stun'] as const;
export type PlayerAnimationName = (typeof PLAYER_ANIMATIONS)[number];

/** What a client sends about its own player, ~15 times a second. */
export interface PlayerUpdate {
  x: number;
  y: number;
  direction: Direction;
  anim: PlayerAnimationName;
  line: number;
  score: number;
  lives: number;
  safe: boolean;
}

/** A player as everyone in the room sees it (`livePlayers` doc, _id = userId). */
export interface LivePlayer extends PlayerUpdate {
  _id: string;
  roomId: string;
  name: string;
  /** 0..PLAYER_COLOR_COUNT-1, by seat order. */
  color: number;
  /** Server time (ms) when this update arrived; the timeline used for interpolation. */
  t: number;
  /** The level this player is on. Each player progresses on their own (server-owned). */
  level: number;
  /** World tick when this player's current level starts for them (after their pause). */
  resumeAtTick: number;
  /** Cleared the last level. */
  finished: boolean;
}

/**
 * The world of the level the subscribing player is on (`liveWorld` doc, _id = roomId).
 * Each subscriber gets their own version: players on the same level get the same holes.
 */
export interface LiveWorld {
  _id: string;
  /** Server time (ms) of world tick 0. */
  t0: number;
  world: SharedWorld;
}

/** Events a client reports; the server decides what they mean for everyone. */
export type GameReport =
  { type: 'climbed'; line: number } | { type: 'reachedTop' } | { type: 'out' };

export function worldTickAt(serverNowMs: number, t0: number): number {
  return Math.floor(((serverNowMs - t0) * TICKS_PER_SECOND) / 1000);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * Validates a player update from a client (spec §10: movement boundaries). Returns a clean
 * copy, or null if anything is missing, of the wrong type, or outside the world.
 */
export function parsePlayerUpdate(raw: unknown, maxLine: number): PlayerUpdate | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const u = raw as Record<string, unknown>;
  const { x, y, line, score, lives } = u;
  if (![x, y, line, score, lives].every(isFiniteNumber)) return null;
  const n = {
    x: x as number,
    y: y as number,
    line: line as number,
    score: score as number,
    lives: lives as number,
  };
  if (n.x < -WORLD.width || n.x > WORLD.width * 2) return null;
  if (n.y < -WORLD.height || n.y > WORLD.height * 2) return null;
  if (!Number.isInteger(n.line) || n.line < 0 || n.line > maxLine) return null;
  if (!Number.isInteger(n.score) || n.score < 0 || n.score > 10_000_000) return null;
  if (!Number.isInteger(n.lives) || n.lives < 0 || n.lives > 99) return null;
  if (u.direction !== 'left' && u.direction !== 'right') return null;
  if (!PLAYER_ANIMATIONS.includes(u.anim as PlayerAnimationName)) return null;
  if (typeof u.safe !== 'boolean') return null;
  return {
    ...n,
    direction: u.direction,
    anim: u.anim as PlayerAnimationName,
    safe: u.safe,
  };
}

export function parseGameReport(raw: unknown, maxLine: number): GameReport | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (r.type === 'reachedTop' || r.type === 'out') return { type: r.type };
  if (
    r.type === 'climbed' &&
    Number.isInteger(r.line) &&
    (r.line as number) >= 1 &&
    (r.line as number) <= maxLine
  ) {
    return { type: 'climbed', line: r.line as number };
  }
  return null;
}
