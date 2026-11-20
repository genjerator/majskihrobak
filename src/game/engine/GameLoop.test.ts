import { describe, expect, it, vi } from 'vitest';
import { GameEngine } from './GameEngine.ts';
import { GameLoop, type FrameScheduler } from './GameLoop.ts';
import { NO_INPUT, type Player, type PlayerInput } from './types.ts';

/** Scheduler that only runs frames when the test says so. */
function manualScheduler() {
  let pending: ((timeMs: number) => void) | null = null;
  const scheduler: FrameScheduler = {
    request: (callback) => {
      pending = callback;
      return 1;
    },
    cancel: () => {
      pending = null;
    },
  };
  const frame = (timeMs: number) => {
    const callback = pending;
    pending = null;
    callback?.(timeMs);
  };
  return { scheduler, frame };
}

const noopScheduler: FrameScheduler = { request: () => 0, cancel: () => {} };

describe('GameLoop.advance', () => {
  it('runs one step per timestep of elapsed time and carries the remainder', () => {
    const step = vi.fn();
    const render = vi.fn();
    const loop = new GameLoop({ scheduler: noopScheduler, step, render, timestep: 0.01 });

    expect(loop.advance(0.025)).toBe(2);
    expect(render).toHaveBeenLastCalledWith(expect.closeTo(0.5, 5));
    expect(loop.advance(0.005)).toBe(1); // 0.005 left over + 0.005
    expect(step).toHaveBeenCalledTimes(3);
  });

  it('caps a long frame so a stall does not cause a flood of steps', () => {
    const step = vi.fn();
    const loop = new GameLoop({
      scheduler: noopScheduler,
      step,
      render: () => {},
      timestep: 0.01,
      maxFrameTime: 0.1,
    });
    expect(loop.advance(5)).toBe(10);
  });

  it('does not step while paused, and ignores the paused time on resume', () => {
    const step = vi.fn();
    const loop = new GameLoop({ scheduler: noopScheduler, step, render: () => {}, timestep: 0.01 });
    loop.advance(0.005);
    loop.setPaused(true);
    expect(loop.advance(1)).toBe(0);
    loop.setPaused(false);
    expect(loop.advance(0.005)).toBe(0); // the earlier 0.005 was discarded
    expect(step).not.toHaveBeenCalled();
  });
});

describe('GameLoop with a scheduler', () => {
  it('measures time between frames and stops cleanly', () => {
    const { scheduler, frame } = manualScheduler();
    const step = vi.fn();
    const loop = new GameLoop({ scheduler, step, render: () => {}, timestep: 0.01 });

    loop.start();
    frame(1000); // first frame only sets the clock
    frame(1030); // 30 ms later → 3 steps
    expect(step).toHaveBeenCalledTimes(3);

    loop.stop();
    expect(loop.isRunning()).toBe(false);
    frame(2000);
    expect(step).toHaveBeenCalledTimes(3);
  });
});

describe('frame-rate independence (Phase 1 acceptance)', () => {
  /** Scripted input by simulation tick: run right, jump twice, run left. */
  const script = (tick: number): PlayerInput => ({
    left: tick >= 120,
    right: tick < 120,
    jump: tick === 10 || tick === 70,
  });

  /** Plays the script at a display refresh rate and records the player each tick. */
  function simulateAt(hz: number, seconds: number): Map<number, Player> {
    const engine = new GameEngine({ seed: 42 });
    engine.addPlayer('me', 'Me');
    engine.start();
    const byTick = new Map<number, Player>();

    const loop = new GameLoop({
      scheduler: noopScheduler,
      step: () => {
        engine.step({ me: script(engine.getState().tick) ?? NO_INPUT });
        byTick.set(engine.getState().tick, engine.getPlayer('me')!);
      },
      render: () => {},
    });

    const frames = Math.round(seconds * hz);
    for (let i = 0; i < frames; i++) loop.advance(1 / hz);
    return byTick;
  }

  it.each([30, 144, 240])('produces identical state at %i Hz as at 60 Hz', (hz) => {
    const reference = simulateAt(60, 4);
    const other = simulateAt(hz, 4);
    for (const tick of [30, 90, 150, 200]) {
      expect(other.get(tick)).toEqual(reference.get(tick));
    }
  });

  it.each([30, 60, 144, 240])('runs ~60 simulation steps per real second at %i Hz', (hz) => {
    const ticks = simulateAt(hz, 2).size;
    expect(ticks).toBeGreaterThanOrEqual(119);
    expect(ticks).toBeLessThanOrEqual(121);
  });
});
