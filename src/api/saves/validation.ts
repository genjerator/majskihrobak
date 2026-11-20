import type { GameState } from '../../game/engine/types.ts';
import { RULES } from '../../game/engine/rules.ts';

/**
 * Validation for saved solo games (no Meteor imports, so it's unit-testable). A save is
 * the engine's whole GameState: plain data that restores the game exactly.
 */

/** Bump when GameState changes shape so old saves can be rejected or migrated. */
export const SAVE_VERSION = 1;

/** A save is a few KB; anything much bigger is not a game state. */
export const MAX_SAVE_BYTES = 64 * 1024;

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

/**
 * Checks that `raw` looks like a resumable single-player GameState. Returns it, or null.
 * Deliberately structural: the engine is the real authority on what the data means.
 */
export function parseSavedState(raw: unknown): GameState | null {
  if (!isObj(raw)) return null;
  let size: number;
  try {
    size = JSON.stringify(raw).length;
  } catch {
    return null;
  }
  if (size > MAX_SAVE_BYTES) return null;

  const s = raw;
  if (!['ready', 'playing', 'levelComplete'].includes(s.phase as string)) return null;
  if (!isNum(s.currentLevel) || s.currentLevel < 1 || s.currentLevel > RULES.levels) return null;
  for (const key of [
    'tick',
    'worldTick',
    'levelStartTick',
    'phaseTimer',
    'rng',
    'nextId',
    'width',
    'height',
  ]) {
    if (!isNum(s[key])) return null;
  }
  if (!Array.isArray(s.players) || s.players.length !== 1) return null;
  if (!Array.isArray(s.platforms) || s.platforms.length !== RULES.lineCount) return null;
  if (!Array.isArray(s.hazards) || s.hazards.length > RULES.maxHazards) return null;

  const player = s.players[0];
  if (
    !isObj(player) ||
    !isNum(player.score) ||
    !isNum(player.lives) ||
    !isNum(player.x) ||
    !isNum(player.y)
  ) {
    return null;
  }
  if (player.lives <= 0) return null;
  for (const platform of s.platforms) {
    if (
      !isObj(platform) ||
      !Array.isArray(platform.holes) ||
      platform.holes.length > RULES.maxHoles
    )
      return null;
  }
  return raw as unknown as GameState;
}
