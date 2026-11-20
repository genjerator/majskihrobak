import { describe, expect, it } from 'vitest';
import {
  finishError,
  generateRoomCode,
  joinError,
  MAX_PLAYERS,
  normalizeRoomCode,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  sanitizeName,
  settleRoom,
  startError,
} from './roomRules.ts';
import type { GameRoom } from './types.ts';

function room(overrides: Partial<GameRoom> = {}): GameRoom {
  return {
    _id: 'ABCDEF',
    hostId: 'host',
    status: 'waiting',
    playerIds: ['host'],
    createdAt: new Date(0),
    ...overrides,
  };
}

describe('room codes', () => {
  it('have the right length and only unambiguous characters', () => {
    let seed = 0.123;
    const random = () => (seed = (seed * 9301 + 0.49297) % 1);
    for (let i = 0; i < 50; i++) {
      const code = generateRoomCode(random);
      expect(code).toHaveLength(ROOM_CODE_LENGTH);
      expect([...code].every((c) => ROOM_CODE_ALPHABET.includes(c))).toBe(true);
    }
  });

  it('normalise pasted input', () => {
    expect(normalizeRoomCode(' k7q-x2m ')).toBe('K7QX2M');
  });
});

describe('sanitizeName', () => {
  it('trims and collapses whitespace', () => {
    expect(sanitizeName('  Ada   Lovelace ')).toBe('Ada Lovelace');
  });

  it('rejects empty and too-long names', () => {
    expect(sanitizeName('   ')).toBeNull();
    expect(sanitizeName('x'.repeat(17))).toBeNull();
  });
});

describe('joinError', () => {
  it('allows joining a waiting room with space', () => {
    expect(joinError(room(), 'guest')).toBeNull();
  });

  it('is fine for existing members, even mid-game (rejoin after reload)', () => {
    expect(
      joinError(room({ status: 'playing', playerIds: ['host', 'guest'] }), 'guest'),
    ).toBeNull();
  });

  it('rejects missing, full and in-game rooms', () => {
    expect(joinError(undefined, 'guest')).toBe('room-not-found');
    const full = Array.from({ length: MAX_PLAYERS }, (_, i) => `p${i}`);
    expect(joinError(room({ playerIds: full }), 'guest')).toBe('room-full');
    expect(joinError(room({ status: 'playing' }), 'guest')).toBe('room-in-game');
  });

  it('allows joining a finished room (for a rematch)', () => {
    expect(joinError(room({ status: 'finished' }), 'guest')).toBeNull();
  });
});

describe('startError / finishError', () => {
  it('only the host can start, and not twice', () => {
    const r = room({ playerIds: ['host', 'guest'] });
    expect(startError(r, 'host')).toBeNull();
    expect(startError(r, 'guest')).toBe('not-host');
    expect(startError(r, 'stranger')).toBe('not-in-room');
    expect(startError({ ...r, status: 'playing' }, 'host')).toBe('already-playing');
  });

  it('a finished room can be started again', () => {
    expect(startError(room({ status: 'finished' }), 'host')).toBeNull();
  });

  it('only the host can finish a running game', () => {
    const r = room({ status: 'playing', playerIds: ['host', 'guest'] });
    expect(finishError(r, 'host')).toBeNull();
    expect(finishError(r, 'guest')).toBe('not-host');
    expect(finishError({ ...r, status: 'waiting' }, 'host')).toBe('not-playing');
  });
});

describe('settleRoom (after players left)', () => {
  it('deletes the room when nobody is left', () => {
    expect(settleRoom({ playerIds: [], hostId: 'host' })).toEqual({ deleteRoom: true });
  });

  it('passes host to the longest-standing player when the host is gone', () => {
    expect(settleRoom({ playerIds: ['a', 'b'], hostId: 'host' })).toEqual({
      deleteRoom: false,
      hostId: 'a',
    });
  });

  it('keeps the host when they are still in the room', () => {
    expect(settleRoom({ playerIds: ['a', 'host'], hostId: 'host' })).toEqual({
      deleteRoom: false,
      hostId: 'host',
    });
  });
});
