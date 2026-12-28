import { RULES, applyShot, applyTimeout, chooseShot, clampPose, newGame, nearestFreePlace, nextRound, speedToPower, type AimPreview, type EnvironmentId, type GameState, type Pose, type Reaction, type Seat, type ServerMsg, type Shot, type SkinId } from './game/core.ts';
import type { Session } from './net.ts';

export type Level = 'easy' | 'medium' | 'hard';
const ME: Seat = 0, BOT: Seat = 1, wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const ease = (x: number) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
export const BOT_NAMES: Record<Level, string> = { easy: 'Walt', medium: 'Ray', hard: 'Dale' };

/** The other chair without a server: same messages, no shot clock. */
export class Practice implements Session {
  readonly online = false;
  private state!: GameState; private seq = 0; private dead = false; private starter: Seat = Math.random() < 0.5 ? 0 : 1; private worker: Worker | null = null; private n = 0;
  private ask = new Map<number, (s: Shot | null) => void>(); private pose0: Pose = { side: 0, forward: 0, rise: 0, yaw: 0 };
  constructor(private level: Level, private out: (m: ServerMsg) => void, private me: { name: string; skin: SkinId; env: EnvironmentId }) {
    try { this.worker = new Worker(new URL('./game/bot.worker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (e: MessageEvent<{ n: number; shot: Shot | null }>) => { this.ask.get(e.data.n)?.(e.data.shot); this.ask.delete(e.data.n); };
      this.worker.onerror = () => { this.worker = null; for (const f of this.ask.values()) f(null); this.ask.clear(); };
    } catch { this.worker = null; }
  }
  start() {
    this.say({ t: 'room', code: '', seat: ME, token: '', skin: this.me.skin, env: this.me.env, players: [{ name: this.me.name, connected: true }, { name: BOT_NAMES[this.level], connected: true }] }); this.fresh();
  }
  private fresh() { this.state = newGame(this.starter); this.starter = this.starter === 0 ? 1 : 0; this.snapshot(); }
  /** Never inside the caller's own call: a real server cannot answer that fast either. */
  private say(m: ServerMsg) { queueMicrotask(() => { if (!this.dead) this.out(m); }); }
  private snapshot() { this.seq++; this.say({ t: 'state', seq: this.seq, state: this.state, deadline: null, serverNow: Date.now() }); void this.next(500); }

  shot(seq: number, shot: Shot) { if (seq !== this.seq || this.state.turn !== ME || this.state.phase !== 'aiming') { this.say({ t: 'error', code: 'stale', msg: 'The game has moved on' }); return; } this.play(ME, shot); }
  /** He waits until I am back in my chair. */
  scratch(seq: number) {
    if (seq !== this.seq || this.state.turn !== ME || this.state.phase !== 'aiming') return; this.state = applyTimeout(this.state); this.seq++;
    this.say({ t: 'timeout', seq: this.seq, seat: ME, why: 'scratch', state: this.state, deadline: null, serverNow: Date.now() }); void this.next(2400);
  }
  private play(seat: Seat, shot: Shot) {
    if (this.state.phase !== 'aiming') return;
    const r = applyShot(this.state, shot); this.state = r.state; this.seq++;
    this.say({ t: 'shot', seq: this.seq, seat, shot, ruling: r.ruling, state: r.state, deadline: null, serverNow: Date.now() }); void this.next(r.sim.duration * 1000 + 900);
  }
  private async next(after: number) {
    const seq = this.seq; await wait(after); if (this.dead || seq !== this.seq) return;
    if (this.state.phase === 'round_end') { await wait(RULES.roundPauseMs); if (this.dead || seq !== this.seq) return; if (this.state.phase === 'round_end') { this.state = nextRound(this.state); this.snapshot(); } return; }
    if (this.state.phase !== 'aiming' || this.state.turn !== BOT) return;
    const t0 = performance.now(), shot = await this.think(); if (this.dead || seq !== this.seq) return;
    await wait(Math.max(0, 500 + Math.random() * 500 - (performance.now() - t0))); await this.aim(shot, seq); if (this.dead || seq !== this.seq) return; this.play(BOT, shot);
  }
  private async think(): Promise<Shot> {
    let s: Shot | null = null;
    if (this.worker) { const n = ++this.n; s = await Promise.race([new Promise<Shot | null>((ok) => { this.ask.set(n, ok); this.worker!.postMessage({ n, state: this.state, seat: BOT, level: this.level }); }), wait(6000).then(() => null)]); this.ask.delete(n); }
    if (!s) { try { s = chooseShot(this.state, BOT, this.worker ? 'easy' : this.level, Math.random); } catch (e) { console.error('[practice] bot', e); s = { place: 0, aim: 0, power: speedToPower(1.3) }; } }
    return { ...s, place: nearestFreePlace(this.state.board, BOT, s.place) };
  }
  /** What a person does: slide the disc into place, line it up a little past and back, wind up, hold, flick. */
  private async aim(shot: Shot, seq: number) {
    const from = nearestFreePlace(this.state.board, BOT, 0), t0 = performance.now(), slide = 450 + 700 * Math.abs(shot.place - from), turn = 750 + Math.random() * 350, load = 420 + 380 * shot.power, hold = 160 + Math.random() * 260, over = (Math.random() < 0.5 ? -1 : 1) * (0.05 + Math.random() * 0.07);
    const lean: Pose = clampPose({ side: shot.place * 0.55, forward: 0.25 + Math.random() * 0.3, rise: 0, yaw: -shot.place * 0.4 }), was = this.pose0;
    for (;;) {
      const t = performance.now() - t0; if (this.dead || seq !== this.seq) return; const a = t - slide, l = a - turn * 0.8;
      const w = a <= 0 ? 0 : ease(a / turn), aim: AimPreview = { place: from + (shot.place - from) * ease(t / slide), aim: shot.aim * w + over * Math.sin(Math.min(1, Math.max(0, a / turn)) * Math.PI) * (a > 0 ? 1 : 0), drag: shot.power * ease(l / load) }, k = ease(t / (slide + turn * 0.5));
      this.pose0 = { side: was.side + (lean.side - was.side) * k, forward: was.forward + (lean.forward - was.forward) * k, rise: 0, yaw: was.yaw + (lean.yaw - was.yaw) * k };
      this.say({ t: 'pose', pose: this.pose0, aim }); if (l > load + hold) break; await wait(66);
    }
    void (async () => { const p = this.pose0; for (let i = 1; i <= 14; i++) { await wait(66); if (this.dead) return; const k = 1 - ease(i / 14); this.pose0 = { side: p.side * k, forward: p.forward * k, rise: 0, yaw: p.yaw * k }; this.say({ t: 'pose', pose: this.pose0 }); } })();
  }
  pose() {} 
  react(r: Reaction) { if (r === 'gg' || Math.random() < 0.5) setTimeout(() => this.say({ t: 'react', r: r === 'gg' ? 'gg' : r === 'oops' ? 'laugh' : 'nice' }), 900 + Math.random() * 900); }
  rematch() { if (this.state.phase !== 'game_end') return; this.say({ t: 'rematch_wanted', seat: ME }); setTimeout(() => { if (!this.dead) this.fresh(); }, 700); }
  leave() { this.dead = true; this.worker?.terminate(); this.ask.clear(); }
}
