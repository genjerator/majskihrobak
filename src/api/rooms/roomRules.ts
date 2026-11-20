import type { GameRoom } from './types.ts';

/**
 * Room rules as pure functions (no Meteor imports) so they can be unit tested in Node.
 * The server methods call these and turn errors into Meteor.Error.
 */

/** Spec §13 open question #4 — starting value, easy to change. */
export const MAX_PLAYERS = 4;

export const NAME_MAX_LENGTH = 16;

/** Unambiguous characters for invite codes (no 0/O, 1/I/L). */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LENGTH = 6;

export type RoomErrorCode =
  | 'not-logged-in'
  | 'room-not-found'
  | 'room-full'
  | 'room-in-game'
  | 'not-in-room'
  | 'not-host'
  | 'already-playing'
  | 'not-playing'
  | 'invalid-name';

export const ROOM_ERROR_MESSAGES: Record<RoomErrorCode, string> = {
  'not-logged-in': 'You are not signed in.',
  'room-not-found': 'That room does not exist.',
  'room-full': `That room is full (max ${MAX_PLAYERS} players).`,
  'room-in-game': 'That room is already playing. Wait for the game to finish.',
  'not-in-room': 'You are not in that room.',
  'not-host': 'Only the host can do that.',
  'already-playing': 'The game is already running.',
  'not-playing': 'There is no game running.',
  'invalid-name': `Names must be 1–${NAME_MAX_LENGTH} characters.`,
};

/** Random invite code from an injected random source (Math.random, Meteor's Random…). */
export function generateRoomCode(random: () => number): string {
  let code = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    code += ROOM_CODE_ALPHABET[Math.floor(random() * ROOM_CODE_ALPHABET.length)];
  }
  return code;
}

/** Cleans up a typed or pasted code: uppercase, letters/digits only. */
export function normalizeRoomCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/** Trims and collapses whitespace; null if the result isn't a valid name. */
export function sanitizeName(input: string): string | null {
  const name = input.trim().replace(/\s+/g, ' ');
  return name.length >= 1 && name.length <= NAME_MAX_LENGTH ? name : null;
}

export function isMember(room: GameRoom, userId: string): boolean {
  return room.playerIds.includes(userId);
}

/** Why `userId` can't join `room`, or null if they can (or already are a member). */
export function joinError(room: GameRoom | undefined, userId: string): RoomErrorCode | null {
  if (!room) return 'room-not-found';
  if (isMember(room, userId)) return null;
  if (room.status === 'playing') return 'room-in-game';
  if (room.playerIds.length >= MAX_PLAYERS) return 'room-full';
  return null;
}

export function startError(room: GameRoom | undefined, userId: string): RoomErrorCode | null {
  if (!room) return 'room-not-found';
  if (!isMember(room, userId)) return 'not-in-room';
  if (room.hostId !== userId) return 'not-host';
  if (room.status === 'playing') return 'already-playing';
  return null;
}

export function finishError(room: GameRoom | undefined, userId: string): RoomErrorCode | null {
  if (!room) return 'room-not-found';
  if (!isMember(room, userId)) return 'not-in-room';
  if (room.hostId !== userId) return 'not-host';
  if (room.status !== 'playing') return 'not-playing';
  return null;
}

/**
 * What a room needs after players were removed from it (read back from the database, so
 * concurrent leaves are accounted for): delete it when empty, otherwise make sure the host
 * is still a member — if not, the longest-standing remaining player takes over.
 */
export function settleRoom(
  room: Pick<GameRoom, 'playerIds' | 'hostId'>,
): { deleteRoom: true } | { deleteRoom: false; hostId: string } {
  const [first] = room.playerIds;
  if (first === undefined) return { deleteRoom: true };
  return { deleteRoom: false, hostId: room.playerIds.includes(room.hostId) ? room.hostId : first };
}
