import { describe, expect, it } from 'vitest';
import { parseRoute, roomPath } from './routes.ts';

describe('parseRoute', () => {
  it('maps paths to screens', () => {
    expect(parseRoute('/')).toEqual({ name: 'lobby' });
    expect(parseRoute('/solo')).toEqual({ name: 'solo' });
    expect(parseRoute('/room/K7QX2M')).toEqual({ name: 'room', roomId: 'K7QX2M' });
  });

  it('reads saved-game links', () => {
    expect(parseRoute('/solo/AbC123xyz789QWErty45')).toEqual({
      name: 'solo',
      saveId: 'AbC123xyz789QWErty45',
    });
    expect(parseRoute('/solo/bad!id')).toEqual({ name: 'solo' });
  });

  it('reads the starting hazard count from /soloN', () => {
    expect(parseRoute('/solo3')).toEqual({ name: 'solo', hazards: 3 });
    expect(parseRoute('/solo0/')).toEqual({ name: 'solo', hazards: 0 });
    expect(parseRoute('/solo12')).toEqual({ name: 'solo', hazards: 12 });
    expect(parseRoute('/solo123')).toEqual({ name: 'lobby' });
    expect(parseRoute('/solox')).toEqual({ name: 'lobby' });
  });

  it('normalises room codes from links', () => {
    expect(parseRoute('/room/k7qx2m/')).toEqual({ name: 'room', roomId: 'K7QX2M' });
  });

  it('falls back to the lobby for unknown paths', () => {
    expect(parseRoute('/nope')).toEqual({ name: 'lobby' });
    expect(parseRoute('/room/')).toEqual({ name: 'lobby' });
    expect(parseRoute('/room/%20')).toEqual({ name: 'lobby' });
  });

  it('round-trips roomPath', () => {
    expect(parseRoute(roomPath('ABC234'))).toEqual({ name: 'room', roomId: 'ABC234' });
  });
});
