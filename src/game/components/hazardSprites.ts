/**
 * The hazard looks (`Hazard.kind`); each level picks one at random. Every sheet in
 * public/images is 232×96: two 116×96 walking frames side by side, facing right (the
 * renderer mirrors them when walking left).
 *
 * `hue` is the sprite's own main colour (degrees), so hazardColor can tint any of them to
 * the same set of colours.
 */
export interface HazardSprite {
  name: string;
  image: string;
  hue: number;
}

export const HAZARD_SPRITES: readonly HazardSprite[] = Object.freeze([
  { name: 'monster', image: '/images/hazard-monster-walk.png', hue: 290 },
  { name: 'snake', image: '/images/hazard-snake-walk.png', hue: 120 },
  { name: 'shooter', image: '/images/hazard-shooter-walk.png', hue: 5 },
]);

/** The sprite for hazard look `kind`; unknown kinds (e.g. from old saves) wrap around. */
export function hazardSprite(kind: number): HazardSprite {
  const count = HAZARD_SPRITES.length;
  const i = ((Math.floor(kind) % count) + count) % count;
  return HAZARD_SPRITES[Number.isFinite(i) ? i : 0]!;
}
