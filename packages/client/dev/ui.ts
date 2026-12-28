/** Every screen and state of the interface with fake data over a still picture. /dev/ui.html#<state>; add ?shot to hide the picker. Port 5206. */
import { BOARD, RULES, type Disc, type GameState, type RoundScore } from '@crok/shared';
import type { MatchHud } from '../src/contracts.ts';
import { View } from '../src/game/view.ts';
import { Mixer } from '../src/ui/audio/engine.ts';
import { renderHit, renderPhrase, renderTick } from '../src/ui/audio/dsp.ts';
import { createUi } from '../src/ui/index.ts';

const log: unknown[][] = []; const a = (n: string) => (...x: unknown[]) => { log.push([n, ...x]); };
const ui = createUi(document.getElementById('app')!, { quick: a('quick'), cancelQuick: a('cancelQuick'), createRoom: a('createRoom'), joinRoom: a('joinRoom'), practice: a('practice'), leave: a('leave'), rematch: a('rematch'), react: a('react'), settings: a('settings'), previewBoards: a('previewBoards') });

const board: Disc[] = [{ id: 1, owner: 0, x: 0.03, z: 0.02 }, { id: 2, owner: 1, x: -0.13, z: 0.05 }, { id: 3, owner: 0, x: 0.14, z: -0.1 }, { id: 4, owner: 0, x: -0.2, z: -0.1 }, { id: 5, owner: 1, x: 0.05, z: 0.24 }];
const score: RoundScore = { onBoard: [30, 15], twenties: [2, 1], total: [70, 35], points: [2, 0] };
const past: RoundScore[] = [{ onBoard: [25, 40], twenties: [1, 2], total: [45, 80], points: [0, 2] }, { onBoard: [30, 10], twenties: [1, 2], total: [50, 50], points: [1, 1] }, score, { onBoard: [45, 20], twenties: [0, 1], total: [45, 40], points: [2, 0] }];
const state = (p: Partial<GameState> = {}): GameState => ({ phase: 'aiming', round: 3, starter: 0, turn: 0, shotsLeft: [5, 4], twenties: [2, 1], points: [3, 1], board, nextDiscId: 9, history: past.slice(0, 2), ...p });
const hud = (p: Partial<GameState> = {}, left = 31, x: Partial<MatchHud> = {}): MatchHud => ({ state: state(p), me: 0, names: ['Robin', 'Marguerite'], deadline: Date.now() + left * 1000 - 200, clockSkew: 0, connected: [true, true], ...x });
const match = (h = hud()) => { ui.show('match'); ui.hud(h); };
const click = (t: string) => [...document.querySelectorAll<HTMLElement>('.ui button')].find((b) => b.textContent === t || b.getAttribute('aria-label') === t)!.click();
const skipTime = (ms: number, f: () => void) => { const now = Date.now; const t = now(); f(); Date.now = () => now() + ms; setTimeout(() => { Date.now = now; }, 400 + 0 * t); };

const states: Record<string, () => void> = {
  loading: () => ui.show('loading', { progress: 0.62 }),
  home: () => ui.show('home'),
  practice: () => { ui.show('home'); click('Practice'); },
  boards: () => { ui.show('home'); click('Boards and places'); },
  queue: () => ui.show('queue'),
  queueoffer: () => skipTime(21_000, () => ui.show('queue')),
  friendwait: () => { ui.show('home'); click('Play online'); click('Play a friend'); },
  friend: () => ui.show('lobby', { code: 'QMWKR', link: 'https://example.test/?t=QMWKR' }),
  friendbad: () => { ui.show('lobby', { code: 'QMWKR', link: 'x' }); ui.show('lobby', { message: 'No table has that code. Check it with your friend.' }); },
  match: () => match(),
  theirs: () => match(hud({ turn: 1 }, 24)),
  loud: () => { match(hud({}, 7)); },
  late: () => { match(hud({ turn: 1 }, 7)); },
  lean: () => { match(); ui.seat(0.6, 1); },
  limit: () => { match(); ui.seat(1, 1); ui.power(0.64); },
  power: () => { match(); ui.power(0.64); },
  ruling: () => { match(); ui.ruling('Your disc touched none of Marguerite’s, so it comes off.'); },
  everything: () => { match(hud({}, 7)); ui.ruling('Your disc touched none of Marguerite’s, so it comes off.'); ui.seat(1, -1); ui.power(1); ui.reaction(1, 'oops'); },
  reactions: () => { match(); click('Reactions'); },
  reaction: () => { match(); ui.reaction(1, 'wow'); },
  peerlost: () => match(hud({ turn: 1 }, 24, { connected: [true, false] })),
  melost: () => match(hud({}, 24, { connected: [false, true] })),
  longname: () => match(hud({ points: [10, 12], twenties: [8, 7], round: 5 }, 31, { names: ['Wolfeschlegelste', 'WWWWWWWWWWWWWWWW'] })),
  seatone: () => match({ ...hud(), me: 1 }),
  counting: () => { match(); ui.roundEnd(score, hud({ phase: 'round_end', points: [5, 1], history: past.slice(0, 3) })); },
  round: () => { match(); document.querySelector('.ui')!.classList.add('fast'); ui.roundEnd(score, hud({ phase: 'round_end', points: [5, 1], history: past.slice(0, 3) })); },
  win: () => { match(); ui.gameEnd(hud({ phase: 'game_end', winner: 0, endReason: 'points', points: [5, 3], history: past }), false); },
  loss: () => { match(); ui.gameEnd(hud({ phase: 'game_end', winner: 1, endReason: 'points', points: [3, 5], history: past }), true); },
  draw: () => { match(); ui.gameEnd(hud({ phase: 'game_end', endReason: 'points', points: [7, 7], history: [...past, past[1]!, past[1]!, past[1]!] }), false); },
  forfeit: () => { match(); ui.gameEnd(hud({ phase: 'game_end', winner: 0, endReason: 'forfeit', points: [3, 1], history: [] }, 0, { connected: [true, false] }), false); },
  menu: () => { match(); click('Table menu'); },
  leave: () => { match(); click('Table menu'); click('Leave the table'); },
  settings: () => { ui.show('home'); click('Settings'); },
  howto1: () => howto(0), howto2: () => howto(1), howto3: () => howto(2), howto4: () => howto(3), howto5: () => howto(4),
  error: () => ui.show('error', {}),
};
function howto(n: number) { ui.show('home'); click('How to play'); for (let i = 0; i < n; i++) click('Next'); }

/** Where the real camera puts the things the interface must not cover. */
function zones(focus = 0) {
  const v = new View(); v.resize(innerWidth, innerHeight); v.focus = focus; v.apply({ side: 0, forward: 0, rise: 0, yaw: 0 });
  const ring: Array<[number, number]> = []; const R = BOARD.outerLineR; for (let i = 0; i < 48; i++) { const t = (i / 48) * Math.PI * 2, p = v.project(Math.sin(t) * R, 0, Math.cos(t) * R); ring.push([p.x, p.y]); }
  const box = (cx: number, cy: number, cz: number, rx: number, ry: number) => { const p = v.project(cx - rx, cy - ry, cz), q = v.project(cx + rx, cy + ry, cz); return [Math.min(p.x, q.x), Math.min(p.y, q.y), Math.max(p.x, q.x), Math.max(p.y, q.y)]; };
  const d = v.project(0, 0, BOARD.outerLineR);
  return { ring, face: box(0, 0.46, -0.66, 0.1, 0.13), disc: [d.x, d.y] };
}
const bg = document.getElementById('bg') as HTMLImageElement, playing = () => !document.querySelector<HTMLElement>('.hud')!.hidden || !!document.querySelector('.v-round, .v-result');
function paintBg() {
  const W = innerWidth, H = innerHeight;
  if (playing()) { const z = zones(), xs = z.ring.map((p) => p[0]), ys = z.ring.map((p) => p[1]), k = (Math.max(...xs) - Math.min(...xs)) / 0.45, h = (k * 9) / 16; bg.src = './bg/match.jpg'; Object.assign(bg.style, { width: `${k}px`, height: 'auto', left: `${W / 2 - 0.501 * k}px`, top: `${(Math.min(...ys) + Math.max(...ys)) / 2 - 0.72 * h}px` }); }
  else { const pw = W < 640 && H > W ? 0 : W / 3, w = W - pw, k = Math.max(w, (pw ? H : H * 0.5) * 1.183); bg.src = './bg/home.jpg'; Object.assign(bg.style, { width: `${k}px`, height: 'auto', left: `${pw + (w - k) / 2}px`, top: '0' }); }
}
const nav = document.getElementById('nav') as HTMLSelectElement; for (const k of Object.keys(states)) nav.add(new Option(k, k));
function go(k: string) { document.querySelectorAll<HTMLDialogElement>('dialog[open]').forEach((d) => d.close()); nav.value = k; ui.seat(0); ui.power(null); ui.ruling(null); document.querySelector<HTMLElement>('.tray')!.hidden = true; document.querySelectorAll<HTMLElement>('.bubble').forEach((b) => { b.hidden = true; }); states[k]?.(); paintBg(); }
nav.onchange = () => { location.hash = nav.value; }; addEventListener('hashchange', () => go(location.hash.slice(1))); addEventListener('resize', paintBg);
if (location.search.includes('shot')) document.body.classList.add('shot');
go(location.hash.slice(1) || 'home');

/** Offline renders of the real mixer, for the level check. Returns planar stereo as plain arrays. */
async function mix(list: Array<{ t: number; kind: string; speed?: number; pan?: number }>, seconds: number, volume: number) {
  const c = new OfflineAudioContext(2, 48000 * seconds, 48000), m = new Mixer(c, volume);
  for (const e of list) { if (['win', 'match', 'tie', 'loss'].includes(e.kind)) m.phrase(e.kind as 'win', e.t); else if (e.kind === 'tick') m.tick(1, 1, e.t); else m.sound({ kind: e.kind as 'disc', speed: e.speed ?? 1, pan: e.pan ?? 0 }, e.t); }
  const b = await c.startRendering(); return [Array.from(b.getChannelData(0)), Array.from(b.getChannelData(1))];
}
Object.assign(window, { __ui: ui, __go: go, __states: Object.keys(states), __zones: zones, __log: log, __mix: mix, __hit: (k: 'disc', v: number) => Array.from(renderHit(k, v, 48000)), __tick: () => Array.from(renderTick(48000)), __phrase: (w: 'win') => Array.from(renderPhrase(w, 48000)), __pause: RULES.roundPauseMs });
