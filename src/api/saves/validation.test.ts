import { describe, expect, it } from 'vitest';
import { GameEngine } from '../../game/engine/GameEngine.ts';
import { NO_INPUT } from '../../game/engine/types.ts';
import { parseSavedState } from './validation.ts';

function playedState() {
  const engine = new GameEngine({ seed: 3 });
  engine.addPlayer('local', 'Майски хробак');
  engine.start();
  for (let i = 0; i < 120; i++) engine.step({ local: { ...NO_INPUT, right: i < 60 } });
  return engine.getState();
}

describe('parseSavedState', () => {
  it('accepts a real engine state, including after a JSON round trip', () => {
    const state = playedState();
    expect(parseSavedState(state)).toBe(state);
    expect(parseSavedState(JSON.parse(JSON.stringify(state)))).not.toBeNull();
  });

  it('a restored state continues exactly like the original', () => {
    const original = new GameEngine({ seed: 3 });
    original.addPlayer('local', 'x');
    original.start();
    for (let i = 0; i < 200; i++) original.step({ local: { ...NO_INPUT, jump: i % 50 === 0 } });

    const restored = new GameEngine();
    restored.loadState(JSON.parse(JSON.stringify(original.getState())));
    for (let i = 0; i < 300; i++) {
      const input = { local: { ...NO_INPUT, right: i % 90 < 30, jump: i % 37 === 0 } };
      original.step(input);
      restored.step(input);
    }
    expect(restored.getState()).toEqual(original.getState());
  });

  it.each([
    ['finished games', (s: Record<string, unknown>) => ({ ...s, phase: 'gameOver' })],
    [
      'no lives left',
      (s: Record<string, unknown>) => ({
        ...s,
        players: [{ ...(s.players as object[])[0], lives: 0 }],
      }),
    ],
    [
      'two players',
      (s: Record<string, unknown>) => ({
        ...s,
        players: [...(s.players as object[]), ...(s.players as object[])],
      }),
    ],
    ['bad level', (s: Record<string, unknown>) => ({ ...s, currentLevel: 99 })],
    ['missing numbers', (s: Record<string, unknown>) => ({ ...s, rng: 'x' })],
    ['wrong line count', (s: Record<string, unknown>) => ({ ...s, platforms: [] })],
    ['huge payload', (s: Record<string, unknown>) => ({ ...s, junk: 'x'.repeat(70_000) })],
  ])('rejects %s', (_, mutate) => {
    const state = JSON.parse(JSON.stringify(playedState())) as Record<string, unknown>;
    expect(parseSavedState(mutate(state))).toBeNull();
  });

  it('rejects non-objects', () => {
    expect(parseSavedState('hello')).toBeNull();
    expect(parseSavedState(null)).toBeNull();
  });
});
