/**
 * Sound effects, ported from the original ZX Spectrum "Jumping Jack" (1983, Imagine
 * Software). The Spectrum stored no audio: each effect was the CPU toggling the beeper
 * (ROM 0x03B5) with a pitch/duration pair. Those constants were read from Chris Ward's
 * 2012 disassembly and re-synthesised as square-wave WAVs (see public/sounds/).
 *
 * The board is safe to construct anywhere: without Web Audio (server, tests) every method
 * is a no-op, so callers never need to guard. The AudioContext is created lazily and
 * re-created if it was closed, so a React StrictMode unmount/remount (which disposes it)
 * can't leave the board permanently silent.
 */
import type { StepEvent } from '../engine/types.ts';

export type SoundName = 'good_jump' | 'fall' | 'bad_jump' | 'hit_squawk' | 'stunned' | 'running';

const SOUND_FILES: Readonly<Record<SoundName, string>> = Object.freeze({
  good_jump: '/sounds/good_jump.wav', // a successful jump up through a hole
  fall: '/sounds/fall.wav', // dropping back down through a hole
  bad_jump: '/sounds/bad_jump.wav', // jumping into a solid line (head bump)
  hit_squawk: '/sounds/hit_squawk.wav', // touching a hazard
  stunned: '/sounds/stunned.wav', // dazed warble (available; not wired by default)
  running: '/sounds/running.wav', // footsteps, looped while the player walks
});

/**
 * How many back-to-back repeats each effect plays. The single ~0.35 s clips are too short
 * for the actions they accompany, so they loop to fill them: a fall and a head bump each
 * sustain for 7 repeats (~2.5 s). Omitted sounds play once — a hazard hit is a single squawk.
 */
const SOUND_REPEATS: Readonly<Partial<Record<SoundName, number>>> = Object.freeze({
  fall: 7,
  bad_jump: 7,
});

/** Which clip, if any, a game event should play for the player it happened to. */
export function soundForEvent(event: StepEvent): SoundName | null {
  switch (event.type) {
    case 'climbed':
      return 'good_jump';
    case 'fell':
      return 'fall';
    case 'headBump':
      return 'bad_jump';
    case 'hazardHit':
      return 'hit_squawk';
    default:
      // reachedTop fires alongside climbed, lostLife alongside fell — no extra sound.
      return null;
  }
}

function pickAudioContext(): typeof AudioContext | undefined {
  if (typeof window === 'undefined') return undefined;
  const withWebkit = window as unknown as { webkitAudioContext?: typeof AudioContext };
  return window.AudioContext ?? withWebkit.webkitAudioContext;
}

export class SoundBoard {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  // Decoded once and reused; AudioBuffers are not bound to a single context, so they
  // keep working even after the context is re-created.
  private readonly buffers = new Map<SoundName, AudioBuffer>();
  private readonly loops = new Map<SoundName, AudioBufferSourceNode>();
  private muted = false;
  private readonly volume: number;

  constructor(volume = 0.5) {
    this.volume = volume;
  }

  /** Get (or lazily build) a live audio context, replacing one that was closed. */
  private context(): AudioContext | null {
    if (this.ctx && this.ctx.state !== 'closed') return this.ctx;
    const Ctor = pickAudioContext();
    if (!Ctor) return null;
    const ctx = new Ctor();
    const master = ctx.createGain();
    master.gain.value = this.volume;
    master.connect(ctx.destination);
    this.ctx = ctx;
    this.master = master;
    return ctx;
  }

  /** Fetch and decode every clip once. Sound is optional, so failures stay silent. */
  async load(): Promise<void> {
    const ctx = this.context();
    if (!ctx) return;
    await Promise.all(
      (Object.keys(SOUND_FILES) as SoundName[]).map(async (name) => {
        if (this.buffers.has(name)) return;
        try {
          const response = await fetch(SOUND_FILES[name]);
          const data = await response.arrayBuffer();
          this.buffers.set(name, await ctx.decodeAudioData(data));
        } catch {
          /* a clip that won't load just never plays */
        }
      }),
    );
  }

  /** Browsers hold the context suspended until a user gesture; call this from one. */
  resume(): void {
    const ctx = this.context();
    if (ctx?.state === 'suspended') void ctx.resume();
  }

  play(name: SoundName): void {
    if (this.muted) return;
    const ctx = this.context();
    if (!ctx || !this.master) return;
    if (ctx.state === 'suspended') void ctx.resume();
    const buffer = this.buffers.get(name);
    if (!buffer) return;
    // Schedule the clip end-to-end so repeated effects (fall, head bump) sustain
    // seamlessly instead of restarting on a timer that could drift or overlap.
    const repeats = Math.max(1, SOUND_REPEATS[name] ?? 1);
    const start = ctx.currentTime;
    for (let i = 0; i < repeats; i++) {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(this.master);
      source.start(start + i * buffer.duration);
    }
  }

  /**
   * Starts or stops a clip that loops for as long as something lasts (footsteps while
   * walking). Safe to call every frame: it only acts when the state changes.
   */
  setLooping(name: SoundName, on: boolean): void {
    const current = this.loops.get(name);
    if (!on || this.muted) {
      if (current) {
        current.stop();
        this.loops.delete(name);
      }
      return;
    }
    if (current) return;
    const ctx = this.context();
    const buffer = this.buffers.get(name);
    if (!ctx || !this.master || !buffer) return;
    if (ctx.state === 'suspended') void ctx.resume();
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(this.master);
    source.start();
    this.loops.set(name, source);
  }

  /** Stops every looping clip. */
  stopLoops(): void {
    for (const source of this.loops.values()) source.stop();
    this.loops.clear();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) this.stopLoops();
  }

  isMuted(): boolean {
    return this.muted;
  }

  dispose(): void {
    this.loops.clear(); // closing the context silences them
    void this.ctx?.close();
    this.ctx = null;
    this.master = null;
  }
}
