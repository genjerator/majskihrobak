import type { PlayerAnimationName } from '../../api/game/live.ts';
import type { Direction } from '../engine/types.ts';

/** One received position of a remote player, stamped with server time. */
export interface RemoteSnapshot {
  t: number;
  x: number;
  y: number;
  direction: Direction;
  anim: PlayerAnimationName;
  safe: boolean;
}

/** Moves bigger than this between two updates are screen wraps / respawns: don't blend. */
const MAX_BLEND_DISTANCE = 100;
/** Keep this much history per player, ms. */
const HISTORY_MS = 1000;

/**
 * Buffers remote player updates and samples them at a time slightly in the past, so there
 * are always two updates to blend between (spec §5.3: interpolate remote positions).
 * Updates arrive ~15× per second; rendering happens at the display's refresh rate.
 */
export class PlayerSynchronizer {
  private readonly buffers = new Map<string, RemoteSnapshot[]>();

  push(id: string, snapshot: RemoteSnapshot): void {
    const buffer = this.buffers.get(id) ?? [];
    const last = buffer[buffer.length - 1];
    if (last && snapshot.t <= last.t) return; // duplicate or out of order
    buffer.push(snapshot);
    while (buffer.length > 2 && buffer[0]!.t < snapshot.t - HISTORY_MS) buffer.shift();
    this.buffers.set(id, buffer);
  }

  remove(id: string): void {
    this.buffers.delete(id);
  }

  ids(): string[] {
    return [...this.buffers.keys()];
  }

  /** Where player `id` was at server time `time`, blended between the updates around it. */
  sample(id: string, time: number): RemoteSnapshot | undefined {
    const buffer = this.buffers.get(id);
    if (!buffer?.length) return undefined;
    const first = buffer[0]!;
    const last = buffer[buffer.length - 1]!;
    if (time <= first.t) return first;
    if (time >= last.t) return last; // no newer data yet: hold the last known position

    let i = 0;
    while (buffer[i + 1]!.t <= time) i++;
    const a = buffer[i]!;
    const b = buffer[i + 1]!;
    const alpha = (time - a.t) / (b.t - a.t);
    const near = alpha < 0.5 ? a : b;
    const jumped =
      Math.abs(b.x - a.x) > MAX_BLEND_DISTANCE || Math.abs(b.y - a.y) > MAX_BLEND_DISTANCE;
    return {
      ...near,
      t: time,
      x: jumped ? near.x : a.x + (b.x - a.x) * alpha,
      y: jumped ? near.y : a.y + (b.y - a.y) * alpha,
    };
  }
}
