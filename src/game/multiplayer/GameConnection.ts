import { Meteor } from 'meteor/meteor';
import { Mongo } from 'meteor/mongo';
import {
  GameMethod,
  GamePublication,
  LiveCollection,
  type GameReport,
  INTERPOLATION_DELAY_MS,
  type LivePlayer,
  type LiveWorld,
  type PlayerUpdate,
  UPDATE_INTERVAL_MS,
  worldTickAt,
} from '../../api/game/live.ts';
import { playerAnimation } from '../components/playerAnimation.ts';
import type { Player, SharedWorld, StepEvent } from '../engine/types.ts';
import { ClockSync } from './ClockSync.ts';
import { PlayerSynchronizer } from './PlayerSynchronizer.ts';

/** Client-side views of the `game.live` publication (no MongoDB behind them). */
const LiveWorlds = new Mongo.Collection<LiveWorld>(LiveCollection.world);
const LivePlayers = new Mongo.Collection<LivePlayer>(LiveCollection.players);

/** What the HUD needs to know about another player. */
export interface RosterEntry {
  id: string;
  name: string;
  color: number;
  score: number;
  lives: number;
  /** Each player is on their own level; only players on yours are drawn. */
  level: number;
  finished: boolean;
}

export interface GameConnectionHandlers {
  /** The shared world changed (level start, new hole…). */
  onWorld(world: SharedWorld): void;
  /** Other players joined/left or their name, colour, score or lives changed. */
  onRoster(roster: RosterEntry[]): void;
}

const CLOCK_SAMPLES = 5;
const CLOCK_RESYNC_MS = 10_000;

function toUpdate(player: Player): PlayerUpdate {
  return {
    x: Math.round(player.x * 10) / 10,
    y: Math.round(player.y * 10) / 10,
    direction: player.direction,
    anim: playerAnimation(player),
    line: player.line,
    score: player.score,
    lives: player.lives,
    safe: player.safeTime > 0 && player.stunTime <= 0,
  };
}

function toReport(event: StepEvent): GameReport | null {
  switch (event.type) {
    case 'climbed':
      return { type: 'climbed', line: event.line };
    case 'reachedTop':
      return { type: 'reachedTop' };
    case 'lostLife':
      return event.lives <= 0 ? { type: 'out' } : null;
    default:
      return null;
  }
}

/**
 * The client end of a live room game (spec §7 `multiplayer/GameConnection`): syncs the
 * clock with the server, receives the shared world and other players, and sends our own
 * player's state (~15×/s) and events.
 */
export class GameConnection {
  readonly synchronizer = new PlayerSynchronizer();
  private readonly clock = new ClockSync();
  private readonly roomId: string;
  private readonly userId: string;
  private readonly handlers: GameConnectionHandlers;
  private t0: number | null = null;
  private lastSentAt = 0;
  private rosterKey = '';
  private readonly roster = new Map<string, RosterEntry>();
  private stopped = false;
  private cleanups: Array<() => void> = [];

  constructor(roomId: string, userId: string, handlers: GameConnectionHandlers) {
    this.roomId = roomId;
    this.userId = userId;
    this.handlers = handlers;
  }

  start(): void {
    this.stopped = false;
    void this.syncClock(CLOCK_SAMPLES);
    const timer = setInterval(() => void this.syncClock(1), CLOCK_RESYNC_MS);
    this.cleanups.push(() => clearInterval(timer));

    const subscription = Meteor.subscribe(GamePublication.live, this.roomId);
    this.cleanups.push(() => subscription.stop());

    const world = LiveWorlds.find({ _id: this.roomId }).observe({
      added: (doc) => this.receiveWorld(doc),
      changed: (doc) => this.receiveWorld(doc),
    });
    const players = LivePlayers.find({ roomId: this.roomId }).observe({
      added: (doc) => this.receivePlayer(doc),
      changed: (doc) => this.receivePlayer(doc),
      removed: (doc) => {
        this.synchronizer.remove(doc._id);
        this.roster.delete(doc._id);
        this.emitRoster();
      },
    });
    this.cleanups.push(
      () => world.stop(),
      () => players.stop(),
    );
  }

  stop(): void {
    this.stopped = true;
    for (const cleanup of this.cleanups) cleanup();
    this.cleanups = [];
  }

  /** Current tick of the shared world clock, or null until clock and world are known. */
  worldTick(): number | null {
    if (this.t0 === null || !this.clock.isSynced()) return null;
    return worldTickAt(this.clock.serverNow(Date.now()), this.t0);
  }

  /** Server time at which remote players should be drawn (slightly in the past). */
  renderTime(): number {
    return this.clock.serverNow(Date.now()) - INTERPOLATION_DELAY_MS;
  }

  /** Sends our player's state, at most every UPDATE_INTERVAL_MS. */
  sendUpdate(player: Player): void {
    const now = performance.now();
    if (now - this.lastSentAt < UPDATE_INTERVAL_MS) return;
    this.lastSentAt = now;
    Meteor.callAsync(GameMethod.update, this.roomId, toUpdate(player)).catch(() => {});
  }

  report(event: StepEvent): void {
    const report = toReport(event);
    if (report) Meteor.callAsync(GameMethod.report, this.roomId, report).catch(() => {});
  }

  private async syncClock(samples: number): Promise<void> {
    for (let i = 0; i < samples && !this.stopped; i++) {
      const sentAt = Date.now();
      try {
        const serverTime = (await Meteor.callAsync(GameMethod.time)) as number;
        this.clock.addSample(sentAt, serverTime, Date.now());
      } catch {
        // Offline for a moment; the next resync will catch up.
      }
    }
  }

  private receiveWorld(doc: LiveWorld): void {
    this.t0 = doc.t0;
    this.handlers.onWorld(doc.world);
  }

  private receivePlayer(doc: LivePlayer): void {
    if (doc._id === this.userId) return; // we simulate ourselves
    this.synchronizer.push(doc._id, {
      t: doc.t,
      x: doc.x,
      y: doc.y,
      direction: doc.direction,
      anim: doc.anim,
      safe: doc.safe,
    });
    this.roster.set(doc._id, {
      id: doc._id,
      name: doc.name,
      color: doc.color,
      score: doc.score,
      lives: doc.lives,
      level: doc.level,
      finished: doc.finished,
    });
    this.emitRoster();
  }

  private emitRoster(): void {
    const entries = [...this.roster.values()].sort((a, b) => a.color - b.color);
    const key = entries
      .map((e) => `${e.id}:${e.name}:${e.color}:${e.score}:${e.lives}:${e.level}:${e.finished}`)
      .join('|');
    if (key === this.rosterKey) return;
    this.rosterKey = key;
    this.handlers.onRoster(entries);
  }
}
