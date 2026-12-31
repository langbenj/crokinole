/** Loads the parts other people build. A part that is missing, throws or hangs is replaced, never fatal. */
import type * as THREE from 'three';
import type { BoardView, HandView, PersonView, Quality, RoomView } from '../contracts.ts';
import type { WhoId } from '../people/cast.ts';
import type { EnvironmentId, SkinId } from './core.ts';
import { boardStandIn, handStandIn, personStandIn, roomStandIn } from './standins.ts';

const mods = import.meta.glob(['../board/index.ts', '../rooms/index.ts', '../people/index.ts']) as Record<string, () => Promise<Record<string, (...a: unknown[]) => Promise<unknown>>>>;
export const partStatus: Record<string, string> = {};

async function load<T>(path: string, fn: string, args: unknown[], alt: () => T, ms = 45_000): Promise<T> {
  const key = `${path.split('/')[1]}.${fn}`;
  try {
    const get = mods[path]; if (!get) throw new Error('not built yet');
    let timer = 0;
    const v = await Promise.race([
      get().then((m) => { const f = m[fn]; if (!f) throw new Error(`no ${fn}`); return f(...args); }),
      new Promise((_, no) => { timer = window.setTimeout(() => no(new Error('took too long')), ms); }),
    ]).finally(() => clearTimeout(timer));
    partStatus[key] = 'real'; return v as T;
  } catch (e) { console.warn(`[game] ${key}: using the stand-in:`, e); partStatus[key] = `stand-in (${e instanceof Error ? e.message : e})`; return alt(); }
}
export const loadBoard = (skin: SkinId, q: Quality) => load<BoardView>('../board/index.ts', 'createBoard', [skin, q], boardStandIn);
export const loadRoom = (env: EnvironmentId, q: Quality, r: THREE.WebGLRenderer) => load<RoomView>('../rooms/index.ts', 'createRoom', [env, q], () => Object.assign(roomStandIn(r), { standIn: true }), 180_000);
export const loadOpponent = (q: Quality, who: WhoId) => load<PersonView>('../people/index.ts', 'createOpponent', [q, who], personStandIn, 180_000);
export const loadHand = (q: Quality, who?: WhoId) => load<HandView>('../people/index.ts', 'createHand', [q, who], handStandIn);
/** Calls into another part's code. One bad frame there must not stop this one. */
export function safely(what: string, fn: () => void) { try { fn(); } catch (e) { if (!partStatus[`error:${what}`]) { partStatus[`error:${what}`] = String(e); console.error(`[game] ${what}`, e); } } }
