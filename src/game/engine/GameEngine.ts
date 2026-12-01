import { PHYSICS, PLAYER_SIZE, TIMESTEP, WORLD, type PhysicsConfig } from './constants.ts';
import { stepPlayerDetailed } from './Physics.ts';
import { Random } from './random.ts';
import { RULES, type RulesConfig } from './rules.ts';
import type {
  GamePhase,
  GameState,
  GameStatus,
  Player,
  PlayerInput,
  SharedWorld,
  StepEvent,
} from './types.ts';
import { NO_INPUT } from './types.ts';
import {
  allHoles,
  boxesOverlap,
  buildLevelContents,
  buildLines,
  countHoles,
  createHole,
  hazardBox,
  jumpPoints,
  placeHazards,
  placeHoles,
} from './World.ts';

export interface GameEngineOptions {
  roomId?: string;
  /** Seed for the random generator; the same seed and inputs replay the same game. */
  seed?: number;
  physics?: Partial<PhysicsConfig>;
  rules?: Partial<RulesConfig>;
  world?: { width: number; height: number };
  /**
   * Shared (multiplayer) mode: the world — holes, hazards, level — comes from the server
   * via `applyWorld()` and is laid out for the shared clock passed to `step()`. The engine
   * only simulates its own players and reports what happened as events; it never adds
   * holes or changes level by itself.
   */
  shared?: boolean;
  /** Single player: the level a game starts on (and restarts on after game over). */
  startLevel?: number;
}

export type StateListener = (state: GameState) => void;

/** Inputs for one step, keyed by player id. Players without an entry get no input. */
export type StepInputs = Readonly<Record<string, PlayerInput>>;

const STATUS_BY_PHASE: Record<GamePhase, GameStatus> = {
  ready: 'waiting',
  countdown: 'waiting',
  playing: 'playing',
  levelComplete: 'playing',
  gameOver: 'finished',
  won: 'finished',
};

/**
 * Central game logic (spec §7.1) running the Game Rules: sliding holes, climbing line by
 * line, stuns, hazards, lives, score and levels. No React, Meteor or DOM: it runs the
 * same in the browser, in tests and on the server.
 *
 * State is immutable: every step produces a new GameState, so a state returned by
 * `getState()` is a stable snapshot. All randomness comes from the seeded `state.rng`.
 */
export class GameEngine {
  private state: GameState;
  private readonly physics: PhysicsConfig;
  private readonly rules: RulesConfig;
  private readonly worldWidth: number;
  private readonly shared: boolean;
  private readonly startLevel: number;
  private readonly listeners = new Set<StateListener>();

  constructor(options: GameEngineOptions = {}) {
    this.physics = { ...PHYSICS, ...options.physics };
    this.rules = { ...RULES, ...options.rules };
    this.shared = options.shared ?? false;
    this.startLevel = Math.max(1, Math.min(options.startLevel ?? 1, this.rules.levels));
    const world = options.world ?? WORLD;
    this.worldWidth = world.width;

    const initial: GameState = {
      roomId: options.roomId ?? 'local',
      status: 'waiting',
      phase: this.shared ? 'countdown' : 'ready',
      width: world.width,
      height: world.height,
      players: [],
      platforms: buildLines(this.rules, world.width),
      hazards: [],
      currentLevel: 1,
      tick: 0,
      worldTick: 0,
      levelStartTick: 0,
      phaseTimer: 0,
      rng: options.seed ?? 1,
      nextId: 1,
    };
    this.state = this.shared ? initial : this.buildLevel(initial, this.startLevel);
  }

  getState(): GameState {
    return this.state;
  }

  getRules(): Readonly<RulesConfig> {
    return this.rules;
  }

  getPlayer(id: string): Player | undefined {
    return this.state.players.find((player) => player.id === id);
  }

  addPlayer(id: string, name: string): Player {
    if (this.getPlayer(id)) throw new Error(`Player "${id}" already exists`);
    const player = this.spawn({ id, name, score: 0, lives: this.rules.startLives });
    this.setState({ ...this.state, players: [...this.state.players, player] });
    return player;
  }

  removePlayer(id: string): void {
    this.setState({
      ...this.state,
      players: this.state.players.filter((player) => player.id !== id),
    });
  }

  /**
   * Replaces the whole state, e.g. with a snapshot from the server when joining a game in
   * progress, or a hand-made scenario in tests.
   */
  loadState(state: GameState): void {
    this.setState(state);
  }

  /** Starts play from the ready screen (single player). */
  start(): void {
    if (this.state.phase === 'ready') this.setState(this.withPhase(this.state, 'playing'));
  }

  /**
   * The "continue" action (Enter / Space on a screen): start from ready, skip the
   * level-complete pause, or start a new game after game over / winning. Single player
   * only; in shared games the server drives the flow.
   */
  confirm(): void {
    if (this.shared) return;
    switch (this.state.phase) {
      case 'ready':
        this.start();
        break;
      case 'levelComplete':
        this.setState(this.nextLevel(this.state));
        break;
      case 'gameOver':
      case 'won':
        this.setState(this.newGame(this.state));
        break;
      case 'countdown':
      case 'playing':
        break;
    }
  }

  /**
   * Shared mode: takes the world from the server. A new level puts players back on the
   * floor (keeping score and lives); holes and hazards are laid out for the last known
   * world tick and follow the clock from then on.
   */
  applyWorld(world: SharedWorld): void {
    const state = this.state;
    const newLevel =
      world.level !== state.currentLevel || state.levelStartTick !== world.startsAtTick;
    const players = newLevel ? state.players.map((player) => this.spawn(player)) : state.players;
    const tick = state.worldTick;

    let next: GameState = {
      ...state,
      players,
      currentLevel: world.level,
      levelStartTick: world.startsAtTick,
      platforms: placeHoles(
        buildLines(this.rules, state.width),
        world.holes,
        tick,
        this.rules,
        state.width,
      ),
      hazards: placeHazards(world.hazards, tick, this.rules, state.width),
    };
    const waiting = tick < world.startsAtTick;
    // Waiting before level 1 is the start countdown; before a later level it's this
    // player's own "level complete" pause.
    let phase: GamePhase = 'playing';
    if (world.finished) phase = 'won';
    else if (waiting) phase = world.level > 1 ? 'levelComplete' : 'countdown';
    next = this.withPhase(next, phase);
    this.setState(next);
  }

  /**
   * Advances the game by one fixed timestep and returns what happened to the players.
   * Shared mode needs the current tick of the shared world clock.
   */
  step(inputs: StepInputs = {}, worldTick?: number): StepEvent[] {
    if (this.shared) return this.stepShared(inputs, worldTick ?? this.state.worldTick + 1);

    if (this.state.phase === 'playing') {
      const { state, events } = this.simulate(this.state, inputs, this.state.tick + 1);
      this.setState(state);
      return events;
    }
    if (this.state.phase === 'levelComplete') {
      const phaseTimer = this.state.phaseTimer - TIMESTEP;
      const advanced = { ...this.state, phaseTimer, tick: this.state.tick + 1 };
      this.setState(phaseTimer <= 0 ? this.nextLevel(advanced) : advanced);
    }
    return [];
  }

  /** Called after every state change. Returns an unsubscribe function. */
  subscribe(listener: StateListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  // --- Simulation ----------------------------------------------------------------------

  private stepShared(inputs: StepInputs, worldTick: number): StepEvent[] {
    let state = this.state;
    if (state.phase === 'gameOver' || state.phase === 'won') return [];

    if (worldTick < state.levelStartTick) {
      // Counting down / between levels: the world moves, players wait.
      this.setState(this.layOut({ ...state, tick: state.tick + 1 }, worldTick));
      return [];
    }
    if (state.phase !== 'playing') state = this.withPhase(state, 'playing');
    const { state: next, events } = this.simulate(state, inputs, worldTick);
    this.setState(next);
    return events;
  }

  /** Positions holes and hazards for `worldTick`. */
  private layOut(state: GameState, worldTick: number): GameState {
    return {
      ...state,
      worldTick,
      platforms: placeHoles(
        state.platforms,
        allHoles(state.platforms),
        worldTick,
        this.rules,
        state.width,
      ),
      hazards: placeHazards(state.hazards, worldTick, this.rules, state.width),
    };
  }

  private simulate(
    state: GameState,
    inputs: StepInputs,
    worldTick: number,
  ): { state: GameState; events: StepEvent[] } {
    const { rules, physics } = this;
    const dt = TIMESTEP;
    const world = { width: state.width, height: state.height };
    const topLine = rules.lineCount - 1;
    const level = state.currentLevel;
    const events: StepEvent[] = [];

    const laidOut = this.layOut(state, worldTick);
    const { platforms, hazards } = laidOut;

    let newHoles = 0;
    let levelDone = false;

    const players = state.players.map((before) => {
      if (before.lives <= 0) return before; // out of the game
      // Made it out into the sky: frozen half-way through the top line until the next level.
      if (before.line >= topLine) return before;

      const input = before.stunTime > 0 ? NO_INPUT : (inputs[before.id] ?? NO_INPUT);
      const result = stepPlayerDetailed(before, input, platforms, world, physics, dt);
      let player: Player = {
        ...result.player,
        stunTime: Math.max(0, before.stunTime - dt),
        safeTime: Math.max(0, before.safeTime - dt),
      };

      if (result.hitCeiling) {
        player.stunTime = Math.max(player.stunTime, rules.stunHeadBump);
        events.push({ type: 'headBump', playerId: player.id });
      }

      if (result.landedOn) {
        const landedId = result.landedOn.id;
        const line = platforms.findIndex((platform) => platform.id === landedId);
        if (line > player.line) {
          // Climbed: score, and every successful jump adds a hole.
          player.score += jumpPoints(hazards.length, rules) * (line - player.line);
          newHoles++;
          events.push({ type: 'climbed', playerId: player.id, line });
        } else if (line < player.line) {
          // Fell through a hole: stunned, and landing on the floor costs a life.
          player.stunTime = Math.max(player.stunTime, rules.stunFall);
          events.push({ type: 'fell', playerId: player.id, line });
          if (line === 0) {
            player.lives -= 1;
            events.push({ type: 'lostLife', playerId: player.id, lives: player.lives });
          }
        }
        player.line = line;
      }

      // Jumping up through a hole in the top line: once half of Jack is out in the sky,
      // stop him there. That's the end of the level; he never stands on the top line.
      const topY = platforms[topLine]?.y ?? 0;
      if (
        player.line === topLine - 1 &&
        !result.hitCeiling &&
        player.velocityY < 0 &&
        player.y + player.height / 2 <= topY
      ) {
        player = {
          ...player,
          y: topY - player.height / 2,
          velocityX: 0,
          velocityY: 0,
          line: topLine,
          score: player.score + jumpPoints(hazards.length, rules) + rules.levelBonus * level,
        };
        newHoles++;
        levelDone = true;
        events.push({ type: 'climbed', playerId: player.id, line: topLine });
        events.push({ type: 'reachedTop', playerId: player.id });
        return player;
      }

      // Safety net: anything that leaves the bottom of the world goes back to the floor.
      if (player.y > state.height) player = this.spawn(player);

      // Hazards: a vulnerable player touching one is stunned. A hazard that starts running
      // over a player who is already stunned or blinking (safe) also hits: it squawks and
      // adds another stun on top of the time left, so Jack stays out for longer.
      const touching = hazards.filter((hazard) =>
        boxesOverlap(player, hazardBox(hazard, platforms)),
      );
      if (touching.length > 0) {
        const vulnerable = player.stunTime <= 0 && player.safeTime <= 0;
        const touchedBefore = new Set(
          state.hazards
            .filter((hazard) => boxesOverlap(before, hazardBox(hazard, state.platforms)))
            .map((hazard) => hazard.id),
        );
        const runOver = touching.some((hazard) => !touchedBefore.has(hazard.id));
        if (vulnerable || runOver) {
          player.stunTime = Math.max(0, player.stunTime) + rules.stunHazard;
          player.safeTime = player.stunTime + rules.safeAfterHazard;
          events.push({ type: 'hazardHit', playerId: player.id });
        }
      }

      return player;
    });

    let next: GameState = { ...laidOut, players, tick: state.tick + 1 };
    if (this.shared) return { state: next, events }; // the server decides holes and levels

    // Add holes for successful jumps; they slide in from the screen edge.
    const random = new Random(state.rng);
    let nextId = state.nextId;
    let holes = allHoles(platforms);
    for (let i = 0; i < newHoles && countHoles(next.platforms) + i < rules.maxHoles; i++) {
      holes = [
        ...holes,
        createHole(random, `hole-${nextId++}`, rules, state.width, true, worldTick),
      ];
    }
    next = {
      ...next,
      platforms: placeHoles(platforms, holes, worldTick, rules, state.width),
      rng: random.state,
      nextId,
    };

    if (levelDone) {
      next = { ...this.withPhase(next, 'levelComplete'), phaseTimer: rules.levelCompleteDelay };
    } else if (players.length > 0 && players.every((player) => player.lives <= 0)) {
      next = this.withPhase(next, 'gameOver');
    }
    return { state: next, events };
  }

  // --- Levels and flow (single player) -------------------------------------------------

  /** Lays out level `level`: fresh lines with the starting holes, and its hazards. */
  private buildLevel(state: GameState, level: number): GameState {
    const random = new Random(state.rng);
    const tick = state.tick;
    const contents = buildLevelContents(level, this.rules, random, state.width, tick, state.nextId);
    return {
      ...state,
      platforms: placeHoles(
        buildLines(this.rules, state.width),
        contents.holes,
        tick,
        this.rules,
        state.width,
      ),
      hazards: placeHazards(contents.hazards, tick, this.rules, state.width),
      currentLevel: level,
      worldTick: tick,
      levelStartTick: tick,
      rng: random.state,
      nextId: contents.nextId,
    };
  }

  private nextLevel(state: GameState): GameState {
    const level = state.currentLevel + 1;
    if (level > this.rules.levels) return this.withPhase(state, 'won');

    const built = this.buildLevel(state, level);
    return this.withPhase(
      { ...built, players: built.players.map((player) => this.spawn(player)) },
      'playing',
    );
  }

  private newGame(state: GameState): GameState {
    const built = this.buildLevel(state, this.startLevel);
    const players = built.players.map((player) =>
      this.spawn({ ...player, score: 0, lives: this.rules.startLives }),
    );
    return this.withPhase({ ...built, players }, 'playing');
  }

  private withPhase(state: GameState, phase: GamePhase): GameState {
    return { ...state, phase, status: STATUS_BY_PHASE[phase] };
  }

  /** A player standing on the floor in the middle, keeping identity, score and lives. */
  private spawn(base: Pick<Player, 'id' | 'name' | 'score' | 'lives'>): Player {
    return {
      id: base.id,
      name: base.name,
      score: base.score,
      lives: base.lives,
      x: this.worldWidth / 2 - PLAYER_SIZE.width / 2,
      y: this.rules.floorY - PLAYER_SIZE.height,
      width: PLAYER_SIZE.width,
      height: PLAYER_SIZE.height,
      velocityX: 0,
      velocityY: 0,
      direction: 'right',
      isJumping: false,
      isFalling: false,
      isGrounded: true,
      line: 0,
      stunTime: 0,
      safeTime: 0,
    };
  }

  private setState(state: GameState): void {
    this.state = state;
    for (const listener of this.listeners) listener(state);
  }
}
