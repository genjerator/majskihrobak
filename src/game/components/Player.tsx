import type { Ref } from 'react';
import PlayerSprite from './PlayerSprite.tsx';
import type { Player as PlayerState } from '../engine/types.ts';
import { playerAnimation } from './playerAnimation.ts';

interface PlayerProps {
  ref: Ref<HTMLDivElement>;
  /** Initial state; after mount the game loop moves the element directly. */
  player: PlayerState;
  /** Other players render semi-transparent (spec §5.3). */
  remote?: boolean;
}

/**
 * A character. React renders it once; position, facing and animation are then updated
 * by the game loop through the ref (spec §7.3), so moving never re-renders React.
 */
export default function Player({ ref, player, remote = false }: PlayerProps) {
  return (
    <div
      ref={ref}
      className={remote ? 'player player--remote' : 'player'}
      data-direction={player.direction}
      data-anim={playerAnimation(player)}
      style={{
        width: player.width,
        height: player.height,
        transform: `translate3d(${player.x}px, ${player.y}px, 0)`,
      }}
    >
      <PlayerSprite />
    </div>
  );
}
