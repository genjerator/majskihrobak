import type { Ref } from 'react';

interface HazardProps {
  ref: Ref<HTMLDivElement>;
  kind: number;
  width: number;
  height: number;
}

/**
 * A hazard travelling along a line. Our own designs, one per `kind`; all drawn in CSS.
 * Positioned every frame by the renderer through the ref.
 */
export default function Hazard({ ref, kind, width, height }: HazardProps) {
  return (
    <div ref={ref} className={`hazard hazard--${kind}`} style={{ width, height }}>
      <div className="hazard__body" />
    </div>
  );
}
