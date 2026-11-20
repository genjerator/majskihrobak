/**
 * Persistent multiplayer data (spec §6). Live game state is NOT stored here: it stays in
 * server memory and in each client's engine.
 */

export type RoomStatus = 'waiting' | 'playing' | 'finished';

export interface GameRoom {
  /** Short invite code, e.g. "K7QX2M"; also used in the room URL. */
  _id: string;
  hostId: string;
  status: RoomStatus;
  playerIds: string[];
  createdAt: Date;
  /** Set when a game starts: every client builds the same game from it. */
  seed?: number;
  startedAt?: Date;
}

export interface GamePlayer {
  _id: string;
  roomId: string;
  userId: string;
  name: string;
  isConnected: boolean;
  joinedAt: Date;
}

export interface GameResult {
  _id: string;
  roomId: string;
  startedAt: Date;
  finishedAt?: Date;
  players: string[];
  status: 'playing' | 'finished';
  /** Final results, filled in when the game ends. */
  scores?: Array<{ userId: string; name: string; score: number; level: number }>;
}
