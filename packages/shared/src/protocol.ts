import type { EnvironmentId } from './environments.ts';
import type { GameState, Pose, Ruling, Seat, Shot } from './types.ts';

/** JSON over WebSocket at path /ws. */
export const PROTOCOL_VERSION = 1;
export const SKIN_IDS = ['maple', 'walnut', 'pond', 'quilt', 'neon', 'terrazzo', 'glass'] as const;
export type SkinId = (typeof SKIN_IDS)[number];
/** Discs a player can bring to the table. 'board' = the ones that were made for the board. */
export const DISC_IDS = ['board', 'maple', 'ebony', 'cherry', 'ivory', 'segment', 'paw', 'marble', 'flower', 'brass', 'glow'] as const;
export type DiscId = (typeof DISC_IDS)[number];
/** The characters a player can be. */
export const WHO_IDS = ['ray', 'vera', 'milo'] as const;
export type WhoId = (typeof WHO_IDS)[number];
export const REACTIONS = ['nice', 'wow', 'oops', 'thinking', 'laugh', 'gg'] as const;
export type Reaction = (typeof REACTIONS)[number];

export interface PlayerInfo { name: string; connected: boolean; disc?: DiscId; /** who he is seen as from across the table */ who?: WhoId }
/** What a player is doing before release, relayed live to the opponent. drag 0..1 is pull-back. */
/** hold: the disc is still in the hand, not yet down on the line. */
export interface AimPreview { place: number; aim: number; drag: number; hold?: boolean }

export type ClientMsg =
  | { t: 'hello'; v: number; name: string; skin: SkinId; env: EnvironmentId; disc?: DiscId; who?: WhoId; token?: string } // token resumes a held seat
  | { t: 'create' }                 // private room
  | { t: 'join'; code: string }
  | { t: 'quick' }
  | { t: 'cancel_quick' }
  | { t: 'shot'; seq: number; shot: Shot } // seq = expected state seq
  | { t: 'pose'; pose: Pose; aim?: AimPreview } // at most 15 per second
  | { t: 'react'; r: Reaction }
  | { t: 'rematch' }
  | { t: 'leave' }
  | { t: 'ping'; at: number };

export type ServerMsg =
  | { t: 'welcome'; v: number }
  | { t: 'queued' }
  | { t: 'room'; code: string; seat: Seat; token: string; skin: SkinId; env: EnvironmentId; players: [PlayerInfo | null, PlayerInfo | null] }
  /** Full snapshot. Sent on start, reconnect, and after each round pause. deadline is ms epoch, serverNow lets clients correct skew. */
  | { t: 'state'; seq: number; state: GameState; deadline: number | null; serverNow: number }
  /** A shot was accepted. Clients play simulate(before, seat, shot) then settle on state. deadline covers the next turn and already allows for playback. */
  | { t: 'shot'; seq: number; seat: Seat; shot: Shot; ruling: Ruling; state: GameState; deadline: number | null; serverNow: number }
  | { t: 'timeout'; seq: number; seat: Seat; state: GameState; deadline: number | null; serverNow: number }
  | { t: 'pose'; pose: Pose; aim?: AimPreview }
  | { t: 'react'; r: Reaction }
  | { t: 'peer'; connected: boolean; graceUntil?: number }
  | { t: 'rematch_wanted'; seat: Seat }
  | { t: 'closed'; reason: 'peer_left' | 'idle' | 'server_shutdown' }
  | { t: 'error'; code: 'bad_message' | 'no_room' | 'room_full' | 'not_your_turn' | 'stale' | 'version' | 'rate' ; msg: string }
  | { t: 'pong'; at: number };
