/** The interface: everything that is not the 3D scene. Plain DOM over the canvas; only the panels take pointer events. */
import { fresh } from '../files.ts';
import { HOSTED, nickname } from '../host.ts';
import { WHO_CARDS, WHO_LEVELS, WHO_NAMES, WHO_WORDS, type WhoId } from '../people/who.ts';
import { DISC_IDS, ENVIRONMENT_IDS, REACTIONS, SKIN_IDS, type DiscId, type EnvironmentId, type RoundScore, type Seat, type SkinId } from '@crok/shared';
import type { MatchHud, Screen, UiActions, UiApi } from '../contracts.ts';
import { audio, playAmbience } from './audio/engine.ts';
import { skinChip } from './drawings.ts';
import { el, plural, setText } from './dom.ts';
import { Hud } from './hud.ts';
import discUrl from './img/disc.png';
import { Count, column, verdict } from './count.ts';
import { pressing } from './press.ts';
import { rows } from './score.ts';
import { chooserSheet, howToSheet, settingsSheet, tableSheet } from './sheets.ts';
import { DISC_NAMES, PLACES, SKINS, cleanName, load, save, type Saved } from './store.ts';
import './style.css';
import titleUrl from './img/title.webp';
import type { SpotId, TabletopApi } from '../game/tabletop.ts';

export { playAmbience };
/** Two optional extras on top of the contract: which way the player leans, and the skin of the board actually in play (disc colours). */
export interface Ui extends UiApi { hush(on: boolean): void; /** The colors of the discs in play, by seat. */ setDiscs(looks: Parameters<Hud['setDiscs']>[0]): void; opening(env: EnvironmentId | null): void; /** The full loading screen, over everything. */ cover(on: boolean): void; /** What is on the table and around it now. */ setSkin(skin: SkinId, env?: EnvironmentId): void; /** Runs go once the player has said what he is called. */ askName(go: () => void): void; /** Runs go once the player has picked the character he wants to be against a real person. */ pickMe(go: () => void, back: () => void): void; /** Whose arrival the loading screen speaks of. */ expect(name: string): void }

type View = 'loading' | 'home' | 'play' | 'who' | 'me' | 'online' | 'name' | 'queue' | 'lobby' | 'error' | 'round' | 'result';
const QUEUE_OFFER_MS = 20_000, CODE_LENGTH = 5;

export function createUi(root: HTMLElement, actions: UiActions): Ui {
  let hushed = false;
  let s: Saved = load(), view: View | null = null, serial = 0, cleanup: Array<() => void> = [], pending: Array<() => void> = [];
  const now: { skin: SkinId; env: EnvironmentId } = { skin: s.skin, env: s.env };
  let hudNow: MatchHud | null = null, lobby: { code: string; link: string } = { code: '', link: '' };

  const live = el('p', { class: 'sr', role: 'status', 'aria-live': 'polite' });
  const announce = (t: string) => { live.textContent = ''; window.setTimeout(() => { live.textContent = t; }, 60); };
  const tick = (pitch?: number, gain?: number) => audio.tick(pitch, gain);

  const apply = (p: Partial<Saved>, tell = true) => {
    s = { ...s, ...p }; save(s); audio.setLevels(s.volume, s.ambience, s.muted || hushed); audio.setMusic(s.music, s.track); ui.classList.toggle('still', s.reducedMotion);
    if (p.skin) { now.skin = p.skin; hud.setSkin(p.skin); } if (p.env) now.env = p.env;
    const { muted: _m, music: _u, track: _t, ...rest } = p; if (tell && Object.keys(rest).length) actions.settings(rest);
  };

  const hud = new Hud({ react: (r) => actions.react(r), menu: () => table.open(), pet: () => actions.pet(), pour: () => actions.pour(), rub: () => actions.rub(), tick, announce });
  const panel = el('main', { class: 'panel', tabindex: '-1' });
  const settings = settingsSheet(() => s, apply, () => tick());
  const howTo = howToSheet();
  const discChip = (i: DiscId) => (i === 'board' ? skinChip(SKINS[now.skin]) : el('img', { class: 'chip', src: fresh(`${import.meta.env.BASE_URL}textures/discs/${i}.webp`), alt: '' }));
  const note = el('p', { class: 'lead', 'aria-live': 'polite' }), alone = () => !hudNow || hudNow.deadline === null;
  const choosing = (what: 'board' | 'place' | 'person') => ({ shown: (on: boolean) => { ui.classList.toggle('choosing', on); if (on) { setText(note, SKINS[now.skin].note); } actions.previewBoards(on && what); } });
  const boards = chooserSheet('Boards', 'boards', () => [{ name: 'skin', ids: SKIN_IDS, now: () => now.skin, label: (i) => SKINS[i as SkinId].name, art: (i) => skinChip(SKINS[i as SkinId]), pick: (i) => { apply({ skin: i as SkinId }); setText(note, SKINS[i as SkinId].note); } }], choosing('board'), note);
  const pieces = chooserSheet('Pieces', 'pieces', () => (['disc', 'disc2'] as const).map((k) => ({ legend: k === 'disc' ? 'Yours' : 'The other player’s', name: k, ids: DISC_IDS, now: () => s[k], label: (i: string) => DISC_NAMES[i as DiscId], art: (i: string) => discChip(i as DiscId), pick: (i: string) => apply({ [k]: i as DiscId }), when: () => k === 'disc' || alone() })), choosing('board'));
  const places = chooserSheet('Locations', 'places', () => [{ name: 'env', ids: ENVIRONMENT_IDS, now: () => now.env, label: (i) => PLACES[i as EnvironmentId], pick: (i) => apply({ env: i as EnvironmentId }) }], choosing('place'));
  const face = (i: WhoId) => el('img', { class: 'chip face', src: fresh(`${import.meta.env.BASE_URL}textures/people/face-${i}.webp`), alt: '', width: '480', height: '600', decoding: 'async' });
  const LEVEL = { easy: 'Easy', medium: 'Medium', hard: 'Hard' } as const;
  const people = chooserSheet('Opponent', 'people', () => [{ name: 'who', ids: WHO_CARDS, now: () => s.who, label: (i) => `${WHO_NAMES[i as WhoId]}, ${LEVEL[WHO_LEVELS[i as WhoId]].toLowerCase()}`, art: (i) => face(i as WhoId), pick: (i) => apply({ who: i as WhoId }) }], choosing('person'));
  const table = tableSheet({ choose: [['Boards', () => boards.open()], ['Pieces', () => pieces.open()], ['Locations', () => places.open()], ['Opponent', () => people.open()]], settings: () => settings.open(), howTo: () => howTo.open(), leave: () => actions.leave(), hold: (on) => actions.hold(on), alone, fits: (what) => what !== 'Opponent' || alone(), muted: () => s.muted, mute: (muted) => apply({ muted }) });
  const ui = el('div', { class: 'ui' }, hud.root, panel, live, settings.el, howTo.el, table.el, boards.el, pieces.el, places.el, people.el);
  root.append(ui); pressing(ui, () => tick());
  audio.arm(); apply({}, false); hud.setSkin(s.skin);

  const button = (text: string, cls: string, f: () => void) => el('button', { type: 'button', class: cls, text, on: { click: f } });
  const heading = (text: string) => el('h1', { class: 'title', text, tabindex: '-1' });

  /** Swap the panel's contents. The heading, or whatever is marked, takes focus so keyboards and readers follow. */
  function put(v: View, focus: boolean, ...kids: Array<Node | null>): void {
    cleanup.forEach((f) => f()); cleanup = pending; pending = []; serial++; // pending: set up by menu() while this view was being built
    view = v; tableTop?.rack(v === 'home');
    panel.className = `panel v-${v}`; panel.hidden = false; panel.replaceChildren(...kids.filter((k): k is Node => !!k)); panel.scrollTop = 0;
    if (focus) (panel.querySelector<HTMLElement>('[data-focus]') ?? panel.querySelector<HTMLElement>('h1'))?.focus({ preventScroll: true });
  }
  function hidePanel(): void { cleanup.forEach((f) => f()); cleanup = []; view = null; panel.hidden = true; panel.replaceChildren(); tableTop?.rack(false); }

  /** A list of plain items with one wooden disc that slides to the item in focus or under the pointer. */
  function menu(items: Array<[string, () => void]>, label: string, focusFirst = false): HTMLElement {
    const disc = el('img', { src: discUrl, alt: '', class: 'marker', draggable: 'false' });
    const ul = el('ul'); const nav = el('nav', { class: 'menu', 'aria-label': label }, disc, ul); let at: HTMLElement | null = null;
    const go = (b: HTMLElement, tap = false) => { if (at === b) return; const first = !at; at = b; place(first); if (!first && !tap) audio.tick(1.15, 0.45); };
    const place = (jump: boolean) => { if (!at) return; disc.classList.toggle('jump', jump); disc.style.transform = `translateY(${at.offsetTop + at.offsetHeight / 2}px)`; };
    items.forEach(([t, f], i) => {
      const b = button(t, '', f); if (i === 0 && focusFirst) b.dataset.focus = '';
      b.addEventListener('focus', () => go(b, !b.matches(':focus-visible')) /* under a finger the knock of the button itself is enough */); b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') go(b); });
      ul.append(el('li', {}, b));
    });
    const all = [...ul.querySelectorAll('button')];
    nav.addEventListener('keydown', (e) => {
      const i = all.indexOf(document.activeElement as HTMLButtonElement), to = e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : -9;
      if (to === -9) return; e.preventDefault(); all[(to + all.length) % all.length]!.focus();
    });
    const ro = new ResizeObserver(() => { at ??= all[0]!; place(true); }); ro.observe(nav); pending.push(() => ro.disconnect());
    return nav;
  }

  let named = false;
  /**
   * Before the first game of a visit: who is playing? The last name is filled in. Called straight from the tap that wants to play, because
   * a phone brings up its keyboard only for a field that is given the focus within a tap.
   */
  function askName(go: () => void): void {
    if (named) { go(); return; }
    const name = el('input', { type: 'text', id: 'name', maxlength: '16', autocomplete: 'nickname', autocapitalize: 'words', autocorrect: 'off', spellcheck: 'false', placeholder: 'Your name', enterkeyhint: 'go', inputmode: 'text', 'data-focus': '' });
    name.value = s.name || nickname().slice(0, 16); name.addEventListener('focus', () => name.select());
    const form = el('form', { class: 'who' }, el('label', { for: 'name', text: 'What’s your name?' }), name, el('button', { type: 'submit', class: 'main', text: 'Play' }), button('Back', 'plain', () => actions.leave()));
    form.addEventListener('submit', (e) => { e.preventDefault(); named = true; const n = cleanName(name.value); if (n !== s.name) apply({ name: n }); name.blur(); go(); });
    put('name', true, form);
  }

  let tableTop: TabletopApi | null = null;
  /** The choices are wooden discs in a rack on the table. These buttons lie over them. */
  function home(focus: boolean): void {
    const spot = (id: SpotId, label: string, f: () => void, cls = 'round') => { const b = button('', `spot ${cls}`, f); b.setAttribute('aria-label', label); b.hidden = true; /* until it lies over its disc */ b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') audio.tick(1.15, 0.3); }); if (tableTop) tableTop.spots[id] = b; return b; };
    const all = [spot('quick', 'Play', () => (HOSTED ? play() : askName(play))), spot('online', 'Play online', () => askName(() => pickMe(online, () => home(true)))), spot('boards', 'Boards', () => boards.open(), 'flat'), spot('pieces', 'Pieces', () => pieces.open(), 'flat'), spot('places', 'Locations', () => places.open(), 'flat'), spot('howto', 'How to play', () => howTo.open(), 'flat'), spot('settings', 'Settings', () => settings.open(), 'flat'), spot('pet', 'Pet the dog', () => actions.pet())];
    const nav = el('nav', { 'aria-label': 'Play' }, ...all);
    nav.addEventListener('keydown', (e) => { const by = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0; if (!by) return; e.preventDefault(); const on = all.filter((b) => !b.hidden); on[(on.indexOf(document.activeElement as HTMLButtonElement) + by + on.length) % on.length]?.focus(); });
    put('home', focus, el('h1', { class: 'brand', 'aria-label': 'Crokinole', tabindex: '-1' }, el('img', { src: titleUrl, alt: '', draggable: 'false' })), nav);
  }

  /** Against the computer: to the table first, where the other chair is empty. */
  function play(): void {
    actions.sit();
    put('play', true, heading('Your table is ready'), el('p', { class: 'lead', text: 'The chair across from you is empty. Who would you like to play?' }), button('Choose opponent', 'main', cards),
      el('div', { class: 'foot' }, button('Back', 'plain', () => { actions.leave(); home(true); })));
    if (!panel.contains(document.activeElement)) panel.querySelector<HTMLElement>('.main')?.focus({ preventScroll: true });
  }
  /** The three of them, with a good picture and how well they play. Only the one who is picked is fetched. */
  function cards(): void {
    const card = (i: WhoId) => el('button', { type: 'button', class: 'card', 'aria-label': `${WHO_NAMES[i]}, ${LEVEL[WHO_LEVELS[i]]}. ${WHO_WORDS[i]}.`, on: { click: () => { apply({ who: i }, false); actions.practice(i); } } },
      face(i), el('b', { text: WHO_NAMES[i] }), el('span', { class: `level ${WHO_LEVELS[i]}`, text: LEVEL[WHO_LEVELS[i]] }), el('small', { text: WHO_WORDS[i] }));
    put('who', true, heading('Choose opponent'), el('div', { class: 'cards' }, ...WHO_CARDS.map(card)), el('div', { class: 'foot' }, button('Back', 'plain', play)));
  }

  /** Before a game against a real person: the one he picks is the one the other sees across the table, and the arm he looks down on is that one's. */
  function pickMe(go: () => void, back: () => void): void {
    const card = (i: WhoId) => el('button', { type: 'button', class: 'card', 'aria-label': `Play as ${WHO_NAMES[i]}${i === s.me ? ', your last pick' : ''}`, on: { click: () => { apply({ me: i }, false); go(); } } }, face(i), el('b', { text: WHO_NAMES[i] }));
    put('me', true, heading('Who do you want to be?'), el('p', { class: 'lead', text: 'The other player sees this person across the table, and the arm you play with is theirs.' }), el('div', { class: 'cards' }, ...WHO_CARDS.map(card)), el('div', { class: 'foot' }, button('Back', 'plain', back)));
  }

  function online(): void {
    put('online', true, heading('Play online'), el('p', { class: 'lead', text: 'Play a real person, wherever they are.' }),
      menu([['Find an opponent', () => { queue(); actions.quick(); }], ['Play a friend', () => { friend({}); actions.createRoom(); }]], 'Play online', true),
      el('div', { class: 'foot' }, button('Back', 'plain', () => pickMe(online, () => home(true)))));
  }

  function queue(): void {
    const line = el('p', { class: 'lead', text: 'Looking for someone to play.' }), time = el('p', { class: 'wait', role: 'timer', 'aria-live': 'off' }), offer = el('div', { class: 'offer', hidden: true });
    const t0 = Date.now(), mine = serial + 1;
    offer.append(el('p', { text: 'Nobody has sat down yet. Play the computer instead?' }), button('Play the computer', 'main', () => { actions.cancelQuick(); play(); }));
    put('queue', true, heading('Find an opponent'), line, time, offer, el('div', { class: 'foot' }, button('Stop looking', 'plain', () => { actions.cancelQuick(); home(true); })));
    const step = () => {
      if (serial !== mine) return; const ms = Date.now() - t0, sec = Math.floor(ms / 1000);
      setText(time, `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`);
      if (ms >= QUEUE_OFFER_MS && offer.hidden) { offer.hidden = false; announce('Nobody has sat down yet. You can play the computer instead.'); }
    };
    step(); const id = window.setInterval(step, 250); cleanup.push(() => clearInterval(id));
  }

  function friend(d: { code?: string; link?: string; message?: string }): void {
    if (d.code) lobby = { code: d.code.toUpperCase(), link: d.link ?? '' }; else if (!d.message) lobby = { code: '', link: '' };
    const { code, link } = lobby, told = d.message ?? (d.code && view === 'lobby' ? panel.querySelector('#join-bad')?.textContent : ''), typed = view === 'lobby' ? panel.querySelector<HTMLInputElement>('#join')?.value ?? '' : '', keepFocus = view === 'lobby' && document.activeElement?.id === 'join';
    const big = el('p', { class: 'code', 'aria-label': code ? `Table code ${code.split('').join(' ')}` : 'Getting a code' }, ...Array.from({ length: CODE_LENGTH }, (_, i) => el('span', { text: code[i] ?? '\u00a0' })));
    const copy = button('Copy link', 'main', () => {
      const done = () => { setText(copy, 'Link copied'); announce('Link copied.'); window.setTimeout(() => setText(copy, 'Copy link'), 2500); };
      const text = link || code; const old = () => { const t = el('textarea', { readonly: true, class: 'sr' }); t.value = text; ui.append(t); t.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { /* shown below */ } t.remove(); if (ok) done(); else setText(note, text); };
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(done, old); else old();
    });
    copy.disabled = !code;
    const note = el('p', { class: 'lead', text: code ? 'Send the link or read out the code. The game starts when they sit down.' : 'Getting you a table.' });
    const err = el('p', { class: 'bad', role: 'alert', id: 'join-bad' }); if (told) err.textContent = told;
    const join = el('input', { type: 'text', id: 'join', maxlength: String(CODE_LENGTH), autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', enterkeyhint: 'go', 'aria-describedby': 'join-bad', 'aria-invalid': told ? 'true' : undefined });
    join.value = typed; join.addEventListener('input', () => { join.value = join.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); err.textContent = ''; join.removeAttribute('aria-invalid'); });
    const go = el('button', { type: 'submit', class: 'plain', text: 'Join' });
    const form = el('form', { class: 'join' }, el('label', { for: 'join', text: 'Have a code from a friend?' }), el('div', { class: 'row' }, join, go), err);
    form.addEventListener('submit', (e) => { e.preventDefault(); const c = join.value; if (c.length !== CODE_LENGTH) { err.textContent = 'The code has five letters.'; join.focus(); return; } if (c === code) { err.textContent = 'That is your own table. Send the code to a friend.'; return; } actions.joinRoom(c); });
    put('lobby', !keepFocus && !d.message, heading('Play a friend'), big, copy, note, form, el('div', { class: 'foot' }, button('Back', 'plain', () => { lobby = { code: '', link: '' }; actions.leave(); home(true); })));
    if (keepFocus || d.message) panel.querySelector<HTMLInputElement>('#join')?.focus();
  }

  // The loading screen hides the table and the room until both are whole and moving.
  const rack = Array.from({ length: 8 }, () => el('img', { src: discUrl, alt: '' })), bar = el('div', { class: 'racked', role: 'progressbar', 'aria-label': 'Setting the table', 'aria-valuemin': '0', 'aria-valuemax': '100' }, ...rack);
  const curtain = el('div', { class: 'curtain', hidden: true }, el('div', { class: 'brand' }, el('img', { src: titleUrl, alt: 'Crokinole' })), bar, el('p', { class: 'lead', role: 'status', text: 'Setting the table' })); curtain.setAttribute('popover', 'manual'); ui.append(curtain);
  const onTop = (on: boolean) => { try { if (curtain.matches(':popover-open') !== on) { if (on) curtain.showPopover(); else curtain.hidePopover(); } } catch { /* an old browser: under an open menu, over all else */ } };
  let lifting = 0;
  function cover(on: boolean, progress = -1): void {
    if (on) { clearTimeout(lifting); curtain.hidden = false; onTop(true); ui.classList.add('covered'); curtain.classList.remove('up'); curtain.classList.toggle('busy', progress < 0); bar.setAttribute('aria-valuenow', String(Math.round(Math.max(0, progress) * 100))); rack.forEach((c, i) => c.classList.toggle('in', progress < 0 || i < Math.round(progress * 8))); }
    else if (!curtain.hidden && !curtain.classList.contains('up')) { curtain.classList.add('up'); ui.classList.remove('covered'); lifting = window.setTimeout(() => { onTop(false); curtain.hidden = true; setText(curtain.querySelector('.lead')!, 'Setting the table'); }, 700); }
  }

  function loading(progress = 0, message?: string): void {
    if (!message) { cover(true, progress); return; }
    if (message && view === 'lobby') { const n = panel.querySelector('.lead'); if (n) setText(n, `${message}.`); return; } // stay put while the server answers
    if (view !== 'loading') put('loading', false, el('h1', { class: 'brand', 'aria-label': 'Crokinole' }, el('img', { src: titleUrl, alt: '' })), el('p', { class: 'lead', role: 'status' }), el('div', { class: 'foot' }, button('Back to the start', 'plain', () => { actions.leave(); home(true); }))); // a wait for the server must have a way out
    setText(panel.querySelector('.lead')!, message);
  }

  function error(message?: string): void {
    put('error', true, heading('That did not work'), el('p', { class: 'lead', role: 'alert', text: message || 'The game lost touch with the server. Check your connection, then try again.' }), el('div', { class: 'foot' }, button('Back to the start', 'main', () => { actions.leave(); home(true); })));
  }

  const names = (h: MatchHud): [string, string] => [h.names[h.me], h.names[1 - h.me]!];
  /** The heads of the two columns, mine first, each with a disc as it lies on the board. */
  const heads = (h: MatchHud) => el('tr', {}, el('td'), ...([h.me, (1 - h.me) as Seat]).map((k) => { const [who, name] = column(h.names, h.me, k); return el('th', { scope: 'col', class: 'nm' }, el('span', { class: 'by' }, el('i', { class: 'whose', 'data-seat': String(k), 'aria-hidden': 'true' }), el('span', { text: who })), name && el('small', { text: name })); }));
  let count: Count | null = null;
  function round(score: RoundScore, h: MatchHud): void {
    const me = h.me, them = (1 - me) as Seat, list = rows(score, h.state.board), pts = score.points, p = h.state.points, seats = [me, them] as const;
    const blank = () => el('b', { text: '\u00a0' }) /* as high as a number, so nothing moves when one comes */, cell = (cls = '') => el('td', { class: cls }, blank()), body = el('tbody'), totals = [cell('sum'), cell('sum')] as const, match = [cell(), cell()] as const;
    const trs = list.map((r) => { const tr = el('tr', { class: 'wait' }, el('th', { scope: 'row', text: r.label }), cell(), cell()); body.append(tr); return tr; });
    const say = el('p', { class: 'verdict', role: 'status' }), more = el('p', { class: 'lead more' }), no = h.state.history.length || h.state.round;
    const points = (given: boolean) => seats.forEach((k, i) => match[i]!.replaceChildren(...(given && pts[k] ? [el('i', { class: 'plus', text: `+${pts[k]}` })] : []), el('b', { text: String(given ? p[k] : p[k] - pts[k]) })));
    put('round', false, heading(no > 4 ? 'Tie-break round' : `Round ${no}`),
      el('table', { class: 'count' }, el('thead', {}, heads(h)), body, el('tfoot', {}, el('tr', {}, el('th', { scope: 'row', text: 'Total' }), ...totals))),
      el('table', { class: 'count award' }, el('tbody', {}, el('tr', {}, el('th', { scope: 'row', text: 'Match' }), ...match))), say, more);
    points(false);
    const c = (count = new Count(list, me, {
      row(i, n, done) { const r = list[i]!, tr = trs[i]!; trs.forEach((x, j) => x.classList.toggle('now', j === i)); tr.classList.remove('wait');
        seats.forEach((k, j) => tr.children[j + 1]!.replaceChildren(...(r.each === 1 ? [el('b', { text: String(n[k]) })] : n[k] ? [el('span', { text: `${n[k]} × ${r.each} ` }), el('b', { text: String(n[k] * r.each) })] : done ? [el('b', { class: 'nil', text: '0' })] : [blank()]))); },
      light: (l) => actions.light?.(l), knock: (pitch, gain) => audio.count(pitch, gain),
      totals() { trs.forEach((x) => x.classList.remove('now')); seats.forEach((k, i) => { setText(totals[i]!, String(score.total[k])); totals[i]!.classList.add('in'); }); },
      points() { points(true); hud.awarded(); panel.classList.add('done'); setText(say, verdict(score, h.state, me, h.names[them])); if (!h.online && !s.briefHints) setText(more, `${matchMedia('(pointer: coarse)').matches ? 'Tap' : 'Click'} to go on.`); audio.phrase(pts[me] > pts[them] ? 'win' : pts[me] < pts[them] ? 'loss' : 'tie'); },
    }, s.reducedMotion));
    c.start(); cleanup.push(() => { c.stop(); count = null; actions.light?.(null); });
  }
  /** Anywhere on the screen: first to the end of the count, then on to the next round, if that is this player's to decide. */
  function hurry(e: Event): void {
    if (view !== 'round' || !count || ui.querySelector('dialog[open]') || ui.classList.contains('covered')) return;
    if (e instanceof KeyboardEvent) { if ((e.key !== 'Enter' && e.key !== ' ') || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return; e.preventDefault(); e.stopPropagation(); }
    if (count.hurry() || Date.now() - count.ended < 350) return; // a double tap still leaves the result to be read
    actions.goOn?.();
  }
  window.addEventListener('click', hurry, true); window.addEventListener('keydown', hurry, true);

  let asked = false, wantedNow = false;
  function result(h: MatchHud, wanted: boolean): void {
    const st = h.state, me = h.me, them = (1 - me) as Seat, [, b] = names(h), won = st.winner === me, draw = st.winner === undefined, level = st.points[0] === st.points[1], forfeit = st.endReason === 'forfeit', first = view !== 'result'; wantedNow = wanted;
    if (first) { asked = false; audio.phrase(won ? 'match' : draw ? 'tie' : 'loss'); }
    const line = forfeit ? (won ? `${b} left the table.` : 'You left the table.') : draw ? `Level at ${st.points[me]} all, twenties too.` : level ? `${st.points[me]} points each. ${won ? 'You had' : `${b} had`} more twenties.` : `${st.points[me]} points to ${st.points[them]}.`;
    const again = button(wanted && !asked ? 'Accept the rematch' : 'Rematch', 'main', () => { asked = true; actions.rematch(); again.disabled = true; setText(note, `Waiting for ${b}.`); });
    again.disabled = asked; const gone = !h.connected[them]; if (gone) again.disabled = true;
    const note = el('p', { class: 'lead', role: 'status', text: gone ? `${b} has gone.` : asked ? `Waiting for ${b}.` : wanted ? `${b} wants a rematch.` : '' });
    const body = el('tbody'); st.history.forEach((r, i) => body.append(el('tr', {}, el('th', { scope: 'row', text: i < 4 ? `Round ${i + 1}` : 'Tie-break' }), ...[me, them].map((k) => el('td', {}, el('span', { text: `${r.total[k]} ` }), el('b', { class: r.points[k] ? '' : 'nil', text: `+${r.points[k]}` }))))));
    const tableEl = st.history.length ? el('table', { class: 'count' }, el('thead', {}, heads(h)), body, el('tfoot', {}, el('tr', {}, el('th', { scope: 'row', text: 'Points' }), el('td', { class: 'sum', text: String(st.points[me]) }), el('td', { class: 'sum', text: String(st.points[them]) })))) : null;
    put('result', first, heading(won ? 'You win' : draw ? 'A draw' : `${b} wins`), el('p', { class: 'verdict', text: line }), tableEl, note, el('div', { class: 'foot' }, again, button('Leave', 'plain', () => { actions.leave(); home(true); })));
  }

  /** Closes what is open, wherever the focus is; with nothing open it is the pause key. The end of a match stays: leaving it is a choice. */
  function escape(): boolean {
    if (hud.closeTray()) return true; if (!hud.root.hidden && !view) { table.open(); return true; } if (view === 'online') { home(true); return true; }
    if (view === 'play' || view === 'who' || view === 'me' || view === 'name' || view === 'queue' || view === 'lobby' || view === 'error') { (panel.querySelector<HTMLElement>('.foot button') ?? panel.querySelector<HTMLElement>('.plain'))?.click(); return true; } return false;
  }
  ui.addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement; if (e.key === 'Escape' && !t.closest('dialog') && escape()) { e.stopPropagation(); e.preventDefault(); return; }
    if (t.closest('.panel, dialog, .tray')) e.stopPropagation(); // the scene listens on window for its own keys
  });
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && view && !e.repeat && !ui.querySelector('dialog[open]') && !ui.classList.contains('covered')) { escape(); return; }
    if (hud.root.hidden || view || e.ctrlKey || e.metaKey || e.altKey || e.repeat || ui.querySelector('dialog[open]')) return;
    if (e.key === 'Escape') { e.preventDefault(); /* or the browser closes the menu that this very key has opened */ escape(); return; }
    if (e.key === 'p' || e.key === 'P') { actions.pet(); return; }
    if (e.key === 'o' || e.key === 'O') { if (!hud.heap.hidden) actions.rub(); else actions.pour(); return; }
    const r = REACTIONS[Number(e.key) - 1]; if (r && e.key.length === 1) hud.send(r);
  };
  window.addEventListener('keydown', keys);
  window.setInterval(() => { if (!hud.root.hidden) hud.tick(); }, 250);

  const api: Ui = {
    wire(t) { tableTop = t; hud.table = t; t.spots.powder = hud.powder; t.spots.heap = hud.heap; if (view === 'home') home(false); },
    cover: (on) => cover(on), hush(on) { hushed = on; audio.setLevels(s.volume, s.ambience, s.muted || hushed); }, askName, pickMe,
    show(screen: Screen, d = {}) {
      if (screen !== 'loading' && screen !== 'match') cover(false); else if (d.message) cover(false);
      const playing = screen === 'match'; if (playing || screen === 'home') audio.table(playing); hud.root.hidden = !playing; ui.dataset.screen = screen;
      if (!playing) { hud.reset(); if (screen !== 'result') hudNow = null; if (table.el.open) table.el.close(); }
      switch (screen) {
        case 'loading': loading(d.progress, d.message); break;
        case 'home': home(view !== null && view !== 'loading'); break;
        case 'queue': if (view !== 'queue') queue(); break;
        case 'lobby': friend(d); break;
        case 'match': if (view) { hidePanel(); (document.activeElement as HTMLElement | null)?.blur?.(); } break; // comes with every shot: leave an open menu alone
        case 'result': if (hudNow && view !== 'result') result(hudNow, false); break;
        case 'error': error(d.message); break;
      }
    },
    hud(h) { hudNow = h; if (h.state.phase === 'aiming') audio.round(`${h.state.round}`); if (view === 'result') { if (h.state.phase === 'game_end') result(h, wantedNow); return; } if (view === 'round' && h.state.phase === 'aiming') hidePanel(); hud.set(h); ui.classList.toggle('counting', view === 'round'); },
    ruling(t, who) { hud.ruling(t, who); }, setDiscs(l) { hud.setDiscs(l); },
    roundEnd(score, h) { hudNow = h; hud.root.hidden = false; hud.set(h); hud.ruling(null); round(score, h); ui.classList.add('counting'); },
    gameEnd(h, wanted) { hudNow = h; hud.root.hidden = true; ui.classList.remove('counting'); ui.dataset.screen = 'result'; if (table.el.open) table.el.close(); result(h, wanted); },
    expect(name) { setText(curtain.querySelector('.lead')!, `${name} is taking a seat`); },
    opening(env) { if (env) setText(curtain.querySelector('.lead')!, `Opening: ${PLACES[env]}`); cover(!!env); },
    reaction(from, r) { hud.bubble(from, r); },
    sound(e) { audio.sound(e); },
    settings() { const { muted: _m, music: _u, track: _t, ...rest } = s; return { ...rest, name: rest.name || 'Guest' }; },
    setSkin(k, env) { now.skin = k; if (env) now.env = env; hud.setSkin(k); },
  };
  return api;
}
