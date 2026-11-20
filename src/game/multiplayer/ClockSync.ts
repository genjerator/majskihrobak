/**
 * Estimates the server clock from round trips (simplified NTP). Each sample is: when we
 * asked, what the server said, when the answer came back. Assuming the reply took half
 * the round trip, offset = server time + rtt/2 − receive time. The sample with the
 * shortest round trip among the recent ones is the most trustworthy.
 */
export class ClockSync {
  private readonly samples: Array<{ rtt: number; offset: number }> = [];
  private readonly window: number;

  constructor(window = 8) {
    this.window = window;
  }

  addSample(sentAt: number, serverTime: number, receivedAt: number): void {
    const rtt = Math.max(0, receivedAt - sentAt);
    this.samples.push({ rtt, offset: serverTime + rtt / 2 - receivedAt });
    if (this.samples.length > this.window) this.samples.shift();
  }

  isSynced(): boolean {
    return this.samples.length > 0;
  }

  /** Best estimate of (server clock − local clock), ms. */
  offset(): number {
    let best = this.samples[0];
    for (const sample of this.samples) if (best && sample.rtt < best.rtt) best = sample;
    return best?.offset ?? 0;
  }

  /** Round trip of the sample in use, ms (for display / debugging). */
  roundTrip(): number | null {
    if (!this.samples.length) return null;
    return Math.min(...this.samples.map((s) => s.rtt));
  }

  serverNow(localNow: number): number {
    return localNow + this.offset();
  }
}
