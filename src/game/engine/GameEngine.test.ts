import { describe, expect, it, vi } from 'vitest';
import { PLAYER_SIZE, TIMESTEP } from './constants.ts';
import { GameEngine } from './GameEngine.ts';
import { RULES } from './rules.ts';
import {
  NO_INPUT,
  type GameState,
  type Hazard,
  type Hole,
  type Player,
  type PlayerInput,
} from './types.ts';
import { countHoles, lineY } from './World.ts';

const JUMP: PlayerInput = { ...NO_INPUT, jump: true };
const RIGHT: PlayerInput = { ...NO_INPUT, right: true };
const TOP = RULES.lineCount - 1;

/** A hole at `x`; `setup` anchors its origin to the line and the current tick. */
function hole(x: number, speed = 0, id = `t-${x}-${speed}`): Hole {
  return { id, x, width: RULES.holeWidth, isOpen: true, speed, origin: { line: 0, x, tick: 0 } };
}

/** A started engine with one player 'me', no holes and no hazards. */
function emptyEngine(): GameEngine {
  const engine = new GameEngine({ seed: 7 });
  engine.addPlayer('me', 'Me');
  engine.start();
  const state = engine.getState();
  engine.loadState({
    ...state,
    platforms: state.platforms.map((platform) => ({ ...platform, holes: [] })),
    hazards: [],
  });
  return engine;
}

/** Applies a scenario to the engine's current state. */
function setup(
  engine: GameEngine,
  options: {
    player?: Partial<Player>;
    holes?: Array<{ line: number; hole: Hole }>;
    hazards?: Hazard[];
    state?: Partial<GameState>;
  },
): void {
  const state = engine.getState();
  engine.loadState({
    ...state,
    ...options.state,
    players: state.players.map((player) => ({ ...player, ...options.player })),
    platforms: state.platforms.map((platform, line) => ({
      ...platform,
      holes: (options.holes ?? [])
        .filter((h) => h.line === line)
        .map((h) => ({ ...h.hole, origin: { line, x: h.hole.x, tick: state.tick } })),
    })),
    hazards: (options.hazards ?? []).map((hz) => ({
      ...hz,
      origin: { line: hz.line, x: hz.x, tick: state.tick },
    })),
  });
}

/** Player standing on `line` at `x`. */
function onLine(line: number, x: number): Partial<Player> {
  return { line, x, y: lineY(RULES, line) - PLAYER_SIZE.height, isGrounded: true, velocityY: 0 };
}

function run(
  engine: GameEngine,
  steps: number,
  input: (step: number) => PlayerInput = () => NO_INPUT,
): void {
  for (let i = 0; i < steps; i++) engine.step({ me: input(i) });
}

const me = (engine: GameEngine): Player => engine.getPlayer('me')!;

describe('GameEngine setup', () => {
  it('starts on the ready screen with 9 lines (floor + 8), 2 holes and no hazards', () => {
    const engine = new GameEngine({ seed: 1 });
    const state = engine.getState();
    expect(state).toMatchObject({ phase: 'ready', status: 'waiting', currentLevel: 1, tick: 0 });
    expect(state.platforms).toHaveLength(9);
    expect(countHoles(state.platforms)).toBe(2);
    expect(state.platforms[0]!.holes).toHaveLength(0); // the floor never has holes
    expect(state.hazards).toHaveLength(RULES.hazardsOnFirstLevel);
  });

  it('places new players on the floor with full lives', () => {
    const engine = new GameEngine();
    engine.addPlayer('me', 'Me');
    expect(me(engine)).toMatchObject({
      line: 0,
      lives: RULES.startLives,
      score: 0,
      isGrounded: true,
    });
    expect(me(engine).y + PLAYER_SIZE.height).toBe(RULES.floorY);
  });

  it('builds the same level from the same seed, and a different one from another seed', () => {
    const a = new GameEngine({ seed: 5 }).getState().platforms;
    const b = new GameEngine({ seed: 5 }).getState().platforms;
    const c = new GameEngine({ seed: 6 }).getState().platforms;
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
  });

  it('rejects duplicate player ids', () => {
    const engine = emptyEngine();
    expect(() => engine.addPlayer('me', 'Again')).toThrow();
  });

  it('does not simulate on the ready screen', () => {
    const engine = new GameEngine();
    engine.addPlayer('me', 'Me');
    engine.step({ me: RIGHT });
    expect(engine.getState().tick).toBe(0);
    engine.confirm();
    expect(engine.getState().phase).toBe('playing');
  });
});

describe('holes', () => {
  it('slide every step', () => {
    const engine = emptyEngine();
    setup(engine, { player: onLine(0, 10), holes: [{ line: 3, hole: hole(100, 60) }] });
    run(engine, 60);
    expect(engine.getState().platforms[3]!.holes[0]!.x).toBeCloseTo(160);
  });

  it('a hole sliding under a standing player drops them a line and stuns them', () => {
    const engine = emptyEngine();
    setup(engine, { player: onLine(3, 300), holes: [{ line: 3, hole: hole(200, 120) }] });
    run(engine, 60);
    expect(me(engine).line).toBe(2);
    expect(me(engine).lives).toBe(RULES.startLives); // only the floor costs a life
    expect(me(engine).stunTime).toBeGreaterThan(0);
  });
});

const hazardAt = (line: number, x: number, id = `hz-${line}-${x}`): Hazard => ({
  id,
  line,
  x,
  width: RULES.hazardWidth,
  height: RULES.hazardHeight,
  speed: 0,
  kind: 0,
  origin: { line, x, tick: 0 },
});

describe('start level', () => {
  it('a game can start on a later level, with its hazards, and restarts there', () => {
    const engine = new GameEngine({ seed: 1, startLevel: 4 });
    engine.addPlayer('me', 'Me');
    expect(engine.getState().currentLevel).toBe(4);
    expect(engine.getState().hazards).toHaveLength(RULES.hazardsOnFirstLevel + 3);
  });
});

describe('climbing', () => {
  it('jumping through a hole lands on the line above, scores, and adds a hole', () => {
    const engine = emptyEngine();
    // The hole is above the player at take-off and has slid away by the time they come down.
    setup(engine, { player: onLine(0, 300), holes: [{ line: 1, hole: hole(290, 150) }] });
    run(engine, 60, (i) => (i === 0 ? JUMP : NO_INPUT));
    expect(me(engine)).toMatchObject({ line: 1, isGrounded: true, score: RULES.pointsPerJump });
    expect(countHoles(engine.getState().platforms)).toBe(2);
  });

  it('a climb scores 5 × (hazards + 1)', () => {
    const engine = emptyEngine();
    setup(engine, {
      player: onLine(0, 300),
      holes: [{ line: 1, hole: hole(290, 150) }],
      hazards: [hazardAt(4, 20), hazardAt(5, 20)],
    });
    run(engine, 60, (i) => (i === 0 ? JUMP : NO_INPUT));
    expect(me(engine)).toMatchObject({ line: 1, score: RULES.pointsPerJump * 3 });
  });

  it('new holes slide in from off-screen', () => {
    const engine = emptyEngine();
    setup(engine, { player: onLine(0, 300), holes: [{ line: 1, hole: hole(290, 150) }] });
    let added: Hole | undefined;
    for (let i = 0; i < 60 && !added; i++) {
      engine.step({ me: i === 0 ? JUMP : NO_INPUT });
      added = engine
        .getState()
        .platforms.flatMap((p) => p.holes)
        .find((h) => !h.id.startsWith('t-'));
    }
    expect(added).toBeDefined();
    expect(added!.x < 0 || added!.x > 600).toBe(true);
  });

  it('never has more than maxHoles holes', () => {
    const engine = emptyEngine();
    const holes = Array.from({ length: RULES.maxHoles }, (_, i) => ({
      line: 2,
      hole: hole(-1000 - i * 60, 0),
    }));
    holes[0] = { line: 1, hole: hole(290, 150) };
    setup(engine, { player: onLine(0, 300), holes });
    run(engine, 60, (i) => (i === 0 ? JUMP : NO_INPUT));
    expect(me(engine).line).toBe(1);
    expect(countHoles(engine.getState().platforms)).toBe(RULES.maxHoles);
  });

  it('bumping into solid line above stuns, and a stunned player ignores input', () => {
    const engine = emptyEngine();
    setup(engine, { player: onLine(0, 300) });
    run(engine, 10, (i) => (i === 0 ? JUMP : NO_INPUT));
    expect(me(engine).stunTime).toBeGreaterThan(0);
    const x = me(engine).x;
    run(engine, 20, () => RIGHT);
    expect(me(engine).x).toBe(x);
    run(engine, Math.ceil(RULES.stunHeadBump / TIMESTEP), () => RIGHT);
    expect(me(engine).x).toBeGreaterThan(x);
  });
});

describe('lives', () => {
  it('falling onto the floor costs a life', () => {
    const engine = emptyEngine();
    setup(engine, { player: onLine(1, 300), holes: [{ line: 1, hole: hole(290, 0) }] });
    run(engine, 60);
    expect(me(engine)).toMatchObject({ line: 0, lives: RULES.startLives - 1 });
    expect(me(engine).stunTime).toBeGreaterThan(0);
  });

  it('losing the last life ends the game; confirm starts a new one', () => {
    const engine = emptyEngine();
    setup(engine, {
      player: { ...onLine(1, 300), lives: 1, score: 50 },
      holes: [{ line: 1, hole: hole(290, 0) }],
    });
    run(engine, 60);
    expect(engine.getState()).toMatchObject({ phase: 'gameOver', status: 'finished' });

    engine.confirm();
    expect(engine.getState()).toMatchObject({ phase: 'playing', currentLevel: 1 });
    expect(me(engine)).toMatchObject({ lives: RULES.startLives, score: 0, line: 0 });
  });
});

describe('hazards', () => {
  it('touching a hazard stuns, followed by a short safe time', () => {
    const engine = emptyEngine();
    setup(engine, { player: onLine(1, 300), hazards: [hazardAt(1, 305)] });
    engine.step({ me: NO_INPUT });
    expect(me(engine).stunTime).toBeCloseTo(RULES.stunHazard);
    expect(me(engine).safeTime).toBeCloseTo(RULES.stunHazard + RULES.safeAfterHazard);
  });

  it('a hazard running over a stunned player squawks once and adds stun time', () => {
    const engine = emptyEngine();
    setup(engine, {
      player: { ...onLine(1, 300), stunTime: 1, safeTime: 1.6 },
      hazards: [{ ...hazardAt(1, 340), speed: -70 }],
    });
    let hits = 0;
    let stunAtHit = 0;
    for (let i = 0; i < 90; i++) {
      for (const event of engine.step({ me: NO_INPUT })) {
        if (event.type !== 'hazardHit') continue;
        hits++;
        stunAtHit = me(engine).stunTime;
      }
    }
    // One hit for the whole pass (the overlap lasts many steps), on top of the stun left.
    expect(hits).toBe(1);
    expect(stunAtHit).toBeGreaterThan(RULES.stunHazard);
    expect(stunAtHit).toBeLessThan(1 + RULES.stunHazard);
  });

  it('a hazard running over a blinking (safe) player hits too', () => {
    const engine = emptyEngine();
    setup(engine, {
      player: { ...onLine(1, 300), stunTime: 0, safeTime: 0.5 },
      hazards: [{ ...hazardAt(1, 330), speed: -70 }],
    });
    let hits = 0;
    for (let i = 0; i < 20; i++) {
      hits += engine.step({ me: NO_INPUT }).filter((e) => e.type === 'hazardHit').length;
    }
    expect(hits).toBe(1);
    expect(me(engine).stunTime).toBeGreaterThan(0);
  });

  it('hazards slide and wrap like holes', () => {
    const engine = emptyEngine();
    setup(engine, { player: onLine(0, 10), hazards: [{ ...hazardAt(2, 630), speed: 80 }] });
    run(engine, 30);
    expect(engine.getState().hazards[0]).toMatchObject({ line: 1 });
  });
});

describe('levels', () => {
  /** Puts the player under a hole in the top line and jumps. */
  function reachTop(engine: GameEngine): void {
    setup(engine, {
      player: onLine(TOP - 1, 300),
      holes: [{ line: TOP, hole: hole(290, 150) }],
      state: { currentLevel: engine.getState().currentLevel },
    });
    run(engine, 60, (i) => (i === 0 ? JUMP : NO_INPUT));
  }

  it('reaching the top line completes the level with a bonus', () => {
    const engine = emptyEngine();
    reachTop(engine);
    expect(engine.getState().phase).toBe('levelComplete');
    expect(me(engine).score).toBe(RULES.pointsPerJump + RULES.levelBonus);
  });

  it('stops the player half-way out into the sky above the top line', () => {
    const engine = emptyEngine();
    reachTop(engine);
    const topY = engine.getState().platforms[TOP]!.y;
    expect(me(engine)).toMatchObject({ line: TOP, y: topY - me(engine).height / 2, velocityY: 0 });
  });

  it('the next level starts after the pause, back on the floor with one more hazard', () => {
    const engine = emptyEngine();
    reachTop(engine);
    run(engine, Math.ceil(RULES.levelCompleteDelay / TIMESTEP) + 1);
    const state = engine.getState();
    expect(state).toMatchObject({ phase: 'playing', currentLevel: 2 });
    expect(state.hazards).toHaveLength(RULES.hazardsOnFirstLevel + 1);
    expect(countHoles(state.platforms)).toBe(RULES.initialHoles);
    expect(me(engine)).toMatchObject({ line: 0, lives: RULES.startLives });
    expect(me(engine).score).toBeGreaterThan(0);
  });

  it('confirm skips the level-complete pause', () => {
    const engine = emptyEngine();
    reachTop(engine);
    engine.confirm();
    expect(engine.getState()).toMatchObject({ phase: 'playing', currentLevel: 2 });
  });

  it('completing the last level wins the game', () => {
    const engine = emptyEngine();
    setup(engine, { state: { currentLevel: RULES.levels } });
    reachTop(engine);
    engine.confirm();
    expect(engine.getState()).toMatchObject({ phase: 'won', status: 'finished' });
  });
});

describe('state handling', () => {
  it('keeps old snapshots unchanged after stepping', () => {
    const engine = emptyEngine();
    const before = engine.getState();
    const x = before.players[0]!.x;
    engine.step({ me: RIGHT });
    expect(engine.getState()).not.toBe(before);
    expect(before.players[0]!.x).toBe(x);
  });

  it('notifies subscribers and stops after unsubscribe', () => {
    const engine = emptyEngine();
    const listener = vi.fn();
    const unsubscribe = engine.subscribe(listener);
    engine.step();
    unsubscribe();
    engine.step();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('replays identically from the same seed and inputs', () => {
    const play = () => {
      const engine = new GameEngine({ seed: 99 });
      engine.addPlayer('me', 'Me');
      engine.start();
      run(engine, 600, (i) => ({ left: i % 200 > 120, right: i % 200 < 60, jump: i % 37 === 0 }));
      return engine.getState();
    };
    expect(play()).toEqual(play());
  });
});

describe('shared (multiplayer) mode', () => {
  function sharedEngine(): GameEngine {
    const engine = new GameEngine({ shared: true });
    engine.addPlayer('me', 'Me');
    return engine;
  }

  const world = (overrides: Partial<import('./types.ts').SharedWorld> = {}) => ({
    level: 1,
    startsAtTick: 100,
    holes: [hole(200, 60, 'h1')].map((h) => ({ ...h, origin: { line: 3, x: 200, tick: 100 } })),
    hazards: [],
    ...overrides,
  });

  it('counts down until the level starts, then plays', () => {
    const engine = sharedEngine();
    engine.applyWorld(world());
    expect(engine.getState().phase).toBe('countdown');
    engine.step({ me: RIGHT }, 50);
    expect(me(engine).x).toBe(320 - 12); // players wait
    engine.step({ me: RIGHT }, 100);
    expect(engine.getState().phase).toBe('playing');
    expect(me(engine).x).toBeGreaterThan(320 - 12);
  });

  it('lays holes out from the shared clock, not from its own step count', () => {
    const a = sharedEngine();
    const b = sharedEngine();
    a.applyWorld(world());
    b.applyWorld(world());
    // a has been running for a while, b just joined: same world tick → same holes.
    for (let t = 100; t <= 400; t++) a.step({}, t);
    b.step({}, 400);
    expect(b.getState().platforms).toEqual(a.getState().platforms);
    expect(b.getState().tick).not.toBe(a.getState().tick);
  });

  it('reports climbing as events and leaves holes and level to the server', () => {
    const engine = sharedEngine();
    engine.applyWorld(
      world({
        startsAtTick: 0,
        holes: [{ ...hole(290, 150, 'up'), origin: { line: 1, x: 290, tick: 0 } }],
      }),
    );
    const events = [];
    for (let t = 0; t < 60; t++) events.push(...engine.step({ me: t === 0 ? JUMP : NO_INPUT }, t));
    expect(events).toEqual([{ type: 'climbed', playerId: 'me', line: 1 }]);
    expect(countHoles(engine.getState().platforms)).toBe(1); // no hole added locally
  });

  it('a new level from the server puts players back on the floor, keeping score', () => {
    const engine = sharedEngine();
    engine.applyWorld(world({ startsAtTick: 0 }));
    engine.loadState({
      ...engine.getState(),
      players: [{ ...me(engine), ...onLine(4, 100), score: 40 }],
    });
    engine.applyWorld(world({ level: 2, startsAtTick: 200, completedBy: 'other' }));
    expect(engine.getState().phase).toBe('levelComplete');
    expect(me(engine)).toMatchObject({ line: 0, score: 40 });
  });

  it('never switches to game over by itself', () => {
    const engine = sharedEngine();
    engine.applyWorld(
      world({
        startsAtTick: 0,
        holes: [{ ...hole(290, 0, 'drop'), origin: { line: 1, x: 290, tick: 0 } }],
      }),
    );
    engine.loadState({
      ...engine.getState(),
      players: [{ ...me(engine), ...onLine(1, 300), lives: 1 }],
    });
    const events = [];
    for (let t = 0; t < 60; t++) events.push(...engine.step({}, t));
    expect(events).toContainEqual({ type: 'lostLife', playerId: 'me', lives: 0 });
    expect(engine.getState().phase).toBe('playing');
  });
});
