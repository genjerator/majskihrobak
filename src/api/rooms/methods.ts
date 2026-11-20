import { Meteor } from 'meteor/meteor';

/**
 * Method names (spec §5.2 logical events → Meteor Methods) and typed client wrappers.
 * Implementations live on the server only (src/server/methods.ts).
 */
export const RoomMethod = {
  create: 'rooms.create', // room:create
  join: 'rooms.join', // room:join
  leave: 'rooms.leave', // room:leave
  start: 'rooms.start', // game:start
  finish: 'rooms.finish', // game:finish
  setName: 'players.setName',
} as const;

export const createRoom = (): Promise<string> => Meteor.callAsync(RoomMethod.create);
export const joinRoom = (roomId: string): Promise<void> =>
  Meteor.callAsync(RoomMethod.join, roomId);
export const leaveRoom = (roomId: string): Promise<void> =>
  Meteor.callAsync(RoomMethod.leave, roomId);
export const startGame = (roomId: string): Promise<void> =>
  Meteor.callAsync(RoomMethod.start, roomId);
export const finishGame = (roomId: string): Promise<void> =>
  Meteor.callAsync(RoomMethod.finish, roomId);
export const setPlayerName = (name: string): Promise<void> =>
  Meteor.callAsync(RoomMethod.setName, name);

/** Publication names. */
export const RoomPublication = {
  open: 'rooms.open',
  byId: 'rooms.byId',
} as const;

/** Readable message for an error thrown by one of the methods above. */
export function errorMessage(error: unknown): string {
  if (error instanceof Meteor.Error) return error.reason ?? String(error.error);
  if (error instanceof Error) return error.message;
  return 'Something went wrong.';
}
