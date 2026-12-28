import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RULES } from '@crok/shared';

/** Timings and limits used by Room and Lobby. */
export interface GameConfig {
  shotClockMs: number;
  reconnectMs: number;
  roundPauseMs: number;
  /** Added to every playback before the next clock starts. */
  settleMs: number;
  /** The other side watches a player fall and climb back before the next clock starts. */
  tumbleMs: number;
  /** A shot this late still counts, to absorb network delay. */
  deadlineGraceMs: number;
  /** Least time left on the clock after a reconnect. */
  minResumeMs: number;
  /** Drops per turn that stop the clock. Later ones do not, so dropping on purpose cannot stall a game for ever. */
  maxPausesPerTurn: number;
  /** Before a game starts, a seat is held longer: sharing the link often puts a phone's browser to sleep. */
  waitingHoldMs: number;
  waitingIdleMs: number;
  endedIdleMs: number;
  /** Timed-out turns in a row, both players together, before the room is closed as idle. */
  maxIdleTurns: number;
  /** How long a queued player has to prove the line is alive before being paired. */
  probeMs: number;
  maxRooms: number;
}

export const GAME_DEFAULTS: GameConfig = {
  shotClockMs: RULES.shotClockMs,
  reconnectMs: RULES.reconnectMs,
  roundPauseMs: RULES.roundPauseMs,
  settleMs: 1_200,
  tumbleMs: 4_500,
  deadlineGraceMs: 750,
  minResumeMs: 10_000,
  maxPausesPerTurn: 5,
  waitingHoldMs: 5 * 60_000,
  waitingIdleMs: 30 * 60_000,
  endedIdleMs: 10 * 60_000,
  maxIdleTurns: 6,
  probeMs: 2_500,
  maxRooms: 2_000,
};

export interface ServerConfig {
  host: string;
  port: number;
  clientDir: string;
  trustProxy: boolean;
  /** Lower-case origins such as https://example.com. Empty = any. */
  allowedOrigins: string[];
  maxConnsPerIp: number;
  maxConns: number;
  heartbeatMs: number;
  /** A connection outside any room or queue is closed after this long without a message. */
  idleConnMs: number;
  game: GameConfig;
}

function intEnv(env: NodeJS.ProcessEnv, key: string, fallback: number, min: number, max: number): number {
  const raw = env[key];
  if (raw === undefined || raw.trim() === '') return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min || n > max) throw new Error(`${key} must be a whole number from ${min} to ${max}, got "${raw}"`);
  return n;
}

function defaultClientDir(): string {
  // This file runs from packages/server/src or, bundled, from packages/server/dist: same depth.
  const here = dirname(fileURLToPath(import.meta.url));
  const candidates = [resolve(here, '../../client/dist'), resolve(process.cwd(), 'packages/client/dist'), resolve(process.cwd(), '../client/dist')];
  return candidates.find((d) => existsSync(d)) ?? candidates[0]!;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  return {
    host: env.HOST || '0.0.0.0',
    port: intEnv(env, 'PORT', 8787, 0, 65535),
    clientDir: env.CLIENT_DIR ? resolve(env.CLIENT_DIR) : defaultClientDir(),
    trustProxy: env.TRUST_PROXY === '1',
    allowedOrigins: (env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim().toLowerCase().replace(/\/+$/, '')).filter(Boolean),
    maxConnsPerIp: intEnv(env, 'MAX_CONNS_PER_IP', 24, 1, 100_000),
    maxConns: intEnv(env, 'MAX_CONNS', 4_000, 1, 1_000_000),
    heartbeatMs: 10_000,
    idleConnMs: 15 * 60_000,
    game: { ...GAME_DEFAULTS, maxRooms: intEnv(env, 'MAX_ROOMS', GAME_DEFAULTS.maxRooms, 1, 1_000_000) },
  };
}
