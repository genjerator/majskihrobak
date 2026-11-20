import type { PlayerInput } from '../engine/types.ts';

/** Controls from spec §4.1, plus Enter to confirm on the start / end screens. */
const KEYS = {
  left: 'ArrowLeft',
  right: 'ArrowRight',
  jump: 'Space',
  pause: 'Escape',
  confirm: 'Enter',
} as const;

const GAME_KEYS = new Set<string>(Object.values(KEYS));

/**
 * One-off actions outside movement. `confirm` fires on Enter and on Space, so Space can
 * both jump during play and start / continue on screens; the game decides which applies.
 */
export type KeyboardAction = 'pause' | 'confirm';

/**
 * Tracks keyboard state and turns it into per-step `PlayerInput`.
 *
 * Left/right are "held" keys. Jump is latched on key press and handed to the next
 * simulation step by `consumeInput()`, so a quick tap is never lost on a frame that
 * runs zero steps, and holding Space doesn't auto-repeat jumps.
 */
export class KeyboardController {
  private readonly held = new Set<string>();
  private jumpQueued = false;
  private readonly target: Window;
  private readonly onAction?: (action: KeyboardAction) => void;

  constructor(target: Window, onAction?: (action: KeyboardAction) => void) {
    this.target = target;
    this.onAction = onAction;
  }

  attach(): void {
    this.target.addEventListener('keydown', this.onKeyDown);
    this.target.addEventListener('keyup', this.onKeyUp);
    this.target.addEventListener('blur', this.onBlur);
  }

  detach(): void {
    this.target.removeEventListener('keydown', this.onKeyDown);
    this.target.removeEventListener('keyup', this.onKeyUp);
    this.target.removeEventListener('blur', this.onBlur);
    this.reset();
  }

  /** Input for one simulation step. Clears the queued jump. */
  consumeInput(): PlayerInput {
    const input: PlayerInput = {
      left: this.held.has(KEYS.left),
      right: this.held.has(KEYS.right),
      jump: this.jumpQueued,
    };
    this.jumpQueued = false;
    return input;
  }

  /** Drops a queued jump, e.g. when Space was used to press "start". */
  clearQueuedJump(): void {
    this.jumpQueued = false;
  }

  private reset(): void {
    this.held.clear();
    this.jumpQueued = false;
  }

  private onKeyDown = (event: KeyboardEvent): void => {
    if (!GAME_KEYS.has(event.code)) return;
    event.preventDefault(); // stop arrows/space from scrolling the page
    if (event.repeat && event.code !== KEYS.left && event.code !== KEYS.right) return;

    switch (event.code) {
      case KEYS.pause:
        this.onAction?.('pause');
        return;
      case KEYS.confirm:
        this.onAction?.('confirm');
        return;
      case KEYS.jump:
        this.jumpQueued = true;
        this.onAction?.('confirm');
        break;
    }
    this.held.add(event.code);
  };

  private onKeyUp = (event: KeyboardEvent): void => {
    this.held.delete(event.code);
  };

  /** Releasing keys while the window is unfocused never fires keyup, so drop everything. */
  private onBlur = (): void => {
    this.reset();
  };
}
