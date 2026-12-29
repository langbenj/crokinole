/**
 * Every picture, model, film and sound is asked for with the fingerprint of its contents. So a browser may keep it for good and never asks twice,
 * and a new version is never put together from old and new files. The list is made by the build (vite.config.ts); while developing it is empty.
 */
declare const __FILES__: Record<string, string> | undefined;
const LIST: Record<string, string> = typeof __FILES__ === 'object' ? __FILES__ : {}, BASE = import.meta.env?.BASE_URL ?? '/';
export function fresh(url: string): string { if (!url.startsWith(BASE) || url.includes('?')) return url; const h = LIST[url.slice(BASE.length)]; return h ? `${url}?v=${h}` : url; }
