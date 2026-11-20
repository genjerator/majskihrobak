# Майски хробак

Repository and folder name: `JumpingJack`. The game and its main character, a cockchafer, are called **Майски хробак**.

Browser platform game with shared multiplayer rooms. React + TypeScript, DOM/CSS rendering, a custom physics engine, Meteor 3 (DDP) and MongoDB.

Docs, spec, rules and plan live in the Obsidian vault `~/Projects/genjerator/JumpingJack`.

## Running

Everything runs through Docker Compose. Node, Meteor and MongoDB don't need to be installed on the host.

```sh
docker compose up        # http://localhost:3300
```

| Service           | Host port | Notes                                             |
| ----------------- | --------- | ------------------------------------------------- |
| Meteor app        | 3300      | open this in the browser                          |
| Rspack dev server | 3302      | hot reload; the browser connects to it directly   |
| MongoDB           | 27027     | `mongodb://localhost:27027/jumpingjack` for a GUI |

Ports are set in `.env` (copy `.env.example`). All are bound to 127.0.0.1.

The first start takes a minute or two while Meteor builds.

| Task                       | Command                                                                                                                                                                                              |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit tests (engine, rules) | `docker compose exec web npm test`                                                                                                                                                                   |
| Multiplayer check (DDP)    | `docker compose exec web npm run check:multiplayer` (app must be up; adds a few test high scores — clear with `docker compose exec mongo mongosh jumpingjack --eval 'db.highScores.deleteMany({})'`) |
| Type check                 | `docker compose exec web npm run typecheck`                                                                                                                                                          |
| Lint                       | `docker compose exec web npm run lint`                                                                                                                                                               |
| Format                     | `docker compose exec web npm run format`                                                                                                                                                             |
| Logs                       | `docker compose logs -f web`                                                                                                                                                                         |
| Mongo shell                | `docker compose exec mongo mongosh jumpingjack`                                                                                                                                                      |
| Add an npm package         | `docker compose exec web meteor npm install <pkg>` then `docker compose build`                                                                                                                       |
| Add a Meteor package       | `docker compose exec web meteor add <pkg>`                                                                                                                                                           |
| Reset everything           | `docker compose down -v && docker compose build` (also wipes MongoDB)                                                                                                                                |

## Layout

```text
client/main.tsx, main.html   Client entry + page shell (Meteor needs these at top level)
server/main.ts               Server entry: indexes, startup cleanup, imports src/server
src/
├── api/rooms/               Shared: collections, types, method names, pure room rules
├── server/                  Server only: guest accounts, methods, publications,
│                            presence, live games (memory), rate limits
├── app/                     App shell, tiny router, guest login hook
├── components/              Lobby, Room, PlayerList
├── game/
│   ├── Game.tsx             Wires engine + loop + input to the view
│   ├── engine/              Pure TS game logic — no React, Meteor or DOM
│   ├── components/          Player, Platform, Hole, Hazard
│   ├── render/              Per-frame DOM updates
│   ├── input/               KeyboardController
│   └── multiplayer/         Clock sync, remote-player interpolation, server connection
└── styles/
scripts/multiplayer-check.mjs  DDP acceptance check (several fake players)
```

### Rules for the code

- `src/game/engine` must run unchanged in the browser and on the server. `tsconfig.engine.json` type-checks it without DOM types, and `.oxlintrc.json` blocks React/Meteor imports and browser globals there.
- Server methods never trust client-supplied identity: they use `this.userId`, `check()` every argument, and verify room membership and status (spec §10).
- Live game state stays in server memory; MongoDB holds rooms, players, results, high scores and saved solo games (spec §6).
- Saved games are the engine's full `GameState` (plain data, validated in `src/api/saves/validation.ts`); the link code is the document id.
- Multiplayer: the server owns the shared world (holes, hazards, level). Holes/hazards are positioned from an origin + the synced world clock (`World.moverAt`), so clients agree without streaming positions. Each client simulates its own player and sends it ~15×/s; others are interpolated.
