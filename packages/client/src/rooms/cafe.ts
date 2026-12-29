/** Board game cafe on a bright grey day: brick, plants, shelves of games, bar on the left, street windows behind. */
import * as THREE from 'three';
import type { BuiltRoom, RoomCtx } from './index.ts';
import { backdrop, loadBaked, type LightInfo } from './baked.ts';
import { cafeGags } from './cafe.gags.ts';
import { Busy } from './gags.ts';
import { FLOOR } from './kit.ts';
import { lift, otherHand } from './hall.game.ts';
import type { CafeLife } from './cafe.life.ts';
import light from './cafe.light.json';

export async function build(ctx: RoomCtx): Promise<BuiltRoom> {
  const { root, kit } = ctx;
  const room = await loadBaked(ctx, light as LightInfo);
  room.far.traverse((o) => { // the photographed brick is redder than this light wants
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (m?.name === 'brick') m.color.setRGB(m.color.r * 0.95, m.color.g * 1.22, m.color.b * 1.25);
    if (m?.name === 'floorw') m.color.setRGB(m.color.r * 1.12, m.color.g * 0.98, m.color.b * 0.86);
    if (m?.name === 'doorsky') { m.emissiveIntensity = 0; m.color.setScalar(0.4); m.transparent = true; m.opacity = 0.12; m.depthWrite = false; } // see the street through the door too
  });
  const street = `textures/rooms/cafe/street${kit.high ? '' : '-low'}.webp`;
  root.add(await backdrop(kit, street, { azimuth: 0, strength: 2, span: 95, aspect: 21 / 9, horizon: 0.36 }), await backdrop(kit, street, { azimuth: 90, strength: 2, span: 95, aspect: 21 / 9, horizon: 0.36, radius: 29 }));
  // same numbers as KEY in tools/blender/rooms-b/cafe.py
  root.add(kit.keyLight({ color: new THREE.Color().setRGB(1, 0.8, 0.56), candela: 5, position: [0, 1.228, 0], angle: 0.8, penumbra: 0.6, radius: 7, far: 2.8 }));
  { const set = lift(kit, room.near, (p) => p.x > 0.45 && p.x < 3.0 && p.z > -3.2 && p.z < -1.85 && p.y > FLOOR - 0.02 && p.y < FLOOR + 1.5, new THREE.Vector3()), far = lift(kit, room.far, (p) => p.x > 0.45 && p.x < 3.0 && p.z > -3.2 && p.z < -1.85 && p.y > FLOOR - 0.02 && p.y < FLOOR + 1.5, new THREE.Vector3()); set.add(...far.children); set.name = 'rule-table'; root.add(set); } // the free table: on film it is a better one (public/films/cafe.json hides this)
  root.add(otherHand(kit, room.near, [0.37, 0.56]));
  const show = await cafeGags(ctx, room.probe);
  const busy = new Busy(); let life: CafeLife | null = null, clock = 0; // the cafe's own clock: it can stop
  return {
    environment: room.environment, background: new THREE.Color(0xcfd6da), exposure: 1.22, gags: show.gags, busy,
    // everybody else comes in once the room is on screen
    async later(alive) {
      const l = await (await import('./cafe.life.ts')).build(ctx, room.probe, busy, show); if (!alive()) { l.dispose(); return []; }
      l.update(0, clock, true); life = l; return l.gags; // everything in its place before it is first drawn
    },
    update(dt, _t, calm) { const d = dt * (life?.pace ?? 1); clock += d; show.update(d, clock); life?.update(d, clock, calm); }, cue(kind) { life?.cue(kind); }, dispose() { life?.dispose(); },
  };
}
