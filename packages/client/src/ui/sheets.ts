import type { Settings } from '../contracts.ts';
import { STEPS } from './drawings.ts';
import { el, setText } from './dom.ts';
import { cleanName, type Saved } from './store.ts';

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
  const check = (key: 'muted' | 'pathLine' | 'realFlick' | 'leftHanded' | 'reducedMotion', label: string, note?: string) => {
    const i = el('input', { type: 'checkbox', 'aria-describedby': note ? `n-${key}` : undefined });
    i.addEventListener('change', () => set({ [key]: i.checked }));
    sync.push(() => { i.checked = get()[key]; });
    body.append(el('div', { class: 'check' }, el('label', {}, i, el('span', { text: label })), note && el('p', { class: 'note', id: `n-${key}`, text: note })));
  };
  { const i = el('input', { type: 'text', id: 's-name', maxlength: '16', autocomplete: 'nickname', spellcheck: 'false', placeholder: 'Your name', enterkeyhint: 'done' }); const keep = () => { const n = cleanName(i.value); i.value = n; if (n !== get().name) set({ name: n }); }; i.addEventListener('change', keep); i.addEventListener('keydown', (e) => { if (e.key === 'Enter') i.blur(); }); sync.push(() => { i.value = get().name; }); body.append(el('div', { class: 'field' }, el('label', { for: 's-name', text: 'Playing as' }), i)); }
  { // one choice over two stored settings
    const ways: Array<[string, string, string]> = [['lock', 'Point, click, pull', 'Point at your target and click. Pull the mouse back for power, click to shoot.'], ['point', 'Point and hold', 'Point at your target. Hold the button for power, let go to shoot.'],
      ['pull', 'Pull back', 'Pull away from the disc like a slingshot: one move for aim and power.'], ['meter', 'Two clicks', 'Click to fix the aim, click again to stop the moving power.'], ['flick', 'Real flick', 'Swipe through the disc. Faster is harder.']];
    const fs = el('fieldset', { class: 'ways' }, el('legend', { text: 'How you shoot' })), now = () => (get().realFlick ? 'flick' : get().control ?? 'lock');
    for (const [v, t, n] of ways) { const i = el('input', { type: 'radio', name: 's-control', value: v }); i.addEventListener('change', () => { if (i.checked) set(v === 'flick' ? { realFlick: true } : { realFlick: false, control: v as Saved['control'] }); }); sync.push(() => { i.checked = now() === v; }); fs.append(el('label', {}, i, el('span', {}, el('b', { text: t }), el('span', { class: 'note', text: n })))); }
    body.append(fs);
  }
  range('volume', 'Volume', 0, 1, (v) => `${Math.round(v * 100)}%`);
  range('music', 'Music', 0, 1, (v) => `${Math.round(v * 100)}%`);
  check('muted', 'Mute all sound');
  radios('gags', 'Things happening in the room', [['full', 'Everything'], ['less', 'Less'], ['off', 'Off']], 'Never while you are lining up a shot.');
  radios('quality', 'Picture', [['high', 'Best looking'], ['low', 'Smoother']]);
  range('sensitivity', 'Aim sensitivity', 0.5, 2, (v) => `${v.toFixed(2)}×`);
  check('pathLine', 'Show the path line', 'Draws where your disc is headed.');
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

export function tableSheet(a: { settings(): void; howTo(): void; leave(): void; muted(): boolean; mute(m: boolean): void }) {
  const { d, h, body, close } = sheet('Menu', 'table', () => { ask.hidden = true; list.hidden = false; });
  close.textContent = 'Back to the game';
  const item = (t: string, f: () => void) => el('button', { type: 'button', text: t, on: { click: f } });
  const mute = item('Mute sound', () => { a.mute(!a.muted()); paint(); });
  const paint = () => setText(mute, a.muted() ? 'Turn sound on' : 'Mute sound');
  const stay = item('Keep playing', () => d.close()); stay.className = 'plain';
  const go = item('Leave and lose the game', () => { d.close(); a.leave(); }); go.className = 'main';
  const ask = el('div', { class: 'ask', hidden: true }, el('p', { text: 'If you leave now, your opponent wins the game.' }), el('div', { class: 'row' }, stay, go));
  const list = el('div', { class: 'list' }, item('Settings', () => { d.close(); a.settings(); }), item('How to play', () => { d.close(); a.howTo(); }), mute,
    item('Leave the table', () => { list.hidden = true; ask.hidden = false; stay.focus(); }));
  body.append(list, ask);
  return { open() { paint(); d.showModal(); h.focus(); }, el: d };
}
