/**
 * What the parts of the bar share. bar.ts builds the room, the counter and everybody at it; bar.street.ts (window,
 * street, door) and bar.floor.ts (tables, floor) are loaded once the room is on screen. Each exports
 *   build(ctx: RoomCtx, shared: BarShared): Promise<BarPart>
 */
import type { Actor } from './people.ts';
import type { Busy, Cue, Gag } from './gags.ts';
import type { AmbientCube } from './kit.ts';

export interface BarPart {
  gags: Gag[];
  /** Called every frame before the gags. calm = the player is aiming: damp, do not freeze. */
  update?(dt: number, t: number, calm: boolean): void;
  dispose?(): void;
}

/** Things that happen in the room and that others may want to look at or answer. */
export interface BarEvents {
  /** Something in the game: everybody may react. */
  cue: { kind: Cue };
  /** A bang, a crash, a shout. loud 0..1. */
  noise: { x: number; y: number; z: number; loud: number };
  /** The door opens on somebody coming in (or going out). */
  door: { who: string; way: 'in' | 'out' };
  /** Somebody wants a drink put on the counter at this x. The barman answers with 'served' when it stands there. */
  order: { who: string; x: number };
  served: { who: string; x: number };
}
export class Bus {
  private fns = new Map<string, Set<(e: never) => void>>();
  on<K extends keyof BarEvents>(k: K, fn: (e: BarEvents[K]) => void): () => void {
    let s = this.fns.get(k); if (!s) this.fns.set(k, (s = new Set()));
    s.add(fn as (e: never) => void); return () => { s.delete(fn as (e: never) => void); };
  }
  emit<K extends keyof BarEvents>(k: K, e: BarEvents[K]): void { for (const fn of this.fns.get(k) ?? []) (fn as (e: BarEvents[K]) => void)(e); }
}

/** Floor plan in board space, metres. The floor is y = FLOOR, heights below are above the floor. The room is x +-3.25, z +-4.25. */
export const PLAN = {
  /** Counter: customers' edge, barman's edge, right end (he can walk round it there), top. */
  counter: { front: -2.225, back: -3.01, right: -0.6, top: 1.07 },
  /** The barman's aisle, and the front of the back bar behind it. */
  aisle: { z: -3.34, x0: -3.0, x1: -0.85, backBar: -3.77 },
  stools: { left: { x: -2.55, z: -1.98, h: 0.74 }, right: { x: -1.04, z: -1.93, h: 0.74 }, windowLeft: { x: 0.62, z: -3.62, h: 0.74 }, windowRight: { x: 2.62, z: -3.66, h: 0.74 }, dartsLeft: { x: 0.15, z: 3.72, h: 0.74 }, dartsRight: { x: 1.55, z: 3.72, h: 0.74 } },
  tables: { sleeper: { x: 1.75, z: -2.42, r: 0.36, h: 0.74 }, jukebox: { x: -1.75, z: 3.10, r: 0.36, h: 0.74 } },
  chairs: { sleeper: { x: 1.75, z: -3.02 }, empty: { x: 2.42, z: -2.35, yaw: -Math.PI / 2 - 0.3 }, jukeboxNear: { x: -1.75, z: 2.45 }, jukeboxSide: { x: -1.05, z: 2.95 } },
  window: { x0: 0.42, x1: 2.92, y0: 0.98, y1: 2.32, z: -4.21, ledge: { z: -3.95, h: 1.055 } },
  farWindow: { x0: -2.75, x1: -0.75, y0: 0.98, y1: 2.32, z: 4.21 },
  board: { x: 3.18, y: 1.73, z: 3.38 },
  jukebox: { x: -2.88, z: 2.55 },
  /** Keep clear: the opponent and his chair. */
  opponent: { x: 0, z: -0.85, r: 0.6 },
};

export interface BarShared {
  /** Light at a spot, already lifted so people read from the chair. up = extra gain. */
  light(x: number, z: number, up?: number): AmbientCube;
  /** Loads models/rooms/common/people/<name>.glb, lit for the spot, standing there, added to the room. */
  person(name: string, x: number, z: number, yaw: number, up?: number): Promise<Actor>;
  actors: { bartender: Actor; customer: Actor; darter: Actor };
  /**
   * Who is taken: claim(who, names) before you move somebody from ambient life, release(who) after. Gags claim their
   * `uses` by themselves. Names in use: bartender customer sleeper darter pint neon stool-left stool-right counter tv door.
   */
  busy: Busy;
  bus: Bus;
  plan: typeof PLAN;
  /** The glass on the counter: put an empty one there, ask for a pint, take it when it is full. */
  counter?: { put(level: number): void; pour(): void; take(): void; readonly full: boolean };
}
