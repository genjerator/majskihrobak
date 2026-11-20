import type { Ref } from 'react';

interface HoleProps {
  ref: Ref<HTMLDivElement>;
  width: number;
  height: number;
}

/**
 * A hole: a patch of background colour over its line. Positioned every frame by the
 * renderer through the ref, so sliding never re-renders React.
 */
export default function Hole({ ref, width, height }: HoleProps) {
  return <div ref={ref} className="hole" style={{ width, height }} />;
}
