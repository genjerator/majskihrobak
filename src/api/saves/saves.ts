import { Meteor } from 'meteor/meteor';
import { Mongo } from 'meteor/mongo';
import type { GameState } from '../../game/engine/types.ts';

/** A saved solo game (MongoDB `savedGames`). `_id` is the unguessable code in the link. */
export interface SavedGame {
  _id: string;
  userId: string;
  name: string;
  version: number;
  state: GameState;
  level: number;
  score: number;
  lives: number;
  createdAt: Date;
  updatedAt: Date;
}

/** What the lobby list shows (the state itself is not published). */
export type SavedGameSummary = Pick<SavedGame, '_id' | 'level' | 'score' | 'lives' | 'updatedAt'>;

export const SavedGames = new Mongo.Collection<SavedGame>('savedGames');

export const SaveMethod = {
  save: 'saves.save',
  load: 'saves.load',
  remove: 'saves.remove',
} as const;

export const SavePublication = { mine: 'saves.mine' } as const;

export const SAVES_PER_USER = 10;

export function savePath(saveId: string): string {
  return `/solo/${saveId}`;
}

/** Saves the game; pass the id it was loaded from to overwrite your own save. Returns the id. */
export const saveGame = (state: GameState, saveId?: string): Promise<string> =>
  Meteor.callAsync(SaveMethod.save, saveId ? { state, saveId } : { state });

export const loadGame = (saveId: string): Promise<{ state: GameState; mine: boolean }> =>
  Meteor.callAsync(SaveMethod.load, saveId);

export const removeSave = (saveId: string): Promise<void> =>
  Meteor.callAsync(SaveMethod.remove, saveId);
