import { Meteor } from 'meteor/meteor';
import { GamePlayers, GameResults, GameRooms } from '../api/rooms/collections.ts';
import { settleRoom } from '../api/rooms/roomRules.ts';
import { liveGames } from './liveGames.ts';
import { recordRoomScores } from './scores.ts';

/** Room operations shared by methods and presence handling. */

export async function displayName(userId: string): Promise<string> {
  const user = await Meteor.users.findOneAsync(userId, { fields: { profile: 1 } });
  const profile = user?.profile as { name?: string } | undefined;
  return profile?.name ?? 'Player';
}

/** Ends a running game: room → finished, result stamped, live state dropped. */
export async function finishRoomGame(roomId: string): Promise<void> {
  const game = liveGames.end(roomId);
  await GameRooms.updateAsync({ _id: roomId, status: 'playing' }, { $set: { status: 'finished' } });
  if (game) {
    const scores = await recordRoomScores(game);
    await GameResults.updateAsync(game.resultId, {
      $set: { status: 'finished', finishedAt: new Date(), scores },
    });
  }
}

/**
 * Removes a player from a room; deletes the room when it empties, passes host on.
 *
 * Several players can leave at once (e.g. a server restart clearing everyone), so the
 * removal is an atomic $pull and the follow-up decision is made on the room as it is
 * *after* the update, never on a copy read before it.
 */
export async function removeFromRoom(roomId: string, userId: string): Promise<void> {
  await GamePlayers.removeAsync({ roomId, userId });
  const game = liveGames.get(roomId);
  if (game && liveGames.removePlayer(game, userId) === 'allDone') await finishRoomGame(roomId);
  const pulled = await GameRooms.updateAsync(
    { _id: roomId, playerIds: userId },
    { $pull: { playerIds: userId } },
  );
  if (pulled > 0) await settle(roomId);
}

async function settle(roomId: string): Promise<void> {
  const room = await GameRooms.findOneAsync(roomId);
  if (!room) return;
  const next = settleRoom(room);
  if (next.deleteRoom) {
    if (room.status === 'playing') await finishRoomGame(roomId);
    await GameRooms.removeAsync({ _id: roomId, playerIds: { $size: 0 } });
  } else if (next.hostId !== room.hostId) {
    await GameRooms.updateAsync(
      { _id: roomId, hostId: room.hostId },
      { $set: { hostId: next.hostId } },
    );
  }
}

/** Deletes rooms left empty (e.g. by a crash between the $pull and the delete). */
export async function removeEmptyRooms(): Promise<void> {
  await GameRooms.removeAsync({ playerIds: { $size: 0 } });
}

/** A player is in one room at a time: leave every room except `keepRoomId`. */
export async function leaveOtherRooms(userId: string, keepRoomId?: string): Promise<void> {
  const rooms = await GameRooms.find(
    { playerIds: userId, ...(keepRoomId && { _id: { $ne: keepRoomId } }) },
    { fields: { _id: 1 } },
  ).fetchAsync();
  for (const room of rooms) await removeFromRoom(room._id, userId);
}

export async function removeFromAllRooms(userId: string): Promise<void> {
  await leaveOtherRooms(userId);
}
