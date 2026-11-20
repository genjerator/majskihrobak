import { memo } from 'react';
import type { Platform as PlatformState } from '../engine/types.ts';

interface PlatformProps {
  platform: PlatformState;
}

/**
 * A line, drawn as one full-width bar. Holes are separate elements painted over it in the
 * background colour (spec §3.3 allows either approach); that way holes can slide every
 * frame without React re-rendering the platforms. Memoised: renders once per level.
 */
function Platform({ platform }: PlatformProps) {
  return (
    <div
      className="platform"
      style={{
        left: platform.x,
        top: platform.y,
        width: platform.width,
        height: platform.height,
      }}
    />
  );
}

export default memo(Platform);
