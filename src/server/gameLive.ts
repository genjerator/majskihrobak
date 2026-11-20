import { check } from 'meteor/check';
import { Meteor } from 'meteor/meteor';
import {
  GameMethod,
  GamePublication,
  LiveCollection,
  parseGameReport,
  parsePlayerUpdate,
  type LivePlayer,
} from '../api/game/live.ts';
import { normalizeRoomCode } from '../api/rooms/roomRules.ts';
import { RULES } from '../game/engine/rules.ts';
import { liveGames, type GameOutcome } from './liveGames.ts';
import { finishRoomGame } from './rooms.ts';

/**
 * Live gameplay over DDP: clock sync, player updates, reports, and the `game.live`
 * publication that streams the shared world and other players to a room's members.
 */

const MAX_LINE = RULES.lineCount - 1;

function gameFor(rawRoomId: unknown, userId: string | null) {
  check(rawRoomId, String);
  if (!userId) throw new Meteor.Error('not-logged-in', 'You are not signed in.');
  const game = liveGames.get(normalizeRoomCode(rawRoomId));
  // Silently ignore updates for games that ended or players who aren't in them: late
  // packets after a game ends are normal.
  return game && game.players.has(userId) ? game : undefined;
}

async function applyOutcome(roomId: string, outcome: GameOutcome): Promise<void> {
  if (outcome !== 'continue') await finishRoomGame(roomId);
}

Meteor.methods({
  /** Server time for clock sync (the client measures the round trip). */
  [GameMethod.time](): number {
    return Date.now();
  },

  [GameMethod.update](this: Meteor.MethodThisType, rawRoomId: unknown, rawUpdate: unknown): void {
    const game = gameFor(rawRoomId, this.userId);
    if (!game) return;
    const update = parsePlayerUpdate(rawUpdate, MAX_LINE);
    if (!update) throw new Meteor.Error('bad-update', 'Invalid player update.');
    liveGames.updatePlayer(game, this.userId!, update);
  },

  async [GameMethod.report](
    this: Meteor.MethodThisType,
    rawRoomId: unknown,
    rawReport: unknown,
  ): Promise<void> {
    const game = gameFor(rawRoomId, this.userId);
    if (!game) return;
    const report = parseGameReport(rawReport, MAX_LINE);
    if (!report) throw new Meteor.Error('bad-report', 'Invalid game report.');
    await applyOutcome(game.roomId, liveGames.report(game, this.userId!, report));
  },
});

/**
 * Streams one room's live game to a member: the world of *their* level (one `liveWorld`
 * doc, personal to each subscriber) and every player (`livePlayers` docs, each carrying
 * their level). Nothing touches MongoDB.
 */
Meteor.publish(GamePublication.live, function (rawRoomId: unknown) {
  check(rawRoomId, String);
  const userId = this.userId;
  const game = userId ? liveGames.get(normalizeRoomCode(rawRoomId)) : undefined;
  if (!game || !userId || !game.players.has(userId)) return this.ready();

  const sent = new Set<string>();
  const sendPlayer = (doc: LivePlayer) => {
    const { _id, ...fields } = doc;
    if (sent.has(_id)) this.changed(LiveCollection.players, _id, fields);
    else {
      sent.add(_id);
      this.added(LiveCollection.players, _id, fields);
    }
  };

  // Our world doc: re-sent when our level's world changes or we move to another level.
  let worldSent = false;
  let lastWorld = '';
  const sendWorld = () => {
    const doc = liveGames.worldFor(game, userId);
    if (!doc) return;
    const { _id, ...fields } = doc;
    const json = JSON.stringify(fields);
    if (json === lastWorld) return;
    lastWorld = json;
    if (worldSent) this.changed(LiveCollection.world, _id, fields);
    else {
      worldSent = true;
      this.added(LiveCollection.world, _id, fields);
    }
  };

  sendWorld();
  for (const doc of game.players.values()) sendPlayer(doc);

  const stop = liveGames.addListener(game, {
    world: (level) => {
      if (game.players.get(userId)?.level === level) sendWorld();
    },
    player: (doc) => {
      sendPlayer(doc);
      if (doc._id === userId) sendWorld(); // level / finished may have changed
    },
    playerRemoved: (removedId) => {
      if (sent.delete(removedId)) this.removed(LiveCollection.players, removedId);
    },
  });
  this.onStop(stop);
  this.ready();
});
