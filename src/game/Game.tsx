import { Meteor } from 'meteor/meteor';
import { useEffect, useRef, useState } from 'react';
import { errorMessage } from '../api/rooms/methods.ts';
import { loadGame, saveGame, savePath } from '../api/saves/saves.ts';
import { submitSoloScore } from '../api/scores/scores.ts';
import { GAME_TITLE } from '../app/branding.ts';
import Hazard from './components/Hazard.tsx';
import Hole from './components/Hole.tsx';
import Platform from './components/Platform.tsx';
import Player from './components/Player.tsx';
import RemotePlayer from './components/RemotePlayer.tsx';
import Scoreboard from './components/Scoreboard.tsx';
import { GameEngine } from './engine/GameEngine.ts';
import { GameLoop } from './engine/GameLoop.ts';
import GameHUD from './GameHUD.tsx';
import GameWorld from './GameWorld.tsx';
import { KeyboardController } from './input/KeyboardController.ts';
import { GameConnection, type RosterEntry } from './multiplayer/GameConnection.ts';
import { renderRemotes, renderScene, summarize, type SceneElements } from './render/renderScene.ts';

const SOLO_PLAYER_ID = 'local';

/** Set when playing in a multiplayer room. */
export interface RoomSession {
  roomId: string;
  userId: string;
  name: string;
}

interface GameProps {
  /** Seed for the level generator (single player). */
  seed?: number;
  /** Multiplayer: the shared world comes from the server, other players are shown. */
  room?: RoomSession;
  /** Solo: continue the saved game with this link code. */
  saveId?: string;
}

function createEngine(seed: number | undefined, room: RoomSession | undefined): GameEngine {
  if (room) {
    const engine = new GameEngine({ shared: true, roomId: room.roomId });
    engine.addPlayer(room.userId, room.name);
    return engine;
  }
  const engine = new GameEngine({ seed: seed ?? Date.now() % 2 ** 31 });
  engine.addPlayer(SOLO_PLAYER_ID, GAME_TITLE);
  return engine;
}

/** Callback ref that registers an element in a map under `id` while it's mounted. */
function track(map: Map<string, HTMLElement>, id: string) {
  return (element: HTMLElement | null) => {
    if (!element) return;
    map.set(id, element);
    return () => {
      map.delete(id);
    };
  };
}

/**
 * Connects the engine, the fixed-timestep loop, the keyboard and (in rooms) the server
 * connection to the view.
 *
 * Every frame `renderScene` writes positions straight into the DOM (spec §7.3). React
 * only re-renders when the summary changes — score, lives, phase, holes / hazards / other
 * players being added — a few times per level, not 60 times a second.
 */
export default function Game({ seed, room, saveId }: GameProps) {
  const [engine] = useState(() => createEngine(seed, room));
  const playerId = room?.userId ?? SOLO_PLAYER_ID;
  const [summary, setSummary] = useState(() => summarize(engine.getState(), playerId));
  const [paused, setPaused] = useState(false);
  const [roster, setRoster] = useState<RosterEntry[]>([]);
  const [completedBy, setCompletedBy] = useState<string | undefined>();
  // Stable maps of DOM elements the renderer moves each frame (filled by callback refs).
  const [scene] = useState<SceneElements>(() => ({
    players: new Map(),
    holes: new Map(),
    hazards: new Map(),
    remotes: new Map(),
  }));
  const [connection] = useState(() =>
    room
      ? new GameConnection(room.roomId, room.userId, {
          onWorld: (world) => {
            engine.applyWorld(world);
            setCompletedBy(world.completedBy);
          },
          onRoster: setRoster,
        })
      : null,
  );

  useEffect(() => {
    let previous = engine.getState();
    let summaryKey = '';
    connection?.start();

    const loop = new GameLoop({
      scheduler: {
        request: (callback) => requestAnimationFrame(callback),
        cancel: (handle) => cancelAnimationFrame(handle),
      },
      step: () => {
        const input = { [playerId]: keyboard.consumeInput() };
        if (!connection) {
          previous = engine.getState();
          engine.step(input);
          return;
        }
        const worldTick = connection.worldTick();
        if (worldTick === null) return; // waiting for the clock sync and the world
        previous = engine.getState();
        for (const event of engine.step(input, worldTick)) connection.report(event);
        const me = engine.getPlayer(playerId);
        if (me) connection.sendUpdate(me);
      },
      render: (alpha) => {
        const current = engine.getState();
        renderScene(previous, current, alpha, scene);
        if (connection) renderRemotes(connection.synchronizer, connection.renderTime(), scene);
        const next = summarize(current, playerId);
        if (next.key !== summaryKey) {
          summaryKey = next.key;
          setSummary(next);
        }
      },
    });

    const keyboard = new KeyboardController(window, (action) => {
      const { phase } = engine.getState();
      if (action === 'pause') {
        // A shared world keeps moving, so pausing only makes sense alone.
        if (connection || phase !== 'playing') return;
        loop.setPaused(!loop.isPaused());
        setPaused(loop.isPaused());
      } else if (action === 'confirm' && phase !== 'playing' && !loop.isPaused()) {
        engine.confirm();
        keyboard.clearQueuedJump(); // Space pressed "start", it shouldn't also jump
      }
    });

    keyboard.attach();
    loop.start();
    return () => {
      loop.stop();
      keyboard.detach();
      connection?.stop();
    };
  }, [engine, scene, connection, playerId]);

  // Solo: continue a saved game. It resumes at the "ready" screen; Space carries on.
  const [loading, setLoading] = useState<'loading' | 'done' | { error: string }>(
    saveId ? 'loading' : 'done',
  );
  // The save we overwrite when saving again (only if it's ours).
  const ownSaveId = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!saveId) return;
    let cancelled = false;
    loadGame(saveId).then(
      ({ state, mine }) => {
        if (cancelled) return;
        engine.loadState({ ...state, phase: 'ready', status: 'waiting' });
        ownSaveId.current = mine ? saveId : undefined;
        setLoading('done');
      },
      (e: unknown) => !cancelled && setLoading({ error: errorMessage(e) }),
    );
    return () => {
      cancelled = true;
    };
  }, [saveId, engine]);

  async function onSave(): Promise<string> {
    try {
      const id = await saveGame(engine.getState(), ownSaveId.current);
      ownSaveId.current = id;
      return `${window.location.origin}${savePath(id)}`;
    } catch (e) {
      throw new Error(errorMessage(e));
    }
  }

  // Solo: record the result in the high scores when a game ends (once per game).
  const submitted = useRef(false);
  useEffect(() => {
    if (room) return;
    if (summary.phase === 'playing') submitted.current = false;
    const over = summary.phase === 'gameOver' || summary.phase === 'won';
    if (over && !submitted.current && summary.score > 0 && Meteor.userId()) {
      submitted.current = true;
      submitSoloScore(summary.score, summary.level).catch(() => {});
    }
  }, [room, summary.phase, summary.score, summary.level]);

  const state = engine.getState();
  const rules = engine.getRules();
  const player = engine.getPlayer(playerId);

  return (
    <GameWorld>
      {/* Platforms are rebuilt each level, so keying by level re-renders them once. */}
      {state.platforms.map((platform) => (
        <Platform key={`${summary.level}-${platform.id}`} platform={platform} />
      ))}
      {summary.holeIds.map((id) => (
        <Hole
          key={id}
          ref={track(scene.holes, id)}
          width={rules.holeWidth}
          height={rules.lineThickness}
        />
      ))}
      {summary.hazards.map(({ id, kind }) => (
        <Hazard
          key={id}
          ref={track(scene.hazards, id)}
          kind={kind}
          width={rules.hazardWidth}
          height={rules.hazardHeight}
        />
      ))}
      {/* Only players on the same level share this world. */}
      {roster
        .filter((other) => other.level === summary.level)
        .map((other) => (
          <RemotePlayer
            key={other.id}
            ref={track(scene.remotes, other.id)}
            name={other.name}
            color={other.color}
          />
        ))}
      {player && <Player ref={track(scene.players, player.id)} player={player} />}
      {room && (
        <Scoreboard
          you={{
            name: room.name,
            score: summary.score,
            lives: summary.lives,
            level: summary.level,
            finished: summary.phase === 'won',
          }}
          others={roster}
        />
      )}
      <GameHUD
        summary={summary}
        paused={paused}
        totalLevels={rules.levels}
        shared={room ? { completedBy } : undefined}
        onSave={room ? undefined : onSave}
      />
      {loading !== 'done' && (
        <div className="overlay">
          {loading === 'loading' ? (
            <p className="overlay__title">Loading saved game…</p>
          ) : (
            <>
              <p className="overlay__title">Can't continue</p>
              <p>{loading.error}</p>
            </>
          )}
        </div>
      )}
    </GameWorld>
  );
}
