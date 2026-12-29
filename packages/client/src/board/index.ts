import { Color, Group, ImageBitmapLoader, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, NoColorSpace, type Object3D, RedFormat, RepeatWrapping, SRGBColorSpace, Texture, Vector3, type Vector4 } from 'three';
import { BOARD, DISC, type DiscId, type Seat, type SkinId } from '@crok/shared';
import type { BoardView, Quality } from '../contracts';
import { BASE_Y, DITCH_Y, RAIL_IN, RAIL_OUT, discGeometry, ditchGeometry, lowGeometry, pegGeometry, railGeometry, surfaceGeometry, triangles } from './geometry';
import { darkTexture, glassLight } from './glass';
import { DULL, HAND, LOW_HALF, MAX_DISCS, MAX_LOW, blankTexture, dressDisc, discMaterial, discUniforms, lowMaterial, lowUniforms, pegMaterial, pegUniforms, railMaterial, railUniforms, surfaceMaterial, surfaceUniforms } from './materials';
import { edgeFor, pairLooks } from './discs';
import { SKINS } from './skins';
import { Water } from './water';

const DIR = `${import.meta.env.BASE_URL}textures/board/`;
const VARIANTS = 12;                                                // discs of one colour that differ before they repeat

async function load(name: string, quality: Quality, color: boolean): Promise<Texture> {
  const loader = new ImageBitmapLoader();
  loader.setOptions({ imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const image = await loader.loadAsync(`${DIR}${name}.${quality === 'high' ? 'hi' : 'lo'}.webp`);
  const t = new Texture(image as unknown as HTMLImageElement);
  t.flipY = false; t.wrapS = t.wrapT = RepeatWrapping; t.anisotropy = quality === 'high' ? 16 : 4;
  t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.colorSpace = color ? SRGBColorSpace : NoColorSpace;
  if (!color) t.format = RedFormat;
  t.needsUpdate = true; return t;
}
const free = (t: Texture) => { (t.image as ImageBitmap | null)?.close?.(); t.dispose(); };

/** The board: base, rail, pegs and a source of matching discs. Lines and contact shadows live in the surface shader. */
export async function createBoard(skin: SkinId, quality: Quality): Promise<BoardView> {
  const high = quality === 'high', segs = high ? 256 : 112, root = new Group(); root.name = 'board';
  const uS = surfaceUniforms(), uR = railUniforms(), uT = railUniforms(), uB = pegUniforms(), uP = pegUniforms();
  const mS = surfaceMaterial(uS, high), mR = railMaterial(uR, 'rail'), mT = railMaterial(uT, 'ditch'), mB = pegMaterial(uB), mP = pegMaterial(uP);
  const mats = [mS, mR, mT, mB, mP], pegSegs = high ? 28 : 14;
  const pegs = { sleeve: pegGeometry('sleeve', pegSegs), post: pegGeometry('post', pegSegs), capped: pegGeometry('capped', pegSegs) };
  const add = (name: string, g: Mesh['geometry'], m: Mesh['material'], cast = true) => { const o = new Mesh(g, m); o.name = name; o.castShadow = cast; o.receiveShadow = true; root.add(o); return o; };
  const surface = add('surface', surfaceGeometry(segs), mS);
  add('rail', railGeometry(segs), mR); add('ditch', ditchGeometry(high ? 128 : 64), mT, false);
  const body = add('peg-bodies', pegs.sleeve.body, mB), pin = add('peg-pins', pegs.sleeve.pin, mP);

  const discG = discGeometry(high ? 64 : 32, high ? 6 : 3), discs = new Set<Mesh>();
  const pool = ([0, 1] as const).map((owner) => Array.from({ length: VARIANTS }, (_, i) => {
    const u = discUniforms(), m = discMaterial(u, high), r = (k: number) => { const s = Math.sin((i * 2 + owner) * 78.233 + k * 37.719) * 43758.5453; return s - Math.floor(s); };
    const a = r(1) * Math.PI * 2; u.uSeed!.value.set(Math.cos(a), Math.sin(a), (r(2) - 0.5) * 0.5, (r(3) - 0.5) * 0.55);
    return { u, m, tone: 0.9 + 0.2 * r(4) };
  }));
  const made = [0, 0];

  let palm: { o: Object3D; r: number }[] = []; const shown = (o: Object3D | null) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  // Tell the surface where the discs are, just before it is drawn.
  const inv = new Matrix4(), p = new Vector3();
  let water: Water | null = null; const pressing: [object, number, number, number][] = [];
  surface.onBeforeRender = (renderer) => {
    pressing.length = 0;
    inv.copy(surface.matrixWorld).invert(); let n = 0; const list = uS.uDiscs!.value as Vector4[];
    for (const d of discs) {
      if (n === MAX_DISCS) break;
      let o: Mesh['parent'] = d; while (o && o.visible && o.parent) o = o.parent;
      if (!o || !o.visible || !(o as { isScene?: boolean }).isScene) continue;
      p.setFromMatrixPosition(d.matrixWorld).applyMatrix4(inv);
      const far = Math.hypot(p.x, p.z); if (p.y < (far < 0.03 ? -0.004 : 0) /* a disc in the hole still shades it */ || p.y > 0.06 || far > BOARD.surfaceR + DISC.r) continue;
      list[n++]!.set(p.x, p.z, p.y - DISC.h / 2, d.userData.owner as number); const on = 1 - Math.min(1, Math.max(0, Math.abs(p.y - DISC.h / 2) / 0.003)); if (water && on > 0) pressing.push([d, p.x, p.z, on]);
    }
    uS.uDiscN!.value = n; (uS.uModel!.value as Matrix4).copy(surface.matrixWorld);
    HAND.value.forEach((v, i) => { const h = palm[i]; if (!h || !h.o.visible) { v.w = 0; return; } p.setFromMatrixPosition(h.o.matrixWorld).applyMatrix4(inv); v.set(p.x, p.y, p.z, shown(h.o) ? h.r : 0); }); if (water) { water.update(renderer, pressing); uS.uWater!.value = water.map.value; }
  };

  // And the shadows of those that lie in the ditch, in a tray or on the table.
  const uL = lowUniforms(), mL = lowMaterial(uL), lowG = lowGeometry(LOW_HALF), low = add('disc-shadows', lowG, mL, false); low.receiveShadow = false; low.frustumCulled = false; mats.push(mL as never);
  low.onBeforeRender = () => {
    inv.copy(low.matrixWorld).invert(); let n = 1; const list = uL.uLow!.value as Vector4[]; list[0]!.set(0, BASE_Y + 0.0002, 0, -1);
    for (const d of discs) {
      if (n === MAX_LOW) break; if (!d.visible || !d.parent) continue; p.setFromMatrixPosition(d.matrixWorld).applyMatrix4(inv);
      const R = Math.hypot(p.x, p.z), y = p.y - DISC.h / 2; if (R < BOARD.surfaceR || (R > RAIL_IN && R < RAIL_OUT)) continue;
      const floor = R < RAIL_IN ? DITCH_Y : y > BASE_Y + 0.0045 && y < BASE_Y + 0.0072 ? y : BASE_Y, k = 1 - Math.max(0, y - floor) / 0.008; // the floors of the two trays lie a little above the table
      if (k > 0) list[n++]!.set(p.x, floor + 0.0002, p.z, Math.min(1, k));
    }
    lowG.instanceCount = n;
  };

  let owned: Texture[] = [], shared: Texture[] = [], ticket = 0, dead = false;
  const sharedNames = ['wear-scratch', 'wear-dust', 'disc-grain'];

  async function setSkin(id: SkinId): Promise<void> {
    const mine = ++ticket, k = SKINS[id];
    const names = [`${id}-surface`, `${id}-surface-height`, `${id}-surface-rough`, `${id}-rail`, `${id}-rail-height`, `${id}-rail-rough`, ...(k.inner ? [`${id}-inner`] : []), ...(k.glass ? ['glass-ripple', 'glass-dye', 'glass-lead'] : [])];
    const [got, common] = await Promise.all([
      Promise.all(names.map((n) => load(n, quality, /-(surface|rail|dye)$/.test(n)))),
      shared.length ? shared : Promise.all(sharedNames.map((n) => load(n, quality, false))),
    ]);
    if (dead || mine !== ticket) { got.forEach(free); if (common !== shared) common.forEach(free); return; }
    owned.forEach(free); owned = got; if (common !== shared) { shared.forEach(free); shared = common; }
    const [scratch, dust] = shared, c = (u: { value: unknown }, hex: number, gain = 1) => (u.value as Color).set(hex).multiplyScalar(gain);

    uS.uAlbedo!.value = got[0]; uS.uHeight!.value = got[1]; uS.uRough!.value = got[2]; uS.uInner!.value = got[6] ?? blankTexture;
    uS.uLead!.value = got[8] ?? blankTexture; glassLight.uGlassDye.value = got[7] ?? darkTexture; (glassLight.uGlass.value as Vector4).set(k.glass?.lamp ?? 0, k.glass?.spill ?? 0, 0, 0);
    for (const u of [uR, uT]) { u.uAlbedo!.value = got[3]; u.uHeight!.value = got[4]; u.uRough!.value = got[5]; u.uBump!.value = k.rail.bump; }
    for (const u of [uS, uR, uT]) { u.uScratch!.value = scratch; u.uDust!.value = dust; }
    uS.uBump!.value = k.surface.bump; c(uS.uTint!, k.surface.tint ?? 0xffffff);
    k.lines.colors.forEach((h, i) => (uS.uLineCol!.value as Color[])[i]!.set(h));
    uS.uLine!.value.set(k.lines.rough, k.lines.metal, k.lines.glow, k.lines.wear); uS.uLineDepth!.value = k.lines.depth;
    uS.uWear!.value.set(k.wear.scratch, k.wear.dust, k.inner?.amount ?? 0, k.inner?.depth ?? 0); c(uS.uDustCol!, k.wear.dustColor);
    c(uS.uPegCol!, k.peg.body); uS.uGlowOn!.value = k.peg.glow ? 1 : 0;
    k.peg.glow?.forEach((h, i) => (uS.uPegGlow!.value as Color[])[i]!.set(h));
    mS.clearcoat = k.surface.coat; mS.clearcoatRoughness = k.surface.coatRough;

    uS.uShade!.value = k.lines.shade ?? 0; const v = k.lines.veil, vc = new Color(v?.[0] ?? 0); (uS.uVeil!.value as Vector4).set(vc.r, vc.g, vc.b, v?.[1] ?? 0); uS.uVeilIn!.value = v?.[2] ?? 0;
    for (const u of [uS, uR, uT, uB, uP, ...pool.flat().map((v) => v.u)]) c(u.uBoard!, k.bounce);
    c(uR.uTint!, k.rail.tint); uR.uEnd!.value = k.rail.strip?.glow ? 0 : 1; /* lit rails are lacquer, not timber */ c(uT.uTint!, k.ditch.tint);
    const s = k.rail.strip;
    for (const u of [uR, uT]) { u.uStrip!.value.set(s?.v ?? 0, s?.half ?? 0, s?.glow ?? 0, s ? 1 : 0); c(u.uStripA!, s?.color ?? 0); c(u.uStripB!, s?.color2 ?? 0); }
    const dc = new Color(k.ditch.dustColor); uT.uDusting!.value.set(dc.r, dc.g, dc.b, k.ditch.dust);
    mR.clearcoat = Math.max(k.rail.coat, 0.001); mR.clearcoatRoughness = k.rail.coatRough; mT.clearcoat = Math.max(k.ditch.coat, 0.001); mT.clearcoatRoughness = 0.4;

    body.geometry = pegs[k.peg.kind].body; pin.geometry = pegs[k.peg.kind].pin;
    mB.color.set(k.peg.body); mB.roughness = k.peg.bodyRough; mB.metalness = k.peg.bodyMetal; mB.clearcoat = 0.02;
    mP.color.set(k.peg.pin); mP.roughness = k.peg.pinRough; mP.metalness = k.peg.pinMetal; mP.clearcoat = 0.02;
    uB.uGlow!.value = k.peg.glow ? 1.5 : 0; if (k.peg.glow) { c(uB.uGlowA!, k.peg.glow[0]); c(uB.uGlowB!, k.peg.glow[1]); }

    if (k.water && !water) { water = new Water(high ? 256 : 160, uS.uWet!); } else if (!k.water && water) { water.dispose(); water = null; uS.uWater!.value = blankTexture; } (uS.uWet!.value as Vector4).x = k.water ? 1 : 0;
    worn = id; dressDiscs();
  }
  let worn: SkinId = skin, picks: [DiscId, DiscId] = ['board', 'board'], keep: Seat = 0, turned = false, clear = false;
  function dressDiscs(): void {
    const [scratch, , grain] = shared; if (!grain) return;
    const looks = turned ? pairLooks([picks[1], picks[0]], worn, keep === 0 ? 1 : 0).reverse() : pairLooks(picks, worn, keep); looks.forEach((d, i) => (uS.uDiscCol!.value as Color[])[i]!.set(d.light).lerp(new Color(d.dark), 0.5));
    pool.forEach((list, owner) => { const d = looks[owner]!, e = edgeFor(d, worn); list.forEach(({ u, m, tone }) => { u.uGrain!.value = grain; u.uScratch!.value = scratch; dressDisc(u, m, d, e, owner, tone, clear); }); });
  }

  await setSkin(skin);
  root.userData.triangles = { board: root.children.reduce((n, o) => n + triangles((o as Mesh).geometry), 0), disc: triangles(discG) };

  return {
    root, setSkin,
    setDiscs(ids: [DiscId, DiscId], mine: Seat = 0, swapped = false) { picks = [...ids]; keep = mine; turned = swapped; dressDiscs(); },
    setDull(k) { DULL.value = k; }, setTwenty(k) { uS.uTwenty!.value = k; }, setHand(balls) { palm = balls; },
    setClear(on) { if (clear !== on) { clear = on; dressDiscs(); } },
    makeDisc(owner: Seat) {
      const m = new Mesh(discG, pool[owner]![made[owner]!++ % VARIANTS]!.m);
      m.name = 'disc'; m.castShadow = m.receiveShadow = true; m.userData.owner = owner;
      m.addEventListener('removed', () => discs.delete(m)); m.addEventListener('added', () => discs.add(m));
      discs.add(m); return m;
    },
    dispose() {
      dead = true; water?.dispose(); discs.clear(); root.removeFromParent();
      for (const o of root.children) (o as Mesh).geometry.dispose();
      for (const g of Object.values(pegs)) { g.body.dispose(); g.pin.dispose(); }
      discG.dispose(); mats.forEach((m) => m.dispose()); pool.flat().forEach(({ m }) => m.dispose());
      [...owned, ...shared].forEach(free); owned = []; shared = [];
    },
  };
}
