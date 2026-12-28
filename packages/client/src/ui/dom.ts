type Child = Node | string | null | undefined | false;
type Props = { class?: string; text?: string; on?: Partial<{ [K in keyof HTMLElementEventMap]: (e: HTMLElementEventMap[K]) => void }>; [attr: string]: unknown };

/** Tiny element builder. Text always goes in as text, never as markup, because player names come from strangers. */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') e.className = v as string;
    else if (k === 'text') e.textContent = v as string;
    else if (k === 'on') for (const [n, f] of Object.entries(v as object)) e.addEventListener(n, f as EventListener);
    else e.setAttribute(k, v === true ? '' : String(v));
  }
  e.append(...kids.filter((c): c is Node | string => !!c));
  return e;
}
/** Our own drawings only. Never pass player text. */
export function svg(viewBox: string, inner: string, cls = ''): SVGSVGElement {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', viewBox); s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false');
  if (cls) s.setAttribute('class', cls);
  s.innerHTML = inner; return s;
}
export const setText = (e: Element, t: string) => { if (e.textContent !== t) e.textContent = t; };
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
