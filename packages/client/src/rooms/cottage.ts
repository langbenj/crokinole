/** Screened porch of a lakeside cottage at golden hour. The low sun is the one live lamp. */
import * as THREE from 'three';
import type { BuiltRoom, RoomCtx } from './index.ts';
import { backdrop, loadBaked, type LightInfo } from './baked.ts';
import { cottageGags } from './cottage.gags.ts';
import { Busy } from './gags.ts';
import { lift, otherHand } from './hall.game.ts';
import light from './cottage.light.json';

/** Same as SUN in tools/blender/rooms-b/cottage.py. */
const SUN = new THREE.Vector3(-0.867, 0.3, -0.498).normalize();

export async function build(ctx: RoomCtx): Promise<BuiltRoom> {
  const { root, kit } = ctx;
  const room = await loadBaked(ctx, light as LightInfo);
  // The fly screens' weave is finer than a pixel from the table and shimmered with every move of head or door: an even haze looks the same and stands still.
  root.traverse((o) => { const x = o as THREE.Mesh, m = x.material as THREE.MeshStandardMaterial | undefined; if (m?.name !== 'screen') return; if (m.map) { m.map = null; m.color.setRGB(0.022, 0.022, 0.022); m.opacity = 0.2; m.roughness = 1; m.envMapIntensity = 0; m.depthWrite = false; m.needsUpdate = true; } x.renderOrder = 2; });
  // The coiled line that lay where the filmed wood pile stands now would stick out of it.
  lift(kit, room.scene, (p) => p.x > 1.7 && p.x < 2.75 && p.z > -1.75 && p.z < -0.95 && p.y > -0.79 && p.y < -0.35, new THREE.Vector3());
  root.add(otherHand(kit, room.scene, [0.45, 0.57]));
  const size = kit.high ? '' : '-low';
  root.add(
    await backdrop(kit, `textures/rooms/cottage/lake${size}.webp`, { azimuth: 180, strength: 3.5, span: 125, aspect: 21 / 9, tint: 0xffe9cb }),
    await backdrop(kit, `textures/rooms/cottage/yard${size}.webp`, { azimuth: 0, strength: 2.6, span: 105, aspect: 21 / 9, radius: 30.5 }),
  );
  const sun = kit.keep(new THREE.DirectionalLight(0xffb86b, 6.5));
  sun.color.setRGB(1, 0.74, 0.44);
  sun.name = 'key';
  sun.position.copy(SUN).multiplyScalar(8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(kit.high ? 2048 : 1024, kit.high ? 2048 : 1024);
  const c = sun.shadow.camera;
  c.left = -1.5; c.right = 1.5; c.top = 1.1; c.bottom = -1.1; c.near = 1; c.far = 15;
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = kit.high ? 0.012 : 0.02; sun.shadow.radius = kit.high ? 6 : 2.4;
  root.add(sun, sun.target);
  const first = await cottageGags(ctx, room.probe), busy = new Busy(); let now = 0;
  // who may not be in two jokes at once
  const uses: Record<string, string[]> = { 'raccoon-cooler': ['raccoon', 'cooler'], 'goose-door': ['deck', 'goose'], canoe: ['lake-canoe', 'dock-end'], 'raccoon-window': ['window'], 'goose-block': ['block'] };
  for (const g of first) g.uses = uses[g.id] ?? [g.id];
  let life: Awaited<ReturnType<typeof import('./cottage.life.ts')['cottageLife']>> | null = null;
  return {
    environment: room.environment, background: new THREE.Color(0xd9b48c), exposure: 0.8, gags: first, busy,
    async later(alive) { const m = await import('./cottage.life.ts'); if (!alive()) return []; const l = await m.cottageLife(ctx, room.probe, SUN, busy, room.scene); if (!alive()) return []; l.update(0, now, true); life = l; return l.gags; },
    update(dt, t, calm) { now = t; life?.update(dt, t, calm); },
    cue(k) { life?.cue(k); },
  };
}
