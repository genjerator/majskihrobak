import { MAX_PLAYERS } from '../../api/rooms/roomRules.ts';
import type { GamePlayer } from '../../api/rooms/types.ts';

interface PlayerListProps {
  players: GamePlayer[];
  hostId: string;
  userId: string;
}

/** Players in a room with host badge and live online status. */
export default function PlayerList({ players, hostId, userId }: PlayerListProps) {
  return (
    <section className="card">
      <h2 className="card__title">
        Players{' '}
        <span className="muted">
          {players.length}/{MAX_PLAYERS}
        </span>
      </h2>
      <ul className="player-list">
        {players.map((player) => (
          <li key={player._id} className="player-list__item">
            <span
              className={`status-dot ${player.isConnected ? 'status-dot--online' : ''}`}
              title={player.isConnected ? 'Online' : 'Offline'}
              aria-label={player.isConnected ? 'Online' : 'Offline'}
            />
            <span className="player-list__name">{player.name}</span>
            {player.userId === userId && <span className="badge">you</span>}
            {player.userId === hostId && <span className="badge badge--host">host</span>}
            {!player.isConnected && <span className="muted player-list__note">reconnecting…</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}
