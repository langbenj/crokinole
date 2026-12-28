import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { Controls } from '../src/game/controls.ts';
import type { MethodId } from '../src/game/methods.ts';
import { Lean } from '../src/game/lean.ts';
import { View } from '../src/game/view.ts';
import { DISC, placePosition, type Shot } from '../src/game/core.ts';

class El extends EventTarget { style: Record<string, string> = {}; clientWidth = 1280; clientHeight = 720; parentElement = null; setAttribute() {} appendChild() {} remove() {} setPointerCapture() {} getAttribute() { return null; } getBoundingClientRect() { return { left: 0, top: 0 }; } matches() { return false; } }
function table(o: Partial<{ realFlick: boolean; control: MethodId }> = { control: 'pull' }, seat: 0 | 1 = 0) {
  const canvas = new El(), body = new El(), win = new EventTarget(), doc = Object.assign(new EventTarget(), { createElement: () => new El(), body, hidden: false, activeElement: null });
  vi.stubGlobal('window', Object.assign(win, { setTimeout, clearTimeout })); vi.stubGlobal('document', doc);
  const view = new View(), lean = new Lean(), shots: Shot[] = []; view.resize(1280, 720); view.seat = seat; let now = 0; clock = () => now; let nothing = 0, mine = true;
  const c = new Controls({ canvas: canvas as never, view, lean, seat: () => seat, board: () => [], ready: () => mine, options: () => ({ realFlick: false, sensitivity: 1, leftHanded: false, ...o }), shoot: (s) => { shots.push(s); mine = false; }, nothing: () => { nothing++; } });
  const step = (s: number) => { for (let t = 0; t < s; t += 1 / 60) { now += 1000 / 60; c.engage(mine); c.update(1 / 60); if (c.close && !c.aiming) { lean.set(c.peer.pose()); view.look = c.peer.look(); } c.peer.update(1 / 60, c.close && !c.aiming); view.update(1 / 60, lean.update(1 / 60)); } };
  const ev = (type: string, x: number, y: number, button = 0, pointerType = 'mouse') => { const e = Object.assign(new Event(type), { clientX: x, clientY: y, pointerId: 1, pointerType, button }); Object.defineProperty(e, 'timeStamp', { value: now }); canvas.dispatchEvent(e); };
  const go = (x0: number, y0: number, x: number, y: number, s = 0.3, kind = 'mouse') => { const n = Math.ceil(s * 60); for (let i = 1; i <= n; i++) { ev('pointermove', x0 + (x - x0) * i / n, y0 + (y - y0) * i / n, 0, kind); step(1 / 60); } };
  const key = (type: string, k: string, repeat = false) => { const e = Object.assign(new Event(type), { key: k, repeat }); Object.defineProperty(e, 'target', { value: body }); Object.defineProperty(e, 'timeStamp', { value: now }); win.dispatchEvent(e); };
  const disc = () => { const p = placePosition(seat, c.place), q = view.project(p.x, DISC.h / 2, p.z); return [q.x, q.y] as const; };
  /** Set the disc down and bring the mouse over it. */
  const down = () => { step(1); go(640, 400, 660, 400); ev('pointerdown', 660, 400); ev('pointerup', 660, 400); for (let i = 0; i < 6; i++) { const d = disc(); go(d[0], d[1], d[0], d[1], 0.4); } return disc(); };
  return { c, shots, view, opts: o, step, ev, go, key, disc, down, win, get nothing() { return nothing; } };
}
let clock = () => 0; beforeEach(() => { vi.stubGlobal('performance', { now: () => clock() }); }); afterEach(() => { vi.unstubAllGlobals(); });

describe('pull: the hand on the disc', () => {
  test('one click puts it on, the mouse alone aims, a click shoots', () => {
    const t = table(), [x, y] = t.down(); expect(t.c.stage).toBe('set'); t.ev('pointerdown', x, y); t.ev('pointerup', x, y);
    expect(t.c.stage).toBe('armed'); expect(t.c.led).toBe('mouse'); expect(t.c.power).toBeNull();
    t.go(x, y, x, y + 20); const low = t.c.power!; expect(low).toBeGreaterThan(0); expect(low).toBeLessThan(0.15); t.go(x, y + 20, x, y + 100); t.step(0.2); expect(t.c.power!).toBeGreaterThan(low); const aim = t.c.aim;
    expect(t.shots).toEqual([]); t.ev('pointerdown', x + 6, y + 97); expect(t.shots.length).toBe(1); expect(t.shots[0]!.aim).toBeCloseTo(aim, 3); expect(t.shots[0]!.power).toBeGreaterThan(0.3); t.ev('pointerup', x + 6, y + 97); expect(t.shots.length).toBe(1);
  });
  test('the camera stays still and nobody falls while the hand is on the disc', () => { const t = table(), [x, y] = t.down(); t.ev('pointerdown', x, y); t.ev('pointerup', x, y); const px = t.c.peer.x; t.go(x, y, 1270, 700); t.step(3); expect(t.c.peer.x).toBe(px); expect(t.c.peer.fallen).toBe(false); });
  test('no power: a click shoots nothing and says so', () => { const t = table(), [x, y] = t.down(); t.ev('pointerdown', x, y); t.ev('pointerup', x, y); t.ev('pointerdown', x, y); t.ev('pointerup', x, y); expect(t.shots).toEqual([]); expect(t.nothing).toBe(1); expect(t.c.stage).toBe('armed'); });
  test('a shaky quick click is a click', () => { const t = table(), [x, y] = t.down(); t.ev('pointerdown', x, y); t.go(x, y, x + 5, y + 20, 0.1); t.ev('pointerup', x + 5, y + 20); expect(t.shots).toEqual([]); expect(t.c.led).toBe('mouse'); });
  test('right-click takes the hand off, once more picks the disc up', () => {
    const t = table(), [x, y] = t.down(); t.ev('pointerdown', x, y); t.ev('pointerup', x, y); const at = t.c.place; t.go(x, y, x, y + 90); t.ev('pointerdown', x, y + 90, 2); t.ev('pointerup', x, y + 90, 2);
    expect(t.c.stage).toBe('set'); expect(t.c.power).toBeNull(); expect(t.c.place).toBe(at); t.ev('pointerdown', x, y + 90, 2); expect(t.c.stage).toBe('float'); expect(t.shots).toEqual([]);
  });
  test('hold, pull and let go still shoots, and so does a finger from a disc that is down', () => {
    for (const kind of ['mouse', 'touch']) { const t = table(), [x, y] = t.down(); t.ev('pointerdown', x, y, 0, kind); t.go(x, y, x - 10, y + 80, 0.4, kind); t.step(0.1); expect(t.c.power!).toBeGreaterThan(0.2); t.ev('pointerup', x - 10, y + 80, 0, kind); expect(t.shots.length).toBe(1); }
  });
  test('leaving the window or losing it keeps the aim and never shoots', () => { const t = table(), [x, y] = t.down(); t.ev('pointerdown', x, y); t.ev('pointerup', x, y); t.go(x, y, x, y + 90); const p = t.c.power; t.ev('pointerleave', x, 720); t.win.dispatchEvent(new Event('blur')); t.step(1); expect(t.c.power).toBe(p); expect(t.shots).toEqual([]); });
  test('Escape goes back one step at a time', () => { const t = table(); t.step(0.5); t.key('keydown', 'Enter'); t.key('keydown', 'Enter'); t.key('keydown', 'Escape'); expect(t.c.stage).toBe('set'); t.key('keydown', 'Escape'); expect(t.c.stage).toBe('float'); });
  test('real flick keeps its own way', () => { const t = table({ realFlick: true }), [x, y] = t.down(); t.ev('pointerdown', x, y); t.ev('pointerup', x, y); expect(t.c.stage).toBe('armed'); expect(t.c.led).toBeNull(); expect(t.c.pull.active).toBe(false); });
});

describe('pointing methods', () => {
  type T = ReturnType<typeof table>;
  const on = (t: T) => { const [x, y] = t.down(); /* the click that sets it down is all it takes */ expect(t.c.stage).toBe('armed'); expect(t.c.led).toBe('mouse'); t.step(0.6); return [x, y] as const; };
  /** Where a board point is on the screen now, and the aim that goes through it. */
  const spot = (t: T, x: number, z: number) => { const q = t.view.project(x, DISC.h / 2, z), d = placePosition(0, t.c.place); return { x: q.x, y: q.y, aim: Math.atan2(x - d.x, d.z - z) + t.c.place }; };
  const still = (t: T, x: number, y: number, s = 0.3) => t.go(x, y, x, y, s);
  test('point and hold is what everybody gets', () => { const t = table({}); on(t); expect(t.c.say).toBe('aim.point'); });
  test('a finger that sets the disc down has the line at once, and can pull back, tap or hold it up again', () => {
    const t = table({}); t.step(1); let [x, y] = t.disc(); t.ev('pointerdown', x, y, 0, 'touch'); t.go(x, y, x + 30, y, 0.2, 'touch'); t.ev('pointerup', x + 30, y, 0, 'touch'); t.step(0.6); expect(t.c.stage).toBe('armed'); expect(t.c.say).toBe('aim.touch');
    [x, y] = t.disc(); t.ev('pointerdown', x, y, 0, 'touch'); t.ev('pointerup', x, y, 0, 'touch'); t.step(0.1); expect(t.c.say).toBe('aim.touch'); expect(t.shots).toEqual([]);
    [x, y] = t.disc(); t.ev('pointerdown', x, y, 0, 'touch'); t.go(x, y, x, y + 60, 0.3, 'touch'); t.go(x, y + 60, x, y, 0.3, 'touch'); t.ev('pointerup', x, y, 0, 'touch'); t.step(0.1); expect(t.shots).toEqual([]); expect(t.c.say).toBe('aim.touch');
    t.ev('pointerdown', x, y, 0, 'touch'); t.go(x, y, x - 10, y + 80, 0.4, 'touch'); t.ev('pointerup', x - 10, y + 80, 0, 'touch'); expect(t.shots.length).toBe(1);
  });
  test('the keyboard aims after one Enter', () => { const t = table({}); t.step(0.5); t.key('keydown', 'Enter'); t.key('keyup', 'Enter'); expect(t.c.say).toBe('aim.keys'); t.key('keydown', 'Escape'); expect(t.c.stage).toBe('float'); });
  test('lock: point at a thing, click, pull back, click', () => {
    const t = table({ control: 'lock' }), [x, y] = on(t), q = spot(t, 0.08, -0.1); t.go(x, y, q.x, q.y); still(t, q.x, q.y); expect(t.c.aim).toBeCloseTo(q.aim, 3); expect(t.c.target!.x).toBeCloseTo(0.08, 2); t.ev('pointerdown', q.x, q.y); t.ev('pointerup', q.x, q.y); expect(t.shots).toEqual([]); expect(t.c.loading).toBe(true); expect(t.c.power).toBeNull();
    t.go(q.x, q.y, q.x + 60, q.y + 130); still(t, q.x + 60, q.y + 130); const p = t.c.power!; expect(p).toBeGreaterThan(0.2); expect(p).toBeLessThan(0.7); t.ev('pointerdown', q.x + 60, q.y + 133); expect(t.shots.length).toBe(1); expect(t.shots[0]!.aim).toBeCloseTo(q.aim, 3); expect(t.shots[0]!.power).toBeCloseTo(p, 2);
  });
  test('pointing works over the far side and above the board', () => { const t = table({ control: 'lock' }), [x, y] = on(t); let was = -9; for (const px of [200, 500, 640, 800, 1100]) { t.go(x, y, px, 6, 0.1); expect(t.c.aim).toBeGreaterThan(was); was = t.c.aim; } expect(t.c.target).toBeNull(); });
  test('lock: right-click goes back to pointing, then picks the disc up', () => { const t = table({ control: 'lock' }), [x, y] = on(t); t.go(x, y, 640, 200); t.ev('pointerdown', 640, 200); t.ev('pointerup', 640, 200); t.go(640, 200, 640, 400); t.ev('pointerdown', 640, 400, 2); expect(t.c.stage).toBe('armed'); expect(t.c.loading).toBe(false); t.ev('pointerdown', 640, 400, 2); expect(t.c.stage).toBe('float'); expect(t.shots).toEqual([]); });
  test('point: hold, let go', () => {
    const t = table({ control: 'point' }), [x, y] = on(t), q = spot(t, -0.05, 0.05); t.go(x, y, q.x, q.y); still(t, q.x, q.y); t.ev('pointerdown', q.x, q.y); t.go(q.x, q.y, q.x + 40, q.y + 30, 0.7); expect(t.c.power!).toBeGreaterThan(0.3); expect(t.shots).toEqual([]); t.ev('pointerup', q.x + 40, q.y + 30); expect(t.shots.length).toBe(1); expect(t.shots[0]!.aim).toBeCloseTo(q.aim, 3); expect(t.shots[0]!.power).toBeCloseTo((0.7 / 1.4) ** 1.35, 1);
  });
  test('point: the right button, a short tap or a lost window shoot nothing', () => {
    const t = table({ control: 'point' }), [x, y] = on(t); t.go(x, y, 640, 200); t.ev('pointerdown', 640, 200); t.step(0.05); t.ev('pointerup', 640, 200); expect(t.nothing).toBe(1);
    t.ev('pointerdown', 640, 200); t.step(0.5); t.ev('pointerdown', 640, 200, 2); t.step(0.3); t.ev('pointerup', 640, 200); t.ev('pointerdown', 640, 200); t.step(0.5); t.win.dispatchEvent(new Event('blur')); t.ev('pointerup', 640, 200); expect(t.shots).toEqual([]); expect(t.c.stage).toBe('armed');
  });
  test('meter: two clicks', () => { const t = table({ control: 'meter' }), [x, y] = on(t); t.go(x, y, 640, 200); still(t, 640, 200); t.ev('pointerdown', 640, 200); t.ev('pointerup', 640, 200); t.step(0.45); t.ev('pointerdown', 640, 200); expect(t.shots.length).toBe(1); expect(t.shots[0]!.power).toBeGreaterThan(0.3); expect(t.shots[0]!.power).toBeLessThan(0.6); });
  test('the camera stands still from the hand on the disc to the shot', () => { for (const control of ['lock', 'point', 'meter'] as const) { const t = table({ control }), [x, y] = on(t), px = t.c.peer.x; t.go(x, y, 1270, 20); t.step(3); expect(t.c.peer.x).toBe(px); expect(t.c.peer.fallen).toBe(false); } });
  test('another method chosen in the middle of it takes the hand off, and the next click uses the new one', () => { const o: { control: MethodId } = { control: 'lock' }, t = table(o); on(t); o.control = 'point'; t.step(0.1); expect(t.c.stage).toBe('set'); });
  test('the same from the other chair', () => { const t = table({ control: 'lock' }, 1), [x, y] = on(t), q = t.view.project(0, DISC.h / 2, 0); t.go(x, y, q.x, q.y); still(t, q.x, q.y); expect(t.c.aim).toBeCloseTo(0, 3); t.go(q.x, q.y, q.x + 80, q.y); expect(t.c.aim).toBeGreaterThan(0.1); });
  test('finger: tap the disc, slide to turn, hold Power', () => {
    const t = table({}), [x, y] = t.down(); t.ev('pointerdown', x, y, 0, 'touch'); t.ev('pointerup', x, y, 0, 'touch'); expect(t.c.led).toBe('touch'); t.ev('pointerdown', 300, 500, 0, 'touch'); t.go(300, 500, 340, 500, 0.4, 'touch'); t.ev('pointerup', 340, 500, 0, 'touch'); expect(t.c.aim).toBeGreaterThan(0.02); expect(t.c.led).toBe('touch'); expect(t.shots).toEqual([]);
    const b = (t.c as unknown as { button: EventTarget }).button, send = (type: string) => { const e = Object.assign(new Event(type), { pointerId: 9, clientX: 0, clientY: 0 }); Object.defineProperty(e, 'timeStamp', { value: clock() }); b.dispatchEvent(e); }; send('pointerdown'); t.step(0.7); send('pointerup'); expect(t.shots.length).toBe(1); expect(t.shots[0]!.power).toBeGreaterThan(0.3);
  });
  test('keyboard only, with any method', () => { for (const control of ['lock', 'pull'] as const) {
    const t = table({ control }); t.step(0.5); t.key('keydown', 'Enter'); t.key('keyup', 'Enter'); t.key('keydown', 'Enter'); t.key('keyup', 'Enter'); expect(t.c.led).toBe('keys'); expect(t.shots).toEqual([]); t.key('keydown', 'ArrowRight'); t.step(0.5); t.key('keyup', 'ArrowRight'); const aim = t.c.aim; expect(aim).toBeGreaterThan(0.01); t.key('keydown', ' '); t.step(0.7); expect(t.c.power!).toBeGreaterThan(0.3); t.key('keyup', ' '); expect(t.shots.length).toBe(1); expect(t.shots[0]!.aim).toBeCloseTo(aim, 6);
  } });
});
