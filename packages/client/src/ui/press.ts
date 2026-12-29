/**
 * Every button of the interface answers a finger, the mouse and the keys in the same way: it sinks at once (class "down": style.css for those of the page,
 * game/tabletop.ts for the things on the table), stays down long enough to be seen, and gives one knock of wood when it is used.
 */
const SEEN = 130, BUTTON = 'button, .picks label, .check label';
export function pressing(ui: HTMLElement, knock: () => void): void {
  const held = new Map<Element, number>();
  const down = (t: EventTarget | null) => { const b = t instanceof Element ? t.closest(BUTTON) : null; if (!b || (b as HTMLButtonElement).disabled) return; b.classList.add('down'); held.set(b, performance.now()); };
  const up = () => { for (const [b, t] of held) { held.delete(b); window.setTimeout(() => { if (!held.has(b)) b.classList.remove('down'); }, Math.max(0, SEEN - (performance.now() - t))); } };
  ui.addEventListener('pointerdown', (e) => { if (e.button === 0) down(e.target); }, true);
  ui.addEventListener('keydown', (e) => { if (!e.repeat && (e.key === 'Enter' || e.key === ' ') && !(e.target instanceof HTMLInputElement && e.target.type !== 'radio' && e.target.type !== 'checkbox')) down(e.target); }, true);
  for (const n of ['pointerup', 'pointercancel', 'keyup', 'blur'] as const) window.addEventListener(n, up, true);
  // One place for the sound, so no button is silent and none knocks twice. A click on a label comes again as a click on its box: only that one counts. The powder has a sound of its own.
  ui.addEventListener('click', (e) => { const b = e.target instanceof Element ? e.target.closest<HTMLElement>('button, input[type=radio], input[type=checkbox]') : null; if (b && b.dataset.quiet === undefined) knock(); }, true);
}
