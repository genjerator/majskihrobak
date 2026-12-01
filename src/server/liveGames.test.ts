import { describe, expect, it, vi } from 'vitest';
import { RULES } from '../game/engine/rules.ts';
import { COUNTDOWN_TICKS, LEVEL_PAUSE_TICKS, liveGames, type LiveGame } from './liveGames.ts';

const TICK_MS = 1000 / 60;
const NEAR_TOP = RULES.lineCount - 2;

function startGame(players = ['a', 'b']): LiveGame {
  return liveGames.start({
    roomId: `R${Math.random()}`,
    seed: 42,
    startedAt: new Date(),
    resultId: 'res',
    players: players.map((userId) => ({ userId, name: userId.toUpperCase() })),
  });
}

/** Server time (ms) at which world tick `tick` happens. */
const at = (game: LiveGame, tick: number) => game.t0 + tick * TICK_MS + 1;

const listen = (game: LiveGame) => {
  const listener = { world: vi.fn(), player: vi.fn(), playerRemoved: vi.fn() };
  liveGames.addListener(game, listener);
  return listener;
};

/** Puts `userId` near the top and reports reaching it at `tick`. */
function reachTop(game: LiveGame, userId: string, tick: number) {
  game.players.set(userId, { ...game.players.get(userId)!, line: NEAR_TOP });
  return liveGames.report(game, userId, { type: 'reachedTop' }, at(game, tick));
}

describe('liveGames', () => {
  it('starts everyone on level 1 after a countdown, with seat colours', () => {
    const game = startGame(['a', 'b', 'c']);
    expect(game.worlds.get(1)).toMatchObject({ level: 1, startsAtTick: COUNTDOWN_TICKS });
    expect(game.worlds.get(1)!.holes).toHaveLength(RULES.initialHoles);
    expect([...game.players.values()].map((p) => [p.level, p.color])).toEqual([
      [1, 0],
      [1, 1],
      [1, 2],
    ]);
  });

  it('players on the same level get the same world', () => {
    const game = startGame();
    expect(liveGames.worldFor(game, 'a')!.world).toEqual(liveGames.worldFor(game, 'b')!.world);
  });

  it('a climb adds one hole to that level, entering from the edge, at the current tick', () => {
    const game = startGame();
    const listener = listen(game);
    const tick = COUNTDOWN_TICKS + 100;
    liveGames.report(game, 'a', { type: 'climbed', line: 1 }, at(game, tick));
    const holes = game.worlds.get(1)!.holes;
    expect(holes).toHaveLength(RULES.initialHoles + 1);
    expect(holes.at(-1)).toMatchObject({
      createdBy: 'a',
      origin: expect.objectContaining({ tick }),
    });
    expect(listener.world).toHaveBeenCalledWith(1);
  });

  it('ignores climbs during the countdown and beyond the hole limit', () => {
    const game = startGame();
    liveGames.report(game, 'a', { type: 'climbed', line: 1 }, at(game, 10));
    expect(game.worlds.get(1)!.holes).toHaveLength(RULES.initialHoles);
    for (let i = 0; i < 20; i++) {
      liveGames.report(game, 'a', { type: 'climbed', line: 1 }, at(game, COUNTDOWN_TICKS + i));
    }
    expect(game.worlds.get(1)!.holes).toHaveLength(RULES.maxHoles);
  });

  it('reaching the top moves only that player to the next level, after their own pause', () => {
    const game = startGame();
    const tick = COUNTDOWN_TICKS + 500;
    expect(reachTop(game, 'a', tick)).toBe('continue');

    expect(game.players.get('a')).toMatchObject({
      level: 2,
      resumeAtTick: tick + LEVEL_PAUSE_TICKS,
    });
    expect(game.players.get('b')).toMatchObject({ level: 1 });
    expect(liveGames.worldFor(game, 'a')!.world).toMatchObject({
      level: 2,
      startsAtTick: tick + LEVEL_PAUSE_TICKS,
    });
    expect(liveGames.worldFor(game, 'a')!.world.hazards).toHaveLength(
      RULES.hazardsOnFirstLevel + 1,
    );
    expect(liveGames.worldFor(game, 'b')!.world.level).toBe(1);
  });

  it('a later arrival joins the same level-2 world, starting after their own pause', () => {
    const game = startGame();
    reachTop(game, 'a', COUNTDOWN_TICKS + 100);
    const level2 = game.worlds.get(2)!;
    const later = COUNTDOWN_TICKS + 900;
    reachTop(game, 'b', later);

    const forB = liveGames.worldFor(game, 'b')!.world;
    expect(forB.holes).toEqual(level2.holes);
    expect(forB.startsAtTick).toBe(later + LEVEL_PAUSE_TICKS);
  });

  it('climbs on one level do not change other levels', () => {
    const game = startGame();
    reachTop(game, 'a', COUNTDOWN_TICKS + 100);
    const tick = COUNTDOWN_TICKS + 100 + LEVEL_PAUSE_TICKS + 10;
    liveGames.report(game, 'a', { type: 'climbed', line: 1 }, at(game, tick));
    expect(game.worlds.get(2)!.holes).toHaveLength(RULES.initialHoles + 1);
    expect(game.worlds.get(1)!.holes).toHaveLength(RULES.initialHoles);
  });

  it("ignores reports during a player's own pause", () => {
    const game = startGame();
    const tick = COUNTDOWN_TICKS + 100;
    reachTop(game, 'a', tick);
    liveGames.report(game, 'a', { type: 'climbed', line: 1 }, at(game, tick + 5));
    expect(game.worlds.get(2)!.holes).toHaveLength(RULES.initialHoles);
  });

  it('rejects an implausible "reached the top" from a player low down', () => {
    const game = startGame();
    liveGames.report(game, 'a', { type: 'reachedTop' }, at(game, COUNTDOWN_TICKS + 10));
    expect(game.players.get('a')!.level).toBe(1);
  });

  it('clearing the last level finishes that player; the game ends when all are done', () => {
    const game = startGame();
    game.players.set('a', { ...game.players.get('a')!, level: RULES.levels });
    game.worlds.set(RULES.levels, { ...game.worlds.get(1)!, level: RULES.levels });
    expect(reachTop(game, 'a', COUNTDOWN_TICKS + 10)).toBe('continue');
    expect(game.players.get('a')!.finished).toBe(true);
    expect(liveGames.worldFor(game, 'a')!.world.finished).toBe(true);
    expect(liveGames.report(game, 'b', { type: 'out' })).toBe('allDone');
  });

  it('the game ends when every player is out or has left', () => {
    const game = startGame(['a', 'b']);
    expect(liveGames.report(game, 'a', { type: 'out' })).toBe('continue');
    expect(liveGames.removePlayer(game, 'b')).toBe('allDone');
  });

  it('relays player updates with the server time; clients cannot change their level', () => {
    const game = startGame();
    const listener = listen(game);
    const update = {
      x: 10,
      y: 20,
      direction: 'left',
      anim: 'walk',
      line: 0,
      score: 0,
      lives: 6,
      safe: false,
    } as const;
    liveGames.updatePlayer(game, 'a', { ...update, level: 9 } as typeof update);
    expect(listener.player).toHaveBeenCalledWith(
      expect.objectContaining({ _id: 'a', x: 10, name: 'A' }),
    );
    liveGames.updatePlayer(game, 'stranger', update);
    expect(listener.player).toHaveBeenCalledTimes(1);
  });
});
