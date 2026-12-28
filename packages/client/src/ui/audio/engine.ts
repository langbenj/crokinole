import type { EnvironmentId } from '@crok/shared';
import { renderGrain, renderHit, renderPhrase, renderRoom, renderTick, type HitKind } from './dsp.ts';

export interface SoundEvent { kind: HitKind | 'slide'; speed: number; pan: number }
export type Phrase = 'win' | 'tie' | 'loss' | 'match';

const ROOM_SECONDS: Record<EnvironmentId, number> = { bar: 0.4, kitchen: 0.32, cottage: 0.35, hall: 1.1, cafe: 0.45 };
const ROOM_SEND: Record<EnvironmentId, number> = { bar: 0.12, kitchen: 0.14, cottage: 0.1, hall: 0.24, cafe: 0.13 };
const side = (pan: number) => Math.max(-0.7, Math.min(0.7, (Number.isFinite(pan) ? pan : 0) * 0.7));

/** Bounded output whatever comes in: linear to 0.7, then a smooth shoulder that never passes 0.97. Input is scaled by 1/4. */
function shoulder(): Float32Array<ArrayBuffer> {
  const n = 4097, c = new Float32Array(n), k = 0.7, top = 0.97;
  for (let i = 0; i < n; i++) { const x = ((i / (n - 1)) * 2 - 1) * 4, a = Math.abs(x); c[i] = Math.sign(x) * (a <= k ? a : k + (top - k) * Math.tanh((a - k) / (top - k))); }
  return c;
}

/** The mixer. Takes any audio context so the same graph can be rendered offline for checks. */
export class Mixer {
  readonly fx: GainNode; readonly bed: GainNode; readonly master: GainNode;
  private room: ConvolverNode; private send: GainNode;
  private hiss: BiquadFilterNode; private hissGain: GainNode; private body: GainNode; private slidePan: StereoPannerNode;
  private live = 0;

  constructor(readonly ctx: BaseAudioContext, volume: number) {
    this.master = ctx.createGain(); this.master.gain.value = volume;
    const pre = ctx.createGain(); pre.gain.value = 0.25;
    const lim = ctx.createWaveShaper(); lim.curve = shoulder();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10; comp.knee.value = 6; comp.ratio.value = 4; comp.attack.value = 0.002; comp.release.value = 0.09;
    this.fx = ctx.createGain(); this.bed = ctx.createGain();
    this.fx.connect(comp); comp.connect(this.master); this.bed.connect(this.master);
    this.master.connect(pre); pre.connect(lim); lim.connect(ctx.destination);
    this.room = ctx.createConvolver(); this.room.normalize = false; this.send = ctx.createGain();
    this.fx.connect(this.send); this.send.connect(this.room); this.room.connect(comp);
    this.setRoom('bar');

    const grain = ctx.createBufferSource(); grain.buffer = this.mono(renderGrain(ctx.sampleRate)); grain.loop = true;
    this.hiss = ctx.createBiquadFilter(); this.hiss.type = 'bandpass'; this.hiss.Q.value = 0.55; this.hiss.frequency.value = 1500;
    this.hissGain = ctx.createGain(); this.hissGain.gain.value = 0;
    const low = ctx.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 320;
    this.body = ctx.createGain(); this.body.gain.value = 0;
    this.slidePan = ctx.createStereoPanner();
    const soft = ctx.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 3600; soft.Q.value = 0.5;
    grain.connect(this.hiss); this.hiss.connect(soft); soft.connect(this.hissGain); this.hissGain.connect(this.slidePan);
    grain.connect(low); low.connect(this.body); this.body.connect(this.slidePan);
    this.slidePan.connect(this.fx); grain.start();
  }

  private mono(data: Float32Array): AudioBuffer {
    const b = this.ctx.createBuffer(1, data.length, this.ctx.sampleRate); b.getChannelData(0).set(data); return b;
  }

  setRoom(env: EnvironmentId): void {
    const [l, r] = renderRoom(this.ctx.sampleRate, ROOM_SECONDS[env]);
    const b = this.ctx.createBuffer(2, l.length, this.ctx.sampleRate); b.getChannelData(0).set(l); b.getChannelData(1).set(r);
    this.room.buffer = b; this.send.gain.value = ROOM_SEND[env];
  }

  private fire(data: Float32Array, pan: number, when: number, gain = 1): void {
    if (this.live > 28) return;
    const s = this.ctx.createBufferSource(), p = this.ctx.createStereoPanner(), g = this.ctx.createGain();
    s.buffer = this.mono(data); p.pan.value = side(pan); g.gain.value = gain;
    s.connect(g); g.connect(p); p.connect(this.fx); this.live++;
    s.onended = () => { this.live--; p.disconnect(); }; s.start(when);
  }

  sound(e: SoundEvent, when = this.ctx.currentTime): void {
    if (e.kind === 'slide') return this.slide(e.speed, e.pan, when);
    this.fire(renderHit(e.kind, e.speed, this.ctx.sampleRate), e.pan, when);
  }

  /** Call as often as the disc moves; it fades by itself 0.12 s after the last call. */
  private slide(speed: number, pan: number, t: number): void {
    const v = Math.max(0, Math.min(1, (Number.isFinite(speed) ? speed : 0) / 4)), a = v < 0.004 ? 0 : 0.26 * Math.pow(v, 0.8);
    for (const [p, x] of [[this.hissGain.gain, a], [this.body.gain, a * 1.5]] as const) {
      p.cancelScheduledValues(t); p.setTargetAtTime(x, t, 0.025); p.setTargetAtTime(0, t + 0.12, 0.05);
    }
    this.hiss.frequency.cancelScheduledValues(t); this.hiss.frequency.setTargetAtTime(700 + 2300 * Math.pow(v, 0.7), t, 0.03);
    this.slidePan.pan.cancelScheduledValues(t); this.slidePan.pan.setTargetAtTime(side(pan), t, 0.03);
  }

  tick(pitch = 1, gain = 1, when = this.ctx.currentTime): void { this.fire(renderTick(this.ctx.sampleRate, pitch), 0, when, gain); }
  phrase(which: Phrase, when = this.ctx.currentTime): void { this.fire(renderPhrase(which, this.ctx.sampleRate), 0, when); }
}

/** The theme: sung once, then its instrumental goes round from the band's first hit to its last, 64 beats later. */
const THEME = { file: 'theme.mp3', from: 43.377, to: 73.25619, home: 0.5, sung: 0.4 /* at the table, while they sing */, table: 0.26 };
const FADE = 2.5; // seconds two copies of a bed overlap; also hides the encoder's padding

class Engine {
  private ctx: AudioContext | null = null; private mix: Mixer | null = null;
  private volume = 0.7; private muted = false; private env: EnvironmentId | null = null;
  private beds = new Map<EnvironmentId, Promise<AudioBuffer | null>>();
  private bedGain: GainNode | null = null; private bedTimer = 0; private bedSerial = 0;
  private armed = false;
  private music = 0.6; private atTable = false; private themeFile: Promise<ArrayBuffer | null> | null = null; private themeGain: GainNode | null = null; private themeOn = false; private singing = false;

  private fetchTheme() { return (this.themeFile ??= fetch(`${import.meta.env.BASE_URL}audio/${THEME.file}`).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null)); }
  private themeLevel() { return Math.pow(this.music, 1.6) * (!this.atTable ? THEME.home : this.singing ? THEME.sung : THEME.table) * 1.6; }
  /** Starts with the first tap; whoever is at the table already gets the instrumental only. Never starts silent: the song would be over before it is heard. */
  private startTheme(): void {
    if (this.themeOn || !this.ctx || !this.mix || this.muted || this.music <= 0) return; this.themeOn = true; const ctx = this.ctx, mix = this.mix, sung = !this.atTable; // the first tap is often the one that starts a game
    void this.fetchTheme().then((b) => (b ? ctx.decodeAudioData(b) : null)).then((buf) => {
      if (!buf) { this.themeOn = false; this.themeFile = null; return; }
      const s = ctx.createBufferSource(), g = this.themeGain = ctx.createGain(); s.buffer = buf; s.loop = true; s.loopStart = THEME.from; s.loopEnd = Math.min(THEME.to, buf.duration); s.connect(g); g.connect(mix.bed);
      this.singing = sung; if (sung) window.setTimeout(() => { this.singing = false; this.themeTo(1.2); }, THEME.from * 1000);
      g.gain.value = 0; g.gain.setTargetAtTime(this.themeLevel(), ctx.currentTime, sung ? 0.03 : 0.8); s.start(0, sung ? 0 : THEME.from);
    }).catch(() => { this.themeOn = false; this.themeFile = null; });
  }
  setMusic(v: number): void { this.music = Math.max(0, Math.min(1, v)); this.themeTo(0.05); this.startTheme(); }
  /** During a game the music steps back behind the discs. */
  table(on: boolean): void { if (on === this.atTable) return; this.atTable = on; this.themeTo(0.9); }
  private themeTo(time: number) { if (this.themeGain && this.ctx) this.themeGain.gain.setTargetAtTime(this.themeLevel(), this.ctx.currentTime, time); }

  /** Browsers only allow sound after a gesture. Safe to call more than once. */
  arm(): void {
    if (this.armed || typeof window === 'undefined') return;
    this.armed = true; window.setTimeout(() => { if (!this.muted && this.music > 0) void this.fetchTheme(); }, 1200);
    const unlock = () => {
      if (!this.ctx) this.open();
      if (this.ctx && this.ctx.state !== 'running') void this.ctx.resume().catch(() => {});
    };
    for (const e of ['pointerdown', 'pointerup', 'touchend', 'keydown']) window.addEventListener(e, unlock, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx || !this.mix) return;
      if (!document.hidden && this.ctx.state !== 'running') void this.ctx.resume().catch(() => {});
      this.mix.bed.gain.setTargetAtTime(document.hidden ? 0 : 1, this.ctx.currentTime, 0.3);
    });
  }

  private open(): void {
    try {
      this.ctx = new AudioContext({ latencyHint: 'interactive' });
      this.mix = new Mixer(this.ctx, this.level());
      if (this.env) { this.mix.setRoom(this.env); this.startBed(this.env); }
      this.startTheme();
    } catch { this.ctx = null; this.mix = null; }
  }

  private level() { return this.muted ? 0 : Math.pow(this.volume, 1.6); }
  private ready() { return this.mix && this.ctx && this.ctx.state === 'running' && !this.muted ? this.mix : null; }
  get state(): string { return this.ctx?.state ?? 'locked'; }

  setVolume(v: number, muted: boolean): void {
    this.volume = Math.max(0, Math.min(1, v)); this.muted = muted;
    if (this.mix && this.ctx) this.mix.master.gain.setTargetAtTime(this.level(), this.ctx.currentTime, 0.02); if (!muted) this.startTheme();
  }
  sound(e: SoundEvent): void { this.ready()?.sound(e); }
  tick(pitch?: number, gain?: number): void { this.ready()?.tick(pitch, gain); }
  phrase(w: Phrase): void { this.ready()?.phrase(w); }

  ambience(env: EnvironmentId | null): void {
    if (env === this.env) return;
    this.env = env;
    if (!this.mix) return;
    if (env) { this.mix.setRoom(env); this.startBed(env); } else this.stopBed();
  }

  private stopBed(): void {
    this.bedSerial++; window.clearTimeout(this.bedTimer);
    const g = this.bedGain, c = this.ctx; this.bedGain = null;
    if (g && c) { g.gain.cancelScheduledValues(c.currentTime); g.gain.setTargetAtTime(0, c.currentTime, 0.5); window.setTimeout(() => g.disconnect(), 4000); }
  }

  private startBed(env: EnvironmentId): void {
    this.stopBed();
    const ctx = this.ctx!, mix = this.mix!, serial = this.bedSerial;
    let p = this.beds.get(env);
    if (!p) {
      p = fetch(`${import.meta.env.BASE_URL}audio/${env}.mp3`)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then((b) => ctx.decodeAudioData(b)).catch(() => { this.beds.delete(env); return null; });
      this.beds.set(env, p);
    }
    void p.then((buf) => {
      if (!buf || serial !== this.bedSerial) return;
      const out = ctx.createGain(); out.connect(mix.bed); this.bedGain = out;
      const steps = 24, up = new Float32Array(steps), down = new Float32Array(steps);
      for (let i = 0; i < steps; i++) { const a = ((i / (steps - 1)) * Math.PI) / 2; up[i] = Math.sin(a); down[i] = Math.cos(a); }
      const next = (at: number) => {
        const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buf; s.connect(g); g.connect(out);
        const end = at + buf.duration, start = end - FADE - 0.05;
        g.gain.value = 0; g.gain.setValueCurveAtTime(up, at, FADE); g.gain.setValueCurveAtTime(down, start, FADE);
        s.start(at); s.stop(end); s.onended = () => g.disconnect();
        const wait = () => {
          if (serial !== this.bedSerial) return;
          if (ctx.currentTime > start - 2) next(Math.max(start, ctx.currentTime + 0.02));
          else this.bedTimer = window.setTimeout(wait, 1000);
        };
        this.bedTimer = window.setTimeout(wait, 1000);
      };
      next(ctx.currentTime + 0.05);
    });
  }
}

export const audio = new Engine();
/** Fades to the ambience bed of a place, or to silence with null. Remembered until sound is unlocked. */
export const playAmbience = (env: EnvironmentId | null): void => audio.ambience(env);
