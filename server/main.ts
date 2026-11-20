import { Meteor } from 'meteor/meteor';
import { GamePlayers, GameResults, GameRooms } from '../src/api/rooms/collections.ts';
import { SavedGames } from '../src/api/saves/saves.ts';
import { HighScores } from '../src/api/scores/scores.ts';
import '../src/server/accounts.ts';
import '../src/server/gameLive.ts';
import '../src/server/players.ts';
import '../src/server/saves.ts';
import '../src/server/scores.ts';
import '../src/server/methods.ts';
import { resetPresence } from '../src/server/presence.ts';
import { removeEmptyRooms } from '../src/server/rooms.ts';
import '../src/server/publications.ts';
import '../src/server/rateLimits.ts';

Meteor.startup(async () => {
  await GameRooms.createIndexAsync({ playerIds: 1 });
  await GameRooms.createIndexAsync({ status: 1, createdAt: -1 });
  await GamePlayers.createIndexAsync({ roomId: 1, userId: 1 }, { unique: true });
  await GamePlayers.createIndexAsync({ userId: 1 });
  await HighScores.createIndexAsync({ score: -1, createdAt: 1 });
  await SavedGames.createIndexAsync({ userId: 1, updatedAt: -1 });
  await Meteor.users.createIndexAsync({ 'status.online': 1 });

  // Live game state is in memory, so games that were running before a restart are over.
  await GameRooms.updateAsync(
    { status: 'playing' },
    { $set: { status: 'finished' } },
    { multi: true },
  );
  await GameResults.updateAsync(
    { status: 'playing' },
    { $set: { status: 'finished', finishedAt: new Date() } },
    { multi: true },
  );
  await removeEmptyRooms();
  await resetPresence();
});
