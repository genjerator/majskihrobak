/**
 * Every hazard on a level gets its own colour: the first is yellow, the second red, and so
 * on, so a level with 3 hazards shows 3 different colours. There is one colour per possible
 * hazard (RULES.maxHazards = 12).
 *
 * A colour is a target hue plus a brightness lift for colours that would come out dull.
 * `hueRotation` turns a sprite's own colour (see hazardSprites.ts) into the target.
 */
export interface HazardColor {
  name: string;
  hue: number;
  brightness: number;
}

function color(name: string, hue: number, brightness = 1): HazardColor {
  return { name, hue, brightness };
}

export const HAZARD_COLORS: readonly HazardColor[] = Object.freeze([
  color('yellow', 55, 1.5),
  color('red', 0, 1.1),
  color('blue', 225, 1.1),
  color('green', 120, 1.3),
  color('orange', 30, 1.3),
  color('cyan', 185, 1.4),
  color('magenta', 290),
  color('pink', 330, 1.3),
  color('lime', 90, 1.4),
  color('sky', 205, 1.4),
  color('violet', 260, 1.2),
  color('teal', 165, 1.1),
]);

/** Colour of the `index`-th hazard on a level (0-based); repeats if there are more. */
export function hazardColor(index: number): HazardColor {
  const i = Math.max(0, Math.floor(index)) % HAZARD_COLORS.length;
  return HAZARD_COLORS[i]!;
}

/** CSS hue-rotate (degrees, 0–359) that turns a sprite of hue `spriteHue` into `target`. */
export function hueRotation(spriteHue: number, target: HazardColor): number {
  return (((target.hue - spriteHue) % 360) + 360) % 360;
}
