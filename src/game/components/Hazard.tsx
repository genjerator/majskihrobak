import type { CSSProperties, Ref } from 'react';
import { hueRotation, type HazardColor } from './hazardColor.ts';
import { hazardSprite } from './hazardSprites.ts';

interface HazardProps {
  ref: Ref<HTMLDivElement>;
  width: number;
  height: number;
  /** Which look (monster, snake, shooter); every level picks one at random. */
  kind: number;
  /** This hazard's colour; every hazard on a level has its own (see hazardColor.ts). */
  color: HazardColor;
}

/**
 * A hazard travelling along a line: a pixel-art sprite that alternates two walking frames,
 * drawn a bit larger than its hitbox (`width` × `height`), tinted to its colour and facing
 * the way it walks. Positioned every frame by the renderer through the ref.
 */
export default function Hazard({ ref, width, height, kind, color }: HazardProps) {
  const sprite = hazardSprite(kind);
  const style = {
    width,
    height,
    '--hazard-hue': `${hueRotation(sprite.hue, color)}deg`,
    '--hazard-brightness': color.brightness,
  } as CSSProperties;
  return (
    <div ref={ref} className="hazard" style={style} data-look={sprite.name}>
      <div className="hazard__body" style={{ backgroundImage: `url(${sprite.image})` }} />
    </div>
  );
}
