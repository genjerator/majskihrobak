import { describe, expect, it } from 'vitest';
import { PHYSICS, TIMESTEP, WORLD } from './constants.ts';

describe('engine constants', () => {
  it('uses the 640×480 logical world from the spec', () => {
    expect(WORLD).toEqual({ width: 640, height: 480 });
  });

  it('jumps upward against downward gravity', () => {
    expect(PHYSICS.jumpVelocity).toBeLessThan(0);
    expect(PHYSICS.gravity).toBeGreaterThan(0);
  });

  it('simulates at 60 Hz', () => {
    expect(TIMESTEP).toBeCloseTo(1 / 60);
  });
});
