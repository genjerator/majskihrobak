import type { Ref } from 'react';
import PlayerSprite from './PlayerSprite.tsx';
import { PLAYER_SIZE } from '../engine/constants.ts';

interface RemotePlayerProps {
  ref: Ref<HTMLDivElement>;
  name: string;
  /** Seat colour, 0..PLAYER_COLOR_COUNT-1. */
  color: number;
}

/**
 * Another player in the room (spec §3.4, §5.3): the same figure as the local player,
 * semi-transparent and in their seat colour, with a name tag. Positioned every frame by
 * the renderer from interpolated network updates.
 */
export default function RemotePlayer({ ref, name, color }: RemotePlayerProps) {
  return (
    <div
      ref={ref}
      className="player player--remote"
      data-color={color}
      data-anim="idle"
      data-direction="right"
      style={{
        width: PLAYER_SIZE.width,
        height: PLAYER_SIZE.height,
        transform: 'translate3d(-999px, 0, 0)',
      }}
    >
      <span className="player__tag">{name}</span>
      <PlayerSprite />
    </div>
  );
}
