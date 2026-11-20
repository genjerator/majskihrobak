import { Meteor } from 'meteor/meteor';
import {
  HIGH_SCORE_LIMIT,
  HighScores,
  parseSoloScore,
  ScoreMethod,
  ScorePublication,
} from '../api/scores/scores.ts';
import type { LiveGame } from './liveGames.ts';

/**
 * High scores (stored in MongoDB). Room games are recorded by the server when they end;
 * solo games are reported by the client and only plausibility-checked (solo play runs
 * entirely in the browser).
 */

async function nameOf(userId: string): Promise<string> {
  const user = await Meteor.users.findOneAsync(userId, { fields: { profile: 1 } });
  return (user?.profile as { name?: string } | undefined)?.name ?? 'Player';
}

Meteor.methods({
  async [ScoreMethod.submitSolo](this: Meteor.MethodThisType, raw: unknown): Promise<void> {
    if (!this.userId) throw new Meteor.Error('not-logged-in', 'You are not signed in.');
    const result = parseSoloScore(raw);
    if (!result) throw new Meteor.Error('bad-score', 'Invalid score.');
    await HighScores.insertAsync({
      userId: this.userId,
      name: await nameOf(this.userId),
      score: result.score,
      level: result.level,
      mode: 'solo',
      createdAt: new Date(),
    });
  },
});

Meteor.publish(ScorePublication.top, function () {
  return HighScores.find({}, { sort: { score: -1, createdAt: 1 }, limit: HIGH_SCORE_LIMIT });
});

/** Records every player's result when a room game ends. Returns them for GameResults. */
export async function recordRoomScores(
  game: LiveGame,
): Promise<Array<{ userId: string; name: string; score: number; level: number }>> {
  const results = [...game.players.values()].map((p) => ({
    userId: p._id,
    name: p.name,
    score: p.score,
    level: p.level,
  }));
  const createdAt = new Date();
  for (const r of results) {
    if (r.score > 0) {
      await HighScores.insertAsync({ ...r, mode: 'room', roomId: game.roomId, createdAt });
    }
  }
  return results;
}
