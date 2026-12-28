/** The bar's window and door: a street that lives, and people who come in out of the rain. Loaded once the room is on screen. */
import * as THREE from 'three';
import type { RoomCtx } from './index.ts';
import type { BarPart, BarShared } from './bar.shared.ts';
import type { Gag } from './gags.ts';
import { StreetGlass, type StreetPane } from './bar.street.glass.ts';
import { Passers, Street } from './bar.street.world.ts';
import { umbrella } from './bar.street.things.ts';

export async function build(ctx: RoomCtx, shared: BarShared): Promise<BarPart> {
  const { root, kit } = ctx, { window: w } = shared.plan, FL = w.y0; void FL;
  const st = await Street.make(kit, shared.busy);
  await Promise.all(['street-lena', 'street-ken', 'street-bram'].map((n) => st.person(n)));
  const walkers = new Passers(st, ['street-lena', 'street-ken', 'street-bram']);
  walkers.give('street-lena', umbrella(kit, 0x17324a)); walkers.give('street-bram', umbrella(kit, 0x101114, 0.6));
  // the two panes take the place of the painted ones
  const glass = new StreetGlass(kit, st.scene, () => {}), panes: StreetPane[] = [], hidden: THREE.Object3D[] = [];
  for (const old of root.children.filter((o): o is THREE.Mesh => o.name === 'rain-window')) {
    const near = old.position.z < 0, g = (old.geometry as THREE.PlaneGeometry).parameters, x = near ? old.position.x : -old.position.x;
    const p = glass.add({ near, old, pane: { x0: x - g.width / 2, x1: x + g.width / 2, y0: old.position.y - g.height / 2, y1: old.position.y + g.height / 2, z: -4.21 } }); panes.push(p); hidden.push(old);
  }
  const gags: Gag[] = [];
  for (const p of panes) root.add(p.mesh);
  for (const o of hidden) o.visible = false;
  return {
    gags,
    update(dt, t, calm) { st.update(dt, t, calm); walkers.update(dt, t, calm); for (const p of panes) { p.dirty = true; p.uniforms.t.value = t; p.uniforms.flash.value = st.flash.value; p.uniforms.gust.value = st.wind * 0.35; } },
    dispose() { for (const o of hidden) o.visible = true; for (const p of panes) p.mesh.removeFromParent(); },
  };
}
