import * as THREE from 'three';
import { fresh } from './files.ts';
import { chooseShot, placePosition, type Disc, type DiscId, type EnvironmentId, type Seat, type ServerMsg, type SkinId } from './game/core.ts';
import type { Settings, UiActions, UiApi } from './contracts.ts';
import { safely, partStatus } from './game/parts.ts';
import { EDGE, edgeFor, pairLooks } from './board/discs.ts';
import type { DiscLook } from './board/skins.ts';
import { plainUi } from './game/plain-ui.ts';
import { createScene, type GameScene } from './game/scene.ts';
import { Table } from './game/table.ts';
import { Net, type Session } from './net.ts';
import { Practice } from './practice.ts';
import { HOSTED, greet, heed, inviteLink, invited, playable } from './host.ts';
import { WHO_NAMES, type WhoId } from './people/who.ts';

THREE.DefaultLoadingManager.setURLModifier(fresh);
const canvas = document.querySelector<HTMLCanvasElement>('#view')!, uiRoot = document.querySelector<HTMLElement>('#ui')!;
const uiMods = import.meta.glob('./ui/index.ts') as Record<string, () => Promise<{ createUi(root: HTMLElement, a: UiActions): UiApi; playAmbience?(env: EnvironmentId | null): void }>>;
let ambience: (env: EnvironmentId | null) => void = () => {};
addEventListener('pagehide', () => safely('ambience', () => ambience(null)));

/** Extras the real interface offers on top of the contract. */
type RealUi = UiApi & { opening?(env: EnvironmentId | null): void; cover?(on: boolean): void; setSkin?(skin: SkinId, env?: EnvironmentId): void; askName?(go: () => void): void; pickMe?(go: () => void, back: () => void): void; setDiscs?(looks: [DiscLook, DiscLook]): void; /** Whose arrival the loading screen speaks of. */ expect?(name: string): void; /** Silence that is not the player's own choice and is not remembered. */ hush?(on: boolean): void };
let joining = false, /** by the menu */ held = false, /** by the page around the game */ stopped = false;
let scene: GameScene | null = null, table: Table | null = null, practice: Practice | null = null, code = '', worn: { skin: SkinId; env: EnvironmentId | null } = { skin: 'pond', env: null };
const linkCode = () => HOSTED ? invited() : /^\/r\/([A-Za-z]{3,12})\/?$/.exec(location.pathname)?.[1]?.toUpperCase() ?? null;
const url = (p: string) => { if (!HOSTED && location.pathname !== p) history.replaceState(null, '', p + location.search); };

const actions: UiActions = {
  quick() { ui.show('queue'); net.start({ t: 'quick' }); },
  cancelQuick() { net.cancelQuick(); net.leave(); home(); },
  createRoom() { ui.show('loading', { message: 'Setting the table' }); net.start({ t: 'create' }); },
  joinRoom(c) { joining = true; ui.show('loading', { message: 'Finding the table' }); net.start({ t: 'join', code: c.trim().toUpperCase() }); },
  sit() { net.leave(); endTable(); scene?.setOpponent({ present: false, aim: null }); scene?.setView('match'); },
  practice(who) { net.leave(); endTable(); sitDown(who, true); const p = practice = new Practice((m) => got(m, practice!), { ...ui.settings(), who }); p.pause(true); p.start(); void arriving.then(() => scene?.steady()).then(() => { if (practice === p) p.pause(held || stopped); }); }, // he does not take his turn before he is there
  hold(on) { held = on; practice?.pause(held || stopped); },
  leave() { const online = !practice; practice?.leave(); practice = null; if (online) net.leave(); endTable(); home(); },
  rematch() { if (table) { table.rematch[table.me] = true; table.session.rematch(); } },
  react(r) { if (table) { table.session.react(r); ui.reaction(table.me, r); } },
  light(l) { scene?.light?.(l); }, goOn() { return practice?.goOn() ?? false; },
  pet() { scene?.pet(); }, pour() { scene?.pour(); }, rub() { scene?.rub(); },
  settings(s) {
    scene?.setOptions(pickOptions(s)); if (s.who && table) { sitDown(s.who, true); curtain(arriving, scene?.patient ? 240_000 : 60_000); if (practice) { practice.change(s.who); const n = [...table.names] as [string, string]; n[table.me === 0 ? 1 : 0] = WHO_NAMES[s.who]; table.rename(n); } } if (!s.skin && !s.env && !s.disc && !s.disc2) return; const all = ui.settings();
    // In the middle of a game too: what this player sees is his own affair, the other one keeps his table as it is.
    if (table) { if (s.skin) chosen.skin = s.skin; if (s.env) chosen.env = s.env; const b: [DiscId, DiscId] = [...(brought ?? ['board', 'board'])]; if (s.disc) b[table.me] = s.disc; if (s.disc2) b[table.me === 0 ? 1 : 0] = s.disc2; brought = b; changed ||= !!(s.disc || s.disc2); }
    const skin = table ? chosen.skin ?? worn.skin : all.skin, env = table ? chosen.env ?? worn.env ?? all.env : all.env; if (env === worn.env) { void dress(skin, env); return; }
    void travel(skin, env);
  },
  previewBoards(on) { if (!table) scene?.setBoard(on === 'board' ? SHOWN : []); scene?.setView(on === 'place' ? 'place' : on === 'person' ? 'home' : on ? 'boards' : table ? 'match' : 'home'); },
};
function pickOptions(s: Partial<Settings>) { const o: Record<string, unknown> = {}; for (const k of ['quality', 'pathLine', 'realFlick', 'control', 'gags', 'reducedMotion', 'sensitivity', 'leftHanded', 'clearPieces', 'briefHints'] as const) if (s[k] !== undefined) o[k] = s[k]; return o as Partial<Settings>; }

async function makeUi(): Promise<UiApi> {
  try { const get = uiMods['./ui/index.ts']; if (!get) throw new Error('not built yet'); const mod = await get(), u = mod.createUi(uiRoot, actions); if (mod.playAmbience) ambience = mod.playAmbience; partStatus['ui.createUi'] = 'real'; return u; }
  catch (e) { console.warn('[game] plain interface:', e); partStatus['ui.createUi'] = 'stand-in'; return plainUi(uiRoot, actions); }
}
/** Board and place picked during this game: they win over what the table came with. */
let chosen: { skin?: SkinId; env?: EnvironmentId } = {};
/** Everybody's own discs: from the table when there is one, else as chosen on the start screen. */
let brought: [DiscId, DiscId] | null = null, changed = false;
function lay() { const s = ui.settings(), ids = brought ?? [s.disc, s.disc2] as [DiscId, DiscId]; scene?.setDiscs(ids); (ui as RealUi).setDiscs?.(pairLooks(ids, worn.skin, table?.me ?? 0).map((d) => { const e = edgeFor(d, worn.skin); return e.amount > 0.3 ? { ...d, rim: EDGE[e.tone] } : d; }) as [DiscLook, DiscLook]); }
/** A few of each set on the board while one is being chosen. */
const SHOWN: Disc[] = ([[0, .085, -.17], [0, .03, -.215], [0, -.07, -.13], [1, -.13, -.2], [1, .14, -.1], [1, -.02, -.075]] as const).map(([owner, x, z], i) => ({ id: 900 + i, owner, x, z }));
let roomJob: Promise<void> = Promise.resolve();
async function dress(skin: SkinId, env: EnvironmentId) { if (!scene) return; const a: Promise<void>[] = []; if (env !== worn.env) { roomJob = scene.setRoom(env); safely('ambience', () => ambience(env)); } if (skin !== worn.skin) a.push(scene.setSkin(skin)); worn = { skin, env }; (ui as RealUi).setSkin?.(skin, env); lay(); await Promise.all([...a, roomJob]); }

/** Another place was picked in the menu: the loading screen answers the tap at once, and lifts when the place is whole and moving. */
let trip = 0;
async function travel(skin: SkinId, env: EnvironmentId) {
  const me = ++trip, nap = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms)), cover = (ui as RealUi).opening; cover?.(env);
  await Promise.race([new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))), nap(200)]); // let it be drawn before the heavy work starts
  await Promise.all([Promise.race([dress(skin, env).then(() => scene?.steady()).catch((e) => console.warn('[game] place', e)), nap(scene?.patient ? 240_000 : 25_000)]), nap(700)]); // long enough to be read, never so long that a game is lost
  if (me === trip) cover?.(null);
}
/** Whoever was chosen is fetched now, not before: nobody waits at the start for people he does not play against. Whoever has been here once is kept. */
let arriving: Promise<void> = Promise.resolve();
/** as: the character the player is himself, online; against the computer he is nobody in particular. */
function sitDown(who: WhoId | null, tell = false, as: WhoId | null = null) { if (tell && who) (ui as RealUi).expect?.(WHO_NAMES[who]); arriving = Promise.all([who && scene?.seatPerson(who), scene?.hand, scene?.wearArm(as)]).then(() => {}).catch((e) => console.warn('[game] opponent', e)); }
/** A table in another place: the curtain stays down until that place is ready, but never so long that the turn is lost. */
let dressing: Promise<void> = Promise.resolve();
function curtain(p: Promise<void>, most = 15_000) { dressing = p; let done = false; scene?.waiting(true); void p.catch(() => {}).then(() => { done = true; }); setTimeout(() => { if (dressing !== p) return; if (done) { scene?.waiting(false); return; } (ui as RealUi).cover?.(true); void Promise.race([p.catch(() => {}), new Promise((ok) => setTimeout(ok, most))]).then(() => scene?.steady()).then(() => { if (dressing === p) { (ui as RealUi).cover?.(false); scene?.waiting(false); } }); }, 60); }
/** Has somebody been fetched for this online table? */
let faced: WhoId | null | undefined;
function endTable() { faced = undefined; table?.close(); table = null; brought = null; changed = false; chosen = {}; code = ''; scene?.setTally([0, 0], [8, 8]); scene?.setBoard([]); }
function home(message?: string) { url('/'); scene?.setSeat(0); scene?.setView('home'); scene?.setOpponent({ present: false, aim: null, mood: 'waiting' }); const s = ui.settings(); void dress(s.skin, s.env); if (message) ui.show('error', { message }); else ui.show('home'); }

function got(m: ServerMsg, from: Session) {
  if (!scene || (table && table.session !== from)) return;
  switch (m.t) {
    case 'queued': ui.show('queue'); break;
    case 'room': {
      joining = net.joining && from.online;
      if (!table) { table = new Table(scene, ui, from, () => (from.online ? net.skew : 0)); }
      table.me = m.seat; table.names = m.players.map((p, i) => p?.name ?? (i === m.seat ? 'You' : 'Waiting')) as [string, string]; table.connected = m.players.map((p) => p?.connected ?? false) as [boolean, boolean];
      if (!changed) brought = [m.players[0]?.disc ?? 'board', m.players[1]?.disc ?? 'board']; scene.setSeat(m.seat); const them = m.players[m.seat === 0 ? 1 : 0], he = them ? them.who ?? 'ray' : null; if (from.online && (faced === undefined || (he && he !== faced))) { faced = he; sitDown(he, false, m.players[m.seat]?.who ?? ui.settings().me); } curtain(Promise.all([arriving, dress(chosen.skin ?? m.skin, chosen.env ?? m.env)]).then(() => {}), from.online ? 15_000 : scene.patient ? 240_000 : 60_000); code = m.code; const both = m.players[0] && m.players[1]; scene.setOpponent({ present: !!both });
      if (from.online) url(`/r/${m.code}`); if (!both) { scene.setView('home'); ui.show('lobby', { code, link: inviteLink(code) }); } break;
    }
    case 'state': case 'shot': case 'timeout': scene.setView('match'); table?.take(m); break;
    case 'pose': table?.pose(m.pose, m.aim); break;
    case 'react': if (table) { const s: Seat = table.me === 0 ? 1 : 0; ui.reaction(s, m.r); scene.setOpponent({ reaction: m.r }); } break;
    case 'peer': table?.peer(m.connected); break;
    case 'rematch_wanted': if (table?.state) { table.rematch[m.seat] = true; if (table.state.phase === 'game_end') ui.gameEnd(table.hud(), table.wanted); } break;
    case 'closed': if (table?.over && m.reason === 'peer_left') { table.peer(false); break; }
      endTable(); home({ peer_left: 'The other player has left.', idle: 'The table was closed after a long quiet spell.', server_shutdown: 'The server is restarting. Try again in a minute.' }[m.reason]); break;
    case 'error': if (m.code === 'stale' || m.code === 'not_your_turn') table?.refused(); else if (joining && (m.code === 'no_room' || m.code === 'room_full' || (m.code === 'rate' && table))) { joining = false; ui.show('lobby', { message: m.msg }); if (!table) { url('/'); scene.setView('home'); net.start({ t: 'create' }); } /* a dead link: a table of one's own, with the reason beside it */ } else if (m.code === 'rate' && table) break; else if (m.code === 'bad_message' && table?.state) console.warn('[net]', m.msg); else { net.hangUp(); endTable(); home(m.msg); } break;
  }
}
const net = new Net({ msg: (m) => got(m, net), hello: () => { const s = ui.settings(); return { name: s.name, skin: s.skin, env: s.env, disc: s.disc, who: s.me }; },
  link(l, detail) { if (table && table.session !== net) return; if (table) { table.connected[table.me] = l === 'open'; table.connected = [...table.connected]; table.refresh(); } if (l === 'lost') { endTable(); home(detail); } else if (l === 'retrying' && !table) ui.show('loading', { message: 'Looking for the server' }); } });

await greet(); const ui = await makeUi(); heed((on) => { stopped = on; practice?.pause(held || stopped); }, (on) => (ui as RealUi).hush?.(on));
ui.show('loading', { progress: 0.1 });
{ // keep the board clear of whatever panel is open
  const panel = uiRoot.querySelector<HTMLElement>('.panel'), sheets = [...uiRoot.querySelectorAll<HTMLElement>('dialog.choose')]; const fit = () => { const s = sheets.find((d) => (d as HTMLDialogElement).open), r = s ? s.getBoundingClientRect() : panel!.hidden || /v-(home|name)/.test(panel!.className) ? null : panel!.getBoundingClientRect(); if (!r?.width) scene?.setCovered(0, 0); else if (r.width < innerWidth * 0.7) scene?.setCovered(r.right, 0); else scene?.setCovered(0, innerHeight - r.top); };
  if (panel) { const ro = new ResizeObserver(fit); ro.observe(panel); for (const d of sheets) ro.observe(d); addEventListener('resize', fit); setTimeout(fit, 1500); }
}
try {
  const s = ui.settings(); scene = await createScene(canvas, pickOptions(s)); ui.wire?.(scene.tabletop); scene.setView('home');
  if (scene.patient) { const el = uiRoot.querySelector('.covered') ?? uiRoot; let was = true; new MutationObserver(() => { const on = el.classList.contains('covered'); if (on !== was) scene!.veiled(was = on); }).observe(el, { attributes: true, attributeFilter: ['class'] }); }
  scene.on('shot', (x) => table?.shoot(x)); scene.on('pose', (p, a) => table?.session.pose(p, a)); scene.on('sound', (e) => ui.sound(e));
  if (import.meta.env.DEV || /[?&]film\b/.test(location.search)) (window as unknown as Record<string, unknown>).__crok = { scene, get table() { return table; }, net, ui, partStatus, actions, core: { chooseShot, placePosition } }; // ?film: for recording a game that is played by a script
  ui.show('loading', { progress: 0.2 }); let shown = 0.2; THREE.DefaultLoadingManager.onProgress = (_u, n) => { const p = 0.2 + 0.75 * (1 - Math.exp(-n / 45)); /* how many files there will be is not known at the start */ if (p > shown + 0.01) { shown = p; ui.show('loading', { progress: p }); } };
  await scene.board; const parts = Promise.all([scene.ready, dress(s.skin, s.env)]).catch(() => {}); await Promise.race([parts, new Promise((ok) => setTimeout(ok, scene!.patient ? 300_000 : 120_000))]); THREE.DefaultLoadingManager.onProgress = () => {}; performance.mark?.('crok:parts'); ui.show('loading', { progress: scene.patient ? -1 : 1 }); await scene.steady(); performance.mark?.('crok:steady'); /* everything is there and moving before anybody sees it */
  const c = linkCode(); if (net.hasSeat) { ui.show('loading', { message: 'Back to your game' }); net.start(c ? { t: 'join', code: c } : null); } else if (c) { const u = ui as RealUi, go = () => actions.joinRoom(c); if (u.askName) { ui.show('home'); u.askName(() => (u.pickMe ? u.pickMe(go, () => actions.leave()) : go())); } else go(); } else home();
  playable();
  // other locations are fetched only when picked: they are most of the download
  { const k = (window as unknown as { __crok?: Record<string, unknown> }).__crok; if (k) k.booted = true; }
} catch (e) { console.error(e); ui.show('error', { message: 'This browser could not start the 3D view (WebGL 2 is needed).' }); }
void safely;
