import type { Ref } from 'react';

/** Hazard sprite sheet: two walking frames side by side, served from public/images. */
const HAZARD_IMAGE = '/images/hazard-monster-walk.png';

interface HazardProps {
  ref: Ref<HTMLDivElement>;
  width: number;
  height: number;
}

/**
 * A hazard travelling along a line: a pixel-art monster that alternates two walking frames,
 * drawn a bit larger than its hitbox (`width` × `height`) and facing the way it walks. Positioned every frame by the
 * renderer through the ref.
 */
export default function Hazard({ ref, width, height }: HazardProps) {
  return (
    <div ref={ref} className="hazard" style={{ width, height }}>
      <div className="hazard__body" style={{ backgroundImage: `url(${HAZARD_IMAGE})` }} />
    </div>
  );
}
