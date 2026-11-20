import { Accounts } from 'meteor/accounts-base';
import { Meteor } from 'meteor/meteor';
import { GamePlayers } from '../api/rooms/collections.ts';
import { removeFromAllRooms } from './rooms.ts';

/**
 * Tracks which users are connected (spec §6 `GamePlayer.isConnected`). A user can have
 * several tabs open, so we count their open DDP connections. When the last one closes
 * the player shows as offline, and after a further grace period they're removed from
 * their room (a reload or short network blip reconnects well within it).
 */

/** How long a disconnected player keeps their seat, ms. */
export const DISCONNECT_GRACE_MS = 60_000;

const connectionsByUser = new Map<string, Set<string>>();
const removalTimers = new Map<string, number>();

export function isOnline(userId: string): boolean {
  return (connectionsByUser.get(userId)?.size ?? 0) > 0;
}

async function setConnected(userId: string, isConnected: boolean): Promise<void> {
  await GamePlayers.updateAsync({ userId }, { $set: { isConnected } }, { multi: true });
  // For the lobby's "players online" list.
  await Meteor.users.updateAsync(userId, { $set: { 'status.online': isConnected } });
}

function connectionOpened(userId: string, connectionId: string): void {
  const connections = connectionsByUser.get(userId) ?? new Set<string>();
  const wasOnline = connections.size > 0;
  connections.add(connectionId);
  connectionsByUser.set(userId, connections);

  const timer = removalTimers.get(userId);
  if (timer !== undefined) {
    Meteor.clearTimeout(timer);
    removalTimers.delete(userId);
  }
  if (!wasOnline) void setConnected(userId, true);
}

function connectionClosed(userId: string, connectionId: string): void {
  const connections = connectionsByUser.get(userId);
  if (!connections?.delete(connectionId) || connections.size > 0) return;

  connectionsByUser.delete(userId);
  void setConnected(userId, false);
  scheduleRemoval(userId);
}

/** Removes the player from their rooms unless they reconnect within the grace period. */
function scheduleRemoval(userId: string): void {
  if (removalTimers.has(userId)) return;
  removalTimers.set(
    userId,
    Meteor.setTimeout(() => {
      removalTimers.delete(userId);
      if (!isOnline(userId)) void removeFromAllRooms(userId);
    }, DISCONNECT_GRACE_MS) as unknown as number,
  );
}

/** Which user is logged in on each open DDP connection. */
const userByConnection = new Map<string, string>();

// One close handler per connection, mapped to whoever is logged in on it at close time.
// Note: Meteor 3.6 keeps a dropped session resumable for `disconnectGracePeriod` (15 s by
// default) and only runs close handlers after that, so a player shows as offline ~15 s
// after their connection drops — and a quick reconnect never shows as offline at all.
Meteor.onConnection((connection) => {
  connection.onClose(() => {
    const userId = userByConnection.get(connection.id);
    userByConnection.delete(connection.id);
    if (userId) connectionClosed(userId, connection.id);
  });
});

Accounts.onLogin((info: { user: Meteor.User; connection: Meteor.Connection }) => {
  const userId = info.user._id;
  const connectionId = info.connection.id;
  const previous = userByConnection.get(connectionId);
  if (previous && previous !== userId) connectionClosed(previous, connectionId);
  userByConnection.set(connectionId, userId);
  connectionOpened(userId, connectionId);
});

Accounts.onLogout((info: { user?: Meteor.User; connection: Meteor.Connection }) => {
  userByConnection.delete(info.connection.id);
  if (info.user) connectionClosed(info.user._id, info.connection.id);
});

/**
 * After a server restart nobody is connected yet, and the in-memory removal timers are
 * gone. Mark everyone offline and give every seated player the usual grace period: those
 * who reconnect keep their seat, the rest are cleared out (so rooms don't linger forever).
 */
export async function resetPresence(): Promise<void> {
  await GamePlayers.updateAsync({}, { $set: { isConnected: false } }, { multi: true });
  await Meteor.users.updateAsync(
    { 'status.online': true },
    { $set: { 'status.online': false } },
    { multi: true },
  );
  const seated = await GamePlayers.find({}, { fields: { userId: 1 } }).fetchAsync();
  for (const userId of new Set(seated.map((player) => player.userId))) {
    if (!isOnline(userId)) scheduleRemoval(userId);
  }
}
