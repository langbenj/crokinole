import { RULES, applyShot, chooseShot, clampPose, newGame, nearestFreePlace, nextRound, speedToPower, type AimPreview, type DiscId, type EnvironmentId, type GameState, type Pose, type Reaction, type Seat, type ServerMsg, type Shot, type SkinId } from './game/core.ts';
import type { Session } from './net.ts';
import { WHO_LEVELS, WHO_NAMES, type WhoId } from './people/who.ts';

export type Level = 'easy' | 'medium' | 'hard';
const ME: Seat = 0, BOT: Seat = 1;
const ease = (x: number) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };

/** The other chair without a server: same messages, no shot clock. */
export class Practice implements Session {
  readonly online = false;
  private state!: GameState; private seq = 0; private dead = false; private starter: Seat = Math.random() < 0.5 ? 0 : 1; private worker: Worker | null = null; private n = 0;
  private ask = new Map<number, (s: Shot | null) => void>(); private pose0: Pose = { side: 0, forward: 0, rise: 0, yaw: 0 };
  private stopped = 0; private lost = 0; private wake: Array<() => void> = [];
  /** His own watch: it stands still while the game is paused, and so does everything that waits on it. */
  private clock() { return (this.stopped || performance.now()) - this.lost; }
  pause(on: boolean) { if (on === !!this.stopped) return; if (on) this.stopped = performance.now(); else { this.lost += performance.now() - this.stopped; this.stopped = 0; for (const f of this.wake.splice(0)) f(); } }
  private async wait(ms: number): Promise<void> { const end = this.clock() + ms; for (;;) { if (this.stopped && !this.dead) await new Promise<void>((ok) => this.wake.push(ok)); const left = end - this.clock(); if (left <= 0 || this.dead) return; await new Promise((r) => setTimeout(r, left)); } }
  private level: Level;
  constructor(private out: (m: ServerMsg) => void, private me: { name: string; skin: SkinId; env: EnvironmentId; disc?: DiscId; disc2?: DiscId; who: WhoId }) {
    this.level = WHO_LEVELS[me.who];
    try { this.worker = new Worker(new URL('./game/bot.worker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (e: MessageEvent<{ n: number; shot: Shot | null }>) => { this.ask.get(e.data.n)?.(e.data.shot); this.ask.delete(e.data.n); };
      this.worker.onerror = () => { this.worker = null; for (const f of this.ask.values()) f(null); this.ask.clear(); };
    } catch { this.worker = null; }
  }
  /** Somebody else takes the chair in the middle of a game, and plays the way he plays. */
  change(who: WhoId) { this.level = WHO_LEVELS[who]; }
  start() {
    this.say({ t: 'room', code: '', seat: ME, token: '', skin: this.me.skin, env: this.me.env, players: [{ name: this.me.name, connected: true, disc: this.me.disc ?? 'board' }, { name: WHO_NAMES[this.me.who], connected: true, disc: this.me.disc2 ?? 'board' }] }); this.fresh();
  }
  private fresh() { this.state = newGame(this.starter); this.starter = this.starter === 0 ? 1 : 0; this.snapshot(); }
  /** Never inside the caller's own call: a real server cannot answer that fast either. */
  private say(m: ServerMsg) { queueMicrotask(() => { if (!this.dead) this.out(m); }); }
  private snapshot() { this.seq++; this.say({ t: 'state', seq: this.seq, state: this.state, deadline: null, serverNow: Date.now() }); void this.next(500); }

  shot(seq: number, shot: Shot) { if (seq !== this.seq || this.state.turn !== ME || this.state.phase !== 'aiming') { this.say({ t: 'error', code: 'stale', msg: 'The game has moved on' }); return; } this.play(ME, shot); }
  private play(seat: Seat, shot: Shot) {
    if (this.state.phase !== 'aiming') return;
    const r = applyShot(this.state, shot); this.state = r.state; this.seq++;
    this.say({ t: 'shot', seq: this.seq, seat, shot, ruling: r.ruling, state: r.state, deadline: null, serverNow: Date.now() }); void this.next(r.sim.duration * 1000 + 900);
  }
  /** The player has seen enough of the count: the next round, or the end, comes now and not after the pause. */
  goOn(): boolean { if (this.dead || this.stopped || this.state.phase !== 'round_end') return false; this.state = nextRound(this.state); this.snapshot(); return true; }
  private async next(after: number) {
    const seq = this.seq; await this.wait(after); if (this.dead || seq !== this.seq) return;
    if (this.state.phase === 'round_end') { await this.wait(RULES.roundPauseMs); if (this.dead || seq !== this.seq) return; if (this.state.phase === 'round_end') { this.state = nextRound(this.state); this.snapshot(); } return; }
    if (this.state.phase !== 'aiming' || this.state.turn !== BOT) return;
    const t0 = this.clock(), shot = await this.think(); if (this.dead || seq !== this.seq) return;
    await this.wait(Math.max(0, 500 + Math.random() * 500 - (this.clock() - t0))); await this.aim(shot, seq); if (this.dead || seq !== this.seq) return; this.play(BOT, shot);
  }
  private async think(): Promise<Shot> {
    let s: Shot | null = null;
    if (this.worker) { const n = ++this.n; s = await Promise.race([new Promise<Shot | null>((ok) => { this.ask.set(n, ok); this.worker!.postMessage({ n, state: this.state, seat: BOT, level: this.level }); }), this.wait(6000).then(() => null)]); this.ask.delete(n); }
    if (!s) { try { s = chooseShot(this.state, BOT, this.worker ? 'easy' : this.level, Math.random); } catch (e) { console.error('[practice] bot', e); s = { place: 0, aim: 0, power: speedToPower(1.3) }; } }
    return { ...s, place: nearestFreePlace(this.state.board, BOT, s.place) };
  }
  /**
   * What a person does: lean over to see the line, bring the disc over, set it down, line it up a little past and back, wind up, hold, flick.
   */
  private async aim(shot: Shot, seq: number): Promise<void> {
    const from = nearestFreePlace(this.state.board, BOT, 0), t0 = this.clock(), R = Math.random, take = 650, slide = 700 + 800 * Math.abs(shot.place - from), down = take + slide + 260, turn = 900 + R() * 450, load = 480 + 420 * shot.power, hold = 180 + R() * 280, over = (R() < 0.5 ? -1 : 1) * (0.05 + R() * 0.07), past = (R() < 0.5 ? -1 : 1) * 0.05;
    const way = Math.abs(shot.place) > 0.12 ? Math.sign(shot.place) : R() < 0.5 ? -1 : 1, far = Math.min(0.62, 0.3 + 0.2 * R() + 0.25 * Math.abs(shot.place)), bend = 0.2 + R() * 0.2, was = this.pose0, w1 = 2 + R(), w2 = 4.6 + R() * 1.6;
    for (;;) {
      const t = this.clock() - t0; if (this.dead || seq !== this.seq) return; const a = t - down - 260, l = a - turn * 0.8, s = Math.min(1, Math.max(0, (t - take) / slide));
      const w = a <= 0 ? 0 : ease(a / turn), aim: AimPreview = { place: from + (shot.place - from) * ease(s) + past * Math.sin(Math.PI * Math.max(0, (s - 0.55) / 0.45)), aim: shot.aim * w + over * Math.sin(Math.min(1, Math.max(0, a / turn)) * Math.PI) * (a > 0 ? 1 : 0), drag: shot.power * ease(l / load), ...(t < down ? { hold: true } : {}) };
      const k = ease(t / (take + slide)), busy = k * (1 - 0.75 * ease(l / load)); // he sits still for the shot itself
      const side = way * (far * k + 0.07 * busy * Math.sin(t / 1000 * w1) + 0.035 * busy * Math.sin(t / 1000 * w2)) + was.side * (1 - k);
      this.pose0 = clampPose({ side, forward: was.forward + (bend + 0.05 * busy * Math.sin(t / 1000 * w1 * 0.8) - was.forward) * k, rise: 0, yaw: was.yaw + (-shot.place * 0.35 - was.yaw) * k });
      this.say({ t: 'pose', pose: this.pose0, aim }); if (l > load + hold) break; await this.wait(50);
    }
    void (async () => { const p = this.pose0; for (let i = 1; i <= 14; i++) { await this.wait(66); if (this.dead) return; const k = 1 - ease(i / 14); this.pose0 = { side: p.side * k, forward: p.forward * k, rise: 0, yaw: p.yaw * k }; this.say({ t: 'pose', pose: this.pose0 }); } })();
  }
  pose() {} 
  react(r: Reaction) { if (r === 'gg' || Math.random() < 0.5) setTimeout(() => this.say({ t: 'react', r: r === 'gg' ? 'gg' : r === 'oops' ? 'laugh' : 'nice' }), 900 + Math.random() * 900); }
  rematch() { if (this.state.phase !== 'game_end') return; this.say({ t: 'rematch_wanted', seat: ME }); setTimeout(() => { if (!this.dead && this.state.phase === 'game_end') this.fresh(); }, 700); }
  leave() { this.dead = true; this.pause(false); this.worker?.terminate(); this.ask.clear(); }
}
