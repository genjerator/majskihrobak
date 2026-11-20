import { useState } from 'react';
import { GAME_TITLE } from '../../app/branding.ts';
import BugIllustration from './BugIllustration.tsx';
import { introDismissed, rememberSkip } from './introPreference.ts';

interface IntroProps {
  onContinue: () => void;
}

/** First screen: the illustrated hero and his mission. */
export default function Intro({ onContinue }: IntroProps) {
  const [dontShow, setDontShow] = useState(introDismissed);

  function onStart(): void {
    rememberSkip(dontShow);
    onContinue();
  }

  return (
    <div className="intro">
      <BugIllustration />
      <h1 className="intro__title">{GAME_TITLE}</h1>
      <p className="intro__mission">
        After years underground as a grub, {GAME_TITLE} has woken up. It's spring, and he has one
        mission: <strong>climb up</strong> through the gaps, line by line, all the way to the top —
        and <strong>find a partner to mate</strong>.
      </p>
      <p className="intro__controls muted">
        <span>
          <kbd>←</kbd> <kbd>→</kbd> walk
        </span>
        <span>
          <kbd>Space</kbd> jump
        </span>
      </p>
      <button className="button button--primary intro__start" onClick={onStart} autoFocus>
        Continue
      </button>
      <label className="checkbox">
        <input type="checkbox" checked={dontShow} onChange={(e) => setDontShow(e.target.checked)} />
        Don't show this again
      </label>
    </div>
  );
}
