import { describe, expect, it } from 'vitest';
import { PHYSICS, TIMESTEP, WORLD } from './constants.ts';

describe('engine constants', () => {
  it('uses a 640×488 logical world: 8 lines above the floor, the top one at the screen edge', () => {
    expect(WORLD).toEqual({ width: 640, height: 488 });
  });

  it('jumps upward against downward gravity', () => {
    expect(PHYSICS.jumpVelocity).toBeLessThan(0);
    expect(PHYSICS.gravity).toBeGreaterThan(0);
  });

  it('simulates at 60 Hz', () => {
    expect(TIMESTEP).toBeCloseTo(1 / 60);
  });
});
