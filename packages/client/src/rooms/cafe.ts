/** Board game cafe on a bright grey day: brick, plants, shelves of games, bar on the left, street windows behind. */
import * as THREE from 'three';
import type { BuiltRoom, RoomCtx } from './index.ts';
import { backdrop, loadBaked, type LightInfo } from './baked.ts';
import { cafeGags } from './cafe.gags.ts';
import light from './cafe.light.json';

export async function build(ctx: RoomCtx): Promise<BuiltRoom> {
  const { root, kit } = ctx;
  const room = await loadBaked(ctx, light as LightInfo);
  const street = `textures/rooms/cafe/street${kit.high ? '' : '-low'}.webp`;
  root.add(await backdrop(kit, street, { azimuth: 0, strength: 2.3, span: 95, aspect: 21 / 9, horizon: 0.36 }), await backdrop(kit, street, { azimuth: 90, strength: 2.3, span: 95, aspect: 21 / 9, horizon: 0.36, radius: 29 }));
  // same numbers as KEY in tools/blender/rooms-b/cafe.py
  root.add(kit.keyLight({ color: new THREE.Color().setRGB(1, 0.8, 0.56), candela: 5, position: [0, 1.228, 0], angle: 0.8, penumbra: 0.6, radius: 7, far: 2.8 }));
  const show = await cafeGags(ctx, room.probe);
  return { environment: room.environment, background: new THREE.Color(0xcfd6da), exposure: 1.05, gags: show.gags, update: show.update };
}
