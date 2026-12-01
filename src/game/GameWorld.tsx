import { useEffect, useRef, useState, type ReactNode } from 'react';
import { WORLD } from './engine/constants.ts';

interface GameWorldProps {
  children?: ReactNode;
}

/**
 * Fixed 640×488 logical world (spec §3.1 had 640×480), scaled proportionally to fit the window (spec §3.1).
 * Children are positioned in world coordinates.
 */
export default function GameWorld({ children }: GameWorldProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const { width, height } = entry.contentRect;
      setScale(Math.min(width / WORLD.width, height / WORLD.height));
    });
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="game-frame" ref={frameRef}>
      <div
        className="game-world"
        style={{
          width: WORLD.width,
          height: WORLD.height,
          transform: `scale(${scale})`,
        }}
      >
        {children}
      </div>
    </div>
  );
}
