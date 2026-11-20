import { DDPRateLimiter } from 'meteor/ddp-rate-limiter';
import { GameMethod } from '../api/game/live.ts';
import { RoomMethod } from '../api/rooms/methods.ts';
import { SaveMethod } from '../api/saves/saves.ts';
import { ScoreMethod } from '../api/scores/scores.ts';

/**
 * Basic abuse protection: per connection, limit how fast rooms and guest accounts can be
 * created and how often the other room methods can be called.
 */
DDPRateLimiter.addRule(
  { type: 'method', name: 'login', connectionId: () => true },
  10, // logins (includes creating guests and resuming)
  60_000,
);

DDPRateLimiter.addRule(
  { type: 'method', name: RoomMethod.create, connectionId: () => true },
  5,
  10_000,
);

DDPRateLimiter.addRule(
  {
    type: 'method',
    name: (name: string) =>
      (
        [
          RoomMethod.join,
          RoomMethod.leave,
          RoomMethod.start,
          RoomMethod.finish,
          RoomMethod.setName,
        ] as string[]
      ).includes(name),
    connectionId: () => true,
  },
  20,
  10_000,
);

// Live gameplay: ~15 position updates per second per player, plus headroom.
DDPRateLimiter.addRule(
  { type: 'method', name: GameMethod.update, connectionId: () => true },
  40,
  1_000,
);

DDPRateLimiter.addRule(
  {
    type: 'method',
    name: (name: string) => name === GameMethod.report || name === GameMethod.time,
    connectionId: () => true,
  },
  30,
  1_000,
);

DDPRateLimiter.addRule(
  { type: 'method', name: ScoreMethod.submitSolo, connectionId: () => true },
  3,
  10_000,
);

DDPRateLimiter.addRule(
  {
    type: 'method',
    name: (name: string) => (Object.values(SaveMethod) as string[]).includes(name),
    connectionId: () => true,
  },
  10,
  10_000,
);
