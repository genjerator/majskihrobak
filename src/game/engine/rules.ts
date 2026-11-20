/**
 * Game rules settings (see the Game Rules note). Values marked ⚠️ there are uncertain
 * recollections of the original and are meant to be tuned here.
 */
export interface RulesConfig {
  /** Number of lines including the floor. */
  lineCount: number;
  /** Top edge of the floor line, px. */
  floorY: number;
  /** Vertical distance between lines, px. */
  lineSpacing: number;
  lineThickness: number;

  holeWidth: number;
  /** Hole sliding speed, px/s. */
  holeSpeed: number;
  initialHoles: number;
  maxHoles: number;
  /**
   * What happens when a hole slides off-screen: re-enter on the same line, or on the next
   * line (moving right → one line down, moving left → one line up, cycling).
   */
  holeWrap: 'next-line' | 'same-line';

  hazardWidth: number;
  hazardHeight: number;
  hazardSpeedMin: number;
  hazardSpeedMax: number;
  maxHazards: number;
  /** Number of different hazard looks the renderer has. */
  hazardKinds: number;

  stunHeadBump: number;
  stunFall: number;
  stunHazard: number;
  /** Protection from hazards after a hazard stun ends, s. */
  safeAfterHazard: number;

  startLives: number;
  levels: number;
  /** Points per line climbed, multiplied by the level number. */
  pointsPerJump: number;
  /** Bonus for completing a level, multiplied by the level number. */
  levelBonus: number;
  /** Pause between levels, s. */
  levelCompleteDelay: number;
}

export const RULES: Readonly<RulesConfig> = Object.freeze({
  lineCount: 8,
  floorY: 440,
  lineSpacing: 56,
  lineThickness: 8,

  holeWidth: 48,
  holeSpeed: 70,
  initialHoles: 2,
  maxHoles: 8,
  holeWrap: 'next-line',

  hazardWidth: 22,
  hazardHeight: 18,
  hazardSpeedMin: 45,
  hazardSpeedMax: 85,
  maxHazards: 12,
  hazardKinds: 4,

  stunHeadBump: 0.8,
  stunFall: 0.8,
  stunHazard: 1.0,
  safeAfterHazard: 0.6,

  startLives: 6,
  levels: 20,
  pointsPerJump: 5,
  levelBonus: 100,
  levelCompleteDelay: 2,
});
