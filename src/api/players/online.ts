/** Lobby "players online" list: the `players.online` publication of user docs. */
export const PlayerPublication = { online: 'players.online' } as const;

/** Shape of a user doc as published by `players.online`. */
export interface OnlineUser {
  _id: string;
  profile?: { name?: string };
  status?: { online?: boolean };
}

export const ONLINE_LIMIT = 50;
