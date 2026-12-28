export type Seat = 0 | 1;
export interface Vec { x: number; z: number }

/** A disc in play on the surface. */
export interface Disc { id: number; owner: Seat; x: number; z: number }

/**
 * A shot in the shooter's own terms.
 * place: angle along the shooting line from the seat's centre direction; positive = shooter's right. |place| <= QUADRANT_HALF minus nothing:
 *        the disc may touch a dividing line but its centre may not cross so far that it extends over it (see clampPlace).
 * aim:   angle from "straight at the board centre from the placed position"; positive = to the shooter's right.
 * power: 0..1, mapped to speed by powerToSpeed().
 */
/** wax: the disc was rubbed in gliding powder first, so it slides further. Absent when it was not. */
export interface Shot { place: number; aim: number; power: number; wax?: true }

/** Lean in the player's own frame, each -1..1 except forward and rise which are 0..1. Combined effort is limited by clampPose. */
export interface Pose { side: number; forward: number; rise: number; yaw: number }

export type SimEventKind = 'disc' | 'peg' | 'hole' | 'rim' | 'ditch' | 'rail';
/** t in seconds from shot start; a = moving disc id; b = other disc id or peg index; speed = impact speed in m/s. */
export interface SimEvent { t: number; kind: SimEventKind; a: number; b?: number; speed: number; x: number; z: number }

/** Keyframes for playback. discs: id -> flat [x, z, spinAngle] per frame. Frame i is at i / fps seconds. */
export interface Trajectory {
  fps: number; frames: number; discs: Record<number, number[]>;
  /**
   * Optional 3D detail for discs that tip or drop (hole, board edge): id -> flat [y, slopeX, slopeZ] per frame, same indexing as `discs`.
   * y = height of the centre of the disc's underside above the playing surface (negative = sunk). slopeX = dy/dx and slopeZ = dy/dz of the
   * underside, so the disc's up vector is normalize(-slopeX, 1, -slopeZ). Discs that stay flat on the surface have no entry.
   */
  lift?: Record<number, number[]>;
}

export interface SimResult {
  /** Discs at rest on the surface, before the rules remove anything. */
  rest: Disc[];
  sunk: number[];      // ids that fell in the 20 hole
  ditched: number[];   // ids that went out of play by physics or by finishing on/over the outer line
  /** Every (a,b) disc contact, in order. */
  contacts: Array<[number, number]>;
  events: SimEvent[];
  trajectory: Trajectory;
  duration: number;
}

export type InvalidReason = 'missed_opponent' | 'not_in_fifteen' | 'timeout';
export interface Ruling {
  valid: boolean;
  reason?: InvalidReason;
  /** Discs left on the board after the ruling. */
  board: Disc[];
  /** Ids removed by the ruling itself (invalid shot), as opposed to ditched by physics. */
  removed: number[];
  /** Twenties credited by this shot, per seat. */
  twenties: [number, number];
}

export type Phase = 'waiting' | 'aiming' | 'round_end' | 'game_end';
export interface RoundScore { onBoard: [number, number]; twenties: [number, number]; total: [number, number]; points: [number, number] }

export interface GameState {
  phase: Phase;
  round: number;           // 1-based; above RULES.roundsPerGame means tie-break rounds
  starter: Seat;           // who started this round
  turn: Seat;
  shotsLeft: [number, number];
  twenties: [number, number]; // this round
  points: [number, number];   // game points
  board: Disc[];
  nextDiscId: number;
  history: RoundScore[];
  winner?: Seat;
  endReason?: 'points' | 'forfeit';
}
