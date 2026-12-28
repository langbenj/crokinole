/**
 * Single source of truth for sizes, limits and tuning. SI units: metres, seconds, radians.
 *
 * COORDINATES: the board surface is the x/z plane at y = 0, origin at the centre hole, y up.
 * Seat 0 sits at +z looking toward -z. Seat 1 sits at -z looking toward +z.
 * In simulation code a position is {x, z}.
 */
export const IN = 0.0254;

export const BOARD = {
  surfaceR: 13 * IN,
  outerLineR: 12 * IN, // shooting line; touching or crossing it is out of play
  line10R: 8 * IN,     // 10 / 5 boundary
  line15R: 4 * IN,     // 15 / 10 boundary, pegs stand on it
  holeR: (1.375 / 2) * IN,
  holeDepth: 0.25 * IN,
  pegCount: 8,
  pegR: (0.375 / 2) * IN,
  pegHeight: 0.018,
  /** Angle of the first peg from +z. Pegs repeat every PI/4, so none sits on a quadrant centre line or a dividing line. */
  pegPhase: Math.PI / 8,
  ditchWidth: 2 * IN,
  ditchDepth: 0.02,
  railHeight: 0.022, // rail top above the playing surface
  railWidth: 0.02,
  lineWidth: 0.0016,
} as const;

export const DISC = { r: 0.016, h: 0.01, mass: 0.006 } as const;

/** Each quadrant spans +-45 degrees around the seat's centre direction. */
export const QUADRANT_HALF = Math.PI / 4;

export const RULES = {
  discsPerPlayer: 8,
  roundsPerGame: 4,
  /** At most this many extra rounds on level points; then most twenties in the game wins, and if those are level too it is a draw. */
  tieBreakRounds: 3,
  shotClockMs: 40_000,
  reconnectMs: 60_000,
  roundPauseMs: 8_000,
} as const;

/** Chosen so that the speeds that sink an open 20 (1.13 to 1.40 m/s) take up as much of the pull as possible; even 4 m/s clears any disc off the board. */
export const SHOT = { minSpeed: 0.5, maxSpeed: 4, powerExponent: 1.7 } as const;

/** One-cheek rule. Ranges a seated head may move from its rest position, in the player's own frame. */
export const LEAN = {
  side: 0.28,             // metres left/right
  forward: 0.18,          // metres toward the board
  rise: 0.10,             // metres up
  yaw: (20 * Math.PI) / 180,
} as const;

/** Seated head rest position in the player's own frame: +z is toward the player. */
export const HEAD_REST = { y: 0.46, z: 0.66 } as const;

/** Average adult, true to scale with the regulation board. Used for BOTH the player's own hand and the opponent. Metres. */
export const HUMAN = {
  shoulderWidth: 0.43,
  handLength: 0.185,
  indexTipWidth: 0.017,
  tableHeight: 0.74,
  chairSeatHeight: 0.45,
  standingHeight: 1.78,
} as const;
