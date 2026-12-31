/**
 * Filmed people: short clips of real-looking people, cut out, standing in the room in place of the 3D figures.
 *
 *   const films = await loadFilms('bar', kit, root);   // null when the room has no manifest (public/films/bar.json)
 *   films.attach(scheduler);                           // the 3D people they stand in for go, their gags too, the filmed gags join
 *   films.update(dt, { calm, still }, eye, side);      // every frame
 *
 * Each figure has two video elements and never more: one plays, the other gets the next clip ready. A clip is only shown after its first
 * frame has really been decoded, and then faded in over about six frames, so there is never a black or empty picture. How to add
 * somebody: FILMS.md. What has no clip, or cannot play and has no still, stays the 3D person it was.
 */
import * as THREE from 'three';
import { contact } from './beast.ts';
import { FLOOR, type Kit } from './kit.ts';
import type { Gag, GagScheduler } from './gags.ts';
import type { Actor } from './people.ts';
import { callNames, decoders, facing, filmStarts, oneByOne, readManifest, shareDecoders, sideOf, type FilmGag, type FilmSpec } from './film.plan.ts';
import { filmMaterials, type FilmUniforms } from './film.shader.ts';

/** Seconds: six frames of the crossfade; how long before the end the next clip is started; how long a clip may take to show its first frame. */
const FADE = 0.25, LEAD = 0.12, PATIENCE = 5;
/** Seconds without a new picture of the room after which everything stops, and after which the decoders are given back. */
const DOZE = 2.5, SLEEP = 8;
/** What the 3D people carry, by name of the object in the room: it goes with them. More of it: `hides` in the manifest. */
const PROPS: Record<string, string[]> = {
  bartender: ['pint', 'cloth', 'shaker', 'coupe', 'bottle', 'tumbler', 'stream', 'umbrellas'], ines: ['waitress-tray', 'waitress-rag'],
  grandma: ['dough', 'pin', 'cutter', 'oven-tray', 'cookies', 'fork', 'plate'], pip: ['batter-bowl', 'spoon', 'paper-plane'], opa: ['rake', 'shears', 'ladder'],
  caretaker: ['broom'], organiser: ['clipboard'], angler: ['rod'], bert: ['tongs'], sol: ['milk-pot', 'coffee-cup', 'steam'], mira: ['tower'], kofi: ['tower'], greta: ['die'],
};

type Layer = { tex: THREE.Texture; still: boolean };
const now = () => performance.now() / 1000;

/** One video element and its texture. */
class Reel {
  readonly el: HTMLVideoElement; readonly tex: THREE.VideoTexture; url = '';
  /** A frame of the present run has been decoded. */
  shown = false; started = 0; refused = false; broken = false; private run = 0; private handle = 0;
  constructor(box: HTMLElement) {
    const v = (this.el = document.createElement('video')); v.muted = true; v.defaultMuted = true; v.playsInline = true; v.preload = 'auto'; v.disablePictureInPicture = true;
    v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', ''); v.tabIndex = -1; v.style.cssText = 'position:absolute;width:1px;height:1px'; box.append(v);
    this.tex = new THREE.VideoTexture(v); this.tex.colorSpace = THREE.NoColorSpace; // the matte is no colour: the shader decodes the other half by itself
    v.addEventListener('error', () => { if (this.url) this.broken = true; });
  }
  /** Gets a clip ready without playing it. */
  load(url: string): void {
    if (this.url === url) { if (this.el.currentTime > 0) this.el.currentTime = 0; return; }
    this.url = url; this.broken = this.shown = false; this.el.src = url; this.el.load();
  }
  start(url: string): void {
    filmStarts.n++; this.load(url); this.shown = this.refused = false; this.started = now(); const me = ++this.run, v = this.el;
    if (this.handle) v.cancelVideoFrameCallback?.(this.handle);
    if ('requestVideoFrameCallback' in v) { const seen = (_t: number, m: { mediaTime: number }) => { if (me !== this.run) return; if (m.mediaTime < 0.6 + now() - this.started) { this.shown = true; this.handle = 0; } else this.handle = v.requestVideoFrameCallback(seen); }; this.handle = v.requestVideoFrameCallback(seen); } // a late frame of the last run does not count; a slow machine may well skip the first second of this one
    v.play().catch((e: unknown) => { if (me === this.run && (e as DOMException)?.name === 'NotAllowedError') this.refused = true; else if (me === this.run && (e as DOMException)?.name === 'NotSupportedError') this.broken = true; });
  }
  /** For browsers that do not tell about their frames. */
  look(): boolean { const v = this.el; if (!this.shown && !('requestVideoFrameCallback' in v) && (v as HTMLVideoElement).readyState >= 2 && !(v as HTMLVideoElement).seeking && (v as HTMLVideoElement).currentTime > 0) this.shown = true; return this.shown; }
  get left(): number { const d = this.el.duration; return this.el.ended ? 0 : Number.isFinite(d) ? d - this.el.currentTime : 9; }
  get plays(): boolean { return !!this.url && !this.el.paused && !this.el.ended; }
  resume(): void { if (this.url && this.el.paused && !this.el.ended) this.el.play().catch(() => {}); }
  pause(): void { this.el.pause(); }
  /** Gives the decoder back. The last picture stays on the graphics chip. */
  free(): void { if (!this.url) return; this.run++; this.url = ''; this.shown = false; this.el.pause(); this.el.removeAttribute('src'); this.el.load(); }
  dispose(): void { this.free(); this.tex.dispose(); this.el.remove(); }
}

/** A person, or a group filmed together. */
export class Film {
  readonly root = new THREE.Group(); readonly side: -1 | 1;
  private readonly u: FilmUniforms; private reels: [Reel, Reel]; private readonly geo: THREE.PlaneGeometry; private readonly mats: THREE.Material[];
  /** What is on show, and what is coming in over it. reel -1 = the still. */
  private on = -1; private next: number | null = null; private k = 0; private has = false;
  private clip: 'idle' | FilmGag = 'idle'; private coming: 'idle' | FilmGag = 'idle';
  private asked: { gag: FilmGag; at: number } | null = null; private retry = 0; private misses = 0; private lastIdle = '';
  /** Seconds (of the game's clock: a slow machine draws seldom) since it was last inside the picture. Somebody nobody sees needs no decoder: while a player bends over the board they all rest. */
  unseen = 0; /** when it was last let start */ turn = 0; allowed = false; blocked = false;

  constructor(readonly spec: FilmSpec, kit: Kit, box: HTMLElement, private readonly urls: Map<string, string>, private poster: THREE.Texture | null) {
    this.side = sideOf(spec.pos[2]); const { colour, depth, uniforms } = filmMaterials(spec.light), [w, h] = spec.size; this.u = uniforms; this.mats = [colour, depth];
    const e = spec.extend; this.geo = new THREE.PlaneGeometry(w, h + e).translate((0.5 - spec.column) * w, (spec.floor - 0.5) * h - e / 2, 0); const uv = this.geo.getAttribute('uv'); for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * (1 + e / h) - e / h); uniforms.below.value = e / h; uniforms.legN.value = spec.legs.length; spec.legs.forEach((l, i) => (uniforms.legs.value as THREE.Vector3[])[i]!.set(...l)); this.reels = [new Reel(box), new Reel(box)];
    const a = new THREE.Mesh(this.geo, colour), b = new THREE.Mesh(this.geo, depth); a.renderOrder = spec.order; b.renderOrder = spec.order + 0.001;
    a.onBeforeRender = (r) => { this.unseen = 0; uniforms.expo.value = r.toneMappingExposure; }; for (const m of [a, b]) { m.castShadow = m.receiveShadow = false; m.name = 'film'; this.root.add(m); }
    if (spec.light.shadow > 0) { const s = contact(kit, ...spec.light.shadowSize, spec.light.shadow); s.position.y = FLOOR + 0.007 - spec.pos[1]; this.root.add(s); }
    this.root.name = `film-${spec.id}`; this.root.position.set(...spec.pos); if (poster) this.show(-1);
  }
  private layer(i: number): Layer { return i < 0 ? { tex: this.poster!, still: true } : { tex: this.reels[i]!.tex, still: false }; }
  private put(slot: 'a' | 'b', i: number): void {
    const l = this.layer(i), n = slot === 'a' ? 'x' : 'y', v = this.reels[Math.max(0, i)]!.el; this.u[slot].value = l.tex; (this.u.still.value as THREE.Vector2)[n] = l.still ? 1 : 0; (this.u.rows.value as THREE.Vector2)[n] = l.still ? 0 : 2 / Math.max(2, v.videoHeight);
  }
  private show(i: number): void { this.on = i; this.put('a', i); this.u.b.value = this.u.a.value; this.u.fade.value = this.k = 0; this.has = true; }
  private idle(): string { const all = this.spec.idle.filter((s) => this.urls.has(s)), others = all.filter((s) => s !== this.lastIdle), from = others.length ? others : all; return (this.lastIdle = from[Math.floor(Math.random() * from.length)]!); }
  private bring(what: 'idle' | FilmGag): void { const i = this.on === 0 ? 1 : 0, r = this.reels[i]!; this.next = i; this.coming = what; r.start(what === 'idle' ? (this.spec.idle.length < 2 || !r.url || !this.idleReady(r) ? this.urls.get(this.idle())! : r.url) : this.urls.get(what.src)!); }
  private idleReady(r: Reel): boolean { return this.spec.idle.some((s) => this.urls.get(s) === r.url); }

  /** Tries the idle clip out: true once its first frame is there. Used while the room is still behind its loading screen. */
  async rehearse(ms = 3500): Promise<boolean> {
    const r = this.reels[0], end = now() + ms / 1000; r.start(this.urls.get(this.idle())!);
    while (!r.look() && !r.broken && !r.refused && now() < end) await new Promise((ok) => setTimeout(ok, 30));
    r.pause(); this.blocked = r.refused; if (!r.shown) return false; this.show(0); return true;
  }
  /** Asked for a performance: he goes before those who only idle. */
  get wanted(): boolean { return this.asked !== null; }
  /** Has anything still to play. */
  private get canIdle(): boolean { return this.spec.idle.some((s) => this.urls.has(s)); }
  get lives(): boolean { return !this.kept && (this.canIdle || this.asked !== null || this.clip !== 'idle' || this.next !== null); } // a still that has a performance in it needs no decoder until then
  get able(): boolean { return this.has; }
  get gag(): boolean { return this.clip !== 'idle' || (this.next !== null && this.coming !== 'idle'); }
  get plays(): boolean { return this.reels.some((r) => r.plays); }
  get running(): number { return this.reels.filter((r) => r.plays).length; }

  // ---- gags
  ready(g: FilmGag): boolean { return !this.kept && this.root.visible && (this.allowed || !this.spec.idle.length) && !this.blocked && !this.asked && !this.gag && (this.on >= 0 || !!this.poster) && this.urls.has(g.src) && this.unseen < 0.5; }
  ask(g: FilmGag): void { this.asked = { gag: g, at: now() }; const spare = this.reels[this.on === 0 ? 1 : 0]!; if (this.next === null) spare.load(this.urls.get(g.src)!); }
  busyWith(g: FilmGag): boolean { return !this.kept && (this.asked?.gag === g || this.clip === g || (this.next !== null && this.coming === g)); }
  /** Back to the idle clip, whatever he was doing. */
  drop(g: FilmGag): void { if (this.kept) return; if (this.asked?.gag === g) this.asked = null; if (this.next !== null && this.coming === g) { this.reels[this.next]!.pause(); this.next = null; this.k = 0; this.u.fade.value = 0; } if (this.clip === g && this.next === null) this.bring('idle'); }

  private way = 0;
  private glide(dt: number): void {
    const g = this.spec.glide!, [x, y] = this.spec.pos; this.way += dt; const round = g.seconds + g.pause, n = Math.floor(this.way / round), u = (this.way - n * round) / g.seconds, back = n % 2 === 1, k = back ? 1 - u : u;
    this.root.visible = u < 1; this.root.position.x = x + g.by * k; this.root.position.y = y + g.bob * Math.sin(this.way * 1.7); this.root.scale.x = back ? -1 : 1; (this.u.show as { value: number }).value = Math.min(1, u * 14, (1 - u) * 14);
  }
  /** What happened stays: the last picture of that clip, whatever comes. */
  private kept = false;
  update(dt: number, calm: boolean, still: boolean, crowded: boolean, eye: THREE.Vector3): void {
    this.root.rotation.y = facing(this.spec, eye); this.unseen += dt; const T = now(); if (this.spec.glide && !still) this.glide(dt);
    if (!this.has || !this.lives) return;
    if (this.asked && T - this.asked.at > 16) this.asked = null; // it never got its turn
    const may = this.allowed && !still && !this.blocked;
    if (!may) { // hold the picture; a still stands there from the start
      for (const r of this.reels) if (r.plays) r.pause(); if (this.next !== null && this.k === 0) this.next = null; if (still) this.asked = null;
      if (still && this.poster && this.on >= 0 && this.next === null) { this.show(-1); this.clip = 'idle'; }
      if (this.next === null) return;
    }
    if (this.next === null) {
      const r = this.on >= 0 ? this.reels[this.on]! : null; let what: 'idle' | FilmGag | null = null;
      if (!r || !r.url) { if (this.asked && !calm) { what = this.asked.gag; this.asked = null; } else if (T > this.retry && this.canIdle) what = 'idle'; } // from the still, or awake again: every clip begins as the still
      else if (r.broken) { this.fail(T); return; }
      else if (this.clip !== 'idle' && this.clip.stay) { if (r.left > 0.05) r.resume(); else { r.pause(); this.kept = true; } return; }
      else { const over = r.left <= FADE + LEAD, g = this.asked; if (g && !calm && this.clip === 'idle' && (over || g.gag.anywhere)) { what = g.gag; this.asked = null; } else if (!over) r.resume(); else if (T > this.retry) what = 'idle'; }
      if (what) { if (crowded) r?.pause(); /* all the decoders are taken: his last frame waits for the first new one */ this.bring(what); }
    } else {
      const r = this.reels[this.next]!;
      if (this.k === 0 && !r.look()) { if (r.refused) this.blocked = true; if (r.refused || r.broken || T - r.started > PATIENCE) this.fail(T); return; }
      if (this.k === 0) this.put('b', this.next);
      this.k = Math.min(1, this.k + Math.min(dt, 0.05) / FADE); this.u.fade.value = this.k * this.k * (3 - 2 * this.k);
      if (this.k >= 1) {
        const old = this.on >= 0 ? this.reels[this.on]! : null; this.show(this.next); this.next = null; this.clip = this.coming; this.misses = 0;
        const then = this.asked ? this.urls.get(this.asked.gag.src) : this.canIdle ? this.urls.get(this.idle()) : undefined; if (old) { old.pause(); if (then) old.load(then); } // the other reel winds on to what comes next
      }
    }
  }
  /** It would not play: the still (or the last good frame) stands in, and it is tried again a little later, three times. */
  private fail(T: number): void {
    const bad = this.next !== null ? this.reels[this.next]! : this.reels[Math.max(0, this.on)]!; if (this.coming !== 'idle' && this.next !== null && bad.broken) this.urls.delete(this.coming.src); // a gag that cannot be decoded is not asked for again
    this.next = null; this.k = 0; this.u.fade.value = 0; this.asked = null; this.clip = 'idle'; bad.free(); this.retry = T + (++this.misses > 3 ? 1e9 : 4 * this.misses); if (this.poster && this.on >= 0) this.show(-1);
  }
  /** Inside a tap: the one moment when a browser that refused will allow it. */
  bless(): void { if (!this.blocked || !this.canIdle) return; this.blocked = false; this.retry = this.misses = 0; for (const r of this.reels) { if (!r.url) r.load(this.urls.get(this.idle())!); const p = r.el.play(); p.then(() => { if (this.on < 0 || this.reels[this.on] !== r) r.pause(); }, () => {}); } }
  doze(): void { for (const r of this.reels) r.pause(); if (this.next !== null) { this.next = null; this.k = 0; this.u.fade.value = 0; } }
  sleep(): void { this.doze(); if (this.kept) { for (const r of this.reels) r.free(); return; } this.asked = null; this.clip = 'idle'; if (this.poster && this.has) this.show(-1); for (const r of this.reels) r.free(); }
  dispose(): void { for (const r of this.reels) r.dispose(); this.geo.dispose(); for (const m of this.mats) m.dispose(); this.root.removeFromParent(); }
}

/** Everybody filmed in one room. */
export class Films {
  /** Seconds out of the picture before a clip rests. All of them waking at once, just as the camera pans up to them, made the pan stumble: where decoders are plenty nobody rests. */
  rest = matchMedia?.('(pointer: coarse)').matches ? 0.8 : 1e9; private woke = 0;
  private side: -1 | 1 | 0 = 0; private last = now(); private asleep = 0; private gone = false; private readonly guard: ReturnType<typeof setInterval>; private hidden: { side: -1 | 1; put(on: boolean): void }[] = []; private readonly tap = () => { for (const a of this.actors) a.bless(); };
  constructor(readonly actors: Film[], private readonly root: THREE.Object3D, private readonly box: HTMLElement, private readonly blobs: string[], readonly most: number) {
    this.guard = setInterval(() => this.watch(), 500); document.addEventListener('visibilitychange', this.watch); for (const e of TAPS) addEventListener(e, this.tap, { passive: true, capture: true });
  }
  /** The room is not being drawn (another room, a hidden tab): stop, and after a while hand back the decoders. */
  private watch = (): void => { const idle = now() - this.last; if (document.hidden || idle > DOZE) { if (this.asleep < 1) { this.asleep = 1; for (const a of this.actors) a.doze(); } if (idle > SLEEP && this.asleep < 2) { this.asleep = 2; for (const a of this.actors) a.sleep(); } } };

  /** The filmed people take their places: everything they stand in for goes, for the player who sees that half. */
  attach(s: GagScheduler): void {
    for (const f of this.actors) {
      this.root.add(f.root); const names = new Set(f.spec.replaces.flatMap(callNames)), props = new Set([...f.spec.hides, ...[...names].flatMap((n) => PROPS[n] ?? [])]), wanted = new Set(f.spec.replaces), people: Actor[] = [], meshes: { m: THREE.Object3D; mask: number }[] = [];
      this.root.traverse((o) => { if (o.name.startsWith('film')) return; if (!wanted.has(o.name) && !props.has(o.name)) return; const a = o.userData['actor'] as Actor | undefined; if (a) people.push(a); o.traverse((c) => { if (!meshes.some((x) => x.m === c)) meshes.push({ m: c, mask: c.layers.mask }); }); }); // rooms switch `visible` all the time, but never touch the layers
      for (const w of wanted) if (!this.root.getObjectByName(w)) console.warn(`films: nobody here is called ${w}`);
      this.hidden.push({ side: f.side, put(on) { for (const a of people) a.absent = on; for (const x of meshes) x.m.layers.mask = on ? 0 : x.mask; } });
      for (let i = s.gags.length - 1; i >= 0; i--) { const g = s.gags[i]!; if (f.spec.mutes.includes(g.id) || ((g.side === f.side || g.side === 0) && g.uses?.some((u) => names.has(u)))) s.gags.splice(i, 1); }
      s.add(...f.spec.gags.map((g) => this.joke(f, g)));
    }
  }
  private joke(f: Film, g: FilmGag): Gag {
    let on = false; // the clip says how long it lasts, so the scheduler waits for it
    return { id: `film:${f.spec.id}:${g.id}`, side: f.side, weight: g.weight, ...(g.cues.length ? { cues: g.cues } : {}), ...(g.rare ? { rare: true as const } : {}), ...(g.answer ? { answer: true as const } : {}), ...(g.stay ? { stay: true as const } : {}), uses: [`film:${f.spec.id}`], get duration() { return !on ? 6 : f.busyWith(g) ? 1e9 : 0; }, ready: () => f.ready(g), play() { if (!on) { on = true; f.ask(g); } }, reset() { on = false; f.drop(g); } };
  }

  update(dt: number, o: { calm: boolean; still: boolean; /** the eyes are about to come up */ soon?: boolean }, eye: THREE.Vector3, viewer: 1 | -1): void {
    if (this.gone) return; const T = now(); this.last = T; this.asleep = 0; const side = -viewer as -1 | 1;
    if (side !== this.side) { this.side = side; for (const h of this.hidden) h.put(h.side === side); for (const a of this.actors) { a.root.visible = a.side === side; if (!a.root.visible) a.sleep(); } }
    const here = this.actors.filter((a) => a.side === side), may = oneByOne(here.map((a) => a.plays), shareDecoders(here.map((a) => ({ wants: !document.hidden && !o.still && (o.soon || a.unseen < this.rest) && a.lives, gag: a.gag || a.wanted, plays: a.plays })), this.most), here.map((a) => a.turn), T - this.woke > 0.15); may.forEach((m, i) => { if (m && !here[i]!.plays) here[i]!.turn = this.woke = T; }); let n = 0;
    here.forEach((a, i) => { a.allowed = may[i]!; }); for (const a of here) n += a.running; for (const a of here) { const was = a.running; a.update(dt, o.calm, o.still || !this.most, n >= this.most, eye); n += a.running - was; }
  }
  dispose(): void { this.gone = true; clearInterval(this.guard); document.removeEventListener('visibilitychange', this.watch); for (const e of TAPS) removeEventListener(e, this.tap, { capture: true }); for (const a of this.actors) a.dispose(); this.box.remove(); for (const b of this.blobs) URL.revokeObjectURL(b); }
}
const TAPS = ['pointerdown', 'pointerup', 'touchend', 'keydown'] as const; // different browsers count different ones as a tap

import { fresh } from '../files.ts';
declare const __STAMP__: string | undefined;
/** Reads the room's manifest and fetches stills and idle clips; gags follow by themselves. Null = nothing to show, the 3D people stay. */
export async function loadFilms(env: string, kit: Kit, root: THREE.Object3D, alive: () => boolean): Promise<Films | null> {
  const base = `${import.meta.env.BASE_URL ?? '/'}films/`, n = navigator as { deviceMemory?: number; hardwareConcurrency?: number; connection?: { saveData?: boolean } };
  const get = async (p: string): Promise<Response | null> => { try { const r = await fetch(fresh(base + p)); return r.ok && !/text\/html/.test(r.headers.get('content-type') ?? '') ? r : null; } catch { return null; } }; // a server may answer a missing file with the start page
  const list = readManifest(await (await get(`${env}.json?v=${typeof __STAMP__ === 'string' ? __STAMP__ : ''}`))?.json().catch(() => null), FLOOR); if (!list.length || !alive()) return null;
  const most = decoders({ low: !kit.high, touch: matchMedia?.('(pointer: coarse)').matches ?? false, memory: n.deviceMemory, cores: n.hardwareConcurrency, saveData: n.connection?.saveData });
  const box = document.createElement('div'); box.setAttribute('aria-hidden', 'true'); box.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;z-index:-1'; document.body.append(box);
  const blobs: string[] = [], clip = async (src: string): Promise<string | null> => { const r = await get(src), b = r && (await r.arrayBuffer().catch(() => null)); if (!b?.byteLength || !alive()) return null; const u = URL.createObjectURL(new Blob([b], { type: 'video/mp4' })); blobs.push(u); return u; }; // whole in memory: a clip never waits for the network
  let turn: Promise<unknown> = Promise.resolve(); // clips are tried one after another: a phone would choke on all of them at once
  let hold = () => {}; const held = new Promise<void>((ok) => { hold = ok; }); const arrived = () => { setTimeout(hold, 1200); }; // counted from the first clip that is here, for all of them together
  const made = await Promise.all(list.map(async (spec) => {
    const urls = new Map<string, string>(), film = Promise.all(spec.idle.map(async (q) => { const u = await clip(q); if (u) urls.set(q, u); return !!u; })).then((all) => all.some(Boolean));
    const poster = spec.poster ? await get(spec.poster).then(async (r) => (r ? kit.texture(`films/${spec.poster}`, { srgb: false, flipY: true }) : null)).catch(() => null) : null;
    // A slow line: he sits there as a still, and starts to move when his clip has come. Every clip begins as the still.
    const come = spec.idle.length ? await Promise.race([film, ...(poster ? [new Promise<'later'>((ok) => setTimeout(() => ok('later'), 4000))] : [])]) : false;
    if (!alive() || (!come && !poster)) return null; const f = new Film(spec, kit, box, urls, poster); if (most && come === true) { arrived(); const tried = (turn = turn.then(() => alive() && f.rehearse())); await (poster ? Promise.race([tried, held]) : tried); } /* with a still to stand in for them the loading screen does not wait long for moving pictures */ if (!f.able) { console.warn(`films: ${spec.id} cannot play and has no still`); f.dispose(); return null; }
    return f;
  }));
  const actors = made.filter((f): f is Film => !!f); if (!alive() || !actors.length) { for (const f of actors) f.dispose(); box.remove(); for (const b of blobs) URL.revokeObjectURL(b); return null; }
  const all = new Films(actors, root, box, blobs, most); if (most) void (async () => { for (const f of actors) for (const g of f.spec.gags) { if (!alive()) return; const u = await clip(g.src); if (u) f['urls'].set(g.src, u); } })(); // one after another, behind the game's own loading
  return all;
}
