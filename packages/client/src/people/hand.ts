/** The player's own right arm, seen from his own eyes. Seat-0 frame. The scene mirrors the root for left-handers. */
import * as THREE from 'three';
import { BOARD, headTransform, type AimPreview, type Pose } from '@crok/shared';
import type { HandView, Quality } from '../contracts.ts';
import { Arm, SHAPES, mix, type HandShape } from './arm.ts';
import { between, carryPose, FLICK, flickPose } from './aimpose.ts';
import { loadPerson } from './load.ts';
import { handMaterials, type FaceLight } from './materials.ts';
import { clamp, drift, smooth, Spring, TABLE_TOP } from './motion.ts';
import { Rig } from './rig.ts';

const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** HandView plus: setLean keeps the shoulder under the player's moving head, light is the arm's own fill light. */
export interface PlayerHand extends HandView { readonly light: FaceLight; readonly rig: Rig; readonly arm: Arm; setLean(p: Pose): void; settle(seconds?: number): void }

export async function createHand(quality: Quality): Promise<PlayerHand> {
  const look = await handMaterials(quality), { model, meshes } = await loadPerson(`hand_${quality}`, look.byName, look.light);
  const root = new THREE.Group(); root.name = 'player-hand'; root.add(model);
  const rig = new Rig(root, model), arm = new Arm(rig, 'r', v(0, 0, -1)); // bind pose: arm straight up, palm to -z
  const as = { place: new Spring(0, 18), aim: new Spring(0, 22), drag: new Spring(0, 30) }, on = new Spring(0, 11), sh = [new Spring(0, 14), new Spring(0, 14), new Spring(0, 14)];
  const grip = new Spring(0, 13), held = v(0, 0.03, 0.3); let carrying = false, tremble = 0;
  let aim: AimPreview | null = null, last: AimPreview = { place: 0, aim: 0, drag: 0 }, flickT = -1, clearAim = false, time = 0, lean = headTransform({ side: 0, forward: 0, rise: 0, yaw: 0 });
  /** Relaxed on the table, right of the board and clear of the rail. */
  const rest = { pos: v(0.318, TABLE_TOP + 0.034, 0.478), fwd: v(-0.45, -0.05, -0.89).normalize(), back: v(0.04, 0.99, -0.08).normalize(), shape: SHAPES.drape };

  function update(dt: number): void {
    dt = clamp(dt, 0, 0.1); time += dt;
    if (flickT >= 0) { flickT += dt; if (flickT > FLICK.back) { flickT = -1; if (clearAim) { aim = null; clearAim = false; } } }
    if (aim) last = aim;
    const act = !!aim || carrying || flickT >= 0; if (carrying) last = { place: Math.atan2(held.x, held.z), aim: 0, drag: 0 };
    if (!act && on.x < 0.02) { as.place.snap(last.place); as.aim.snap(last.aim); }
    as.place.step(last.place, dt); as.aim.step(last.aim, dt); if (flickT < 0) as.drag.step(aim ? aim.drag : 0, dt);
    const k = smooth(on.step(act ? 1 : 0, dt, act ? 11 : 7));
    const gr = smooth(grip.step(carrying ? 1 : 0, dt, on.x < 0.05 ? 60 : 13)); if (on.x < 0.05) grip.snap(carrying ? 1 : 0);
    // shoulder: under and behind the eyes. For discs on his left the player swings his shoulder round behind the shot,
    // so the forearm always comes in from below and never lies across the disc or the line
    const S = rig.part('upperarm_r').pos, x = as.place.x, h = as.aim.x - x, behind = clamp(Math.sin(x) * BOARD.outerLineR - Math.sin(h) * 0.42 + 0.13, -0.24, 0.185), side = 0.185 + (behind - 0.185) * k * (1 - gr) + 0.05 * gr * k, swing = clamp((0.185 - side) / 0.42);
    const g = [side + lean.x * 0.8, 0.205 + (lean.y - 0.46) * 0.8 + Math.sin(time * 1.4) * 0.0012, 0.725 + (lean.z - 0.66) * 0.8 - 0.05 * swing];
    S.set(sh[0]!.v === 0 && sh[0]!.x === 0 ? (sh[0]!.snap(g[0]!), g[0]!) : sh[0]!.step(g[0]!, dt), sh[1]!.x === 0 ? (sh[1]!.snap(g[1]!), g[1]!) : sh[1]!.step(g[1]!, dt), sh[2]!.x === 0 ? (sh[2]!.snap(g[2]!), g[2]!) : sh[2]!.step(g[2]!, dt));
    const w = rest.pos.clone().add(v(drift(time, 2) * 0.0015, 0, drift(time, 3) * 0.0015)), fw = rest.fwd.clone(), bk = rest.back.clone(); let shape: HandShape = rest.shape, load = 0, over = 0;
    if (k > 0.001) {
      // near full power the wound-up finger starts to shake
      tremble = flickT < 0 ? Math.max(0, as.drag.x - 0.6) * 2.5 : 0; const tr = tremble * 0.0009;
      const f = between(arm, flickPose(arm, { place: x, aim: as.aim.x, drag: as.drag.x }, flickT, S), gr > 0.001 ? carryPose(arm, held, S) : null!, gr); f.wrist.x += Math.sin(time * 83) * tr; f.wrist.y += Math.sin(time * 71) * tr;
      w.lerp(f.wrist, k); w.y += 0.05 * Math.sin(Math.PI * k) * (1 - 0.6 * gr); fw.lerp(f.fwd, k).normalize(); bk.lerp(f.back, k).normalize(); shape = mix(shape, f.shape, k); load = k * f.load; over = k * f.over;
    }
    const Q = arm.orient(fw, bk); if (k < 0.995) w.y += arm.clearance(shape, Q, w, k > 0.9 ? ['index', 'thumb'] : []);
    arm.solve(w, Q, shape, dt, null, 0.05, v(0.8, -0.75, 0.2).lerp(v(-0.75, -0.3, 0.35), over)); rig.commit();
    for (const m of meshes) { const i = m.morphTargetDictionary?.['loaded']; if (i !== undefined) m.morphTargetInfluences![i] = clamp(load); }
  }
  const view: PlayerHand = {
    root, light: look.light, rig, arm,
    setAim(a) { if (a) { aim = { ...a }; clearAim = false; } else if (flickT >= 0) clearAim = true; else aim = null; },
    flick() { flickT = 0; if (!aim) { aim = { ...last }; clearAim = true; } },
    /** The disc in his fingers, seat frame, or null when it is out of them. */
    setCarry(p) { carrying = !!p; if (p) { held.set(p.x, p.y, p.z); } },
    setIdle() { aim = null; flickT = -1; clearAim = false; }, setLean(p) { lean = headTransform(p); }, update,
    settle(seconds = 1.5) { for (let t = 0; t < seconds; t += 1 / 30) update(1 / 30); },
    dispose() { for (const m of meshes) { m.geometry.dispose(); m.skeleton.dispose(); } for (const m of Object.values(look.byName)) m.dispose(); for (const t of look.textures) t.dispose(); root.removeFromParent(); },
  };
  view.settle(0.4);
  return view;
}
