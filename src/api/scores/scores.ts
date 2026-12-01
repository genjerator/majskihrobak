import { Meteor } from 'meteor/meteor';
import { Mongo } from 'meteor/mongo';
import { RULES } from '../../game/engine/rules.ts';
import { hazardCount, jumpPoints } from '../../game/engine/World.ts';

/** One finished game's result for one player. Stored in MongoDB. */
export interface HighScore {
  _id: string;
  userId: string;
  name: string;
  score: number;
  /** Highest level reached. */
  level: number;
  mode: 'solo' | 'room';
  roomId?: string;
  createdAt: Date;
}

export const HighScores = new Mongo.Collection<HighScore>('highScores');

export const ScoreMethod = { submitSolo: 'scores.submitSolo' } as const;
export const ScorePublication = { top: 'scores.top' } as const;

export const HIGH_SCORE_LIMIT = 10;

/**
 * The best score a single game can plausibly reach: every line of every level climbed
 * plus every level bonus. Anything above is rejected.
 */
export const MAX_PLAUSIBLE_SCORE = (() => {
  let total = 0;
  for (let level = 1; level <= RULES.levels; level++) {
    const climb = jumpPoints(hazardCount(level, RULES), RULES);
    total += (RULES.lineCount - 1) * climb + RULES.levelBonus * level;
  }
  return total;
})();

/** Validates a solo result from a client; null if malformed or implausible. */
export function parseSoloScore(raw: unknown): { score: number; level: number } | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { score, level } = raw as Record<string, unknown>;
  if (!Number.isInteger(score) || !Number.isInteger(level)) return null;
  const s = score as number;
  const l = level as number;
  if (l < 1 || l > RULES.levels || s <= 0 || s > MAX_PLAUSIBLE_SCORE) return null;
  return { score: s, level: l };
}

export const submitSoloScore = (score: number, level: number): Promise<void> =>
  Meteor.callAsync(ScoreMethod.submitSolo, { score, level });
