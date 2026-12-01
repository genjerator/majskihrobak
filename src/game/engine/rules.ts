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
  /** Hazards on level 1; every later level adds one more. */
  hazardsOnFirstLevel: number;
  maxHazards: number;
  /** Number of different hazard looks; a level's hazards take them in turn. */
  hazardKinds: number;

  stunHeadBump: number;
  stunFall: number;
  stunHazard: number;
  /** Protection from hazards after a hazard stun ends, s. */
  safeAfterHazard: number;

  startLives: number;
  levels: number;
  /** Points per line climbed, multiplied by (hazards on the level + 1). */
  pointsPerJump: number;
  /** Bonus for completing a level, multiplied by the level number. */
  levelBonus: number;
  /** Pause between levels, s. */
  levelCompleteDelay: number;
}

/**
 * How long a fall / head-bump / hazard stun lasts, s. Matched to the fall and head-bump
 * audio: the ~0.3536 s clip repeats 7× in SoundBoard, so Jack is frozen for the whole sound
 * (~2.48 s). The hazard squawk plays only once, but the hazard stun keeps the same length.
 */
const SOUND_STUN = 7 * 0.3536;

export const RULES: Readonly<RulesConfig> = Object.freeze({
  lineCount: 9,
  floorY: 448, // top line (index 8) lands at y = 0: the very top of the screen
  lineSpacing: 56,
  lineThickness: 8,

  holeWidth: 48,
  holeSpeed: 70,
  initialHoles: 2,
  maxHoles: 8,
  holeWrap: 'next-line',

  hazardWidth: 22,
  hazardHeight: 18,
  hazardSpeedMin: 70, // all movers share one speed: player walk, hole slide, hazard
  hazardSpeedMax: 70,
  hazardsOnFirstLevel: 0,
  maxHazards: 12,
  hazardKinds: 3, // monster, snake, shooter (see components/hazardSprites.ts)

  stunHeadBump: SOUND_STUN,
  stunFall: SOUND_STUN,
  stunHazard: SOUND_STUN,
  safeAfterHazard: 0.6,

  startLives: 6,
  levels: 20,
  pointsPerJump: 5,
  levelBonus: 100,
  levelCompleteDelay: 2,
});
