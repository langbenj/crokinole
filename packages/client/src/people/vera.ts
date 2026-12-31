/**
 * Vera, across the table: see cast.ts for what each entry means. Early thirties, quick and warm, and very good at this. She smiles easily and means it, teases with one
 * brow, enjoys a fine shot whoever plays it, and goes quiet and sharp when it is her turn. She is a real opponent: the smile does not make her miss.
 */
import { RAY, type Character } from './cast.ts';
import type { Script } from './face.ts';
import { SHAPES } from './arm.ts';
import { TABLE_TOP } from './motion.ts';
import { free, lie, type Move, type V3 } from './moves.ts';

const j = (r: () => number, a: number, b: number) => a + (b - a) * r();

/** k is strength 0..1, as in face.ts. The smile comes quickly and goes slowly; the body goes along with it, a little. */
export const VERA_SCRIPTS: Record<string, Script[]> = {
  // quick, bright, and a little pleased with herself
  ownTwenty: [
    // the smile is there before the disc has settled
    (r, k) => [{ at: 0, u: { breath: 0.2, smile: 0.2 }, l: { smile: 0.35 }, gaze: 'board' }, { at: 0.45, u: { smile: 0.6 * k }, l: { smile: 0.85 * k }, gaze: 'you' }, { at: j(r, 1.6, 2), u: { smile: 0.4, brow: 0.2 }, l: { smile: 0.55 } }, { at: 3, u: { smile: 0.25 }, l: { smile: 0.3 } }],
    // you saw that, didn't you
    (r, k) => [{ at: 0, l: { smirk: 0.35 }, gaze: 'board' }, { at: j(r, 0.6, 0.8), u: { brow: 0.85 * k }, l: { smirk: 0.55 }, gaze: 'you', body: { roll: 0.035 } }, { at: 1.9, u: { smile: 0.5 }, l: { smile: 0.75 }, body: { roll: 0.02 } }],
    // a little wiggle of the shoulders in her seat
    (r, k) => [{ at: 0, u: { smile: 0.3 }, l: { smile: 0.5 }, gaze: 'board', body: { roll: 0.03, shrug: 0.006 } }, { at: 0.4, body: { roll: -0.03, shrug: 0.004 }, u: { smile: 0.5 * k }, l: { grin: 0.45 * k, smile: 0.3 } }, { at: 0.8, body: { roll: 0.02 }, gaze: 'you' }, { at: j(r, 1.5, 1.8), body: { roll: 0 }, u: { smile: 0.4 }, l: { smile: 0.6 } }],
    // a pat on the wood: good disc
    (r, k) => [{ at: 0, u: { smile: 0.2 }, l: { smile: 0.4 }, gaze: 'board' }, { at: 0.5, u: { smile: 0.45 }, l: { smile: 0.7 * k }, do: 'pat' }, { at: j(r, 1.9, 2.3), u: { smile: 0.35, brow: 0.25 }, l: { smile: 0.5 }, gaze: 'you' }],
  ],
  ownTake: [
    (r, k) => [{ at: 0, u: { concentrate: 0.3 }, l: { sag: 0.1 }, gaze: 'board' }, { at: 0.7, u: { brow: 0.3 }, l: { smirk: 0.55 * k } }, { at: j(r, 1.6, 2), u: { smile: 0.25 }, l: { smirk: 0.5, smile: 0.2 }, gaze: 'you' }],
    // a small nod at the board: thank you, that will be all
    (r, k) => [{ at: 0, u: { concentrate: 0.2 }, gaze: 'board' }, { at: 0.65, l: { smile: 0.35 * k }, u: { smile: 0.2 }, body: { pitch: 0.07 } }, { at: 1.2, body: { pitch: 0 }, l: { smile: 0.4 * k } }, { at: j(r, 1.9, 2.2), u: { brow: 0.4 }, l: { smirk: 0.45 }, gaze: 'you' }],
    // brushes an invisible crumb away where your disc was
    (_r, k) => [{ at: 0, u: { concentrate: 0.2 }, l: { smirk: 0.2 }, gaze: 'board' }, { at: 0.6, u: { brow: 0.35 }, l: { smirk: 0.6 * k }, do: 'sweep' }, { at: 2.1, u: { smile: 0.3 }, l: { smile: 0.4, smirk: 0.2 }, gaze: 'you' }],
  ],
  ownGood: [
    (r, k) => [{ at: 0.3, l: { smile: 0.5 * k }, u: { smile: 0.3 } }, { at: j(r, 1.2, 1.6), l: { smile: 0.4, smirk: 0.15 }, u: { brow: 0.3, smile: 0.15 }, gaze: 'you' }],
    (_r, k) => [{ at: 0.3, body: { pitch: 0.05 }, l: { smile: 0.45 * k }, u: { smile: 0.2 } }, { at: 0.85, body: { pitch: 0 }, l: { smile: 0.55 * k }, u: { smile: 0.35 } }],
    (_r, k) => [{ at: 0.25, u: { concentrate: 0.2 }, l: { pout: 0.15 * k }, gaze: 'board' }, { at: 1.1, u: { smile: 0.35 }, l: { smile: 0.5 * k } }],
  ],
  // she hides it well, but the breath stops
  ownNear: [
    (r, k) => [{ at: 0, u: { breath: 0.3 }, l: { parted: 0.35 }, body: { breath: 0 }, gaze: 'board' }, { at: 0.7, u: { concentrate: 0.7 * k }, l: { sag: 0.4 }, body: { breath: 0.3 } }, { at: j(r, 1.7, 2.1), u: { brow: 0.55 }, l: { sag: 0.2, smirk: 0.3 }, body: { pitch: 0.02 } }, { at: 2.9, u: { smile: 0.15 }, l: { smirk: 0.4 }, gaze: 'you' }],
    // closes her eyes for exactly as long as it deserves
    (r, k) => [{ at: 0, u: { breath: 0.25, concentrate: 0.2 }, l: { parted: 0.25 }, body: { breath: 0.1 }, gaze: 'board' }, { at: 0.75, u: { shut: 0.7 }, l: { frown: 0.35 * k }, lids: 1, body: { pitch: 0.04, slump: 0.008 } }, { at: j(r, 1.7, 1.95), u: { concentrate: 0.45 }, l: { sag: 0.35 }, lids: 0, body: { pitch: 0.01 }, gaze: 'board' }, { at: 2.8, u: { brow: 0.3 }, l: { smirk: 0.35 }, gaze: 'you' }],
    // looks at the hole as at a pupil who gave the wrong answer
    (r, k) => [{ at: 0, u: { breath: 0.2 }, l: { parted: 0.2 }, body: { breath: 0 }, gaze: 'board' }, { at: 0.6, u: { brow: 0.8 * k }, l: { sag: 0.3 }, body: { roll: 0.035 } }, { at: j(r, 2.2, 2.6), u: { concentrate: 0.3 }, l: { smirk: 0.4 }, body: { roll: 0.02 } }],
  ],
  ownPoor: [
    (_r, k) => [{ at: 0.2, u: { concentrate: 0.45 * k }, l: { sag: 0.35 * k }, gaze: 'board' }, { at: 1.7, u: { concentrate: 0.2 }, l: { sag: 0.15 } }],
    (r, k) => [{ at: 0.2, u: { brow: 0.45 * k }, l: { sag: 0.3 } }, { at: j(r, 1.4, 1.8), l: { smirk: 0.25 }, u: { concentrate: 0.15 }, gaze: 'hand' }],
    (_r, k) => [{ at: 0.25, l: { frown: 0.4 * k }, u: { concentrate: 0.3 }, body: { breath: 0.4 } }, { at: 1.2, l: { sag: 0.2 }, body: { slump: 0.006 } }],
  ],
  // she can laugh at herself, once the wince is over
  ownMiss: [
    (r, k) => [{ at: 0, u: { concentrate: 0.4, breath: 0.15 }, l: { wince: 0.6 * k }, body: { breath: 0.1 }, gaze: 'board' }, { at: 0.9, u: { shut: 0.5 }, l: { smile: 0.3 }, lids: 1, body: { pitch: 0.06 } }, { at: j(r, 1.6, 1.9), lids: 0, u: { brow: 0.5, smile: 0.25 }, l: { smile: 0.6 }, body: { pitch: 0.01 }, gaze: 'you' }, { at: 2.9, u: { smile: 0.25 }, l: { smile: 0.35 } }],
    // a look at the finger: you had one job
    (r, k) => [{ at: 0, u: { brow: 0.5 }, l: { parted: 0.4 }, gaze: 'board' }, { at: 0.9, u: { concentrate: 0.45 * k }, l: { pout: 0.3 }, body: { pitch: 0.05 }, gaze: 'hand' }, { at: j(r, 2, 2.3), u: { brow: 0.6 }, l: { smirk: 0.55 }, body: { pitch: 0 }, gaze: 'you' }],
    // no, no, no
    (r, k) => [{ at: 0, u: { breath: 0.3, worry: 0.2 }, l: { wince: 0.45 * k }, gaze: 'board' }, { at: 0.6, u: { concentrate: 0.35 }, l: { sag: 0.3 }, body: { yaw: 0.055 } }, { at: 0.95, body: { yaw: -0.05 }, l: { smile: 0.2 } }, { at: 1.3, body: { yaw: 0 }, u: { smile: 0.2 }, l: { smile: 0.4 } }, { at: j(r, 2.1, 2.5), u: { smile: 0.35 }, l: { smile: 0.55 }, gaze: 'you' }],
  ],
  // oh, so it is like that
  lostMany: [
    (r, k) => [{ at: 0, u: { breath: 0.4, brow: 0.35 }, l: { parted: 0.6 * k }, body: { breath: 0 }, gaze: 'board' }, { at: 0.9, u: { brow: 0.8 }, l: { smirk: 0.3 }, gaze: 'you' }, { at: j(r, 1.8, 2.1), u: { smile: 0.35 }, l: { smile: 0.6 }, body: { pitch: 0.08 } }, { at: 2.5, body: { pitch: 0 }, u: { smile: 0.35 }, l: { smile: 0.5 } }],
    // sits back and lays both hands flat: all right then
    (r, k) => [{ at: 0, u: { brow: 0.6 }, l: { parted: 0.35 }, gaze: 'board' }, { at: 0.8, u: { brow: 0.8 * k }, l: { pout: 0.3 }, body: { lean: -0.035 }, do: 'flat' }, { at: j(r, 1.8, 2.1), u: { brow: 0.4, smile: 0.35 }, l: { smirk: 0.4, smile: 0.4 }, body: { lean: -0.03 }, gaze: 'you' }],
    (r, k) => [{ at: 0, u: { breath: 0.5 * k }, l: { parted: 0.5 }, body: { breath: 0 }, gaze: 'board' }, { at: 0.9, u: { shut: 0.4 }, l: { smile: 0.4 }, lids: 0.95, body: { slump: 0.01 } }, { at: 1.4, lids: 0, u: { smile: 0.5 }, l: { grin: 0.4, smile: 0.4 }, gaze: 'you' }, { at: j(r, 2.4, 2.7), u: { brow: 0.4, smile: 0.25 }, l: { smirk: 0.35, smile: 0.35 } }],
  ],
  // she enjoys a good shot whoever plays it
  yourTwenty: [
    (r, k) => [{ at: 0, u: { brow: 0.4, breath: 0.2 }, l: { parted: 0.3 }, gaze: 'board' }, { at: 0.6, u: { smile: 0.45 }, l: { smile: 0.7 * k }, gaze: 'you' }, { at: 1.1, body: { pitch: 0.1 }, l: { smile: 0.8 * k }, u: { smile: 0.55 } }, { at: 1.8, body: { pitch: 0 }, u: { smile: 0.45 }, l: { smile: 0.65 } }, { at: j(r, 2.9, 3.2), u: { smile: 0.25 }, l: { smile: 0.35 } }],
    // okay!
    (r, k) => [{ at: 0, u: { breath: 0.3 }, l: { parted: 0.4 }, gaze: 'board' }, { at: 0.6, u: { brow: 1 * k }, l: { smirk: 0.35 }, gaze: 'you' }, { at: j(r, 1.4, 1.7), u: { smile: 0.55 }, l: { grin: 0.45, smile: 0.3 } }, { at: 2.7, u: { smile: 0.35 }, l: { smile: 0.5 } }],
    // pats the wood for you
    (r, k) => [{ at: 0, u: { brow: 0.3 }, l: { parted: 0.2 }, gaze: 'board' }, { at: 0.6, u: { smile: 0.45 }, l: { smile: 0.7 * k }, do: 'pat' }, { at: j(r, 1.4, 1.7), u: { smile: 0.5, brow: 0.2 }, l: { smile: 0.8 }, gaze: 'you' }],
    // looks from the hole to you and back again
    (r, k) => [{ at: 0, u: { breath: 0.35 }, l: { parted: 0.45 }, gaze: 'board' }, { at: 0.8, u: { brow: 0.7 }, l: { parted: 0.2 }, gaze: 'you' }, { at: j(r, 1.5, 1.7), u: { concentrate: 0.25 }, l: { smirk: 0.35 }, gaze: 'board' }, { at: 2.3, u: { smile: 0.55 * k }, l: { smile: 0.8 * k }, body: { pitch: 0.06, roll: 0.02 }, gaze: 'you' }],
  ],
  yourTake: [
    (r, k) => [{ at: 0, u: { concentrate: 0.35 }, l: { sag: 0.2 }, gaze: 'board' }, { at: 0.9, u: { brow: 0.7 * k }, l: { smirk: 0.25 } }, { at: j(r, 1.7, 2.1), u: { brow: 0.45 }, l: { smirk: 0.5 }, gaze: 'you' }],
    (r, k) => [{ at: 0, u: { brow: 0.25 }, l: { parted: 0.2 }, gaze: 'board' }, { at: 0.8, u: { smile: 0.15 }, l: { pout: 0.2, smile: 0.2 * k }, body: { pitch: 0.09 }, gaze: 'you' }, { at: 1.5, body: { pitch: 0 }, l: { smile: 0.4 }, u: { smile: 0.25 } }, { at: j(r, 2.2, 2.5), gaze: 'board', u: { concentrate: 0.25 }, l: { smirk: 0.2 } }],
    // files it away for later
    (_r, k) => [{ at: 0, u: { concentrate: 0.5 * k }, l: { sag: 0.2 }, gaze: 'board' }, { at: 1.5, u: { concentrate: 0.4 }, l: { smirk: 0.4 }, gaze: 'you' }, { at: 2.5, u: { smile: 0.15 }, l: { smirk: 0.35 } }],
  ],
  yourGood: [
    (_r, k) => [{ at: 0.3, u: { brow: 0.55 * k }, gaze: 'board' }, { at: 1.2, l: { smile: 0.4 }, u: { brow: 0.2, smile: 0.2 }, gaze: 'you' }],
    (_r, k) => [{ at: 0.35, body: { pitch: 0.06 * k }, l: { smile: 0.4 } }, { at: 0.95, body: { pitch: 0 }, l: { smile: 0.55 * k }, u: { smile: 0.35 }, gaze: 'you' }],
    (_r, k) => [{ at: 0.3, u: { concentrate: 0.3 * k }, l: { pout: 0.2 }, gaze: 'board' }, { at: 1.5, l: { smirk: 0.35, smile: 0.15 }, u: { smile: 0.15 } }],
  ],
  // she knew half a second before you did
  yourNear: [
    (_r, k) => [{ at: 0, u: { concentrate: 0.25 }, gaze: 'board' }, { at: 0.6, u: { brow: 0.5 * k }, l: { smirk: 0.35 } }, { at: 1.5, u: { smile: 0.2 }, l: { smirk: 0.45, smile: 0.1 }, gaze: 'you' }],
    (r, k) => [{ at: 0, u: { breath: 0.25 * k }, l: { parted: 0.25 }, body: { breath: 0.1 }, gaze: 'board' }, { at: 0.9, u: { smile: 0.15 }, l: { smirk: 0.4 }, lids: 0.5 }, { at: j(r, 1.6, 1.9), lids: 0, u: { brow: 0.45 }, l: { smirk: 0.5 }, gaze: 'you' }],
    // close; she grants you that, thumb and finger's breadth of a nod
    (_r, k) => [{ at: 0, u: { brow: 0.3 }, l: { wince: 0.25 * k }, gaze: 'board' }, { at: 0.8, l: { pout: 0.18 }, u: { brow: 0.3 }, body: { pitch: 0.05, roll: 0.025 }, gaze: 'you' }, { at: 1.5, body: { roll: 0.02 }, u: { smile: 0.25 }, l: { smile: 0.4 } }],
  ],
  // no gloating: it only shows round one corner of the mouth
  yourMiss: [
    (r, k) => [{ at: 0.2, u: { brow: 0.4 }, l: { sag: 0.1 }, gaze: 'board' }, { at: j(r, 1.1, 1.4), u: { brow: 0.25 }, l: { smirk: 0.55 * k }, gaze: 'board' }, { at: 2.2, u: { smile: 0.2 }, l: { smirk: 0.4, smile: 0.12 }, gaze: 'you' }],
    // looks politely elsewhere
    (_r, k) => [{ at: 0.2, u: { concentrate: 0.2 }, l: { wince: 0.3 * k }, gaze: 'board' }, { at: 1, u: { brow: 0.35 }, l: { smirk: 0.35 }, gaze: 'away' }, { at: 2.1, u: { smile: 0.2 }, l: { smirk: 0.4 }, gaze: 'you' }],
    // a little pity, an old player's
    (_r, k) => [{ at: 0.2, u: { concentrate: 0.3 }, l: { sag: 0.35 * k }, gaze: 'board' }, { at: 1, u: { worry: 0.35 }, l: { sag: 0.15, smile: 0.15 }, body: { roll: 0.035 }, gaze: 'you' }, { at: 1.9, u: { smile: 0.2 }, l: { smile: 0.3 }, body: { roll: 0.015 } }],
  ],
  roundWon: [
    (r, k) => [{ at: 0, u: { smile: 0.25 }, l: { smile: 0.4 }, gaze: 'board' }, { at: 0.6, u: { smile: 0.6 }, l: { smile: 0.9 * k }, gaze: 'you', do: 'fold' }, { at: j(r, 2, 2.4), u: { smile: 0.35 }, l: { smile: 0.5 } }],
    (r, k) => [{ at: 0, u: { smile: 0.3 }, l: { smile: 0.4 }, lids: 0.4 }, { at: 0.6, lids: 0, u: { brow: 0.7 * k }, l: { smirk: 0.6 }, gaze: 'you', body: { roll: 0.03 } }, { at: j(r, 1.7, 2), u: { smile: 0.45 }, l: { smile: 0.65 }, body: { roll: 0 }, gaze: 'board' }],
    // that was close, and she knows it
    (_r, k) => [{ at: 0, body: { breath: 0.4, slump: 0.01 }, u: { brow: 0.4, breath: 0.2 }, l: { parted: 0.4 }, gaze: 'board' }, { at: 0.9, l: { smile: 0.75 * k }, u: { smile: 0.5 }, body: { pitch: 0.05, slump: 0.006 }, gaze: 'you' }, { at: 1.8, body: { pitch: 0 }, l: { smile: 0.5 }, u: { smile: 0.3 } }],
  ],
  roundLost: [
    (r, k) => [{ at: 0, u: { concentrate: 0.4 * k }, l: { sag: 0.35 }, gaze: 'board' }, { at: 1, u: { smile: 0.1 }, l: { pout: 0.2, smile: 0.15 }, body: { pitch: 0.09 }, gaze: 'you' }, { at: 1.6, body: { pitch: 0 }, l: { smirk: 0.4 }, u: { brow: 0.25 } }, { at: j(r, 2.5, 2.8), u: { concentrate: 0.25 }, l: { smirk: 0.25 }, gaze: 'board' }],
    (r, k) => [{ at: 0, u: { brow: 0.65 * k }, l: { sag: 0.25 }, gaze: 'board' }, { at: 0.9, u: { brow: 0.6 }, l: { smirk: 0.4 }, gaze: 'you', do: 'flat' }, { at: j(r, 2, 2.3), u: { smile: 0.2 }, l: { smile: 0.3, smirk: 0.2 } }],
    // counts the rings again, to be fair to you
    (_r, k) => [{ at: 0, u: { concentrate: 0.45 }, l: { sag: 0.2 }, body: { lean: 0.02 }, gaze: 'board' }, { at: 1.3, u: { brow: 0.4 * k }, l: { smirk: 0.35 }, body: { lean: 0 }, gaze: 'you' }, { at: 2.3, u: { smile: 0.2 }, l: { smile: 0.35 } }],
  ],
  afterWon: [
    () => [{ at: 0.2, u: { smile: 0.15 }, l: { smirk: 0.45 }, gaze: 'you' }, { at: 1.6, u: { concentrate: 0.2 }, l: { smirk: 0.2 }, gaze: 'board' }],
    () => [{ at: 0.2, u: { brow: 0.5 }, l: { smirk: 0.3 }, gaze: 'you' }, { at: 1.3, u: { smile: 0.25 }, l: { smile: 0.35 } }],
    () => [{ at: 0.2, u: { smile: 0.25 }, l: { smile: 0.4 }, gaze: 'you' }, { at: 1.4, l: { smile: 0.2 }, gaze: 'board' }],
  ],
  // the next one she means to have
  afterLost: [
    () => [{ at: 0.2, u: { concentrate: 0.4 }, l: { smirk: 0.35 }, gaze: 'you' }, { at: 1.5, u: { concentrate: 0.45 }, l: { sag: 0.1 }, body: { lean: 0.02 }, gaze: 'board' }],
    () => [{ at: 0.2, u: { brow: 0.45 }, l: { smirk: 0.45 }, gaze: 'you' }, { at: 1.2, u: { concentrate: 0.3 }, l: { smirk: 0.2 }, gaze: 'board' }],
    () => [{ at: 0.2, u: { smile: 0.15 }, l: { smile: 0.3 }, body: { pitch: 0.05 }, gaze: 'you' }, { at: 0.9, body: { pitch: 0.01, lean: 0.015 }, u: { concentrate: 0.35 }, gaze: 'board' }],
  ],
  // all of it, and she does not hide it
  matchWon: [
    () => [{ at: 0, u: { smile: 0.3 }, l: { smile: 0.5 }, gaze: 'board' }, { at: 0.6, u: { smile: 0.65 }, l: { smile: 0.95 }, gaze: 'you' }, { at: 1.5, u: { grin: 0.6 }, l: { grin: 0.6, smile: 0.3 }, body: { pitch: 0.06, roll: 0.02 }, do: 'fold' }, { at: 2.5, body: { pitch: 0, roll: 0 }, u: { smile: 0.55 }, l: { smile: 0.8 } }, { at: 4, u: { smile: 0.4 }, l: { smile: 0.55 } }],
    // well fought: you get the nod first
    () => [{ at: 0, u: { shut: 0.35 }, l: { smile: 0.45 }, lids: 1, body: { slump: 0.01 } }, { at: 0.6, lids: 0, u: { smile: 0.4 }, l: { smile: 0.65 }, body: { pitch: 0.12 }, gaze: 'you' }, { at: 1.4, body: { pitch: 0 }, u: { grin: 0.6 }, l: { grin: 0.6, smile: 0.25 } }, { at: 3, u: { smile: 0.45 }, l: { smile: 0.65 } }],
    () => [{ at: 0, u: { brow: 0.4 }, l: { smirk: 0.5 }, gaze: 'board' }, { at: 0.7, u: { brow: 0.85 }, l: { smirk: 0.65 }, gaze: 'you', body: { roll: 0.035 } }, { at: 1.8, u: { smile: 0.6 }, l: { smile: 0.95 }, do: 'pat', body: { roll: 0.015 } }, { at: 3.6, u: { smile: 0.4 }, l: { smile: 0.55 } }],
  ],
  // it hardly ever happens to her, and she likes it better than she expected
  matchLost: [
    () => [{ at: 0, u: { concentrate: 0.3 }, l: { sag: 0.25 }, body: { breath: 0.4 }, gaze: 'board' }, { at: 1.1, u: { brow: 0.6 }, l: { smirk: 0.3 }, gaze: 'you' }, { at: 1.9, body: { pitch: 0.13 }, u: { smile: 0.35 }, l: { smile: 0.5 } }, { at: 2.7, body: { pitch: 0 }, u: { smile: 0.5 }, l: { smile: 0.75 } }, { at: 4, u: { smile: 0.35 }, l: { smile: 0.5 } }],
    () => [{ at: 0, u: { shut: 0.45 }, l: { sag: 0.25 }, lids: 1, body: { slump: 0.014, breath: 0.6 } }, { at: 1.1, lids: 0, u: { smile: 0.25 }, l: { smile: 0.4 }, gaze: 'you', do: 'flat', body: { slump: 0.006 } }, { at: 2.1, u: { grin: 0.5 }, l: { grin: 0.5, smile: 0.2 }, body: { pitch: 0.05 } }, { at: 3.3, u: { smile: 0.4 }, l: { smile: 0.6 } }],
    // looks at you anew, then her fingers applaud, once
    () => [{ at: 0, u: { brow: 0.5, breath: 0.15 }, l: { parted: 0.25 }, gaze: 'board' }, { at: 0.9, u: { concentrate: 0.3 }, l: { smirk: 0.25 }, gaze: 'you' }, { at: 1.9, u: { smile: 0.45 }, l: { smile: 0.65 }, body: { pitch: 0.07 }, do: 'pat' }, { at: 3.4, u: { smile: 0.35 }, l: { smile: 0.5 } }],
  ],
  // small things
  ordinary: [
    () => [{ at: 0.3, l: { smirk: 0.15 } }, { at: 1.5, u: { concentrate: 0.12 } }],
    () => [{ at: 0.3, u: { brow: 0.3 } }, { at: 1.1, u: { brow: 0.08 } }],
    () => [{ at: 0.3, u: { concentrate: 0.25 }, l: { sag: 0.1 }, gaze: 'board' }],
    () => [{ at: 0.3, l: { sag: 0.15 }, body: { roll: 0.02 } }, { at: 1.4, l: { smirk: 0.12 } }],
  ],
  // the six reactions a player can send
  nice: [
    () => [{ at: 0, u: { smile: 0.2 }, l: { smile: 0.35 }, gaze: 'you' }, { at: 0.35, body: { pitch: 0.12 }, u: { smile: 0.35 }, l: { smile: 0.55 } }, { at: 1.1, body: { pitch: 0 }, u: { smile: 0.45 }, l: { smile: 0.7 } }],
    () => [{ at: 0, u: { brow: 0.85 }, l: { smirk: 0.4 }, gaze: 'you' }, { at: 1.2, u: { smile: 0.4 }, l: { smile: 0.6 }, body: { pitch: 0.05 } }],
    () => [{ at: 0, u: { smile: 0.3 }, l: { smile: 0.5 }, gaze: 'you' }, { at: 0.4, do: 'pat', u: { smile: 0.4 }, l: { smile: 0.65 } }, { at: 1.6, u: { smile: 0.3 }, l: { smile: 0.45 } }],
  ],
  wow: [
    () => [{ at: 0, u: { breath: 0.5, brow: 0.3 }, l: { parted: 0.6 }, body: { breath: 0 }, gaze: 'board' }, { at: 1, u: { brow: 0.8 }, l: { smirk: 0.3 }, gaze: 'you' }, { at: 2, u: { smile: 0.45 }, l: { smile: 0.65 } }],
    () => [{ at: 0, u: { brow: 1 }, l: { sag: 0.1 }, gaze: 'you' }, { at: 1.1, u: { brow: 0.6, smile: 0.2 }, l: { smirk: 0.55 }, body: { roll: 0.03 } }, { at: 2.1, u: { smile: 0.4 }, l: { smile: 0.55 } }],
    // surprised into a grin
    () => [{ at: 0, u: { breath: 0.6 }, l: { parted: 0.7 }, body: { lean: -0.012 }, gaze: 'board' }, { at: 0.8, u: { grin: 0.6 }, l: { grin: 0.6 }, gaze: 'you', body: { lean: 0 } }, { at: 2, u: { smile: 0.45 }, l: { smile: 0.65 } }],
  ],
  oops: [
    () => [{ at: 0, u: { concentrate: 0.35 }, l: { wince: 0.6 }, gaze: 'you' }, { at: 1, u: { brow: 0.55 }, l: { smirk: 0.45 } }],
    () => [{ at: 0, u: { shut: 0.6 }, l: { sag: 0.35 }, lids: 1, body: { pitch: 0.05 } }, { at: 0.9, lids: 0, u: { brow: 0.6 }, l: { smirk: 0.35 }, body: { pitch: 0 }, gaze: 'you' }, { at: 1.9, u: { smile: 0.25 }, l: { smile: 0.4 } }],
    () => [{ at: 0, u: { brow: 0.7 }, l: { sag: 0.4 }, gaze: 'you', do: 'palms' }, { at: 1.3, u: { smile: 0.25 }, l: { smirk: 0.5 } }],
  ],
  thinking: [
    () => [{ at: 0, u: { concentrate: 0.5 }, l: { sag: 0.15 }, gaze: 'board' }, { at: 1.8, u: { brow: 0.45, concentrate: 0.15 }, l: { smirk: 0.25 }, gaze: 'board' }],
    // eyes nearly closed: she plays it through in her head
    () => [{ at: 0, u: { down: 0.4, concentrate: 0.3 }, l: { sag: 0.12 }, lids: 0.45, gaze: 'down' }, { at: 1.7, lids: 0, u: { concentrate: 0.4 }, gaze: 'board' }],
    () => [{ at: 0, u: { concentrate: 0.4 }, l: { pout: 0.15 }, body: { roll: -0.04 }, gaze: 'board' }, { at: 1.6, u: { brow: 0.5 }, l: { sag: 0.1 }, body: { roll: -0.03 }, gaze: 'away' }],
  ],
  // rare and real: it gets past her before she can stop it
  laugh: [
    () => [{ at: 0, l: { smirk: 0.7 }, u: { smile: 0.3 }, gaze: 'you' }, { at: 0.7, u: { shut: 0.3, laugh: 0.4 }, l: { grin: 0.55, smile: 0.2 }, laugh: 0.35, lids: 0.7, body: { pitch: 0.07 }, gaze: 'down' }, { at: 1.4, u: { laugh: 0.85 }, l: { laugh: 0.8 }, laugh: 0.9, lids: 0.6, body: { pitch: -0.08, lean: -0.02 }, gaze: 'you' }, { at: 2.7, u: { smile: 0.65 }, l: { grin: 0.4, smile: 0.4 }, laugh: 0.15, lids: 0.15, body: { pitch: 0.02 } }, { at: 3.6, u: { smile: 0.5 }, l: { smile: 0.7 } }],
    // tries to keep her mouth shut over it
    () => [{ at: 0, u: { smile: 0.4 }, l: { smile: 0.6, pout: 0.15 }, gaze: 'you' }, { at: 0.5, u: { smile: 0.6 }, l: { smile: 0.8 }, laugh: 0.4, lids: 0.4, body: { pitch: 0.06, shrug: 0.006 }, gaze: 'down' }, { at: 1.5, u: { grin: 0.7 }, l: { grin: 0.75 }, laugh: 0.6, lids: 0.45, body: { yaw: 0.06 }, gaze: 'you' }, { at: 2.6, u: { smile: 0.55 }, l: { smile: 0.75 }, laugh: 0.1, lids: 0.1, body: { yaw: 0 } }],
    () => [{ at: 0, u: { brow: 0.5 }, l: { smirk: 0.6 }, gaze: 'you' }, { at: 0.8, u: { laugh: 0.8 }, l: { laugh: 0.75 }, laugh: 0.85, lids: 0.65, body: { pitch: -0.07, roll: 0.04 }, gaze: 'you' }, { at: 2.1, u: { laugh: 0.4, smile: 0.4 }, l: { grin: 0.6 }, laugh: 0.35, lids: 0.8, body: { pitch: 0.1, slump: 0.008 }, gaze: 'down' }, { at: 3.1, u: { smile: 0.55 }, l: { smile: 0.75 }, lids: 0, gaze: 'you' }],
  ],
  gg: [
    () => [{ at: 0, u: { smile: 0.35 }, l: { smile: 0.55 }, gaze: 'you' }, { at: 0.4, body: { pitch: 0.14 }, u: { smile: 0.45 }, l: { smile: 0.65 } }, { at: 1.3, body: { pitch: 0 }, u: { smile: 0.5 }, l: { smile: 0.8 } }],
    () => [{ at: 0, u: { smile: 0.4 }, l: { smile: 0.6 }, gaze: 'you' }, { at: 0.5, do: 'flat', body: { pitch: 0.09 }, u: { smile: 0.45 }, l: { smile: 0.7 } }, { at: 1.4, body: { pitch: 0 }, u: { grin: 0.4 }, l: { grin: 0.35, smile: 0.35 } }],
    () => [{ at: 0, u: { brow: 0.6 }, l: { smirk: 0.55 }, gaze: 'you' }, { at: 0.9, u: { smile: 0.45 }, l: { smile: 0.7 }, body: { pitch: 0.08 }, do: 'pat' }],
  ],
};

const T = TABLE_TOP, YOU: V3 = [0, 0.45, -0.66];
const foldR = lie(0.13, 0.555, 0.27, SHAPES.over, [0.8, -0.7, 0.3]), foldL = lie(0.092, 0.547, 0.27, SHAPES.relaxed, [0.8, -0.7, 0.3]), OUT: V3 = [0.8, -0.74, 0.24]; // her elbows go round her, not into her
const sideR = lie(0.32, 0.549, 0.14, SHAPES.drape, OUT), sideL = lie(0.31, 0.545, 0.16, SHAPES.relaxed, OUT), flatR = lie(0.285, 0.548, 0.14, SHAPES.flat, OUT);
/** She keeps her hands folded and still; what she does with them is one thing at a time. Everything stays on the table. */
export const VERA_MOVES: Record<string, Move> = {
  // Ray's fidgeting is not hers
  drum: { len: 1, often: 0, keys: [{ at: 0 }] }, loosen: { len: 1, often: 0, keys: [{ at: 0 }] }, sigh: { len: 1, often: 0, keys: [{ at: 0 }] },
  // reads the board from where she sits: the head goes over to one side, then the other; she never gets down low for it
  sight: { len: 6.4, often: 1.3, pace: 4, keys: [{ at: 0, r: foldR, l: foldL, body: { roll: 0.09, yaw: 0.05, z: -0.025 }, look: [0.08, 0, 0.06] }, { at: 2, body: { roll: 0.04, z: -0.03, pitch: 0.02 }, look: [0, 0, -0.04] }, { at: 3.6, body: { roll: -0.07, yaw: -0.05, z: -0.02 }, look: [-0.1, 0, -0.08] }, { at: 5.4, body: {} }] },
  // glances at the room, once, and is done with it
  around: { len: 3.4, often: 0.8, keys: [{ at: 0, body: { yaw: 0.24, turn: 0.05 }, look: [1.4, 0.35, -0.9] }, { at: 1.8, body: { yaw: 0.03 }, look: [0, 0, 0] }, { at: 2.6, body: {} }] },
  // a long level look at you: she would like to know what you are up to
  study: { len: 4.2, often: 0.9, pace: 4, keys: [{ at: 0, body: { pitch: 0.03 }, look: YOU }, { at: 1.6, body: { pitch: 0.02, roll: 0.05 }, look: YOU }, { at: 3.3, body: {}, look: [0, 0, 0] }] },
  // brushes something off the table beside the board
  sweep: { len: 3, often: 0.7, pace: 5.5, keys: [{ at: 0, r: flatR, l: sideL }, { at: 0.7, r: lie(0.37, 0.55, 0.02, SHAPES.flat) }, { at: 1.35, r: sideR }, { at: 2.2, r: foldR, l: foldL }] },
  // sits back, draws her hands to the edge and waits
  back: { len: 6, often: 1, pace: 4, keys: [{ at: 0, r: lie(0.2, 0.572, 0.2, SHAPES.relaxed), l: lie(0.19, 0.57, 0.2, SHAPES.relaxed), body: { z: 0.035, pitch: -0.02 } }, { at: 4.3, body: {}, r: foldR, l: foldL }] },
  // one hand changes places with the other
  refold: { len: 2.6, often: 1.1, pace: 4.5, keys: [{ at: 0, r: sideR, l: sideL }, { at: 0.8, r: foldL, l: foldR }] },
  // straightens up, shoulders down and back
  upright: { len: 3.4, often: 0.6, keys: [{ at: 0, body: { y: 0.012, shrug: 0.01, z: 0.012, pitch: -0.03 } }, { at: 1.2, body: { y: 0.008, shrug: -0.006, z: 0.01 } }, { at: 2.6, body: {} }] },

  // ---- gestures
  tap: { len: 1.5, often: 0, keys: [{ at: 0, r: sideR, l: sideL }, { at: 0.4, pat: 1 }] },
  pat: { len: 1.8, often: 0, pace: 6, keys: [{ at: 0, r: sideR, l: sideL }, { at: 0.5, pat: 2 }] },
  // one hand opens on the table, the other could not be bothered
  palms: { len: 2.4, often: 0, pace: 5, keys: [{ at: 0, r: free([0.31, T + 0.02, 0.545], [0.12, 0.05, -0.99], [0.5, -0.86, 0], SHAPES.offer), l: sideL }, { at: 1.5, r: sideR }] },
  // both hands down flat: very well
  flat: { len: 2.8, often: 0, pace: 5, keys: [{ at: 0, r: flatR, l: flatR }, { at: 1.9, r: sideR, l: sideL }] },
  fold: { len: 4, often: 0, pace: 4, keys: [{ at: 0, r: foldR, l: foldL }] },
};

export const VERA: Character = {
  ...RAY, id: 'vera', name: 'Vera',
  file: 'vera', dir: 'vera/',
  colors: { hairRough: 0.5, twists: true, weave: 0.1, haircard: 0x1a1412, lash: 0x0b0706, teeth: 0xbdb09c, neckband: 0xd8cbb6, sheen: [0.45, 0.24, 0.18] }, arms: { hair: 0, veins: 0, muscle: 0.08, size: [1, 0.92] },
  hair: { give: 0.6, pace: 8.5, fall: 0.03, shine: { pale: 0.05, deep: 0.9, root: 1 } }, face: { ...RAY.face, open: 0.6, lids: [0.16, 1.15, 0.6] }, build: { hipH: 0.09, cheek: 0.135, seatUp: 0, head: [-0.02, 0], reach: 0.478, hem: 0.41, front: 0.275, joint: 0.018 }, shirt: { x: 0.188, top: 1.383, foot: 1.155, up: 0.08, in: 0.02 },
  rests: { folded: { r: foldR, l: foldL }, apart: { r: sideR, l: sideL } }, scripts: VERA_SCRIPTS, moves: VERA_MOVES,
  moods: {
    waiting: { u: { smile: 0.15 }, l: { smile: 0.28 } }, aiming: { u: { concentrate: 0.4, down: 0.12 }, l: { sag: 0.06 }, body: { breath: 0.5 } }, watching: { u: { concentrate: 0.12, brow: 0.08 }, l: { smile: 0.12 } },
    happy: { u: { smile: 0.4 }, l: { smile: 0.6 } }, gutted: { u: { worry: 0.25, brow: 0.15 }, l: { sag: 0.15, smirk: 0.15 }, body: { slump: 0.008 } }, thinking: { u: { concentrate: 0.35, brow: 0.15 }, l: { pout: 0.12 }, body: { roll: 0.03 } },
  },
};
