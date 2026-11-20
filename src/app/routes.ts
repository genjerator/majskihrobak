import { normalizeRoomCode } from '../api/rooms/roomRules.ts';

/** App routes. Kept tiny on purpose: three screens don't need a router library. */
export type Route =
  { name: 'lobby' } | { name: 'solo'; saveId?: string } | { name: 'room'; roomId: string };

export function parseRoute(pathname: string): Route {
  const [first, second] = pathname.split('/').filter(Boolean);
  if (first === 'solo') {
    const saveId = second && /^[A-Za-z0-9]{8,40}$/.test(second) ? second : undefined;
    return saveId ? { name: 'solo', saveId } : { name: 'solo' };
  }
  if (first === 'room' && second) {
    const roomId = normalizeRoomCode(decodeURIComponent(second));
    if (roomId) return { name: 'room', roomId };
  }
  return { name: 'lobby' };
}

export function roomPath(roomId: string): string {
  return `/room/${roomId}`;
}
