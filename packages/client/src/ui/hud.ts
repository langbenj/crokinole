import { REACTIONS, RULES, type Reaction, type Seat, type SkinId } from '@crok/shared';
import type { MatchHud } from '../contracts.ts';
import { known } from './count.ts';
import { REACTION_LABEL, reactionIcon } from './drawings.ts';
import { el, plural, setText, svg } from './dom.ts';
import type { TabletopApi } from '../game/tabletop.ts';
import { SKINS } from './store.ts';

/** A plain drawn sign for a button. */
const sign = (d: string) => svg('0 0 24 24', d, 'sign');

export class Hud {
  readonly root = el('div', { class: 'hud', hidden: true });
  private opp = this.slip('opp'); private me = this.slip('me');
  private left = el('div', { class: 'left', 'aria-hidden': 'true' }); private leftSr = el('span', { class: 'sr' });
  private says = el('div', { class: 'says' }); private rule = el('p', { class: 'ruling', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' }); private ruleDisc = el('i', { class: 'whose', hidden: true, 'aria-hidden': 'true' }); private ruleText = el('span');
  private lost = el('p', { class: 'notice', role: 'alert' });
  private pw = el('div', { class: 'slip power', 'aria-hidden': 'true' }); private pwN = el('b'); private pwDisc = el('i');
  private tray = el('div', { class: 'tray', hidden: true, role: 'group', 'aria-label': 'Reactions' });
  readonly react: HTMLButtonElement; readonly menu: HTMLButtonElement; readonly pet: HTMLButtonElement; readonly powder: HTMLButtonElement; readonly heap: HTMLButtonElement;
  private loud = el('div', { class: 'hurry', hidden: true, 'aria-hidden': 'true' }); private topKey = '';
  /** The things on the table that show all this. The cards here are for screen readers only. */
  table: TabletopApi | null = null;
  private h: MatchHud | null = null; private ruleTimer = 0; private lostAt: [number, number] = [0, 0]; private loudFor = 0;
  private lastSecond = -1; private lastEffort = -1; private lastUp = 0; private lastSide = 0; private atLimit = false; private trayTimer = 0; private bubbleTimers: [number, number] = [0, 0];

  constructor(private a: { react(r: Reaction): void; menu(): void; pet(): void; pour(): void; rub(): void; tick(pitch?: number, gain?: number): void; announce(t: string): void }) {
    this.menu = el('button', { class: 'key pause', type: 'button', 'aria-label': 'Pause', 'aria-keyshortcuts': 'Escape', on: { click: () => { this.toggle(false); this.menu.blur(); a.menu(); } } }, sign('<path d="M8 5v14M16 5v14" stroke-width="4.4"/>'), el('span', { text: 'Pause' }));
    this.react = el('button', { class: 'key', type: 'button', 'aria-label': 'Say something', 'aria-expanded': 'false', on: { click: () => this.toggle() } }, sign('<path d="M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5h-7L7.5 20v-3.500H5A1.5 1.5 0 0 1 3.500 15V7A1.500 1.500 0 0 1 5 5.500z"/><path d="M8 11h.01M12 11h.01M16 11h.01" stroke-width="2.600"/>'), el('span', { text: 'Chat' }));
    this.pet = el('button', { class: 'key', type: 'button', 'aria-label': 'Pet the dog', 'aria-keyshortcuts': 'p', on: { click: () => { this.toggle(false); this.pet.blur(); a.pet(); } } }, sign('<g fill="currentColor" stroke="none"><ellipse cx="12" cy="16" rx="4.800" ry="3.900"/><ellipse cx="5.400" cy="11.200" rx="1.900" ry="2.500" transform="rotate(-25 5.400 11.200)"/><ellipse cx="9.400" cy="7.200" rx="1.900" ry="2.600"/><ellipse cx="14.600" cy="7.200" rx="1.900" ry="2.600"/><ellipse cx="18.600" cy="11.200" rx="1.900" ry="2.500" transform="rotate(25 18.600 11.200)"/></g>'), el('span', { text: 'Pet' }));
    this.powder = el('button', { class: 'spot round', type: 'button', 'aria-label': 'Take a pinch of powder', 'data-quiet': true, 'aria-keyshortcuts': 'o', on: { click: () => { this.powder.blur(); a.pour(); } } });
    this.heap = el('button', { class: 'spot round', type: 'button', 'aria-label': 'Rub your disc in the powder', 'data-quiet': true, 'aria-keyshortcuts': 'o', on: { click: () => { this.heap.blur(); a.rub(); } } });
    REACTIONS.forEach((r, i) => this.tray.append(el('button', { type: 'button', 'aria-keyshortcuts': String(i + 1), on: { click: () => this.send(r) } }, reactionIcon(r), el('span', { text: REACTION_LABEL[r] }))));
    this.me.box.append(this.left, this.leftSr);
    this.pw.append(el('span', {}, 'Power ', this.pwN), el('div', { class: 'ruler' }, this.pwDisc));
    this.rule.append(this.ruleDisc, this.ruleText); this.says.append(this.lost, this.rule);
    this.root.append(el('div', { class: 'sr' }, this.opp.box, this.me.box, this.pw), this.says, this.opp.bubble, this.me.bubble, this.loud, el('div', { class: 'keys', role: 'group', 'aria-label': 'Game' }, this.react, this.pet, this.menu), this.powder, this.heap, this.tray);
    this.opp.bubble.classList.add('theirs'); this.me.bubble.classList.add('mine');
    this.power(null); this.lost.hidden = true; this.ruling(null);
  }

  private slip(cls: string) {
    const turn = el('p', { class: 'turn' }), name = el('p', { class: 'name' }), pts = el('b'), tw = el('b'), ptsW = el('span', { text: 'points' }), twW = el('span', { text: 'twenties' });
    const clock = el('div', { class: 'clock', role: 'timer', 'aria-live': 'off' }), bubble = el('div', { class: 'bubble', hidden: true });
    const box = el('section', { class: `slip who ${cls}` }, el('div', { class: 'id' }, name, turn), clock, el('div', { class: 'tally' }, el('p', { class: 'pts' }, pts, ptsW), el('p', { class: 'tw' }, tw, twW)));
    return { box, turn, name, pts, tw, ptsW, twW, clock, bubble };
  }

  set(h: MatchHud): void {
    const prev = this.h; this.h = h;
    const s = h.state, them = (1 - h.me) as Seat, live = s.phase === 'aiming'; if (live) this.counted = 0; const pts = known(s, this.counted);
    for (const [p, seat] of [[this.me, h.me], [this.opp, them]] as const) {
      setText(p.name, h.names[seat]); p.name.title = h.names[seat];
      setText(p.pts, String(pts[seat])); setText(p.ptsW, pts[seat] === 1 ? 'point' : 'points');
      setText(p.tw, String(s.twenties[seat])); setText(p.twW, s.twenties[seat] === 1 ? 'twenty' : 'twenties');
      const on = live && s.turn === seat; p.box.classList.toggle('on', on);
      setText(p.turn, on ? (seat === h.me ? 'Your turn' : 'Their turn') : s.round > RULES.roundsPerGame ? 'Tie-break' : `Round ${s.round} of ${RULES.roundsPerGame}`);
    }
    const n = s.shotsLeft[h.me];
    if (this.left.dataset.n !== String(n)) { this.left.dataset.n = String(n); this.left.replaceChildren(...Array.from({ length: RULES.discsPerPlayer }, (_, i) => el('i', { class: i < n ? 'd' : 'd gone' }))); }
    this.left.dataset.seat = String(h.me); setText(this.leftSr, `${plural(n, 'disc')} left`);
    if (live && (!prev || prev.state.phase !== 'aiming' || prev.state.turn !== s.turn || prev.state.round !== s.round)) this.a.announce(s.turn === h.me ? `Your turn, ${plural(n, 'disc')} left.` : `${h.names[them]} to shoot.`);
    for (const k of [0, 1] as const) this.lostAt[k] = h.connected[k] ? 0 : this.lostAt[k] || Date.now();
    this.tick();
  }

  /** So many rounds have been counted before the player's eyes: only then does the score on the table go up. */
  private counted = 0;
  awarded(): void { if (this.h) { this.counted = this.h.state.history.length; this.set(this.h); } }

  /** Four times a second. */
  tick(): void {
    const h = this.h; if (!h) return;
    const live = h.state.phase === 'aiming' && h.deadline !== null, them = (1 - h.me) as Seat;
    const ms = live ? h.deadline! - (Date.now() + h.clockSkew) : 0, sec = Math.max(0, Math.ceil(ms / 1000));
    for (const [p, seat] of [[this.me, h.me], [this.opp, them]] as const) {
      const on = live && h.state.turn === seat, loud = on && sec <= 10;
      p.clock.hidden = !on; if (on) { setText(p.clock, String(Math.min(sec, 99))); p.clock.setAttribute('aria-label', plural(Math.min(sec, 99), 'second')); }
      p.clock.classList.toggle('loud', loud && seat === h.me); p.clock.classList.toggle('late', loud && seat !== h.me);
      if (loud && seat === h.me) {
        if (this.loudFor !== h.deadline) { this.loudFor = h.deadline!; this.a.announce(`${plural(sec, 'second')} left to shoot.`); }
        if (sec !== this.lastSecond && sec > 0) this.a.tick(sec <= 3 ? 1.35 : 1, 0.9);
      }
    }
    this.lastSecond = sec;
    const s0 = h.state, pts = known(s0, this.counted), mineNow = live && s0.turn === h.me; this.loud.hidden = !(mineNow && sec <= 10); setText(this.loud, String(sec));
    const turn = s0.phase === 'aiming' ? (s0.turn === h.me ? 'me' as const : 'them' as const) : null, clock = live ? Math.min(sec, 99) : null, t0 = { them: h.names[them], theirs: pts[them], mine: pts[h.me], round: s0.round > RULES.roundsPerGame ? 'Tie-break' : `Round ${s0.round} of ${RULES.roundsPerGame}`, twenties: [s0.twenties[h.me], s0.twenties[them]] as [number, number], turn, clock, hurry: mineNow && sec <= 10 };
    const key = JSON.stringify(t0); if (key !== this.topKey) { this.topKey = key; this.table?.write(t0); }
    const over = h.state.phase === 'game_end', mine = !h.connected[h.me], theirs = !h.connected[them];
    const hold = Math.max(0, Math.ceil((RULES.reconnectMs - (Date.now() - this.lostAt[them])) / 1000));
    const t = over ? '' : mine ? 'You lost the connection. Trying to get you back to the table.' : theirs ? `${h.names[them]} lost the connection. Holding the seat` : '';
    if (t !== this.lost.dataset.t) { this.lost.dataset.t = t; this.lost.hidden = !t; this.lost.replaceChildren(t, ...(theirs && !mine && t ? [el('span', { 'aria-hidden': 'true' })] : [])); this.telling(); }
    const s = this.lost.querySelector('span'); if (s) setText(s, hold > 0 ? ` for ${hold} s.` : '.');
  }

  /** Something is being said at the top: on an upright phone the hint, which has the same place, waits (style.css). */
  private telling(): void { document.documentElement.classList.toggle('telling', !!this.ruleText.textContent || !this.lost.hidden); }
  /** who: the player it is about. His disc lies beside the words, in the colors it has on the table. */
  ruling(t: string | null, who?: Seat): void {
    clearTimeout(this.ruleTimer); setText(this.ruleText, t ?? ''); this.rule.classList.toggle('empty', !t); this.ruleDisc.hidden = !t || who === undefined; if (who !== undefined) this.ruleDisc.dataset.seat = String(who); this.telling();
    if (t) this.ruleTimer = window.setTimeout(() => this.ruling(null), 7000);
  }

  power(p: number | null): void {
    this.table?.power(p); this.pw.classList.toggle('off', p === null); if (p === null) return;
    const v = Math.max(0, Math.min(1, Number.isFinite(p) ? p : 0)); setText(this.pwN, String(Math.round(v * 100))); this.pwDisc.style.setProperty('--p', String(v));
  }

  setSkin(s: SkinId): void { const [a, b] = SKINS[s].discs; const on = this.root.parentElement ?? this.root; on.style.setProperty('--seat0', a); on.style.setProperty('--seat1', b); /* for the panels too */ }

  /** The discs really in play: each player's own set, or the board's. */
  setDiscs(l: ReadonlyArray<{ light: number; dark: number; mark: number; /** the stained edge, if this disc has one here */ rim?: number }>, on: HTMLElement = this.root.parentElement ?? this.root): void { const c = (n: number) => `#${n.toString(16).padStart(6, '0')}`; l.forEach((d, i) => { on.style.setProperty(`--disc${i}`, `radial-gradient(circle, ${c(d.mark)} 0 17%, #0000 21%), ${d.rim === undefined ? '' : `radial-gradient(circle, #0000 44%, ${c(d.rim)} 50%), `}radial-gradient(circle at 36% 28%, ${c(d.light)}, ${c(d.dark)})`); }); }

  private toggle(on = this.tray.hidden): void {
    this.tray.hidden = !on; this.react.setAttribute('aria-expanded', String(on)); clearTimeout(this.trayTimer);
    if (on) { (this.tray.firstElementChild as HTMLElement).focus({ focusVisible: false } as FocusOptions); }
  }
  closeTray(): boolean { if (this.tray.hidden) return false; this.toggle(false); this.react.focus(); return true; }
  send(r: Reaction): void { this.toggle(false); (document.activeElement as HTMLElement | null)?.blur?.(); this.a.react(r); if (this.h) this.bubble(this.h.me, r); }
  bubble(from: Seat, r: Reaction): void {
    if (!this.h) return; const mine = from === this.h.me, p = mine ? this.me : this.opp;
    p.bubble.replaceChildren(reactionIcon(r), el('span', { text: REACTION_LABEL[r] })); p.bubble.hidden = false;
    clearTimeout(this.bubbleTimers[mine ? 0 : 1]); this.bubbleTimers[mine ? 0 : 1] = window.setTimeout(() => { p.bubble.hidden = true; }, 2600);
    if (!mine) this.a.announce(`${this.h.names[from]}: ${REACTION_LABEL[r]}`);
  }
  reset(): void { this.h = null; this.counted = 0; this.topKey = ''; this.table?.write(null); this.loud.hidden = true; this.ruling(null); this.power(null); this.toggle(false); this.me.bubble.hidden = this.opp.bubble.hidden = true; this.lostAt = [0, 0]; }
}
