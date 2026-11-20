import { GAME_TITLE } from '../app/branding.ts';
import SavePanel from './components/SavePanel.tsx';
import type { SceneSummary } from './render/renderScene.ts';

interface GameHUDProps {
  summary: SceneSummary;
  paused: boolean;
  totalLevels: number;
  /** Set in room games: the server drives the flow, so the screens differ. */
  shared?: { completedBy?: string };
  /** Solo: save the game, returning the link to continue it. */
  onSave?: () => Promise<string>;
}

function pad(value: number, digits: number): string {
  return String(value).padStart(digits, '0');
}

function Controls() {
  return (
    <p className="overlay__controls">
      <span>
        <kbd>←</kbd> <kbd>→</kbd> walk
      </span>
      <span>
        <kbd>Space</kbd> jump
      </span>
      <span>
        <kbd>Esc</kbd> pause
      </span>
    </p>
  );
}

/** Score bar along the bottom of the world, plus the full-screen overlays. */
export default function GameHUD({ summary, paused, totalLevels, shared, onSave }: GameHUDProps) {
  const { phase, level, score, lives, secondsToStart } = summary;

  return (
    <>
      <div className="hud">
        <span className="hud__item">
          <span className="hud__label">Score</span> {pad(score, 6)}
        </span>
        <span className="hud__item">
          <span className="hud__label">Level</span> {pad(level, 2)}
        </span>
        <span className="hud__item hud__lives" aria-label={`${lives} lives`}>
          <span className="hud__label">Lives</span>
          {Array.from({ length: Math.max(lives, 0) }, (_, i) => (
            <span key={i} className="hud__life" />
          ))}
        </span>
      </div>

      {phase === 'ready' && (
        <div className="overlay">
          <p className="overlay__title">{GAME_TITLE}</p>
          <p>Climb through the holes to the top line.</p>
          <Controls />
          <p className="overlay__prompt">
            Press <kbd>Space</kbd> to start
          </p>
        </div>
      )}

      {phase === 'countdown' && (
        <div className="overlay overlay--light">
          <p className="overlay__title">Get ready</p>
          <p className="overlay__count">{secondsToStart || 'Go!'}</p>
          <Controls />
        </div>
      )}

      {shared && phase === 'levelComplete' && (
        <div className="overlay overlay--light">
          <p className="overlay__title">Level {level - 1} complete</p>
          <p>
            Level {level} starts in {secondsToStart}
          </p>
        </div>
      )}

      {shared && phase === 'won' && (
        <div className="banner">All {totalLevels} levels cleared — watching the others</div>
      )}

      {shared && phase === 'playing' && lives <= 0 && (
        <div className="banner">You're out — watching the others</div>
      )}

      {!shared && phase === 'levelComplete' && (
        <div className="overlay overlay--light">
          <p className="overlay__title">Level {level} complete</p>
          <p>
            Next: level {level + 1} — {level} {level === 1 ? 'hazard' : 'hazards'}
          </p>
        </div>
      )}

      {!shared && phase === 'gameOver' && (
        <div className="overlay">
          <p className="overlay__title">Game over</p>
          <p>
            Score {score} · reached level {level}
          </p>
          <p className="overlay__prompt">
            Press <kbd>Space</kbd> to play again
          </p>
        </div>
      )}

      {!shared && phase === 'won' && (
        <div className="overlay">
          <p className="overlay__title">You made it!</p>
          <p>
            All {totalLevels} levels cleared · score {score}
          </p>
          <p className="overlay__prompt">
            Press <kbd>Space</kbd> to play again
          </p>
        </div>
      )}

      {paused && (
        <div className="overlay">
          <p className="overlay__title">Paused</p>
          {onSave && <SavePanel onSave={onSave} />}
          <p className="overlay__prompt">
            Press <kbd>Esc</kbd> to continue
          </p>
        </div>
      )}
    </>
  );
}
