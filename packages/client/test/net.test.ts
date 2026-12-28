import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { ServerMsg } from '../src/game/core.ts';
import { Net } from '../src/net.ts';

class Line {
  static all: Line[] = [];
  readyState = 0; bufferedAmount = 0; sent: Array<Record<string, unknown>> = []; onopen?: () => void; onclose?: (e: { code: number }) => void; onmessage?: (e: { data: string }) => void;
  constructor() { Line.all.push(this); }
  send(s: string) { this.sent.push(JSON.parse(s) as Record<string, unknown>); }
  close(code = 1000) { if (this.readyState === 3) return; this.readyState = 3; this.onclose?.({ code }); }
  open() { this.readyState = 1; this.onopen?.(); this.say({ t: 'welcome', v: 1 }); }
  say(m: ServerMsg) { this.onmessage?.({ data: JSON.stringify(m) }); }
  /** What was asked for, without the small talk. */
  get asked() { return this.sent.filter((m) => m.t !== 'hello' && m.t !== 'ping'); }
}
const room = (code: string, token: string, full = false): ServerMsg => ({ t: 'room', code, seat: 0, token, skin: 'maple', env: 'bar', players: [{ name: 'A', connected: true }, full ? { name: 'B', connected: true } : null] });
function setup() { const got: ServerMsg[] = [], links: string[] = []; const net = new Net({ msg: (m) => got.push(m), link: (l) => links.push(l), hello: () => ({ name: 'A', skin: 'maple', env: 'bar' }) }); return { net, got, links, line: () => Line.all.at(-1)! }; }

beforeEach(() => { Line.all = []; vi.useFakeTimers(); vi.stubGlobal('WebSocket', Line); vi.stubGlobal('window', globalThis); vi.stubGlobal('addEventListener', () => {}); vi.stubGlobal('document', { hidden: false, addEventListener() {} }); vi.stubGlobal('location', { protocol: 'http:', host: 'x' }); const kept = new Map<string, string>(); vi.stubGlobal('sessionStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v), removeItem: (k: string) => kept.delete(k) }); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('the line to the server', () => {
  test('a wrong code does not give up the table I am waiting at', () => {
    const { net, line } = setup(); net.start({ t: 'create' }); line().open(); line().say(room('MINEX', 'tok')); net.start({ t: 'join', code: 'WRONG' });
    line().say({ t: 'error', code: 'no_room', msg: '' }); expect(net.hasSeat).toBe(true); expect(net.joining).toBe(false);
    expect(line().asked).toEqual([{ t: 'create' }, { t: 'join', code: 'WRONG' }]);
  });
  test('a code typed while the line was down is still asked for once my own table is back', () => {
    const { net, line } = setup(); net.start({ t: 'create' }); line().open(); line().say(room('MINEX', 'tok')); line().close(1006);
    net.start({ t: 'join', code: 'THEIR' }); vi.advanceTimersByTime(3000); line().open(); expect(line().sent[0]).toMatchObject({ t: 'hello', token: 'tok' }); line().say(room('MINEX', 'tok'));
    expect(line().asked).toEqual([{ t: 'join', code: 'THEIR' }]); line().say(room('THEIR', 'tok2', true)); expect(net.joining).toBe(false); expect(line().asked.length).toBe(1);
  });
  test('a game in progress is not left for a link', () => {
    sessionStorage.setItem('crok.seat', 'old'); const { net, line } = setup(); net.start({ t: 'join', code: 'THEIR' }); line().open(); line().say(room('GAMEX', 'old', true)); expect(line().asked).toEqual([]);
  });
  test('a seat that is gone after a restart falls back to what was wanted', () => {
    sessionStorage.setItem('crok.seat', 'old'); const { net, got, line } = setup(); net.start({ t: 'join', code: 'THEIR' }); line().open(); line().say({ t: 'error', code: 'no_room', msg: '' });
    expect(net.hasSeat).toBe(false); expect(line().asked).toEqual([{ t: 'join', code: 'THEIR' }]); expect(got.some((m) => m.t === 'error')).toBe(false);
  });
  test('when the table is closed the line goes too, and nothing comes of it later', () => {
    const { net, links, line } = setup(); net.start({ t: 'quick' }); line().open(); line().say(room('GAMEX', 'tok', true)); line().say({ t: 'closed', reason: 'peer_left' }); vi.advanceTimersByTime(100);
    expect(line().readyState).toBe(3); vi.advanceTimersByTime(20 * 60_000); expect(Line.all.length).toBe(1); expect(links).toEqual(['connecting', 'open']); expect(vi.getTimerCount()).toBe(0);
    net.start({ t: 'quick' }); expect(Line.all.length).toBe(2);
  });
  test('leaving before the line is up does not say hello on the next one', () => {
    const { net, line } = setup(); net.start({ t: 'quick' }); const first = line(); net.leave(); net.start({ t: 'create' }); line().open(); first.readyState = 1; first.onopen?.(); expect(line().sent.filter((m) => m.t === 'hello').length).toBe(1);
  });
});
