/**
 * Function contracts implemented by the shared package. Signatures are frozen; ask the integrator before changing them.
 *
 * physics.ts
 *   seatDir(seat): Vec                         unit vector from centre toward the seat
 *   clampPlace(place): number                  keeps the disc inside its quadrant (may touch a dividing line)
 *   placePosition(seat, place): Vec            disc centre on the shooting line (radius BOARD.outerLineR)
 *   shotVelocity(seat, shot): Vec              m/s
 *   powerToSpeed(power): number
 *   firstContact(board, seat, place, aim): {x, z, kind: 'disc'|'peg'|'none', id?: number}  for the aim guide
 *   nearestFreePlace(board, seat, place): number        nearest legal place not overlapping a resting disc (discs may legally rest close to the line)
 *   simulate(board, seat, shot, discId): SimResult      pure and deterministic
 *
 * rules.ts
 *   newGame(starter): GameState
 *   judge(before, seat, shooterId, sim): Ruling
 *   discValue(disc): 5 | 10 | 15 | 0
 *   scoreRound(state): RoundScore
 *   applyShot(state, shot): {state, sim, ruling}        advances turn, and to round_end when all 16 are shot
 *   applyTimeout(state): GameState                      the turn's disc is lost
 *   nextRound(state): GameState                         from round_end to aiming or game_end
 *   forfeit(state, loser): GameState
 *
 * pose.ts
 *   clampPose(pose): Pose                               finite, in range, and combined lean within the one-cheek limit
 *   headTransform(pose): {x, y, z, yaw}                 in the player's own frame, metres
 *   seatEffort(pose): number                            0 upright .. 1 at the limit
 *
 * bot.ts
 *   chooseShot(state, seat, level: 'easy'|'medium'|'hard', rand: () => number): Shot
 */
export {};
