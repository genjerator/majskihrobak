import { MAX_FRAME_TIME, TIMESTEP } from './constants.ts';

/**
 * Source of animation frames. In the browser this wraps `requestAnimationFrame`;
 * it's injected so the loop has no browser dependency and can be driven by tests.
 */
export interface FrameScheduler {
  request(callback: (timeMs: number) => void): number;
  cancel(handle: number): void;
}

export interface GameLoopOptions {
  scheduler: FrameScheduler;
  /** Runs one fixed simulation step. */
  step: () => void;
  /**
   * Draws the current state. `alpha` (0–1) is how far real time has moved past the last
   * step toward the next one, for interpolating positions.
   */
  render: (alpha: number) => void;
  timestep?: number;
  maxFrameTime?: number;
}

/** Absorbs floating-point drift so a frame exactly one timestep long runs exactly one step. */
const DRIFT = 1e-9;

/**
 * Fixed-timestep loop with an accumulator (spec §7.2): the simulation always advances in
 * equal steps, however fast or slow the display refreshes.
 */
export class GameLoop {
  private readonly options: GameLoopOptions;
  private readonly timestep: number;
  private readonly maxFrameTime: number;
  private accumulator = 0;
  private lastTimeMs: number | null = null;
  private handle: number | null = null;
  private paused = false;

  constructor(options: GameLoopOptions) {
    this.options = options;
    this.timestep = options.timestep ?? TIMESTEP;
    this.maxFrameTime = options.maxFrameTime ?? MAX_FRAME_TIME;
  }

  start(): void {
    if (this.handle !== null) return;
    this.lastTimeMs = null;
    this.handle = this.options.scheduler.request(this.onFrame);
  }

  stop(): void {
    if (this.handle !== null) this.options.scheduler.cancel(this.handle);
    this.handle = null;
  }

  isRunning(): boolean {
    return this.handle !== null;
  }

  isPaused(): boolean {
    return this.paused;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    // Don't count paused time when resuming.
    this.accumulator = 0;
    this.lastTimeMs = null;
  }

  /**
   * Feeds `elapsedSeconds` of real time into the loop: runs as many fixed steps as fit,
   * then renders once. Returns the number of steps run.
   */
  advance(elapsedSeconds: number): number {
    if (this.paused) return 0;

    this.accumulator += Math.min(Math.max(elapsedSeconds, 0), this.maxFrameTime);
    let steps = 0;
    while (this.accumulator >= this.timestep - DRIFT) {
      this.options.step();
      this.accumulator -= this.timestep;
      steps++;
    }
    this.accumulator = Math.max(this.accumulator, 0);

    this.options.render(this.accumulator / this.timestep);
    return steps;
  }

  private onFrame = (timeMs: number): void => {
    const elapsed = this.lastTimeMs === null ? 0 : (timeMs - this.lastTimeMs) / 1000;
    this.lastTimeMs = timeMs;
    this.advance(elapsed);
    if (this.handle !== null) this.handle = this.options.scheduler.request(this.onFrame);
  };
}
