/** Community hall on tournament day: fluorescent light, folding chairs, a stage, trophies and a coffee urn. */
import * as THREE from 'three';
import type { BuiltRoom, RoomCtx } from './index.ts';
import { loadBaked, type LightInfo } from './baked.ts';
import { hallGags } from './hall.gags.ts';
import { Busy } from './gags.ts';
import light from './hall.light.json';

export async function build(ctx: RoomCtx): Promise<BuiltRoom> {
  const { root, kit } = ctx;
  const room = await loadBaked(ctx, light as LightInfo);
  // same place and size as KEY in tools/blender/rooms-b/hall.py; the colour a little cooler, as from a hall's ceiling lights
  root.add(kit.keyLight({ color: new THREE.Color().setRGB(0.97, 0.965, 0.925), candela: 9, position: [0.35, 2.008, 0.12], angle: 0.62, penumbra: 0.6, radius: 9, far: 3.4 }));
  const show = await hallGags(ctx, room.probe);
  const busy = new Busy(); let now = 0; let life: Awaited<ReturnType<typeof import('./hall.life.ts')['hallLife']>> | null = null;
  return {
    environment: room.environment, background: new THREE.Color(0x3a332a), exposure: 0.92, gags: show.gags, busy,
    async later(alive) { const m = await import('./hall.life.ts'); if (!alive()) return []; const l = await m.hallLife(ctx, room, show.cast, busy); if (!alive()) return []; l.update(0, now, true); life = l; return l.gags; },
    update(dt, t, calm) { now = t; show.update(dt, t); life?.update(dt, t, calm); },
    cue(k) { life?.cue(k); },
  };
}
