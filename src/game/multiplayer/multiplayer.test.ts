import { describe, expect, it } from 'vitest';
import { ClockSync } from './ClockSync.ts';
import { PlayerSynchronizer, type RemoteSnapshot } from './PlayerSynchronizer.ts';

describe('ClockSync', () => {
  it('estimates the offset assuming a symmetric round trip', () => {
    const clock = new ClockSync();
    // Local clock is 5000 ms behind the server; the round trip took 40 ms.
    clock.addSample(1000, 6020, 1040);
    expect(clock.offset()).toBe(5000);
    expect(clock.serverNow(2000)).toBe(7000);
  });

  it('trusts the sample with the shortest round trip', () => {
    const clock = new ClockSync();
    clock.addSample(0, 5300, 400); // slow, skewed sample
    clock.addSample(1000, 6010, 1020); // fast sample → offset 5000
    expect(clock.offset()).toBe(5000);
    expect(clock.roundTrip()).toBe(20);
  });

  it('forgets old samples beyond its window', () => {
    const clock = new ClockSync(2);
    clock.addSample(0, 100, 0); // rtt 0, offset 100 — best, but about to fall out
    clock.addSample(0, 200, 10); // rtt 10, offset 200 + 5 − 10 = 195
    clock.addSample(0, 300, 10); // rtt 10, offset 295
    expect(clock.offset()).toBe(195); // the rtt-0 sample is gone; first of the ties wins
  });

  it('is not synced until it has a sample', () => {
    expect(new ClockSync().isSynced()).toBe(false);
  });
});

describe('PlayerSynchronizer', () => {
  const snap = (t: number, x: number, overrides: Partial<RemoteSnapshot> = {}): RemoteSnapshot => ({
    t,
    x,
    y: 100,
    direction: 'right',
    anim: 'walk',
    safe: false,
    ...overrides,
  });

  it('blends between the two updates around the requested time', () => {
    const sync = new PlayerSynchronizer();
    sync.push('a', snap(1000, 100));
    sync.push('a', snap(1100, 120));
    expect(sync.sample('a', 1050)!.x).toBeCloseTo(110);
  });

  it('holds the last position when asked about the future, and the first for the past', () => {
    const sync = new PlayerSynchronizer();
    sync.push('a', snap(1000, 100));
    sync.push('a', snap(1100, 120));
    expect(sync.sample('a', 5000)!.x).toBe(120);
    expect(sync.sample('a', 0)!.x).toBe(100);
  });

  it('snaps instead of sliding across the screen on a wrap', () => {
    const sync = new PlayerSynchronizer();
    sync.push('a', snap(1000, 630));
    sync.push('a', snap(1100, 2));
    expect(sync.sample('a', 1020)!.x).toBe(630);
    expect(sync.sample('a', 1080)!.x).toBe(2);
  });

  it('takes discrete fields (animation, facing) from the nearer update', () => {
    const sync = new PlayerSynchronizer();
    sync.push('a', snap(1000, 100, { anim: 'walk' }));
    sync.push('a', snap(1100, 100, { anim: 'jump', direction: 'left' }));
    expect(sync.sample('a', 1030)).toMatchObject({ anim: 'walk', direction: 'right' });
    expect(sync.sample('a', 1070)).toMatchObject({ anim: 'jump', direction: 'left' });
  });

  it('ignores out-of-order updates and drops old history', () => {
    const sync = new PlayerSynchronizer();
    sync.push('a', snap(1000, 100));
    sync.push('a', snap(900, 50));
    expect(sync.sample('a', 0)!.x).toBe(100);
    for (let t = 1100; t <= 4000; t += 100) sync.push('a', snap(t, t / 10));
    expect(sync.sample('a', 0)!.t).toBeGreaterThan(2000);
  });

  it('forgets removed players', () => {
    const sync = new PlayerSynchronizer();
    sync.push('a', snap(1000, 100));
    sync.remove('a');
    expect(sync.sample('a', 1000)).toBeUndefined();
    expect(sync.ids()).toEqual([]);
  });
});
