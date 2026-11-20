import { Meteor } from 'meteor/meteor';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from '../src/app/App.tsx';
import '../src/styles/game.css';
import '../src/styles/lobby.css';
import '../src/styles/platform.css';
import '../src/styles/player.css';

Meteor.startup(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});
