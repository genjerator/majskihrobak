import { useFind, useSubscribe, useTracker } from 'meteor/react-meteor-data';
import { useEffect, useState } from 'react';
import { GamePlayers, GameRooms } from '../../api/rooms/collections.ts';
import {
  errorMessage,
  finishGame,
  joinRoom,
  leaveRoom,
  RoomPublication,
  startGame,
} from '../../api/rooms/methods.ts';
import { navigate } from '../../app/router.ts';
import { roomPath } from '../../app/routes.ts';
import Game from '../../game/Game.tsx';
import PlayerList from '../PlayerList/PlayerList.tsx';

interface RoomProps {
  roomId: string;
  userId: string;
}

/**
 * A multiplayer room: joins on open, shows live room state, lets the host start and end
 * the game. While playing, everyone runs the same seeded game; seeing each other comes in
 * Phase 4.
 */
export default function Room({ roomId, userId }: RoomProps) {
  const [joinState, setJoinState] = useState<'joining' | 'joined' | string>('joining');
  const [actionError, setActionError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    joinRoom(roomId).then(
      () => !cancelled && setJoinState('joined'),
      (e: unknown) => !cancelled && setJoinState(errorMessage(e)),
    );
    return () => {
      cancelled = true;
    };
  }, [roomId]);

  const loading = useSubscribe(RoomPublication.byId, roomId);
  const room = useTracker(() => GameRooms.findOne(roomId), [roomId]);
  const players = useFind(() => GamePlayers.find({ roomId }, { sort: { joinedAt: 1 } }), [roomId]);

  async function run(action: () => Promise<void>): Promise<void> {
    try {
      setActionError(null);
      await action();
    } catch (e) {
      setActionError(errorMessage(e));
    }
  }

  async function onLeave(): Promise<void> {
    await run(() => leaveRoom(roomId));
    navigate('/');
  }

  async function copyLink(): Promise<void> {
    const url = `${window.location.origin}${roomPath(roomId)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      window.prompt('Copy this link', url);
    }
  }

  if (joinState !== 'joining' && joinState !== 'joined') {
    return (
      <div className="lobby">
        <p className="error">{joinState}</p>
        <button className="button" onClick={() => navigate('/')}>
          Back to lobby
        </button>
      </div>
    );
  }

  if (joinState === 'joining' || loading() || !room) {
    return (
      <p className="muted lobby">
        {joinState === 'joined' && !loading() ? 'Room not found.' : 'Joining room…'}
      </p>
    );
  }

  const isHost = room.hostId === userId;
  const isMember = room.playerIds.includes(userId);

  if (room.status === 'playing' && isMember) {
    return (
      <div className="app--game">
        <header className="topbar">
          <span className="topbar__title">
            Room <code className="room-code">{room._id}</code> · {players.length} players
          </span>
          <span className="muted topbar__note">
            Same holes for everyone · others shown see-through in their colour
          </span>
          {isHost && (
            <button
              className="button button--small"
              onClick={() => void run(() => finishGame(roomId))}
            >
              End game
            </button>
          )}
        </header>
        <Game
          key={room.startedAt?.getTime()}
          room={{
            roomId: room._id,
            userId,
            name: players.find((p) => p.userId === userId)?.name ?? 'You',
          }}
        />
      </div>
    );
  }

  return (
    <div className="lobby">
      <header className="room-header">
        <button className="link-button" onClick={() => void onLeave()}>
          ← Leave room
        </button>
      </header>

      <section className="card room-invite">
        <span className="field__label">Room code</span>
        <code className="room-code room-code--large">{room._id}</code>
        <button className="button button--small" onClick={() => void copyLink()}>
          {copied ? 'Copied!' : 'Copy invite link'}
        </button>
      </section>

      <PlayerList players={players} hostId={room.hostId} userId={userId} />

      {room.status === 'finished' && (
        <p className="muted">Game finished. The host can start another one.</p>
      )}

      {!isMember ? (
        <p className="muted">You are no longer in this room.</p>
      ) : isHost ? (
        <button
          className="button button--primary button--wide"
          onClick={() => void run(() => startGame(roomId))}
        >
          Start game
        </button>
      ) : (
        <p className="muted">Waiting for the host to start…</p>
      )}

      {actionError && <p className="error">{actionError}</p>}
    </div>
  );
}
