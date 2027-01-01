/**
 * Where the game is being played from. At home it comes from its own server and everything here is nothing. On OpenGame (npm run build:opengame) its files lie on their site,
 * so the server has to be named, the invitation is the game's page there, and their page may pause or silence it.
 */
import { og } from '@opengamehq/sdk';
export const HOSTED = import.meta.env.VITE_HOST === 'opengame';
if (HOSTED) document.documentElement.classList.add('hosted');
const SERVER = (import.meta.env.VITE_SERVER as string | undefined ?? '').replace(/\/$/, '');
export const socketUrl = (): string => (HOSTED ? SERVER.replace(/^http/, 'ws') : `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`) + '/ws';
/** Never waits long and never fails: without their page around it the game plays all the same. */
export async function greet(): Promise<void> { if (HOSTED) await Promise.race([og.init().catch((e: unknown) => console.warn('[host]', e)), new Promise((ok) => setTimeout(ok, 5000))]); }
export const invited = (): string | null => { const c = HOSTED ? og.invite.code : null; return c && /^[A-Za-z]{3,12}$/.test(c) ? c.toUpperCase() : null; };
/** The link to send to a friend. Both kinds lead to the same server, so either side may sit at either address. */
export const inviteLink = (code: string): string => (HOSTED ? og.invite.link(code) ?? `${SERVER}/r/${code}` : `${location.origin}/r/${code}`);
export const nickname = (): string => (HOSTED ? og.player.handle ?? '' : '');
export const playable = (): void => { if (HOSTED) og.ready(); };
/** Their page paused the game, or wants it silent. */
export function heed(pause: (on: boolean) => void, mute: (on: boolean) => void): void { if (!HOSTED) return; let p = false, m = og.audio.muted; const tell = () => mute(p || m); tell(); og.onPause((on) => { p = on; pause(on); tell(); }); og.audio.onHostMute((on) => { m = on; tell(); }); }
