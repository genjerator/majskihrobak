import { useState } from 'react';
import Intro from '../components/Intro/Intro.tsx';
import { introDismissed } from '../components/Intro/introPreference.ts';
import Lobby from '../components/Lobby/Lobby.tsx';
import Room from '../components/Room/Room.tsx';
import Game from '../game/Game.tsx';
import { navigate, useRoute } from './router.ts';
import { useGuest } from './useGuest.ts';

/** Top-level screens: intro, lobby, solo game, and multiplayer room. */
export default function App() {
  const route = useRoute();
  const guest = useGuest();
  // The intro shows once per visit on the lobby, unless "don't show again" was ticked.
  const [showIntro, setShowIntro] = useState(() => !introDismissed());

  if (route.name === 'lobby' && showIntro) {
    return (
      <main className="app app--center">
        <Intro onContinue={() => setShowIntro(false)} />
      </main>
    );
  }

  if (route.name === 'solo') {
    // A saved-game link needs the login (to load from the server); a fresh game doesn't.
    if (route.saveId && guest.pending) {
      return (
        <main className="app app--center">
          <p className="muted">Connecting…</p>
        </main>
      );
    }
    return (
      <main className="app app--game">
        <header className="topbar">
          <button className="link-button" onClick={() => navigate('/')}>
            ← Lobby
          </button>
          <span className="topbar__title">{route.saveId ? 'Saved game' : 'Solo game'}</span>
          <span className="muted topbar__note">Esc: pause · save</span>
        </header>
        <Game
          key={route.saveId ?? `new-${route.hazards ?? 0}`}
          saveId={route.saveId}
          startHazards={route.hazards}
        />
      </main>
    );
  }

  if (guest.pending) {
    return (
      <main className="app app--center">
        <p className="muted">Connecting…</p>
      </main>
    );
  }

  return (
    <main className="app">
      {route.name === 'room' ? (
        <Room key={route.roomId} roomId={route.roomId} userId={guest.userId!} />
      ) : (
        <Lobby name={guest.name} userId={guest.userId!} onShowIntro={() => setShowIntro(true)} />
      )}
    </main>
  );
}
