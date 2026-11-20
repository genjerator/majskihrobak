import { check } from 'meteor/check';
import { Meteor } from 'meteor/meteor';
import { Random } from 'meteor/random';
import { GamePlayers, GameResults, GameRooms } from '../api/rooms/collections.ts';
import { RoomMethod } from '../api/rooms/methods.ts';
import {
  finishError,
  generateRoomCode,
  isMember,
  joinError,
  MAX_PLAYERS,
  normalizeRoomCode,
  ROOM_ERROR_MESSAGES,
  sanitizeName,
  startError,
  type RoomErrorCode,
} from '../api/rooms/roomRules.ts';
import { liveGames } from './liveGames.ts';
import { isOnline } from './presence.ts';
import { displayName, finishRoomGame, leaveOtherRooms, removeFromRoom } from './rooms.ts';

/**
 * Server-only Meteor Methods (spec §5.2, §10). Every method checks its arguments, who is
 * calling (`this.userId`, never a client-supplied id), room membership and room status.
 */

function fail(code: RoomErrorCode): never {
  throw new Meteor.Error(code, ROOM_ERROR_MESSAGES[code]);
}

function requireUser(userId: string | null): string {
  if (!userId) fail('not-logged-in');
  return userId;
}

async function addPlayerDoc(roomId: string, userId: string): Promise<void> {
  const existing = await GamePlayers.findOneAsync({ roomId, userId });
  if (existing) return;
  await GamePlayers.insertAsync({
    roomId,
    userId,
    name: await displayName(userId),
    isConnected: isOnline(userId),
    joinedAt: new Date(),
  });
}

Meteor.methods({
  async [RoomMethod.create](this: Meteor.MethodThisType): Promise<string> {
    const userId = requireUser(this.userId);
    await leaveOtherRooms(userId);

    let code = generateRoomCode(() => Random.fraction());
    while (await GameRooms.findOneAsync(code)) code = generateRoomCode(() => Random.fraction());

    await GameRooms.insertAsync({
      _id: code,
      hostId: userId,
      status: 'waiting',
      playerIds: [userId],
      createdAt: new Date(),
    });
    await addPlayerDoc(code, userId);
    return code;
  },

  async [RoomMethod.join](this: Meteor.MethodThisType, rawRoomId: unknown): Promise<void> {
    check(rawRoomId, String);
    const userId = requireUser(this.userId);
    const roomId = normalizeRoomCode(rawRoomId);

    const room = await GameRooms.findOneAsync(roomId);
    const error = joinError(room, userId);
    if (error) fail(error);
    if (room && isMember(room, userId)) {
      await addPlayerDoc(roomId, userId); // repair if the player doc went missing
      return;
    }

    await leaveOtherRooms(userId, roomId);
    // Atomic seat check, so two players can't both take the last seat.
    const updated = await GameRooms.updateAsync(
      {
        _id: roomId,
        status: { $ne: 'playing' },
        [`playerIds.${MAX_PLAYERS - 1}`]: { $exists: false },
      },
      { $addToSet: { playerIds: userId } },
    );
    if (updated === 0) fail('room-full');
    await addPlayerDoc(roomId, userId);
  },

  async [RoomMethod.leave](this: Meteor.MethodThisType, rawRoomId: unknown): Promise<void> {
    check(rawRoomId, String);
    const userId = requireUser(this.userId);
    await removeFromRoom(normalizeRoomCode(rawRoomId), userId);
  },

  async [RoomMethod.start](this: Meteor.MethodThisType, rawRoomId: unknown): Promise<void> {
    check(rawRoomId, String);
    const userId = requireUser(this.userId);
    const roomId = normalizeRoomCode(rawRoomId);

    const room = await GameRooms.findOneAsync(roomId);
    const error = startError(room, userId);
    if (error || !room) fail(error ?? 'room-not-found');

    // Create the live game before the room flips to "playing", so clients that react to
    // the status change always find it when they subscribe.
    if (liveGames.get(roomId)) fail('already-playing');
    const seed = Math.floor(Random.fraction() * 2 ** 31);
    const startedAt = new Date();
    const resultId = await GameResults.insertAsync({
      roomId,
      startedAt,
      players: room.playerIds,
      status: 'playing',
    });
    const names = await GamePlayers.find({ roomId }).fetchAsync();
    liveGames.start({
      roomId,
      seed,
      startedAt,
      resultId,
      players: room.playerIds.map((id) => ({
        userId: id,
        name: names.find((p) => p.userId === id)?.name ?? 'Player',
      })),
    });

    const updated = await GameRooms.updateAsync(
      { _id: roomId, status: { $ne: 'playing' } },
      { $set: { status: 'playing', seed, startedAt } },
    );
    if (updated === 0) {
      liveGames.end(roomId);
      await GameResults.removeAsync(resultId);
      fail('already-playing');
    }
  },

  async [RoomMethod.finish](this: Meteor.MethodThisType, rawRoomId: unknown): Promise<void> {
    check(rawRoomId, String);
    const userId = requireUser(this.userId);
    const roomId = normalizeRoomCode(rawRoomId);

    const error = finishError(await GameRooms.findOneAsync(roomId), userId);
    if (error) fail(error);
    await finishRoomGame(roomId);
  },

  async [RoomMethod.setName](this: Meteor.MethodThisType, rawName: unknown): Promise<void> {
    check(rawName, String);
    const userId = requireUser(this.userId);
    const name = sanitizeName(rawName);
    if (!name) fail('invalid-name');

    await Meteor.users.updateAsync(userId, { $set: { 'profile.name': name } });
    await GamePlayers.updateAsync({ userId }, { $set: { name } }, { multi: true });
  },
});
