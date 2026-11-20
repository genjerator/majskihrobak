import type { Player } from '../engine/types.ts';

export type PlayerAnimation = 'idle' | 'walk' | 'jump' | 'fall' | 'stun';

/** Which CSS pose/animation (`data-anim`) a player should show. */
export function playerAnimation(player: Player): PlayerAnimation {
  if (player.stunTime > 0) return 'stun';
  if (player.isJumping) return 'jump';
  if (!player.isGrounded) return 'fall';
  return player.velocityX !== 0 ? 'walk' : 'idle';
}
