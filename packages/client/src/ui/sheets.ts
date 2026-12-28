import type { Settings } from '../contracts.ts';
import { STEPS } from './drawings.ts';
import { el, setText } from './dom.ts';
import { TRACKS, cleanName, type Saved } from './store.ts';

function sheet(title: string, cls: string, onClose: () => void) {
  const h = el('h2', { text: title, id: `h-${cls}`, tabindex: '-1' });
  const close = el('button', { class: 'plain', type: 'button', text: 'Close' });
  const body = el('div', { class: 'body' });
  const d = el('dialog', { class: `sheet ${cls}`, 'aria-labelledby': `h-${cls}` }, el('header', {}, h, close), body);
  close.addEventListener('click', () => d.close());
  d.addEventListener('close', onClose);
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  return { d, h, body, close };
}

export function settingsSheet(get: () => Saved, set: (s: Partial<Saved>) => void, tick: () => void) {
  const { d, h, body } = sheet('Settings', 'settings', () => {});
  const sync: Array<() => void> = [];
  const radios = <K extends keyof Settings>(key: K, label: string, opts: Array<[Settings[K], string]>, note?: string) => {
    const fs = el('fieldset', {}, el('legend', { text: label }));
    const row = el('div', { class: 'choices' });
    for (const [v, t] of opts) {
      const i = el('input', { type: 'radio', name: `s-${key}`, value: String(v) });
      i.addEventListener('change', () => { if (i.checked) set({ [key]: v }); });
      sync.push(() => { i.checked = get()[key] === v; });
      row.append(el('label', {}, i, el('span', { text: t })));
    }
    fs.append(row); if (note) fs.append(el('p', { class: 'note', text: note })); body.append(fs);
  };
  const range = (key: 'volume' | 'music' | 'sensitivity', label: string, min: number, max: number, show: (v: number) => string) => {
    const i = el('input', { type: 'range', id: `s-${key}`, min, max, step: 0.05 }), out = el('output', { for: `s-${key}` });
    const paint = () => { setText(out, show(+i.value)); i.setAttribute('aria-valuetext', show(+i.value)); };
    i.addEventListener('input', () => { set({ [key]: +i.value }); paint(); });
    if (key === 'volume') i.addEventListener('change', tick);
    sync.push(() => { i.value = String(get()[key]); paint(); });
    body.append(el('div', { class: 'range' }, el('label', { for: `s-${key}`, text: label }), out, i));
  };
  const check = (key: 'muted' | 'realFlick' | 'leftHanded' | 'reducedMotion', label: string, note?: string) => {
    const i = el('input', { type: 'checkbox', 'aria-describedby': note ? `n-${key}` : undefined });
    i.addEventListener('change', () => set({ [key]: i.checked }));
    sync.push(() => { i.checked = get()[key]; });
    body.append(el('div', { class: 'check' }, el('label', {}, i, el('span', { text: label })), note && el('p', { class: 'note', id: `n-${key}`, text: note })));
  };
  { const i = el('input', { type: 'text', id: 's-name', maxlength: '16', autocomplete: 'nickname', spellcheck: 'false', placeholder: 'Your name', enterkeyhint: 'done' }); const keep = () => { const n = cleanName(i.value); i.value = n; if (n !== get().name) set({ name: n }); }; i.addEventListener('change', keep); i.addEventListener('keydown', (e) => { if (e.key === 'Enter') i.blur(); }); sync.push(() => { i.value = get().name; }); body.append(el('div', { class: 'field' }, el('label', { for: 's-name', text: 'Playing as' }), i)); }
  range('volume', 'Volume', 0, 1, (v) => `${Math.round(v * 100)}%`);
  range('music', 'Music', 0, 1, (v) => `${Math.round(v * 100)}%`);
  { const i = el('select', { id: 's-track', 'aria-describedby': 'n-track' }, ...TRACKS.map(([v, t]) => el('option', { value: v, text: t }))); i.addEventListener('change', () => set({ track: i.value as Saved['track'] })); sync.push(() => { i.value = get().track; });
    body.append(el('div', { class: 'pick' }, el('label', { for: 's-track', text: 'Music in the rounds' }), i, el('p', { class: 'note', id: 'n-track', text: 'The menus always play the song.' }))); }
  check('muted', 'Mute all sound');
  radios('gags', 'Things happening in the room', [['full', 'Everything'], ['less', 'Less'], ['off', 'Off']], 'Never while you are lining up a shot.');
  radios('quality', 'Picture', [['high', 'Best looking'], ['low', 'Smoother']]);
  range('sensitivity', 'Aim sensitivity', 0.5, 2, (v) => `${v.toFixed(2)}×`);
  check('leftHanded', 'Left-handed');
  check('reducedMotion', 'Reduce motion');
  return { open() { sync.forEach((f) => f()); d.showModal(); h.focus(); }, el: d };
}

export function howToSheet(tick: () => void) {
  const { d, h, body } = sheet('How to play', 'howto', () => {});
  let at = 0;
  const art = el('div', { class: 'art' }), count = el('p', { class: 'count' }), title = el('h3', { tabindex: '-1' }), text = el('p', { class: 'text' });
  const back = el('button', { class: 'plain', type: 'button', text: 'Back' }), next = el('button', { class: 'main', type: 'button', text: 'Next' });
  const paint = (focus: boolean) => {
    const s = STEPS[at]!; art.replaceChildren(s.art());
    setText(count, `${at + 1} of ${STEPS.length}`); setText(title, s.title); setText(text, s.text);
    back.disabled = at === 0; setText(next, at === STEPS.length - 1 ? 'Got it' : 'Next');
    if (focus) title.focus();
  };
  const go = (by: number) => { if (at + by >= STEPS.length) { d.close(); return; } if (at + by < 0) return; at += by; tick(); paint(true); };
  back.addEventListener('click', () => go(-1)); next.addEventListener('click', () => go(1));
  d.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight' && at < STEPS.length - 1) go(1); else if (e.key === 'ArrowLeft') go(-1); });
  body.append(art, el('div', { class: 'words' }, count, title, text, el('div', { class: 'row' }, back, next)));
  return { open(step = 0) { at = step; paint(false); d.showModal(); h.focus(); }, el: d };
}

/** The pause menu. Against the computer the game really stands still; a real person across the table does not. */
export function tableSheet(a: { settings(): void; howTo(): void; leave(): void; hold(on: boolean): void; alone(): boolean; muted(): boolean; mute(m: boolean): void }) {
  let stay = false; const { d, h, body, close } = sheet('Paused', 'table', () => { ask.hidden = true; list.hidden = false; if (!stay) a.hold(false); stay = false; });
  close.remove(); const item = (t: string, f: () => void, cls = '') => el('button', { type: 'button', class: cls, text: t, on: { click: f } });
  const note = el('p', { class: 'note' }), mute = item('Mute sound', () => { a.mute(!a.muted()); paint(); });
  const paint = () => { const alone = a.alone(); setText(h, alone ? 'Paused' : 'Menu'); setText(note, alone ? 'The game waits for you.' : 'You are playing a real person, so the game goes on.'); setText(mute, a.muted() ? 'Turn sound on' : 'Mute sound'); setText(warn, alone ? 'This game will not be finished.' : 'If you leave now, your opponent wins the game.'); setText(go, alone ? 'Leave the game' : 'Leave and lose the game'); };
  /** On to another sheet: the game goes on standing still until that one is closed. */
  const over = (open: () => void) => { stay = true; d.close(); open(); for (const x of document.querySelectorAll('dialog[open]')) x.addEventListener('close', () => a.hold(false), { once: true }); };
  const back = item('Keep playing', () => { list.hidden = false; ask.hidden = true; }, 'plain'), go = item('', () => { d.close(); a.leave(); }, 'main'), warn = el('p');
  const ask = el('div', { class: 'ask', hidden: true }, warn, el('div', { class: 'row' }, back, go));
  const list = el('div', { class: 'list' }, item('Resume', () => d.close(), 'main'), item('Settings', () => over(a.settings)), item('How to play', () => over(a.howTo)), mute, item('Leave the game', () => { list.hidden = true; ask.hidden = false; back.focus(); }));
  body.append(note, list, ask);
  return { open() { if (d.open) return; paint(); a.hold(true); d.showModal(); h.focus(); }, el: d };
}
