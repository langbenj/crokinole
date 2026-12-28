import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { Controls } from '../src/game/controls.ts';
import { Lean } from '../src/game/lean.ts';
import { View } from '../src/game/view.ts';
import { DISC, placePosition, type Shot } from '../src/game/core.ts';

class El extends EventTarget { style: Record<string, string> = {}; clientWidth = 1280; clientHeight = 720; parentElement = null; setAttribute() {} appendChild() {} remove() {} setPointerCapture() {} getBoundingClientRect() { return { left: 0, top: 0 }; } matches() { return false; } }
function table(o: Partial<{ realFlick: boolean }> = {}) {
  const canvas = new El(), body = new El(), win = new EventTarget(), doc = Object.assign(new EventTarget(), { createElement: () => new El(), body, hidden: false, activeElement: null });
  vi.stubGlobal('window', Object.assign(win, { setTimeout, clearTimeout })); vi.stubGlobal('document', doc);
  const view = new View(), lean = new Lean(), shots: Shot[] = []; view.resize(1280, 720); let now = 0, nothing = 0, mine = true;
  const c = new Controls({ canvas: canvas as never, view, lean, seat: () => 0, board: () => [], ready: () => mine, options: () => ({ realFlick: false, sensitivity: 1, leftHanded: false, ...o }), shoot: (s) => { shots.push(s); mine = false; }, nothing: () => { nothing++; } });
  const step = (s: number) => { for (let t = 0; t < s; t += 1 / 60) { now += 1000 / 60; c.engage(mine); c.update(1 / 60); if (c.close && !c.aiming) { lean.set(c.peer.pose()); view.look = c.peer.look(); } c.peer.update(1 / 60, c.close && !c.aiming); view.update(1 / 60, lean.update(1 / 60)); } };
  const ev = (type: string, x: number, y: number, button = 0, pointerType = 'mouse') => { const e = Object.assign(new Event(type), { clientX: x, clientY: y, pointerId: 1, pointerType, button }); Object.defineProperty(e, 'timeStamp', { value: now }); canvas.dispatchEvent(e); };
  const go = (x0: number, y0: number, x: number, y: number, s = 0.3, kind = 'mouse') => { const n = Math.ceil(s * 60); for (let i = 1; i <= n; i++) { ev('pointermove', x0 + (x - x0) * i / n, y0 + (y - y0) * i / n, 0, kind); step(1 / 60); } };
  const key = (type: string, k: string, repeat = false) => { const e = Object.assign(new Event(type), { key: k, repeat }); Object.defineProperty(e, 'target', { value: body }); Object.defineProperty(e, 'timeStamp', { value: now }); win.dispatchEvent(e); };
  const disc = () => { const p = placePosition(0, c.place), q = view.project(p.x, DISC.h / 2, p.z); return [q.x, q.y] as const; };
  /** Set the disc down and bring the mouse over it. */
  const down = () => { step(1); go(640, 400, 660, 400); ev('pointerdown', 660, 400); ev('pointerup', 660, 400); for (let i = 0; i < 6; i++) { const d = disc(); go(d[0], d[1], d[0], d[1], 0.4); } return disc(); };
  return { c, shots, step, ev, go, key, disc, down, win, get nothing() { return nothing; } };
}
beforeEach(() => { vi.stubGlobal('performance', { now: () => 0 }); }); afterEach(() => { vi.unstubAllGlobals(); });

describe('the hand on the disc', () => {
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
  test('keyboard only', () => {
    const t = table(); t.step(0.5); t.key('keydown', 'Enter'); expect(t.c.stage).toBe('set'); t.key('keydown', 'Enter'); expect(t.c.led).toBe('keys'); t.key('keydown', 'Enter'); expect(t.shots).toEqual([]);
    t.key('keydown', 'ArrowDown'); t.step(1.2); t.key('keyup', 'ArrowDown'); const p = t.c.power!; expect(p).toBeGreaterThan(0.3); expect(p).toBeLessThan(0.8); t.key('keydown', 'ArrowRight'); t.key('keyup', 'ArrowRight'); expect(t.c.aim).toBeGreaterThan(0); const aim = t.c.aim; t.key('keydown', 'Enter'); expect(t.shots[0]!.aim).toBeCloseTo(aim, 6); expect(t.shots[0]!.power).toBeCloseTo(p, 3);
  });
  test('Escape goes back one step at a time', () => { const t = table(); t.step(0.5); t.key('keydown', 'Enter'); t.key('keydown', 'Enter'); t.key('keydown', 'Escape'); expect(t.c.stage).toBe('set'); t.key('keydown', 'Escape'); expect(t.c.stage).toBe('float'); });
  test('real flick keeps its own way', () => { const t = table({ realFlick: true }), [x, y] = t.down(); t.ev('pointerdown', x, y); t.ev('pointerup', x, y); expect(t.c.stage).toBe('armed'); expect(t.c.led).toBeNull(); expect(t.c.pull.active).toBe(false); });
});
