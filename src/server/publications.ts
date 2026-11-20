import { check } from 'meteor/check';
import { Meteor } from 'meteor/meteor';
import { GamePlayers, GameRooms } from '../api/rooms/collections.ts';
import { RoomPublication } from '../api/rooms/methods.ts';
import { normalizeRoomCode } from '../api/rooms/roomRules.ts';

/** Rooms for the lobby list: waiting, playing and finished (playing ones can't be joined). */
Meteor.publish(RoomPublication.open, function () {
  if (!this.userId) return this.ready();
  return GameRooms.find({}, { sort: { createdAt: -1 }, limit: 20, fields: { seed: 0 } });
});

/** One room and its players, live (spec §5.4: everyone in the room sees changes). */
Meteor.publish(RoomPublication.byId, function (rawRoomId: unknown) {
  check(rawRoomId, String);
  if (!this.userId) return this.ready();
  const roomId = normalizeRoomCode(rawRoomId);
  return [GameRooms.find({ _id: roomId }), GamePlayers.find({ roomId })];
});
