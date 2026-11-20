import { playerAnimation } from '../components/playerAnimation.ts';
import type { GameState, Hazard, Platform } from '../engine/types.ts';
import type { PlayerSynchronizer } from '../multiplayer/PlayerSynchronizer.ts';

/** DOM elements the renderer moves each frame, keyed by entity id. */
export interface SceneElements {
  players: Map<string, HTMLElement>;
  holes: Map<string, HTMLElement>;
  hazards: Map<string, HTMLElement>;
  /** Other players in a room game, keyed by user id. */
  remotes: Map<string, HTMLElement>;
}

/** Moves bigger than this between two steps are wraps / teleports: snap, don't blend. */
const MAX_BLEND_DISTANCE = 100;

function blend(from: number, to: number, alpha: number): number {
  return Math.abs(to - from) > MAX_BLEND_DISTANCE ? to : from + (to - from) * alpha;
}

function place(element: HTMLElement, x: number, y: number): void {
  element.style.transform = `translate3d(${x}px, ${y}px, 0)`;
}

function setData(element: HTMLElement, key: string, value: string): void {
  // Only touch attributes that changed, to avoid needless style recalculation.
  if (element.dataset[key] !== value) element.dataset[key] = value;
}

function holePositions(platforms: readonly Platform[]): Map<string, { x: number; line: number }> {
  const positions = new Map<string, { x: number; line: number }>();
  platforms.forEach((platform, line) => {
    for (const hole of platform.holes) positions.set(hole.id, { x: hole.x, line });
  });
  return positions;
}

function hazardY(hazard: Hazard, platforms: readonly Platform[]): number {
  return (platforms[hazard.line]?.y ?? 0) - hazard.height;
}

/**
 * Writes the scene into the DOM, interpolating between the previous and current
 * simulation step (spec §7.3). Called once per animation frame.
 */
export function renderScene(
  previous: GameState,
  current: GameState,
  alpha: number,
  elements: SceneElements,
): void {
  // Players
  for (const player of current.players) {
    const element = elements.players.get(player.id);
    if (!element) continue;
    const before = previous.players.find((p) => p.id === player.id) ?? player;
    place(element, blend(before.x, player.x, alpha), blend(before.y, player.y, alpha));
    setData(element, 'anim', playerAnimation(player));
    setData(element, 'direction', player.direction);
    setData(element, 'safe', String(player.safeTime > 0 && player.stunTime <= 0));
  }

  // Holes: blend only while a hole stays on the same line.
  const holesBefore = holePositions(previous.platforms);
  current.platforms.forEach((platform, line) => {
    for (const hole of platform.holes) {
      const element = elements.holes.get(hole.id);
      if (!element) continue;
      const before = holesBefore.get(hole.id);
      const x = before && before.line === line ? blend(before.x, hole.x, alpha) : hole.x;
      place(element, x, platform.y);
    }
  });

  // Hazards
  for (const hazard of current.hazards) {
    const element = elements.hazards.get(hazard.id);
    if (!element) continue;
    const before = previous.hazards.find((h) => h.id === hazard.id);
    const x = before && before.line === hazard.line ? blend(before.x, hazard.x, alpha) : hazard.x;
    place(element, x, hazardY(hazard, current.platforms));
    setData(element, 'direction', hazard.speed < 0 ? 'left' : 'right');
  }
}

/** Draws other players at `time` (server clock, slightly in the past), blended. */
export function renderRemotes(
  sync: PlayerSynchronizer,
  time: number,
  elements: SceneElements,
): void {
  for (const [id, element] of elements.remotes) {
    const sample = sync.sample(id, time);
    if (!sample) continue;
    place(element, sample.x, sample.y);
    setData(element, 'anim', sample.anim);
    setData(element, 'direction', sample.direction);
    setData(element, 'safe', String(sample.safe));
  }
}

/** The low-frequency part of the state that React renders (HUD, overlays, entity lists). */
export interface SceneSummary {
  phase: GameState['phase'];
  level: number;
  score: number;
  lives: number;
  holeIds: string[];
  hazards: Array<{ id: string; kind: number }>;
  /** Whole seconds until the level starts (shared games' countdown / level pause). */
  secondsToStart: number;
  /** Changes whenever anything above changes; cheap to compare every frame. */
  key: string;
}

export function summarize(state: GameState, playerId: string): SceneSummary {
  const player = state.players.find((p) => p.id === playerId);
  const holeIds = state.platforms
    .flatMap((platform) => platform.holes.map((hole) => hole.id))
    .sort();
  const hazards = state.hazards.map((hazard) => ({ id: hazard.id, kind: hazard.kind }));
  const score = player?.score ?? 0;
  const lives = player?.lives ?? 0;
  const secondsToStart = Math.max(0, Math.ceil((state.levelStartTick - state.worldTick) / 60));
  const key = [
    secondsToStart,
    state.phase,
    state.currentLevel,
    score,
    lives,
    holeIds.join(','),
    hazards.map((h) => h.id).join(','),
  ].join('|');
  return {
    phase: state.phase,
    level: state.currentLevel,
    score,
    lives,
    holeIds,
    hazards,
    secondsToStart,
    key,
  };
}
