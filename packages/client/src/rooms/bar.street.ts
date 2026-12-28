/** The bar's window and door: a street that lives, with people who pass by in the rain (filmed). Loaded once the room is on screen. */
import * as THREE from 'three';
import type { RoomCtx } from './index.ts';
import type { BarPart, BarShared } from './bar.shared.ts';
import { StreetGlass, type StreetPane } from './bar.street.glass.ts';
import { Street } from './bar.street.world.ts';
import { FilmPassers } from './bar.street.film.ts';
import { Door } from './bar.street.door.ts';

export async function build(ctx: RoomCtx, shared: BarShared): Promise<BarPart> {
  const { root, kit } = ctx;
  const [st, tex] = await Promise.all([Street.make(kit, shared.busy), kit.texture('models/rooms/bar/street-door.webp', { flipY: true })]);
  const walkers = await FilmPassers.make(kit, st);

  // the two panes take the place of the painted ones
  const glass = new StreetGlass(kit, st.scene), panes: StreetPane[] = [], hidden: THREE.Object3D[] = [];
  for (const old of root.children.filter((o): o is THREE.Mesh => o.name === 'rain-window')) {
    const near = old.position.z < 0, g = (old.geometry as THREE.PlaneGeometry).parameters, x = near ? old.position.x : -old.position.x;
    panes.push(glass.add({ near, old, pane: { x0: x - g.width / 2, x1: x + g.width / 2, y0: old.position.y - g.height / 2, y1: old.position.y + g.height / 2, z: -4.21 } })); hidden.push(old);
  }
  const door = new Door(ctx, shared, tex);
  for (const p of panes) root.add(p.mesh);
  for (const o of hidden) o.visible = false;
  return {
    gags: [],
    update(dt, t, calm) {
      st.update(dt, t, calm); walkers.update(dt, calm); door.update(dt, t);
      for (const p of panes) { p.dirty = true; p.uniforms.t.value = t; p.uniforms.gust.value = st.wind * 0.35; }
    },
    dispose() { door.dispose(); for (const o of hidden) o.visible = true; for (const p of panes) p.mesh.removeFromParent(); },
  };
}
