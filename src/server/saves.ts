import { check, Match } from 'meteor/check';
import { Meteor } from 'meteor/meteor';
import { Random } from 'meteor/random';
import { SaveMethod, SavePublication, SavedGames, SAVES_PER_USER } from '../api/saves/saves.ts';
import { parseSavedState, SAVE_VERSION } from '../api/saves/validation.ts';

/**
 * Saved solo games (MongoDB `savedGames`). The link code is the document id: long and
 * random, so a save can only be opened by someone who was given the link.
 */

function requireUser(userId: string | null): string {
  if (!userId) throw new Meteor.Error('not-logged-in', 'You are not signed in.');
  return userId;
}

async function nameOf(userId: string): Promise<string> {
  const user = await Meteor.users.findOneAsync(userId, { fields: { profile: 1 } });
  return (user?.profile as { name?: string } | undefined)?.name ?? 'Player';
}

Meteor.methods({
  async [SaveMethod.save](this: Meteor.MethodThisType, raw: unknown): Promise<string> {
    check(raw, { state: Match.Any, saveId: Match.Optional(String) });
    const userId = requireUser(this.userId);
    const { saveId } = raw as { state: unknown; saveId?: string };
    const state = parseSavedState((raw as { state: unknown }).state);
    if (!state) throw new Meteor.Error('bad-save', 'This game cannot be saved.');

    const player = state.players[0]!;
    const fields = {
      name: await nameOf(userId),
      version: SAVE_VERSION,
      state,
      level: state.currentLevel,
      score: player.score,
      lives: player.lives,
      updatedAt: new Date(),
    };

    // Saving a game you continued from your own link overwrites that save.
    if (saveId) {
      const updated = await SavedGames.updateAsync({ _id: saveId, userId }, { $set: fields });
      if (updated > 0) return saveId;
    }

    // Keep each player's list short: drop the oldest beyond the limit.
    const existing = await SavedGames.find(
      { userId },
      { sort: { updatedAt: -1 }, skip: SAVES_PER_USER - 1, fields: { _id: 1 } },
    ).fetchAsync();
    if (existing.length) await SavedGames.removeAsync({ _id: { $in: existing.map((s) => s._id) } });

    const id = Random.id(20);
    await SavedGames.insertAsync({ _id: id, userId, createdAt: new Date(), ...fields });
    return id;
  },

  async [SaveMethod.load](this: Meteor.MethodThisType, saveId: unknown) {
    check(saveId, String);
    const userId = requireUser(this.userId);
    const save = await SavedGames.findOneAsync(saveId);
    if (!save) throw new Meteor.Error('save-not-found', 'That saved game does not exist.');
    if (save.version !== SAVE_VERSION) {
      throw new Meteor.Error('save-outdated', 'That save is from an older version of the game.');
    }
    return { state: save.state, mine: save.userId === userId };
  },

  async [SaveMethod.remove](this: Meteor.MethodThisType, saveId: unknown): Promise<void> {
    check(saveId, String);
    const userId = requireUser(this.userId);
    await SavedGames.removeAsync({ _id: saveId, userId });
  },
});

/** Your saved games for the lobby (without the state itself). */
Meteor.publish(SavePublication.mine, function () {
  if (!this.userId) return this.ready();
  return SavedGames.find(
    { userId: this.userId },
    {
      sort: { updatedAt: -1 },
      limit: SAVES_PER_USER,
      fields: { level: 1, score: 1, lives: 1, updatedAt: 1, userId: 1 },
    },
  );
});
