import { Meteor } from 'meteor/meteor';
import type { Mongo } from 'meteor/mongo';
import { useFind, useSubscribe } from 'meteor/react-meteor-data';
import { useState, type FormEvent } from 'react';
import { PlayerPublication, type OnlineUser } from '../../api/players/online.ts';
import { GameRooms } from '../../api/rooms/collections.ts';
import {
  createRoom,
  errorMessage,
  RoomPublication,
  setPlayerName,
} from '../../api/rooms/methods.ts';
import { MAX_PLAYERS, NAME_MAX_LENGTH, normalizeRoomCode } from '../../api/rooms/roomRules.ts';
import type { GameRoom } from '../../api/rooms/types.ts';
import { removeSave, SavedGames, SavePublication, savePath } from '../../api/saves/saves.ts';
import { HIGH_SCORE_LIMIT, HighScores, ScorePublication } from '../../api/scores/scores.ts';
import { GAME_TITLE } from '../../app/branding.ts';
import { navigate } from '../../app/router.ts';
import { roomPath } from '../../app/routes.ts';
import BugIllustration from '../Intro/BugIllustration.tsx';

interface LobbyProps {
  name: string;
  userId: string;
  onShowIntro: () => void;
}

const STATUS_LABEL: Record<GameRoom['status'], string> = {
  waiting: 'waiting',
  playing: 'playing',
  finished: 'finished',
};

/** Lobby: play solo / create / join, rooms, players online and high scores. */
export default function Lobby({ name, userId, onShowIntro }: LobbyProps) {
  const [draftName, setDraftName] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const roomsLoading = useSubscribe(RoomPublication.open);
  const onlineLoading = useSubscribe(PlayerPublication.online);
  const scoresLoading = useSubscribe(ScorePublication.top);
  useSubscribe(SavePublication.mine);
  const [copiedSave, setCopiedSave] = useState<string | null>(null);
  const saves = useFind(() => SavedGames.find({ userId }, { sort: { updatedAt: -1 } }), [userId]);

  async function copySaveLink(id: string): Promise<void> {
    const url = `${window.location.origin}${savePath(id)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedSave(id);
      setTimeout(() => setCopiedSave(null), 1500);
    } catch {
      window.prompt('Copy this link', url);
    }
  }

  const rooms = useFind(() => GameRooms.find({}, { sort: { createdAt: -1 } }), []);
  const online = useFind(
    () =>
      Meteor.users.find(
        { 'status.online': true },
        { sort: { 'profile.name': 1 } },
      ) as unknown as Mongo.Cursor<OnlineUser>,
    [],
  );
  const scores = useFind(
    () => HighScores.find({}, { sort: { score: -1, createdAt: 1 }, limit: HIGH_SCORE_LIMIT }),
    [],
  );

  const roomOf = (id: string) => rooms.find((room) => room.playerIds.includes(id));

  async function saveName(): Promise<void> {
    if (draftName === null || draftName.trim() === name) {
      setDraftName(null);
      return;
    }
    try {
      await setPlayerName(draftName);
      setDraftName(null);
      setError(null);
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  async function onCreate(): Promise<void> {
    setBusy(true);
    try {
      navigate(roomPath(await createRoom()));
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  }

  function onJoin(event: FormEvent): void {
    event.preventDefault();
    const roomId = normalizeRoomCode(code);
    if (roomId) navigate(roomPath(roomId));
  }

  return (
    <div className="lobby lobby--wide">
      <header className="lobby__header">
        <BugIllustration size={56} />
        <h1 className="lobby__title">{GAME_TITLE}</h1>
        <button className="link-button lobby__intro-link" onClick={onShowIntro}>
          Intro
        </button>
      </header>

      <div className="lobby__grid">
        <section className="card lobby__play">
          <h2 className="card__title">Play</h2>
          <label className="field">
            <span className="field__label">Your name</span>
            <input
              className="input"
              value={draftName ?? name}
              maxLength={NAME_MAX_LENGTH}
              onChange={(e) => setDraftName(e.target.value)}
              onBlur={() => void saveName()}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            />
          </label>
          <div className="lobby__actions">
            <button className="button" onClick={() => navigate('/solo')}>
              Play solo
            </button>
            <button
              className="button button--primary"
              disabled={busy}
              onClick={() => void onCreate()}
            >
              Create room
            </button>
            <form className="join-form" onSubmit={onJoin}>
              <input
                className="input input--code"
                placeholder="Room code"
                value={code}
                maxLength={8}
                onChange={(e) => setCode(e.target.value)}
                aria-label="Room code"
              />
              <button className="button" type="submit" disabled={!normalizeRoomCode(code)}>
                Join
              </button>
            </form>
          </div>
          {error && <p className="error">{error}</p>}
        </section>

        <section className="card">
          <h2 className="card__title">
            Rooms <span className="muted">{rooms.length || ''}</span>
          </h2>
          {roomsLoading() ? (
            <p className="muted">Loading…</p>
          ) : rooms.length === 0 ? (
            <p className="muted">No rooms yet. Create one and share the code.</p>
          ) : (
            <ul className="room-list">
              {rooms.map((room) => {
                const full = room.playerIds.length >= MAX_PLAYERS;
                const playing = room.status === 'playing';
                return (
                  <li key={room._id} className="room-list__item">
                    <code className="room-code">{room._id}</code>
                    <span className="muted">
                      {room.playerIds.length}/{MAX_PLAYERS} ·{' '}
                      <span className={`room-status room-status--${room.status}`}>
                        {STATUS_LABEL[room.status]}
                      </span>
                    </span>
                    <button
                      className="button button--small"
                      disabled={full || playing}
                      title={playing ? 'Game in progress' : full ? 'Room is full' : undefined}
                      onClick={() => navigate(roomPath(room._id))}
                    >
                      Join
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="card">
          <h2 className="card__title">
            Players online <span className="muted">{online.length || ''}</span>
          </h2>
          {onlineLoading() ? (
            <p className="muted">Loading…</p>
          ) : (
            <ul className="player-list">
              {online.map((user) => {
                const room = roomOf(user._id);
                return (
                  <li key={user._id} className="player-list__item">
                    <span className="status-dot status-dot--online" aria-hidden="true" />
                    <span className="player-list__name">{user.profile?.name ?? 'Player'}</span>
                    {user._id === userId && <span className="badge">you</span>}
                    <span className="muted player-list__note">
                      {room ? (
                        <>
                          in <code className="room-code">{room._id}</code>
                          {room.status === 'playing' && ' (playing)'}
                        </>
                      ) : (
                        'in the lobby'
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {saves.length > 0 && (
          <section className="card">
            <h2 className="card__title">
              Saved games <span className="muted">{saves.length}</span>
            </h2>
            <ul className="save-list">
              {saves.map((save) => (
                <li key={save._id} className="save-list__item">
                  <span className="save-list__info">
                    <strong>Level {save.level}</strong>
                    <span className="muted save-list__meta">
                      {save.score} pts · ♥{save.lives} ·{' '}
                      {save.updatedAt.toLocaleString(undefined, {
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </span>
                  <span className="save-list__actions">
                    <button
                      className="button button--small button--primary"
                      onClick={() => navigate(savePath(save._id))}
                    >
                      Continue
                    </button>
                    <button
                      className="button button--small"
                      onClick={() => void copySaveLink(save._id)}
                    >
                      {copiedSave === save._id ? 'Copied!' : 'Link'}
                    </button>
                    <button
                      className="button button--small"
                      aria-label="Delete saved game"
                      title="Delete"
                      onClick={() => void removeSave(save._id)}
                    >
                      ✕
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="card">
          <h2 className="card__title">High scores</h2>
          {scoresLoading() ? (
            <p className="muted">Loading…</p>
          ) : scores.length === 0 ? (
            <p className="muted">No scores yet. Be the first to climb!</p>
          ) : (
            <ol className="score-list">
              {scores.map((entry, i) => (
                <li
                  key={entry._id}
                  className={`score-list__item ${entry.userId === userId ? 'score-list__item--you' : ''}`}
                >
                  <span className="score-list__rank">{i + 1}</span>
                  <span className="score-list__name">{entry.name}</span>
                  <span className="muted score-list__meta">
                    L{entry.level} · {entry.mode}
                  </span>
                  <span className="score-list__score">{entry.score}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}
