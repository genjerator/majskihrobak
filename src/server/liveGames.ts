import {
  type GameReport,
  type LivePlayer,
  type LiveWorld,
  PLAYER_COLOR_COUNT,
  type PlayerUpdate,
  worldTickAt,
} from '../api/game/live.ts';
import { PLAYER_SIZE, WORLD } from '../game/engine/constants.ts';
import { Random } from '../game/engine/random.ts';
import { RULES } from '../game/engine/rules.ts';
import type { SharedWorld } from '../game/engine/types.ts';
import { buildLevelContents, createHole, lineY, TICKS_PER_SECOND } from '../game/engine/World.ts';

/**
 * Running games, kept in server memory (spec §6).
 *
 * Every player progresses through the levels on their own. The server keeps one world
 * (holes, hazards) per level, created the first time anyone reaches it; everyone on the
 * same level shares it, so they see the same holes (spec §5.4). Player positions are
 * relayed between clients (spec §5.3).
 */

/** "Get ready" time before level 1, and each player's pause after finishing a level. */
export const COUNTDOWN_TICKS = 3 * TICKS_PER_SECOND;
export const LEVEL_PAUSE_TICKS = Math.round(RULES.levelCompleteDelay * TICKS_PER_SECOND);

export interface LiveListener {
  /** The world of `level` changed (e.g. a hole was added). */
  world(level: number): void;
  player(doc: LivePlayer): void;
  playerRemoved(userId: string): void;
}

export interface LiveGame {
  roomId: string;
  seed: number;
  startedAt: Date;
  resultId: string;
  /** Server time (ms) of world tick 0. */
  t0: number;
  /** One world per level that someone has reached. */
  worlds: Map<number, SharedWorld>;
  rng: number;
  nextId: number;
  players: Map<string, LivePlayer>;
  out: Set<string>;
  listeners: Set<LiveListener>;
}

/** `allDone`: every player has finished, run out of lives, or left. */
export type GameOutcome = 'continue' | 'allDone';

const games = new Map<string, LiveGame>();

export function currentTick(game: LiveGame, now = Date.now()): number {
  return worldTickAt(now, game.t0);
}

/** The world of `level`, creating it (starting at `startsAtTick`) if nobody was there yet. */
function ensureWorld(game: LiveGame, level: number, startsAtTick: number): SharedWorld {
  const existing = game.worlds.get(level);
  if (existing) return existing;
  const random = new Random(game.rng);
  const contents = buildLevelContents(level, RULES, random, WORLD.width, startsAtTick, game.nextId);
  game.rng = random.state;
  game.nextId = contents.nextId;
  const world: SharedWorld = {
    level,
    startsAtTick,
    holes: contents.holes,
    hazards: contents.hazards,
  };
  game.worlds.set(level, world);
  return world;
}

function allDone(game: LiveGame): boolean {
  const players = [...game.players.values()];
  return players.length > 0 && players.every((p) => p.finished || game.out.has(p._id));
}

function notifyPlayer(game: LiveGame, doc: LivePlayer): void {
  for (const listener of game.listeners) listener.player(doc);
}

export const liveGames = {
  start(options: {
    roomId: string;
    seed: number;
    startedAt: Date;
    resultId: string;
    players: Array<{ userId: string; name: string }>;
  }): LiveGame {
    const now = Date.now();
    const game: LiveGame = {
      roomId: options.roomId,
      seed: options.seed,
      startedAt: options.startedAt,
      resultId: options.resultId,
      t0: now,
      worlds: new Map(),
      rng: options.seed,
      nextId: 1,
      players: new Map(),
      out: new Set(),
      listeners: new Set(),
    };
    ensureWorld(game, 1, COUNTDOWN_TICKS);

    options.players.forEach(({ userId, name }, seat) => {
      game.players.set(userId, {
        _id: userId,
        roomId: options.roomId,
        name,
        color: seat % PLAYER_COLOR_COUNT,
        x: WORLD.width / 2 - PLAYER_SIZE.width / 2,
        y: lineY(RULES, 0) - PLAYER_SIZE.height,
        direction: 'right',
        anim: 'idle',
        line: 0,
        score: 0,
        lives: RULES.startLives,
        safe: false,
        t: now,
        level: 1,
        resumeAtTick: COUNTDOWN_TICKS,
        finished: false,
      });
    });

    games.set(game.roomId, game);
    return game;
  },

  get(roomId: string): LiveGame | undefined {
    return games.get(roomId);
  },

  end(roomId: string): LiveGame | undefined {
    const game = games.get(roomId);
    games.delete(roomId);
    return game;
  },

  count(): number {
    return games.size;
  },

  /** The world as player `userId` sees it: their level, starting after their own pause. */
  worldFor(game: LiveGame, userId: string): LiveWorld | undefined {
    const player = game.players.get(userId);
    const world = player && game.worlds.get(player.level);
    if (!player || !world) return undefined;
    return {
      _id: game.roomId,
      t0: game.t0,
      world: {
        ...world,
        startsAtTick: Math.max(world.startsAtTick, player.resumeAtTick),
        ...(player.finished && { finished: true }),
      },
    };
  },

  /** Stores and relays a player's latest state (position etc.; level stays server-owned). */
  updatePlayer(game: LiveGame, userId: string, update: PlayerUpdate): void {
    const current = game.players.get(userId);
    if (!current) return;
    const doc: LivePlayer = { ...current, ...update, t: Date.now() };
    game.players.set(userId, doc);
    notifyPlayer(game, doc);
  },

  removePlayer(game: LiveGame, userId: string): GameOutcome {
    if (!game.players.delete(userId)) return 'continue';
    game.out.delete(userId);
    for (const listener of game.listeners) listener.playerRemoved(userId);
    return allDone(game) ? 'allDone' : 'continue';
  },

  /**
   * Applies a client's report (spec §4.4: holes are shared and stay consistent). Returns
   * whether the game should end.
   */
  report(game: LiveGame, userId: string, report: GameReport, now = Date.now()): GameOutcome {
    const player = game.players.get(userId);
    if (!player || player.finished) return 'continue';
    const world = game.worlds.get(player.level);
    if (!world) return 'continue';
    const tick = currentTick(game, now);
    const playing = tick >= Math.max(world.startsAtTick, player.resumeAtTick);

    switch (report.type) {
      case 'climbed': {
        // A successful jump adds a hole to this level, for everyone on it.
        if (!playing || world.holes.length >= RULES.maxHoles) return 'continue';
        const random = new Random(game.rng);
        const hole = createHole(random, `hole-${game.nextId++}`, RULES, WORLD.width, true, tick);
        game.rng = random.state;
        game.worlds.set(player.level, {
          ...world,
          holes: [...world.holes, { ...hole, createdBy: userId }],
        });
        for (const listener of game.listeners) listener.world(player.level);
        return 'continue';
      }
      case 'reachedTop': {
        // Plausibility check: the player was last seen near the top.
        if (!playing || player.line < RULES.lineCount - 2) return 'continue';
        let next: LivePlayer;
        if (player.level >= RULES.levels) {
          next = { ...player, finished: true };
        } else {
          // Only this player moves on; their next level starts after a short pause.
          const resumeAtTick = tick + LEVEL_PAUSE_TICKS;
          ensureWorld(game, player.level + 1, resumeAtTick);
          next = { ...player, level: player.level + 1, resumeAtTick, line: 0 };
        }
        game.players.set(userId, next);
        notifyPlayer(game, next);
        return allDone(game) ? 'allDone' : 'continue';
      }
      case 'out': {
        game.out.add(userId);
        return allDone(game) ? 'allDone' : 'continue';
      }
    }
  },

  addListener(game: LiveGame, listener: LiveListener): () => void {
    game.listeners.add(listener);
    return () => game.listeners.delete(listener);
  },
};
