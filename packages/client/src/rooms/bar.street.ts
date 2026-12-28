/** The bar's window and door: a street that lives, and people who come in out of the rain. Loaded once the room is on screen. */
import * as THREE from 'three';
import type { RoomCtx } from './index.ts';
import type { BarPart, BarShared } from './bar.shared.ts';
import { FLOOR } from './kit.ts';
import { loadBeast } from './beast.ts';
import { StreetGlass, type StreetPane } from './bar.street.glass.ts';
import { PAVE, Passers, Street, type Outsider } from './bar.street.world.ts';
import { umbrella, type Umbrella } from './bar.street.things.ts';
import { Door, Guest } from './bar.street.door.ts';
import { Drops } from './bar.street.drops.ts';
import { streetGags } from './bar.street.gags.ts';

/** Whatever touches the window is squashed flat against it. */
function pressed(o: THREE.Object3D, z: number): void {
  o.traverse((c) => {
    const m = (c as THREE.Mesh).material as THREE.Material | undefined; if (!(c as THREE.Mesh).isMesh || !m || Array.isArray(m)) return; const was = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey();
    m.onBeforeCompile = (s, r) => { was(s, r); s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `vec4 pressW = modelMatrix * vec4( transformed, 1.0 ); pressW.z = min( pressW.z, ${z.toFixed(4)} ); vec4 mvPosition = viewMatrix * pressW; gl_Position = projectionMatrix * mvPosition;`); };
    m.customProgramCacheKey = () => `${key}-pressed`; m.needsUpdate = true;
  });
}

export async function build(ctx: RoomCtx, shared: BarShared): Promise<BarPart> {
  const { root, kit } = ctx;
  const [st, tex] = await Promise.all([Street.make(kit, shared.busy), kit.texture('models/rooms/bar/street-door.webp', { flipY: true })]);
  const folk = ['lena', 'ken', 'bram', 'push', 'ada', 'kid'] as const;
  const [people, dog] = await Promise.all([Promise.all(folk.map((n) => st.person(`street-${n}`))), loadBeast(kit, 'models/rooms/cafe/dog', ['pawL', 'pawR'], [[0.3, 0.22, 0.155], [0.3, 0.22, 0.155], [0.36, 0.31, 0.25], [0.12, 0.085, 0.055], [0.7, 0.46, 0.27], [0.34, 0.235, 0.13]], 0.5)]);
  const by = Object.fromEntries(folk.map((n, i) => [n, people[i]!])) as Record<(typeof folk)[number], Outsider>;
  dog.root.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m?.color) m.color.setRGB(0.78, 0.62, 0.54); }); // a darker dog than the one by the plate
  st.scene.add(dog.root); pressed(by.kid.actor.root, -4.216); pressed(dog.root, -4.216);
  const walkers = new Passers(st, ['street-lena', 'street-ken', 'street-bram']), lu = umbrella(kit, 0x17324a), bu = umbrella(kit, 0x2b2e35, 0.6);
  walkers.give('street-lena', lu); walkers.give('street-bram', bu);

  // the two panes take the place of the painted ones
  const glass = new StreetGlass(kit, st.scene), panes: StreetPane[] = [], hidden: THREE.Object3D[] = [];
  for (const old of root.children.filter((o): o is THREE.Mesh => o.name === 'rain-window')) {
    const near = old.position.z < 0, g = (old.geometry as THREE.PlaneGeometry).parameters, x = near ? old.position.x : -old.position.x;
    panes.push(glass.add({ near, old, pane: { x0: x - g.width / 2, x1: x + g.width / 2, y0: old.position.y - g.height / 2, y1: old.position.y + g.height / 2, z: -4.21 } })); hidden.push(old);
  }
  const door = new Door(ctx, shared, tex), water = new Drops(kit, 700, 0.020, new THREE.Color(0.85, 0.72, 0.56), PAVE), inWater = new Drops(kit, 260, 0.007, new THREE.Color(1.1, 0.85, 0.6), FLOOR);
  st.scene.add(water.points); root.add(inWater.points);
  const guest = new Guest(ctx, shared, door, (at, k) => { if (Math.random() < k) inWater.throw(at, [-0.3, 0.9, 0.2], 1.3, 4, 0.2); }, (o: Outsider, u: Umbrella | null) => { st.scene.add(o.actor.root); if (u) { st.scene.add(u.root); u.root.visible = false; } walkers.comeOut(o); });
  walkers.onExit = (o) => o.name !== 'street-ken' && guest.admit(o, walkers.brolly.get(o.name) ?? null);
  const jokes = streetGags(kit, st, { ...by, dog, brolly: bu, lenaBrolly: lu }, panes, water, door, shared, inWater, root);
  for (const p of panes) root.add(p.mesh);
  for (const o of hidden) o.visible = false;
  return {
    gags: jokes.gags,
    update(dt, t, calm) {
      st.update(dt, t, calm); walkers.update(dt, t, calm); guest.update(dt, t); door.update(dt, t); jokes.update(dt, t);
      for (const p of panes) { p.dirty = true; p.uniforms.t.value = t; p.uniforms.gust.value = st.wind * 0.35; }
    },
    dispose() { for (const o of [st.scene, ...people.map((q) => q.actor.root)]) o.traverse((c) => (c as THREE.SkinnedMesh).skeleton?.dispose()); guest.dispose(); door.dispose(); for (const o of hidden) o.visible = true; for (const p of panes) p.mesh.removeFromParent(); },
  };
}
