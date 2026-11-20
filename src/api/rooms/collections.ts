import { Mongo } from 'meteor/mongo';
import type { GamePlayer, GameResult, GameRoom } from './types.ts';

/** Shared by client (Minimongo, filled by publications) and server (MongoDB). */
export const GameRooms = new Mongo.Collection<GameRoom>('gameRooms');
export const GamePlayers = new Mongo.Collection<GamePlayer>('gamePlayers');
export const GameResults = new Mongo.Collection<GameResult>('gameResults');
