/** Screened porch of a lakeside cottage at golden hour. The low sun is the one live lamp. */
import * as THREE from 'three';
import type { BuiltRoom, RoomCtx } from './index.ts';
import { backdrop, loadBaked, type LightInfo } from './baked.ts';
import { cottageGags } from './cottage.gags.ts';
import light from './cottage.light.json';

/** Same as SUN in tools/blender/rooms-b/cottage.py. */
const SUN = new THREE.Vector3(-0.867, 0.3, -0.498).normalize();

export async function build(ctx: RoomCtx): Promise<BuiltRoom> {
  const { root, kit } = ctx;
  const room = await loadBaked(ctx, light as LightInfo);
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
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.012; sun.shadow.radius = 6;
  root.add(sun, sun.target);
  return { environment: room.environment, background: new THREE.Color(0xd9b48c), exposure: 0.62, gags: await cottageGags(ctx, room.probe) };
}
