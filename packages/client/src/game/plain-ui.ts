/** Bare controls, used only if the real interface is missing or fails to load. */
import { ENVIRONMENT_IDS, SKIN_IDS } from './core.ts';
import type { MatchHud, Settings, UiActions, UiApi } from '../contracts.ts';
export function plainUi(root: HTMLElement, act: UiActions): UiApi {
  const s: Settings = { name: 'Guest', skin: 'maple', disc: 'board', disc2: 'board', env: 'bar', volume: 0.8, quality: 'high', pathLine: false, realFlick: false, gags: 'full', reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches, sensitivity: 1, leftHanded: false };
  root.innerHTML = '<style>.pu{pointer-events:auto;position:absolute;font:15px/1.4 system-ui;color:#f3e6d2;text-shadow:0 1px 3px #000}.pu button,.pu select,.pu input{font:inherit;margin:3px;padding:8px 12px;border-radius:8px;border:1px solid #a87;background:#2a1c12;color:inherit}</style><div class="pu" data-h style="left:0;right:0;top:12px;text-align:center;pointer-events:none"></div><div class="pu" data-m style="left:50%;top:40%;transform:translate(-50%,-50%);text-align:center"></div>';
  const h = root.querySelector<HTMLElement>('[data-h]')!, m = root.querySelector<HTMLElement>('[data-m]')!; let hud = '', note = '', screen = '';
  const draw = () => { h.textContent = [hud, note].filter(Boolean).join('  |  '); };
  const menu = (title: string, items: Array<[string, () => void]>) => { m.innerHTML = ''; const t = document.createElement('div'); t.textContent = title; m.append(t); for (const [n, f] of items) { const b = document.createElement('button'); b.textContent = n; b.onclick = f; m.append(b); } };
  const line = (x: MatchHud) => { const o = x.me === 0 ? 1 : 0; return `Round ${x.state.round}  ${x.names[x.me]} ${x.state.points[x.me]} (${x.state.shotsLeft[x.me]} left, ${x.state.twenties[x.me]} twenties)  ${x.names[o]} ${x.state.points[o]} (${x.state.shotsLeft[o]} left)  ${x.state.phase === 'aiming' ? (x.state.turn === x.me ? 'Your turn' : 'Their turn') : ''}`; };
  void ENVIRONMENT_IDS; void SKIN_IDS;
  return {
    show(k, d) { if (k === screen && k === 'match') return; screen = k; if (k === 'match') { m.innerHTML = ''; return; } hud = '';
      if (k === 'home') menu('Crokinole', [['Quick match', () => act.practice('medium')], ['Play online', act.quick], ['Play a friend', act.createRoom], ['Practice: easy', () => act.practice('easy')], ['medium', () => act.practice('medium')], ['hard', () => act.practice('hard')]]);
      else menu(d?.message ?? (k === 'lobby' ? `Send this link: ${d?.link}` : k === 'loading' ? 'Loading' : k), k === 'loading' ? [] : [['Back', act.leave]]); draw(); },
    hud(x) { hud = line(x); draw(); }, ruling(t) { note = t ?? ''; draw(); }, roundEnd(r) { note = `Round: ${r.total[0]} to ${r.total[1]}`; draw(); },
    gameEnd(x) { menu(x.state.winner === undefined ? 'A draw' : x.state.winner === x.me ? 'You win' : 'You lose', [['Again', act.rematch], ['Leave', act.leave]]); }, seat() {}, power() {}, reaction(_f, r) { note = r; draw(); }, sound() {}, settings: () => s };
}
