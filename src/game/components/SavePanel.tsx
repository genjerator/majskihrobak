import { useState } from 'react';

interface SavePanelProps {
  /** Saves the game and returns the link to continue it. */
  onSave: () => Promise<string>;
}

/** In the pause screen: save the game and show / copy the link to continue later. */
export default function SavePanel({ onSave }: SavePanelProps) {
  const [state, setState] = useState<
    | { kind: 'idle' }
    | { kind: 'saving' }
    | { kind: 'saved'; url: string; copied: boolean }
    | { kind: 'error'; message: string }
  >({ kind: 'idle' });

  async function save(): Promise<void> {
    setState({ kind: 'saving' });
    try {
      setState({ kind: 'saved', url: await onSave(), copied: false });
    } catch (e) {
      setState({ kind: 'error', message: e instanceof Error ? e.message : 'Could not save.' });
    }
  }

  async function copy(url: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(url);
      setState({ kind: 'saved', url, copied: true });
    } catch {
      window.prompt('Copy this link', url);
    }
  }

  return (
    <div className="save-panel">
      {state.kind !== 'saved' && (
        <button
          className="button button--primary"
          disabled={state.kind === 'saving'}
          onClick={() => void save()}
        >
          {state.kind === 'saving' ? 'Saving…' : 'Save game'}
        </button>
      )}
      {state.kind === 'saved' && (
        <>
          <p className="save-panel__note">
            Saved — score and lives included. Continue any time with this link:
          </p>
          <div className="save-panel__link">
            <input
              className="input"
              readOnly
              value={state.url}
              onFocus={(e) => e.currentTarget.select()}
            />
            <button className="button button--small" onClick={() => void copy(state.url)}>
              {state.copied ? 'Copied!' : 'Copy'}
            </button>
          </div>
          <button className="link-button" onClick={() => void save()}>
            Save again
          </button>
        </>
      )}
      {state.kind === 'error' && <p className="error">{state.message}</p>}
    </div>
  );
}
