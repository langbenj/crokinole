import { fresh } from '../../files.ts';
import type { EnvironmentId } from '@crok/shared';
import { Bank, type BankKind } from './bank.ts';
import { buzz } from './buzz.ts';
import { renderGrain, renderPhrase, renderRoom, type HitKind, type TickKind } from './dsp.ts';
import { VOICES, Voices } from './voices.ts';

export interface SoundEvent { kind: HitKind | 'slide' | /** only felt: a quarter more power */ 'notch'; speed: number; pan: number; /** Seconds after the first of the hits that are handed over together. */ after?: number; /** The player's own hand did it: a phone that can, lets him feel it. */ feel?: boolean }
/** The choice in the settings: one tune, or another one every round. */
export type TrackId = 'random' | 'swing' | 'maple' | 'pegs' | 'accordion' | 'cool' | 'anthem';
export type Phrase = 'win' | 'tie' | 'loss' | 'match';

const ROOM_SECONDS: Record<EnvironmentId, number> = { bar: 0.4, kitchen: 0.32, cottage: 0.35, hall: 1.1, cafe: 0.45 };
const ROOM_SEND: Record<EnvironmentId, number> = { bar: 0.12, kitchen: 0.14, cottage: 0.1, hall: 0.24, cafe: 0.13 };
/** From a slider to a gain. Music has a steeper curve: at its default of 0.6 it is as loud as when the volume at 0.7 lay over it as well, and full on is as loud as it ever was. */
const FX_CURVE = 1.6; export const MUSIC_CURVE = (FX_CURVE * Math.log(0.6 * 0.7)) / Math.log(0.6);
const unit = (v: number) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
export const fxGain = (v: number) => Math.pow(unit(v), FX_CURVE), musicGain = (v: number) => Math.pow(unit(v), MUSIC_CURVE);
const side = (pan: number) => Math.max(-0.7, Math.min(0.7, (Number.isFinite(pan) ? pan : 0) * 0.7));

/** Bounded output whatever comes in: linear to 0.7, then a smooth shoulder that never passes 0.97. Input is scaled by 1/4. */
function shoulder(): Float32Array<ArrayBuffer> {
  const n = 4097, c = new Float32Array(n), k = 0.7, top = 0.97;
  for (let i = 0; i < n; i++) { const x = ((i / (n - 1)) * 2 - 1) * 4, a = Math.abs(x); c[i] = Math.sign(x) * (a <= k ? a : k + (top - k) * Math.tanh((a - k) / (top - k))); }
  return c;
}

/** The mixer. Takes any audio context so the same graph can be rendered offline for checks. */
export class Mixer {
  /** fx: what is hit, slid and clicked; loud: how loud that is. air: the room. bed: room and music together, silent while the page is hidden. master: all of it, for the mute. */
  readonly fx: GainNode; readonly loud: GainNode; readonly air: GainNode; readonly bed: GainNode; readonly master: GainNode;
  private room: ConvolverNode; private send: GainNode;
  private hiss: BiquadFilterNode; private hissGain: GainNode; private body: GainNode; private slidePan: StereoPannerNode;
  /** One chain for every sound that may be heard at once, made once: while discs move, nothing is made but the source that plays. */
  private chains: Array<{ gain: GainNode; tone: BiquadFilterNode; pan: StereoPannerNode; src: AudioBufferSourceNode | null }> = []; private voices = new Voices(); private phrases = new Map<Phrase, AudioBuffer>(); private saying: AudioBufferSourceNode | null = null;
  readonly bank: Bank;

  constructor(readonly ctx: BaseAudioContext, volume: number, air = 1, master = 1) {
    this.master = ctx.createGain(); this.master.gain.value = master;
    const pre = ctx.createGain(); pre.gain.value = 0.25;
    const lim = ctx.createWaveShaper(); lim.curve = shoulder();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10; comp.knee.value = 6; comp.ratio.value = 4; comp.attack.value = 0.002; comp.release.value = 0.09;
    this.fx = ctx.createGain(); this.bed = ctx.createGain(); this.loud = ctx.createGain(); this.loud.gain.value = volume; this.air = ctx.createGain(); this.air.gain.value = air;
    this.fx.connect(comp); comp.connect(this.loud); this.loud.connect(this.master); this.air.connect(this.bed); this.bed.connect(this.master);
    this.master.connect(pre); pre.connect(lim); lim.connect(ctx.destination);
    this.room = ctx.createConvolver(); this.room.normalize = false; this.send = ctx.createGain();
    this.fx.connect(this.send); this.send.connect(this.room); this.room.connect(comp);
    this.setRoom('bar'); this.bank = new Bank(ctx);
    for (let i = 0; i < VOICES; i++) { const gain = ctx.createGain(), tone = ctx.createBiquadFilter(), pan = ctx.createStereoPanner(); tone.type = 'highshelf'; tone.frequency.value = 2400; gain.connect(tone); tone.connect(pan); pan.connect(this.fx); this.chains.push({ gain, tone, pan, src: null }); }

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

  /** One of the rendered hits, a little higher or lower, brighter or duller, louder or softer each time. */
  private fire(kind: BankKind, speed: number, pan: number, when: number, gain = 1, pitch = 1): void {
    const hit = this.bank.pick(kind, speed), rate = pitch * (1 + (Math.random() - 0.5) * 0.06), loud = gain * hit.gain * (1 + (Math.random() - 0.5) * 0.2), at = Math.max(when, this.ctx.currentTime);
    const got = this.voices.ask(kind, loud * hit.peak, at, hit.buffer.duration / rate); if (!got) return;
    const c = this.chains[got.slot]!; if (c.src) { try { c.src.stop(got.cut); } catch { /* over already */ } }
    const s = (c.src = this.ctx.createBufferSource()); s.buffer = hit.buffer; s.playbackRate.value = rate; c.gain.gain.setValueAtTime(loud, at); c.tone.gain.setValueAtTime(hit.tone + (Math.random() - 0.5) * 4, at); c.pan.pan.setValueAtTime(side(pan), at);
    s.connect(c.gain); s.onended = () => s.disconnect(); s.start(at);
  }

  sound(e: SoundEvent, when = this.ctx.currentTime): void {
    if (e.kind === 'slide') return this.slide(e.speed, e.pan, when);
    if (e.kind !== 'notch') this.fire(e.kind, e.speed, e.pan, when + (e.after ?? 0));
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

  tick(kind: TickKind, pitch = 1, gain = 1, when = this.ctx.currentTime): void { this.fire(kind, 1, 0, when, gain, pitch); }
  private phraseOf(which: Phrase): AudioBuffer { let b = this.phrases.get(which); if (!b) { b = this.mono(renderPhrase(which, this.ctx.sampleRate)); this.phrases.set(which, b); } return b; }
  phrase(which: Phrase, when = this.ctx.currentTime): void { try { this.saying?.stop(when); } catch { /* over already */ } const s = (this.saying = this.ctx.createBufferSource()); s.buffer = this.phraseOf(which); s.connect(this.fx); s.onended = () => s.disconnect(); s.start(when); }
  /** Renders the next piece of what will be needed; false when all of it is there. */
  prepare(): boolean { if (this.bank.next()) return true; for (const p of ['win', 'tie', 'loss', 'match'] as const) if (!this.phrases.has(p)) { this.phraseOf(p); return true; } return false; }
}

/** What plays: the song with its words over the menus, and in every round one of the loops. from..to is the part that goes round, in seconds; the files hold a little more on both sides. */
interface Tune { file: string; from: number; to: number; start: number; level: number }
const SONG: Tune = { file: 'theme.mp3', from: 0.02, to: 73.25619, start: 0, level: 0.5 };
const loop = (id: string, length: number): Tune => ({ file: `loop-${id}.mp3`, from: 0.4, to: 0.4 + length, start: 0.4, level: 0.42 });
const LOOPS: Record<Exclude<TrackId, 'random'>, Tune> = { swing: loop('swing', 28.904), maple: loop('maple', 30.5753), pegs: loop('pegs', 31.1937), accordion: loop('accordion', 28.6121), cool: loop('cool', 29.8009), anthem: { file: 'theme.mp3', from: 43.377, to: 73.25619, start: 43.377, level: 0.26 } };
const NAMES = Object.keys(LOOPS) as Array<keyof typeof LOOPS>;
const FADE = 2.5; // seconds two copies of a bed overlap; also hides the encoder's padding

class Engine {
  private ctx: AudioContext | null = null; private mix: Mixer | null = null;
  private volume = 0.7; private roomy = 0.7; private muted = false; private env: EnvironmentId | null = null;
  private beds = new Map<EnvironmentId, Promise<AudioBuffer | null>>();
  private bedGain: GainNode | null = null; private bedTimer = 0; private bedSerial = 0;
  private armed = false;
  private music = 0.6; private atTable = false; private track: TrackId = 'random'; private drawn: keyof typeof LOOPS = NAMES[Math.floor(Math.random() * NAMES.length)]!; private roundKey = '';
  private files = new Map<string, Promise<AudioBuffer | null>>(); private now: { tune: Tune; gain: GainNode; src: AudioBufferSourceNode } | null = null; private wanted: Tune | null = null;

  private file(name: string): Promise<AudioBuffer | null> {
    let f = this.files.get(name); const ctx = this.ctx!;
    if (!f) { f = fetch(fresh(`${import.meta.env.BASE_URL}audio/${name}`)).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status))))).then((b) => ctx.decodeAudioData(b)).catch(() => { this.files.delete(name); return null; }); this.files.set(name, f); }
    return f;
  }
  private tune(): Tune { return this.atTable ? LOOPS[this.track === 'random' ? this.drawn : this.track] : SONG; }
  private tuneLevel(t: Tune) { return musicGain(this.music) * t.level * 1.6; }
  /** Puts on what belongs here now and fades out what was playing. Never starts silent: a song would be over before it is heard. */
  private playTune(): void {
    if (!this.ctx || !this.mix || this.muted || this.music <= 0) return; const t = this.tune(), ctx = this.ctx, mix = this.mix; if (this.wanted === t) return; this.wanted = t;
    void this.file(t.file).then((buf) => {
      if (this.wanted !== t) return; if (!buf) { this.wanted = null; return; } this.fadeTune(t === SONG ? 0.25 : 0.5);
      const src = ctx.createBufferSource(), gain = ctx.createGain(); src.buffer = buf; src.loop = true; src.loopStart = t.from; src.loopEnd = Math.min(t.to, buf.duration); src.connect(gain); gain.connect(mix.bed);
      gain.gain.value = 0; gain.gain.setTargetAtTime(this.tuneLevel(t), ctx.currentTime, t === SONG ? 0.03 : 0.25); src.start(0, t.start); this.now = { tune: t, gain, src };
    });
  }
  private fadeTune(time: number): void { const n = this.now, c = this.ctx; this.now = null; if (!n || !c) return; n.gain.gain.cancelScheduledValues(c.currentTime); n.gain.gain.setTargetAtTime(0, c.currentTime, time); n.src.stop(c.currentTime + time * 6); n.src.onended = () => n.gain.disconnect(); }
  setMusic(v: number, track: TrackId = this.track): void { this.music = Math.max(0, Math.min(1, v)); this.track = track; if (this.now && this.ctx) this.now.gain.gain.setTargetAtTime(this.tuneLevel(this.now.tune), this.ctx.currentTime, 0.05); this.playTune(); }
  private draw(): void { const rest = NAMES.filter((n) => n !== this.drawn); this.drawn = rest[Math.floor(Math.random() * rest.length)]!; }
  /** The menus have the song, the table has the loops. */
  table(on: boolean): void { if (on === this.atTable) return; this.atTable = on; if (on) this.draw(); else this.roundKey = ''; this.playTune(); }
  /** Call with something that names the round: a new one draws another tune, never the same twice running. */
  round(key: string): void { if (key === this.roundKey) return; const first = !this.roundKey; this.roundKey = key; if (first) return; /* drawn on sitting down */ this.draw(); if (this.atTable) this.playTune(); }

  /** Browsers only allow sound after a gesture. Safe to call more than once. */
  arm(): void {
    if (this.armed || typeof window === 'undefined') return;
    this.armed = true; window.setTimeout(() => { if (!this.muted && this.music > 0) void fetch(fresh(`${import.meta.env.BASE_URL}audio/${SONG.file}`)).then((r) => r.arrayBuffer()).catch(() => {}); /* waits in the browser's cache for the first tap */ }, 1200);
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
      this.mix = new Mixer(this.ctx, fxGain(this.volume), fxGain(this.roomy), this.muted ? 0 : 1);
      if (this.env) { this.mix.setRoom(this.env); this.startBed(this.env); }
      const mix = this.mix, more = () => { if (this.mix === mix && mix.prepare()) window.setTimeout(more, 25); }; window.setTimeout(more, 25); // a hit takes a few ms to render on a phone, so one at a time while nothing moves yet
      this.playTune();
    } catch { this.ctx = null; this.mix = null; }
  }

  private ready() { return this.mix && this.ctx && this.ctx.state === 'running' && !this.muted ? this.mix : null; }
  get state(): string { return this.ctx?.state ?? 'locked'; }

  /** Effects and room each have their own; the mute is over everything, the music too. */
  setLevels(effects: number, room: number, muted: boolean): void {
    this.volume = unit(effects); this.roomy = unit(room); this.muted = muted;
    if (this.mix && this.ctx) for (const [g, x] of [[this.mix.loud, fxGain(effects)], [this.mix.air, fxGain(room)], [this.mix.master, muted ? 0 : 1]] as const) g.gain.setTargetAtTime(x, this.ctx.currentTime, 0.02);
    if (!muted) this.playTune();
  }
  sound(e: SoundEvent): void { if (e.feel && !this.muted && this.volume > 0) buzz(e.kind, e.speed); if (e.kind !== 'notch') this.ready()?.sound(e); }
  /** A finger on a wooden button. */
  tick(pitch?: number, gain?: number): void { this.ready()?.tick('tap', pitch, gain); }
  /** One more disc counted. */
  count(pitch?: number, gain?: number): void { this.ready()?.tick('count', pitch, gain); }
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
      p = fetch(fresh(`${import.meta.env.BASE_URL}audio/${env}.mp3`))
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then((b) => ctx.decodeAudioData(b)).catch(() => { this.beds.delete(env); return null; });
      this.beds.set(env, p);
    }
    void p.then((buf) => {
      if (!buf || serial !== this.bedSerial) return;
      const out = ctx.createGain(); out.connect(mix.air); this.bedGain = out;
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
