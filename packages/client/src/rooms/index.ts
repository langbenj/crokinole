/**
 * rooms/index.ts -> createRoom(env, quality): Promise<RoomView>
 *
 * Each room lives in its own lazily loaded file that exports `build(ctx: RoomCtx): Promise<BuiltRoom>`.
 * The framework (this file) owns the gag scheduler, the reflection map, ambient updates and disposal.
 */
import * as THREE from 'three';
import type { EnvironmentId } from '@crok/shared';
import type { Quality, RoomView } from '../contracts.ts';
import { createKit, type Kit } from './kit.ts';
import { GagScheduler, type Gag } from './gags.ts';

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
  /** Ambient life: rain, flicker, breathing. t = seconds since the room was made. */
  update?(dt: number, t: number): void;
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
}

export async function createRoom(env: EnvironmentId, quality: Quality): Promise<RoomViewDev> {
  const mod = await LOADERS[env]();
  const root = new THREE.Group();
  root.name = `room-${env}`;
  const kit = createKit(quality);
  const built = await mod.build({ env, quality, root, kit });
  const scheduler = new GagScheduler(built.gags);

  // Learn which chair the viewer is in, so the gag that plays is one they can see.
  const probe = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  probe.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
  probe.frustumCulled = false;
  const eye = new THREE.Vector3();
  probe.onBeforeRender = (_r, _s, camera) => {
    camera.getWorldPosition(eye);
    if (Math.abs(eye.z) > 0.15) scheduler.viewerSide = eye.z > 0 ? 1 : -1;
  };
  root.add(probe);

  let t = 0;
  let disposed = false;
  return {
    root,
    environment: built.environment,
    background: built.background,
    exposure: built.exposure,
    scheduler,
    update(dt, c) {
      if (disposed) return;
      const d = Math.min(dt, 0.1);
      t += d;
      built.update?.(d, t);
      scheduler.update(d, c);
    },
    cue(kind) { scheduler.cue(kind); },
    dispose() {
      if (disposed) return;
      disposed = true;
      scheduler.stop();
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
