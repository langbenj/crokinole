import { DISC_IDS, ENVIRONMENT_IDS, REACTIONS, SKIN_IDS, clampPlace, clampPose } from '@crok/shared';
import type { AimPreview, ClientMsg, EnvironmentId, Pose, Reaction, Shot, SkinId } from '@crok/shared';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
/** `+ 0` turns -0 into 0: JSON drops the sign, and both sides must simulate the same number. */
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v)) + 0;
const MAX_AIM = Math.PI / 2;

export function cleanName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Guest';
  const s = raw
    .slice(0, 256)
    .normalize('NFC')
    .replace(/[\s\u2028\u2029]+/gu, ' ')
    // Control, format (zero-width, bidi overrides), surrogate, private-use and unassigned characters.
    .replace(/[\p{C}\u115F\u1160\u3164\uFFA0]/gu, '')
    .replace(/(\p{M}{2})\p{M}+/gu, '$1')
    .replace(/ +/g, ' ')
    .trim();
  return [...s].slice(0, 16).join('').trim() || 'Guest';
}

export function cleanShot(v: unknown): Shot | null {
  if (!isObj(v) || !num(v.place) || !num(v.aim) || !num(v.power)) return null;
  return { place: clampPlace(v.place) + 0, aim: clamp(v.aim, -MAX_AIM, MAX_AIM), power: clamp(v.power, 0, 1), ...(v.wax === true ? { wax: true as const } : {}) };
}

export function cleanPose(v: unknown): Pose | null {
  if (!isObj(v) || !num(v.side) || !num(v.forward) || !num(v.rise) || !num(v.yaw)) return null;
  const p = clampPose({ side: v.side, forward: v.forward, rise: v.rise, yaw: v.yaw });
  return { side: p.side, forward: p.forward, rise: p.rise, yaw: p.yaw };
}

export function cleanAim(v: unknown): AimPreview | undefined {
  if (!isObj(v) || !num(v.place) || !num(v.aim) || !num(v.drag)) return undefined;
  return { place: clampPlace(v.place) + 0, aim: clamp(v.aim, -MAX_AIM, MAX_AIM), drag: clamp(v.drag, 0, 1), ...(v.hold === true ? { hold: true } : {}) };
}

const oneOf = <T extends string>(list: readonly T[], v: unknown): v is T => typeof v === 'string' && (list as readonly string[]).includes(v);

/**
 * Turns raw text into a message holding only known, checked, clamped fields. null = malformed.
 * An unknown skin or room falls back to the first one, so an older server never locks out a newer client over looks.
 */
export function parseClientMsg(text: string): ClientMsg | null {
  let m: unknown;
  try {
    m = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObj(m)) return null;
  switch (m.t) {
    case 'hello': {
      if (!num(m.v)) return null;
      const skin: SkinId = oneOf(SKIN_IDS, m.skin) ? m.skin : SKIN_IDS[0];
      const env: EnvironmentId = oneOf(ENVIRONMENT_IDS, m.env) ? m.env : ENVIRONMENT_IDS[0];
      const hello = { t: 'hello' as const, v: m.v, name: cleanName(m.name), skin, env, disc: oneOf(DISC_IDS, m.disc) ? m.disc : ('board' as const) };
      return typeof m.token === 'string' && m.token !== '' ? { ...hello, token: m.token.slice(0, 128) } : hello;
    }
    case 'join':
      return typeof m.code === 'string' ? { t: 'join', code: m.code.trim().toUpperCase().slice(0, 16) } : null;
    case 'shot': {
      const shot = cleanShot(m.shot);
      return shot && Number.isSafeInteger(m.seq) ? { t: 'shot', seq: m.seq as number, shot } : null;
    }
    case 'scratch':
      return Number.isSafeInteger(m.seq) ? { t: 'scratch', seq: m.seq as number } : null;
    case 'pose': {
      const pose = cleanPose(m.pose);
      if (!pose) return null;
      const aim = cleanAim(m.aim);
      return aim ? { t: 'pose', pose, aim } : { t: 'pose', pose };
    }
    case 'react':
      return oneOf<Reaction>(REACTIONS, m.r) ? { t: 'react', r: m.r } : null;
    case 'ping':
      return num(m.at) ? { t: 'ping', at: m.at } : null;
    case 'create':
    case 'quick':
    case 'cancel_quick':
    case 'rematch':
    case 'leave':
      return { t: m.t };
    default:
      return null;
  }
}
