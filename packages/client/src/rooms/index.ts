/**
 * rooms/index.ts -> createRoom(env, quality): Promise<RoomView>
 *
 * Each room lives in its own lazily loaded file that exports `build(ctx: RoomCtx): Promise<BuiltRoom>`.
 * The framework (this file) owns the gag scheduler, the reflection map, ambient updates and disposal.
 */
import * as THREE from 'three';
import { GONE } from './people.ts';
import type { EnvironmentId } from '@crok/shared';
import type { Quality, RoomView } from '../contracts.ts';
import { createKit, type Kit } from './kit.ts';
import { loadFilms, type Films } from './film.ts';
import { GagScheduler, type Busy, type Cue, type Gag } from './gags.ts';

export interface RoomCtx {
  env: EnvironmentId;
  quality: Quality;
  /** Put everything here. World space = board space. */
  root: THREE.Group;
  kit: Kit;
}

export interface BuiltRoom {
  /** Equirectangular (or already prefiltered) reflection map. Three prefilters an equirect map by itself. */
  environment: THREE.Texture;
  background: THREE.Color | THREE.Texture;
  exposure: number;
  gags: Gag[];
  /** Who is taken by a gag or by ambient life. Give it when the room's own life moves the same people the gags move. */
  busy?: Busy;
  /** Ambient life: rain, flicker, breathing. t = seconds since the room was made. calm = the player is aiming: damp, do not freeze. side = the viewer's chair: 1 looks at the -z half. */
  update?(dt: number, t: number, calm: boolean, side: 1 | -1): void;
  /** A moment in the game, for bystanders. The scheduler hears it too. */
  cue?(kind: Cue): void;
  /**
   * Heavy extras, loaded after the room is on screen. Returns more gags. `alive()` is false once the room is gone:
   * check it after every await before adding anything.
   */
  later?(alive: () => boolean): Promise<Gag[]>;
  dispose?(): void;
}

type Module = { build(ctx: RoomCtx): Promise<BuiltRoom> };
const LOADERS: Record<EnvironmentId, () => Promise<Module>> = {
  bar: () => import('./bar.ts'),
  kitchen: () => import('./kitchen.ts'),
  cottage: () => import('./cottage.ts'),
  hall: () => import('./hall.ts'),
  cafe: () => import('./cafe.ts'),
};

/** RoomView plus hooks the dev page uses. Safe to treat as a plain RoomView. */
export interface RoomViewDev extends RoomView {
  scheduler: GagScheduler;
  /** The extras are in. */
  ready(): boolean;
  /** Fetches the extras now and resolves when everybody and everything is in place. */
  complete(): Promise<void>;
}

export async function createRoom(env: EnvironmentId, quality: Quality): Promise<RoomViewDev> {
  const mod = await LOADERS[env]();
  const root = new THREE.Group();
  root.name = `room-${env}`;
  const kit = createKit(quality);
  const built = await mod.build({ env, quality, root, kit });
  const played = (g: Gag) => !GONE[env]?.jokes.includes(g.id);
  const scheduler = new GagScheduler(built.gags.filter(played), Math.random, built.busy); scheduler.once = true;

  // Learn which chair the viewer is in, so the gag that plays is one they can see.
  const probe = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  probe.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
  probe.frustumCulled = false;
  const eye = new THREE.Vector3(0, 0.64, 1.1);
  probe.onBeforeRender = (_r, _s, camera) => {
    camera.getWorldPosition(eye);
    if (Math.abs(eye.z) > 0.15) scheduler.viewerSide = eye.z > 0 ? 1 : -1;
  };
  root.add(probe);

  let t = 0, side = scheduler.viewerSide;
  let disposed = false, begun = false, done = false;
  /** Filmed people, if this room has any. Fetched beside everything else; whoever is late (or has no clip) stays a 3D figure. */
  let films: Films | null = null; const filming = loadFilms(env, kit, root, () => !disposed).catch((e) => { console.warn(`rooms/${env}: films`, e); return null; });
  /** Asked for by the scene, which shows a room only when it is whole; or with the first frame where nobody asks. */
  const more = async () => {
    begun = true;
    if (built.later) try { const g = await built.later(() => !disposed); if (!disposed) scheduler.add(...g.filter(played)); } catch (e) { console.warn(`rooms/${env}: extras`, e); }
    let late = false; const f = await Promise.race([filming, new Promise<null>((ok) => setTimeout(() => { late = true; ok(null); }, 25_000))]);
    if (late) void filming.then((x) => x?.dispose()); else if (f && disposed) f.dispose(); else if (f) { f.attach(scheduler); films = f; if (import.meta.env.DEV) Object.assign(root.userData, { films, scheduler }); films.update(0, { calm: true, still: false }, eye, scheduler.viewerSide); }
    done = true;
  };
  let whole: Promise<void> | null = null; const complete = () => (whole ??= more());
  return {
    root, complete,
    environment: built.environment,
    background: built.background,
    exposure: built.exposure,
    scheduler,
    ready: () => done,
    update(dt, c) {
      if (disposed) return;
      if (!begun) void complete();
      const d = Math.min(dt, 0.1);
      t += d;
      if (scheduler.viewerSide !== side) { side = scheduler.viewerSide; scheduler.stop(); } // the other chair: whatever was playing is behind the viewer now
      built.update?.(d, t, c.calm, side);
      scheduler.update(d, c);
      films?.update(d, { calm: c.calm, still: !!c.still, soon: !!c.soon }, eye, side);
    },
    cue(kind) { built.cue?.(kind); scheduler.cue(kind); },
    dispose() {
      if (disposed) return;
      disposed = true;
      scheduler.stop();
      films?.dispose(); // clips that are still being fetched give up by themselves
      built.dispose?.();
      kit.dispose();
      built.environment.dispose();
      if (built.background instanceof THREE.Texture) built.background.dispose();
      probe.geometry.dispose();
      (probe.material as THREE.Material).dispose();
      root.removeFromParent();
    },
  };
}
