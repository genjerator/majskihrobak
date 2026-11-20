// Multiplayer acceptance check (Phase 3): several DDP clients against the running server.
// Run inside the dev container:  docker compose exec web npm run check:multiplayer
const URL = process.argv[2] ?? 'ws://localhost:3000/websocket';

class Client {
  constructor(label) {
    this.label = label;
    this.nextId = 1;
    this.pending = new Map();
    this.collections = new Map();
    this.waiters = [];
  }

  connect() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(URL);
      this.ws.onerror = (e) => reject(e);
      this.ws.onopen = () => this.send({ msg: 'connect', version: '1', support: ['1'] });
      this.ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.msg === 'connected') resolve();
        if (msg.msg === 'ping') this.send({ msg: 'pong', id: msg.id });
        if (msg.msg === 'result') {
          const p = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error)
            p?.reject(
              Object.assign(new Error(msg.error.reason ?? msg.error.error), {
                code: msg.error.error,
              }),
            );
          else p?.resolve(msg.result);
        }
        if (msg.msg === 'ready')
          for (const id of msg.subs) (this.pending.get(id)?.resolve(), this.pending.delete(id));
        if (msg.msg === 'nosub')
          (this.pending.get(msg.id)?.reject(new Error('nosub')), this.pending.delete(msg.id));
        if (['added', 'changed', 'removed'].includes(msg.msg)) this.applyDoc(msg);
        this.checkWaiters();
      };
    });
  }

  applyDoc(msg) {
    const col = this.collections.get(msg.collection) ?? new Map();
    this.collections.set(msg.collection, col);
    if (msg.msg === 'removed') return void col.delete(msg.id);
    const doc = { ...(col.get(msg.id) ?? { _id: msg.id }), ...msg.fields };
    for (const key of msg.cleared ?? []) delete doc[key];
    col.set(msg.id, doc);
  }

  send(msg) {
    this.ws.send(JSON.stringify(msg));
  }

  call(method, ...params) {
    const id = String(this.nextId++);
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.send({ msg: 'method', method, params, id });
    });
  }

  subscribe(name, ...params) {
    const id = String(this.nextId++);
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.send({ msg: 'sub', id, name, params });
    });
  }

  docs(collection) {
    return [...(this.collections.get(collection)?.values() ?? [])];
  }

  /** Resolves when predicate(this) is true; fails after a timeout. */
  waitFor(description, predicate, timeoutMs = 5000) {
    if (predicate(this)) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error(`${this.label}: timed out waiting for ${description}`)),
        timeoutMs,
      );
      this.waiters.push({ predicate, resolve: () => (clearTimeout(timer), resolve()) });
    });
  }

  checkWaiters() {
    this.waiters = this.waiters.filter((w) => (w.predicate(this) ? (w.resolve(), false) : true));
  }

  close() {
    this.ws.close();
  }
}

let passed = 0;
async function step(description, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ✓ ${description}`);
  } catch (error) {
    console.log(`  ✗ ${description}\n      ${error.message}`);
    process.exitCode = 1;
  }
}

async function expectError(promise, code) {
  try {
    await promise;
  } catch (error) {
    if (error.code === code) return;
    throw new Error(`expected error "${code}", got "${error.code}": ${error.message}`);
  }
  throw new Error(`expected error "${code}", but the call succeeded`);
}

async function guest(label) {
  const client = new Client(label);
  await client.connect();
  const login = await client.call('login', { guest: { name: label } });
  client.userId = login.id;
  client.token = login.token;
  return client;
}

const room = (c, id) => c.collections.get('gameRooms')?.get(id);
const playerOf = (c, userId) => c.docs('gamePlayers').find((p) => p.userId === userId);

console.log(`Phase 3 acceptance check against ${URL}\n`);
const alice = await guest('Alice');
const bob = await guest('Bob');
let code;

await step('two guests log in and get distinct user ids', async () => {
  if (!alice.userId || !bob.userId || alice.userId === bob.userId) throw new Error('bad user ids');
});

await step('Alice creates a room and gets a 6-character code', async () => {
  code = await alice.call('rooms.create');
  if (!/^[A-Z2-9]{6}$/.test(code)) throw new Error(`bad code ${code}`);
  await alice.subscribe('rooms.byId', code);
  await alice.waitFor('own room', (c) => room(c, code)?.hostId === alice.userId);
});

await step('Bob joins with a lower-case code and both see each other', async () => {
  await bob.subscribe('rooms.byId', code);
  await bob.call('rooms.join', code.toLowerCase());
  for (const c of [alice, bob]) {
    await c.waitFor(
      '2 players',
      (x) => room(x, code)?.playerIds.length === 2 && x.docs('gamePlayers').length === 2,
    );
  }
});

await step('both players show as connected', async () => {
  await alice.waitFor('Bob online', (c) => playerOf(c, bob.userId)?.isConnected === true);
  await bob.waitFor('Alice online', (c) => playerOf(c, alice.userId)?.isConnected === true);
});

await step('a name change reaches the other player live', async () => {
  await bob.call('players.setName', '  Bob   the Builder ');
  await alice.waitFor('new name', (c) => playerOf(c, bob.userId)?.name === 'Bob the Builder');
});

await step('Bob (not host) cannot start the game', () =>
  expectError(bob.call('rooms.start', code), 'not-host'),
);

await step('Alice starts; both receive status "playing" and the same seed', async () => {
  await alice.call('rooms.start', code);
  for (const c of [alice, bob])
    await c.waitFor('playing', (x) => room(x, code)?.status === 'playing');
  const seeds = [room(alice, code).seed, room(bob, code).seed];
  if (typeof seeds[0] !== 'number' || seeds[0] !== seeds[1]) throw new Error(`seeds ${seeds}`);
});

await step('both receive the same live world, and climbs add a hole for everyone', async () => {
  for (const c of [alice, bob]) await c.subscribe('game.live', code);
  const world = (c) => c.collections.get('liveWorld')?.get(code)?.world;
  for (const c of [alice, bob]) await c.waitFor('live world', (x) => !!world(x));
  if (JSON.stringify(world(alice)) !== JSON.stringify(world(bob))) throw new Error('worlds differ');
  const holesBefore = world(alice).holes.length;
  await new Promise((r) => setTimeout(r, 3200)); // climbs only count once the countdown ends
  await bob.call('game.report', code, { type: 'climbed', line: 1 });
  for (const c of [alice, bob])
    await c.waitFor('extra hole', (x) => world(x).holes.length === holesBefore + 1);
  const added = world(alice).holes.at(-1);
  if (added.createdBy !== bob.userId) throw new Error('hole not credited to Bob');
});

await step('player updates are relayed to the other player; bad ones are rejected', async () => {
  const update = {
    x: 123,
    y: 408,
    direction: 'left',
    anim: 'walk',
    line: 0,
    score: 5,
    lives: 6,
    safe: false,
  };
  await bob.call('game.update', code, update);
  await alice.waitFor(
    'Bob position',
    (c) => c.collections.get('livePlayers')?.get(bob.userId)?.x === 123,
  );
  await expectError(bob.call('game.update', code, { ...update, x: 1e9 }), 'bad-update');
  await expectError(bob.call('game.report', code, { type: 'win' }), 'bad-report');
});

await step('reaching the top moves only that player to the next level', async () => {
  const world = (c) => c.collections.get('liveWorld')?.get(code)?.world;
  const update = {
    x: 300,
    y: 16,
    direction: 'right',
    anim: 'idle',
    line: 6,
    score: 30,
    lives: 6,
    safe: false,
  };
  await alice.call('game.update', code, update);
  await alice.call('game.report', code, { type: 'reachedTop' });
  await alice.waitFor('Alice on level 2', (c) => world(c)?.level === 2);
  await bob.waitFor(
    'Bob sees Alice on level 2',
    (c) => c.collections.get('livePlayers')?.get(alice.userId)?.level === 2,
  );
  if (world(bob).level !== 1) throw new Error(`Bob moved to level ${world(bob).level}`);
  if (bob.collections.get('livePlayers').get(bob.userId).level !== 1)
    throw new Error('Bob not on level 1');
});

await step('nobody new can join while the game is running', async () => {
  const carol = await guest('Carol');
  await expectError(carol.call('rooms.join', code), 'room-in-game');
  carol.close();
});

await step('a member who reloads mid-game can rejoin (join is idempotent)', async () => {
  const again = new Client('Bob (reload)');
  await again.connect();
  await again.call('login', { resume: bob.token });
  await again.call('rooms.join', code);
  await again.subscribe('rooms.byId', code);
  await again.waitFor('playing room', (c) => room(c, code)?.status === 'playing');
  again.close();
});

await step('Alice ends the game; both see "finished"', async () => {
  await alice.call('rooms.finish', code);
  for (const c of [alice, bob])
    await c.waitFor('finished', (x) => room(x, code)?.status === 'finished');
});

await step(
  "Bob disconnects → Alice sees him offline (after Meteor's 15 s session grace)",
  async () => {
    bob.close();
    const t0 = Date.now();
    await alice.waitFor(
      'Bob offline',
      (c) => playerOf(c, bob.userId)?.isConnected === false,
      25000,
    );
    console.log(`      (offline after ${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  },
);

let bob2;
await step('Bob reconnects with his resume token → same user, online again', async () => {
  bob2 = new Client('Bob (reconnected)');
  await bob2.connect();
  const login = await bob2.call('login', { resume: bob.token });
  if (login.id !== bob.userId) throw new Error('different user after resume');
  await alice.waitFor('Bob online again', (c) => playerOf(c, bob.userId)?.isConnected === true);
});

await step('the room fills up at 4 players', async () => {
  const extra = [await guest('Dan'), await guest('Eve')];
  for (const c of extra) await c.call('rooms.join', code);
  const frank = await guest('Frank');
  await expectError(frank.call('rooms.join', code), 'room-full');
  for (const c of extra) await c.call('rooms.leave', code);
  for (const c of [...extra, frank]) c.close();
  await alice.waitFor('back to 2', (c) => room(c, code)?.playerIds.length === 2);
});

await step('host leaves → Bob becomes host', async () => {
  await alice.call('rooms.leave', code);
  await bob2.subscribe('rooms.byId', code);
  await bob2.waitFor(
    'Bob host',
    (c) => room(c, code)?.hostId === bob.userId && room(c, code)?.playerIds.length === 1,
  );
});

await step('last player leaves → room is deleted', async () => {
  await bob2.call('rooms.leave', code);
  await bob2.waitFor('room gone', (c) => !room(c, code));
});

await step('four players leaving at the same moment still deletes the room', async () => {
  const crowd = await Promise.all(['P1', 'P2', 'P3', 'P4'].map(guest));
  const roomId = await crowd[0].call('rooms.create');
  for (const c of crowd.slice(1)) await c.call('rooms.join', roomId);
  await crowd[0].subscribe('rooms.byId', roomId);
  await crowd[0].waitFor('4 players', (c) => room(c, roomId)?.playerIds.length === 4);
  const watcher = await guest('Watcher');
  await watcher.subscribe('rooms.byId', roomId);
  await Promise.all(crowd.map((c) => c.call('rooms.leave', roomId)));
  await watcher.waitFor('room deleted', (c) => !room(c, roomId));
  for (const c of [...crowd, watcher]) c.close();
});

await step('players online lists connected users', async () => {
  const viewer = await guest('Viewer');
  await viewer.subscribe('players.online');
  await viewer.waitFor(
    'Alice online',
    (c) => c.collections.get('users')?.get(alice.userId)?.status?.online === true,
  );
  viewer.close();
});

await step('room scores are saved when a game ends; solo scores are validated', async () => {
  const scorer = await guest('Scorer');
  await scorer.call('scores.submitSolo', { score: 777, level: 3 });
  await expectError(scorer.call('scores.submitSolo', { score: 99999999, level: 20 }), 'bad-score');
  await scorer.subscribe('scores.top');
  await scorer.waitFor('solo score listed', (c) =>
    c
      .docs('highScores')
      .some((h) => h.userId === scorer.userId && h.score === 777 && h.mode === 'solo'),
  );
  // Alice scored 30 in the room game that ended above (see "reaching the top" step).
  if (!scorer.docs('highScores').some((h) => h.userId === alice.userId && h.mode === 'room')) {
    const all = await new Promise((r) => setTimeout(r, 300, scorer.docs('highScores')));
    if (!all.some((h) => h.userId === alice.userId))
      throw new Error('room score missing (may be outside top 10)');
  }
  scorer.close();
});

await step('calls without logging in are rejected', async () => {
  const anon = new Client('anon');
  await anon.connect();
  await expectError(anon.call('rooms.create'), 'not-logged-in');
  anon.close();
});

await step('bad arguments are rejected by check()', async () => {
  await expectError(alice.call('rooms.join', { $ne: null }), 400);
});

alice.close();
bob2?.close();
console.log(
  `\n${passed} checks passed${process.exitCode ? ', some FAILED' : ''}. Room code used: ${code}`,
);
setTimeout(() => process.exit(), 100);
