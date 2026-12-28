import { describe, expect, it } from 'vitest';
import { chooseShot, clampPlace, clampPose, resolveShot } from '@crok/shared';
import { CODE_ALPHABET } from '../src/lobby.ts';
import { FakePeer, setup, softShot, table } from './helpers.ts';

const CLOCK = 40_000;

/** Lets every turn run out until the round, or the game, is over. */
function runOut(t: ReturnType<typeof table>, phase: 'round_end' | 'game_end') {
  for (let i = 0; i < 4000; i++) {
    const r = t.a.got.filter((m) => m.t === 'state' || m.t === 'timeout' || m.t === 'shot').at(-1);
    if (r && 'state' in r && r.state.phase === phase) return r;
    t.clock.advance(1000);
  }
  throw new Error(`never reached ${phase}`);
}

describe('rooms', () => {
  it('starts when the second player joins, with the creator\'s looks', () => {
    const { a, b, code, tokenA, tokenB, clock } = table();
    expect(code).toHaveLength(5);
    expect([...code].every((c) => CODE_ALPHABET.includes(c))).toBe(true);
    expect(b.last('room')).toMatchObject({ seat: 1, skin: 'neon', env: 'cafe', players: [{ name: 'Ann', connected: true }, { name: 'Bob', connected: true }] });
    expect(a.last('room').seat).toBe(0);
    expect(tokenA).not.toBe(tokenB);
    expect(tokenA.length).toBeGreaterThanOrEqual(32);
    expect(JSON.stringify(b.got)).not.toContain(tokenA);
    const s = a.last('state');
    expect(s.state).toMatchObject({ phase: 'aiming', turn: 0, starter: 0 });
    expect(s.deadline).toBe(clock.now() + CLOCK);
    expect(b.last('state')).toEqual(s);
  });

  it('refuses a third player and unknown codes', () => {
    const t = table();
    const c = t.peer('Cy');
    c.say({ t: 'join', code: t.code });
    expect(c.last('error').code).toBe('room_full');
    c.say({ t: 'join', code: 'AAAAA' });
    expect(c.last('error').code).toBe('no_room');
  });

  it('lets someone waiting at their own table go to a friend\'s instead', () => {
    const { peer, lobby, clock } = setup();
    const a = peer('Ann'), b = peer('Bob');
    a.say({ t: 'create' }); b.say({ t: 'create' });
    const own = b.last('room').code, token = b.last('room').token;
    b.say({ t: 'join', code: 'AAAAA' });
    expect(b.last('error').code).toBe('no_room');
    b.say({ t: 'join', code: own });
    expect(b.last('error').code).toBe('room_full');
    expect(lobby.stats.rooms).toBe(2); // a wrong code costs them nothing
    b.say({ t: 'join', code: a.last('room').code });
    expect(b.last('room')).toMatchObject({ seat: 1, code: a.last('room').code });
    expect(b.all('closed')).toHaveLength(0);
    expect(a.last('state').state.phase).toBe('aiming');
    expect(lobby.stats.rooms).toBe(1);
    const c = peer('Cy');
    c.say({ t: 'join', code: own });
    expect(c.last('error').code).toBe('no_room');
    c.hello('Cy', { token });
    expect(c.last('error').code).toBe('no_room');
    c.say({ t: 'create' });
    b.say({ t: 'join', code: c.last('room').code });
    expect(b.last('error').code).toBe('bad_message'); // not out of a game that has begun
    a.say({ t: 'leave' }); b.say({ t: 'leave' }); c.say({ t: 'leave' });
    expect(lobby.stats).toMatchObject({ rooms: 0, queued: 0 });
    expect(clock.pending).toBe(0);
  });

  it('limits code guessing per address', () => {
    const { peer } = setup();
    const p = peer();
    for (let i = 0; i < 25; i++) p.say({ t: 'join', code: 'AAAAA' });
    expect(p.last('error').code).toBe('rate');
  });

  it('needs hello first and the right version', () => {
    const { lobby, clock } = setup();
    const p = new FakePeer(lobby, clock);
    p.say({ t: 'create' });
    expect(p.last('error').code).toBe('bad_message');
    expect(p.say({ t: 'hello', v: 99, name: 'x', skin: 'maple', env: 'bar' })).toBe(false);
    expect(p.last('error').code).toBe('version');
  });
});

describe('turns', () => {
  it('accepts a shot, passes the turn and allows for playback', () => {
    const { a, b, clock } = table();
    a.say({ t: 'shot', seq: a.last('state').seq, shot: softShot });
    const s = b.last('shot');
    expect(a.last('shot')).toEqual(s);
    expect(s).toMatchObject({ seat: 0, shot: softShot, state: { turn: 1, phase: 'aiming' } });
    expect(s.seq).toBe(b.last('state').seq + 1);
    expect(s.deadline!).toBeGreaterThan(clock.now() + 1200 + CLOCK);
  });

  it('rejects wrong turn, stale seq and a repeated shot without changing anything', () => {
    const { a, b } = table();
    const seq = a.last('state').seq;
    b.say({ t: 'shot', seq, shot: softShot });
    expect(b.last('error').code).toBe('not_your_turn');
    a.say({ t: 'shot', seq: seq - 1, shot: softShot });
    expect(a.last('error').code).toBe('stale');
    a.say({ t: 'shot', seq: seq + 1, shot: softShot });
    expect(a.all('error')).toHaveLength(2);
    expect(a.all('shot')).toHaveLength(0);
    a.say({ t: 'shot', seq, shot: softShot });
    a.say({ t: 'shot', seq, shot: softShot });
    expect(b.all('shot')).toHaveLength(1);
    expect(a.last('error').code).toBe('stale');
  });

  it('clamps extreme shots and refuses non-numbers', () => {
    const { a, b } = table();
    const seq = a.last('state').seq;
    for (const shot of [null, [], {}, { place: '0', aim: 0, power: 1 }, { place: 0, aim: null, power: 1 }]) a.say({ t: 'shot', seq, shot } as Record<string, unknown>);
    a.say(`{"t":"shot","seq":${seq},"shot":{"place":1e999,"aim":0,"power":0.5}}`);
    a.say(`{"t":"shot","seq":"${seq}","shot":{"place":0,"aim":0,"power":0.5}}`);
    expect(a.all('error').map((e) => e.code)).toEqual(Array(7).fill('bad_message'));
    expect(b.all('shot')).toHaveLength(0);
    a.say({ t: 'shot', seq, shot: { place: 1e9, aim: -1e9, power: 50 } });
    expect(b.last('shot').shot).toEqual(resolveShot([], 0, { place: clampPlace(1e9), aim: -Math.PI / 2, power: 1 }));
  });

  it('survives junk', () => {
    const { a, lobby } = table();
    for (const raw of ['', 'null', '1', '[]', '{', '{"t":"__proto__"}', '{"t":"constructor"}', '{"t":["shot"]}']) a.say(raw);
    expect(a.all('error')).toHaveLength(8);
    expect(lobby.stats.rooms).toBe(1);
  });

  it('times out after the grace period, not before', () => {
    const { a, b, clock } = table();
    clock.advance(CLOCK + 749);
    expect(a.all('timeout')).toHaveLength(0);
    clock.advance(1);
    expect(b.last('timeout')).toMatchObject({ seat: 0, state: { turn: 1 }, deadline: clock.now() + CLOCK });
    expect(b.last('timeout').state.shotsLeft).toEqual([7, 8]);
  });

  it('a scratch costs the disc and the turn, and only on your own turn', () => {
    const { a, b, clock } = table(), seq = a.last('state').seq;
    b.say({ t: 'scratch', seq }); a.say({ t: 'scratch', seq: seq + 5 });
    expect(a.all('timeout')).toHaveLength(0);
    a.say({ t: 'scratch', seq }); a.say({ t: 'scratch', seq });
    expect(b.all('timeout')).toHaveLength(1);
    expect(b.last('timeout')).toMatchObject({ seat: 0, why: 'scratch', state: { turn: 1, shotsLeft: [7, 8] } });
    // The other side first watches the fall, so that time is not taken off their clock.
    expect(b.last('timeout').deadline).toBe(clock.now() + 4_500 + CLOCK);
    b.say({ t: 'scratch', seq: b.last('timeout').seq });
    expect(a.last('timeout')).toMatchObject({ seat: 1, why: 'scratch', state: { turn: 0, shotsLeft: [7, 7] } });
  });

  it('a fall and the shot clock at the same moment cost one disc, whichever comes first', () => {
    for (const fallFirst of [true, false]) {
      const { a, b, clock } = table(), seq = a.last('state').seq;
      clock.advance(CLOCK + (fallFirst ? 749 : 750));
      a.say({ t: 'scratch', seq });
      clock.advance(1);
      expect(b.all('timeout')).toHaveLength(1);
      expect(b.last('timeout').why).toBe(fallFirst ? 'scratch' : undefined);
      expect(b.last('timeout').state).toMatchObject({ turn: 1, shotsLeft: [7, 8] });
      a.say({ t: 'shot', seq, shot: softShot });
      expect(a.last('error').code).toBe('stale');
      expect(b.all('shot')).toHaveLength(0);
    }
  });

  it('a fall with the last disc ends the round, and falls after that do nothing', () => {
    const { a, b, clock } = table();
    const now = () => { const m = a.got.filter((x) => x.t === 'state' || x.t === 'timeout').at(-1)!; return m as Extract<typeof m, { seq: number }>; };
    for (let i = 0; i < 16; i++) (now().state.turn === 0 ? a : b).say({ t: 'scratch', seq: now().seq });
    expect(now()).toMatchObject({ t: 'timeout', why: 'scratch', deadline: null, state: { phase: 'round_end', shotsLeft: [0, 0], points: [1, 1] } });
    const seq = now().seq;
    a.say({ t: 'scratch', seq }); b.say({ t: 'scratch', seq });
    expect(now().seq).toBe(seq);
    clock.advance(4_500 + 7_999);
    expect(now().seq).toBe(seq);
    clock.advance(1);
    expect(now()).toMatchObject({ t: 'state', seq: seq + 1, state: { phase: 'aiming', round: 2, shotsLeft: [8, 8] } });
  });

  it('still takes a shot inside the grace period', () => {
    const { a, clock } = table();
    clock.advance(CLOCK + 500);
    a.say({ t: 'shot', seq: a.last('state').seq, shot: softShot });
    expect(a.all('shot')).toHaveLength(1);
  });

  it('waits after a round, then sends the next one', () => {
    const t = table({ maxIdleTurns: 1000 });
    const end = runOut(t, 'round_end');
    expect('deadline' in end && end.deadline).toBe(null);
    const seq = 'seq' in end ? end.seq : 0;
    t.clock.advance(8_000);
    expect(t.a.last('state')).toMatchObject({ seq: seq + 1, state: { round: 2, phase: 'aiming', turn: 1 } });
    expect(t.b.last('state')).toEqual(t.a.last('state'));
  });

  it('waits for the last shot of a round to be watched as well', () => {
    const t = table({ maxIdleTurns: 1000 });
    for (let i = 0; i < 15; i++) t.clock.advance(CLOCK + 750);
    const before = t.b.all('state').length;
    t.b.say({ t: 'shot', seq: t.b.last('timeout').seq, shot: softShot });
    expect(t.b.last('shot')).toMatchObject({ deadline: null, state: { phase: 'round_end' } });
    t.clock.advance(8_000 + 1_200);
    expect(t.b.all('state')).toHaveLength(before);
    t.clock.advance(20_000);
    expect(t.b.all('state').length).toBeGreaterThan(before);
  });

  it('closes a table where nobody plays', () => {
    const { a, b, clock, lobby } = table();
    clock.advance(6 * (CLOCK + 750));
    expect(a.last('closed').reason).toBe('idle');
    expect(b.last('closed').reason).toBe('idle');
    expect(lobby.stats.rooms).toBe(0);
    expect(clock.pending).toBe(0);
  });
});

describe('reconnecting', () => {
  it('tells the one who stayed the deadline again, also when the clock never stopped', () => {
    const { a, b, tokenB, peer, clock } = table();
    b.drop();
    const deadline = a.last('state').deadline;
    a.clear();
    clock.advance(2_000);
    peer('Bob', { token: tokenB });
    expect(a.last('peer').connected).toBe(true);
    expect(a.last('state')).toMatchObject({ deadline, state: { turn: 0 } });
  });

  it('a fall survives a drop right after it, from either side', () => {
    const { a, b, tokenA, tokenB, peer } = table();
    a.say({ t: 'scratch', seq: a.last('state').seq });
    a.drop(); b.drop();
    const a2 = peer('Ann', { token: tokenA }), b2 = peer('Bob', { token: tokenB });
    for (const p of [a2, b2]) expect(p.last('state').state).toMatchObject({ turn: 1, shotsLeft: [7, 8], phase: 'aiming' });
    expect(b2.last('state').deadline).not.toBe(null);
  });

  it('leaves nothing behind after many games, however they end', () => {
    const { peer, lobby, clock } = setup({}, 0);
    for (let i = 0; i < 60; i++) {
      const a = peer('Ann', {}), b = peer('Bob', {});
      a.say({ t: 'quick' }); b.say({ t: 'quick' });
      a.say({ t: 'scratch', seq: a.last('state').seq });
      if (i % 3 === 0) { a.say({ t: 'leave' }); a.drop(); b.drop(); }
      else if (i % 3 === 1) { b.drop(); a.drop(); }
      else { b.drop(); clock.advance(70_000); a.drop(); }
    }
    clock.advance(70_000);
    expect(lobby.stats).toEqual({ players: 0, rooms: 0, queued: 0 });
    expect(clock.pending).toBe(0);
    expect((lobby as unknown as { tokens: Map<string, unknown> }).tokens.size).toBe(0);
  });

  it('stops the clock while the player to move is away and resumes with what was left', () => {
    const { a, b, clock, tokenA, peer } = table();
    const first = a.last('state');
    clock.advance(15_000);
    a.drop();
    expect(b.last('peer')).toEqual({ t: 'peer', connected: false, graceUntil: clock.now() + 60_000 });
    clock.advance(50_000);
    expect(b.all('timeout')).toHaveLength(0);
    const a2 = peer('Ann', { token: tokenA });
    expect(a2.last('room')).toMatchObject({ seat: 0, token: tokenA });
    expect(a2.last('state')).toMatchObject({ seq: first.seq, state: first.state, deadline: clock.now() + 25_000 });
    expect(b.last('peer')).toEqual({ t: 'peer', connected: true });
    expect(b.last('state').deadline).toBe(clock.now() + 25_000);
    a2.say({ t: 'shot', seq: first.seq, shot: softShot });
    expect(b.all('shot')).toHaveLength(1);
  });

  it('gives at least ten seconds back', () => {
    const { a, clock, tokenA, peer } = table();
    clock.advance(39_000);
    a.drop();
    clock.advance(5_000);
    expect(peer('Ann', { token: tokenA }).last('state').deadline).toBe(clock.now() + 10_000);
  });

  it('lets the clock run while only the waiting player is away, and stops it when the turn passes to them', () => {
    const { a, b, clock, tokenB, peer } = table();
    b.drop();
    a.say({ t: 'shot', seq: a.last('state').seq, shot: softShot });
    expect(a.last('shot').deadline).toBe(null);
    clock.advance(45_000);
    expect(a.all('timeout')).toHaveLength(0);
    const b2 = peer('Bob', { token: tokenB });
    expect(b2.last('state')).toMatchObject({ seq: a.last('shot').seq, deadline: clock.now() + CLOCK });
  });

  it('forfeits when the player does not return', () => {
    const { a, b, clock, lobby, tokenA, peer } = table();
    a.drop();
    clock.advance(59_999);
    expect(b.all('closed')).toHaveLength(0);
    clock.advance(1);
    expect(b.last('state').state).toMatchObject({ phase: 'game_end', winner: 1, endReason: 'forfeit' });
    expect(b.last('closed').reason).toBe('peer_left');
    expect(lobby.stats.rooms).toBe(0);
    expect(clock.pending).toBe(0);
    expect(peer('Ann', { token: tokenA }).last('error').code).toBe('no_room');
  });

  it('keeps the result for a winner who is away too', () => {
    const { a, b, clock, lobby, tokenB, peer } = table();
    a.drop();
    clock.advance(30_000);
    b.drop();
    clock.advance(40_000);
    expect(lobby.stats.rooms).toBe(1);
    const b2 = peer('Bob', { token: tokenB });
    expect(b2.last('state').state).toMatchObject({ phase: 'game_end', winner: 1 });
    expect(b2.last('closed').reason).toBe('peer_left');
    expect(lobby.stats.rooms).toBe(0);
  });

  it('closes when both stay away', () => {
    const { a, b, clock, lobby } = table();
    a.drop();
    b.drop();
    clock.advance(60_000);
    expect(lobby.stats).toEqual({ players: 0, rooms: 0, queued: 0 });
    expect(clock.pending).toBe(0);
  });

  it('gives the seat to the newest connection', () => {
    const { a, b, tokenA, peer } = table();
    const seq = a.last('state').seq;
    b.clear();
    const a2 = peer('Ann', { token: tokenA });
    expect(a.replaced).toBe(true);
    expect(b.all('peer')).toHaveLength(0);
    a.say({ t: 'shot', seq, shot: softShot });
    expect(b.all('shot')).toHaveLength(0);
    a2.say({ t: 'shot', seq, shot: softShot });
    expect(b.all('shot')).toHaveLength(1);
  });

  it('does not let repeated drops stall the game', () => {
    const { a, b, clock, tokenA, peer } = table();
    let p = a;
    for (let i = 0; i < 60 && b.all('timeout').length === 0; i++) {
      p.drop();
      clock.advance(55_000);
      p = peer('Ann', { token: tokenA });
    }
    expect(b.all('timeout').length).toBeGreaterThan(0);
  });

  it('starts only when the creator is back, and holds the empty seat longer before a game', () => {
    const { clock, peer } = setup();
    const a = peer();
    a.say({ t: 'create' });
    const { code, token } = a.last('room');
    a.drop();
    clock.advance(120_000);
    const b = peer('Bob');
    b.say({ t: 'join', code });
    expect(b.last('peer').connected).toBe(false);
    expect(b.all('state')).toHaveLength(0);
    const a2 = peer('Ann', { token });
    expect(a2.last('state').state.phase).toBe('aiming');
    expect(b.last('state').state.phase).toBe('aiming');
  });
});

describe('ending', () => {
  it('forfeits when a player leaves', () => {
    const { a, b, lobby } = table();
    a.say({ t: 'leave' });
    expect(b.last('state').state).toMatchObject({ winner: 1, endReason: 'forfeit' });
    expect(b.last('closed').reason).toBe('peer_left');
    expect(a.all('closed')).toHaveLength(0);
    expect(lobby.stats.rooms).toBe(0);
    b.say({ t: 'create' });
    expect(b.last('room').players[1]).toBe(null);
  });

  it('plays again when both ask, with the other player starting', () => {
    const t = table({ maxIdleTurns: 1000 });
    t.a.say({ t: 'rematch' });
    expect(t.a.all('rematch_wanted')).toHaveLength(0);
    // Two idle players would tie for ever, so Ann plays and Bob lets his turns run out.
    let end = t.a.got.at(-1)!;
    for (let i = 0; i < 100_000; i++) {
      end = t.a.got.filter((m) => m.t === 'state' || m.t === 'timeout' || m.t === 'shot').at(-1)!;
      if (!('state' in end) || end.state.phase === 'game_end') break;
      if (end.state.phase === 'aiming' && end.state.turn === 0) t.a.say({ t: 'shot', seq: end.seq, shot: chooseShot(end.state, 0, 'hard', () => 0.5) });
      else t.clock.advance(1000);
    }
    expect(end).toMatchObject({ state: { phase: 'game_end', winner: 0, endReason: 'points' } });
    const states = t.a.all('state').length;
    t.a.say({ t: 'rematch' });
    t.a.say({ t: 'rematch' });
    expect(t.b.all('rematch_wanted')).toEqual([{ t: 'rematch_wanted', seat: 0 }]);
    expect(t.a.all('state')).toHaveLength(states);
    t.b.say({ t: 'rematch' });
    const s = t.a.last('state');
    expect(s.state).toMatchObject({ phase: 'aiming', round: 1, starter: 1, turn: 1, points: [0, 0] });
    expect(s.seq).toBeGreaterThan('seq' in end ? end.seq : 0);
  }, 60_000);

  it('tells everyone on shutdown', () => {
    const { a, b, lobby, peer, clock } = table();
    const c = peer('Cy');
    c.say({ t: 'quick' });
    lobby.shutdown();
    for (const p of [a, b, c]) expect(p.all('closed')).toEqual([{ t: 'closed', reason: 'server_shutdown' }]);
    expect(clock.pending).toBe(0);
  });
});

describe('quick match', () => {
  it('pairs in order with the first player\'s looks', () => {
    const { peer, lobby } = setup();
    const a = peer('Ann', { skin: 'walnut', env: 'cottage' });
    const b = peer('Bob', { skin: 'quilt', env: 'hall' });
    a.say({ t: 'quick' });
    a.say({ t: 'quick' });
    expect(a.all('room')).toHaveLength(0);
    b.say({ t: 'quick' });
    expect(b.last('room')).toMatchObject({ skin: 'walnut', env: 'cottage' });
    expect(a.last('state').state.phase).toBe('aiming');
    expect(lobby.stats).toEqual({ players: 2, rooms: 1, queued: 0 });
  });

  it('never pairs a dead or silent connection', () => {
    const { peer, clock } = setup();
    const dead = peer('Dead');
    const silent = peer('Silent');
    dead.say({ t: 'quick' });
    dead.open = false; // closed, but the lobby has not heard yet
    silent.answers = false;
    silent.say({ t: 'quick' });
    const c = peer('Cy');
    c.say({ t: 'quick' });
    expect(c.all('room')).toHaveLength(0);
    clock.advance(2_500);
    expect(c.all('room')).toHaveLength(0);
    const d = peer('Di');
    d.say({ t: 'quick' });
    expect(d.last('room').players.map((p) => p?.name)).toEqual(['Cy', 'Di']);
  });

  it('honours cancel, also while a pairing is being checked', () => {
    const { peer, clock, lobby } = setup();
    const a = peer();
    const b = peer();
    a.say({ t: 'quick' });
    b.answers = false;
    b.say({ t: 'quick' });
    a.say({ t: 'cancel_quick' });
    clock.advance(5_000);
    expect(a.all('room')).toHaveLength(0);
    expect(lobby.stats.queued).toBe(0);
  });
});

describe('poses', () => {
  it('relays clamped poses, and aim only from the player to move', () => {
    const { a, b } = table();
    const wild = { side: 50, forward: 50, rise: -3, yaw: 9 };
    a.say({ t: 'pose', pose: wild, aim: { place: 99, aim: 99, drag: 99 } });
    expect(b.last('pose')).toEqual({ t: 'pose', pose: clampPose(wild), aim: { place: clampPlace(99), aim: Math.PI / 2, drag: 1 } });
    b.say({ t: 'pose', pose: wild, aim: { place: 0, aim: 0, drag: 0.5 } });
    expect(a.last('pose')).toEqual({ t: 'pose', pose: clampPose(wild) });
    b.clear();
    a.say('{"t":"pose","pose":{"side":1e999,"forward":0,"rise":0,"yaw":0}}');
    expect(b.got).toHaveLength(0);
  });
});
