/**
 * Milo, across the table: nine years old, all enthusiasm. See cast.ts for what each entry means. He sits on a cushion, close to the table.
 * Everything in him is quick and large: the face is there before the disc has stopped, the whole boy goes along, and nothing lasts, a sulk least of all.
 * His hands stay on the table like everybody's; what other people do with their arms he does with his seat.
 */
import { SHAPES } from './arm.ts';
import { RAY, type Character } from './cast.ts';
import type { MoodLook, Script } from './face.ts';
import { TABLE_TOP } from './motion.ts';
import { free, lie, MOVES, type Move } from './moves.ts';
import type { Mood } from '../contracts.ts';

const j = (r: () => number, a: number, b: number) => a + (b - a) * r();

/** The same occasions as Ray's (face.ts), every one written for a boy. k is strength 0..1. */
const SCRIPTS: Record<string, Script[]> = {
  ownTwenty: [
    // it went IN: eyes and mouth wide open, a look to see whether you saw it, and up and down on the seat
    (r, k) => [{ at: 0, u: { breath: 0.9 }, l: { breath: 0.9 }, body: { lean: 0.03, breath: 0 }, gaze: 'board' }, { at: 0.4, u: { breath: 0.5, grin: 0.4 }, l: { laugh: 0.55, breath: 0.3 }, body: { slump: -0.012, pitch: -0.05 }, gaze: 'you' }, { at: j(r, 0.75, 0.95), u: { grin: 0.9 }, l: { grin: 1 }, body: { pitch: -0.03, roll: 0.05 }, do: 'bounce' }, { at: 2.2, u: { grin: 0.8 }, l: { grin: 0.75 * k + 0.2 }, body: { roll: -0.05 }, gaze: 'you' }, { at: 3.1, u: { smile: 0.7 }, l: { smile: 0.9 } }],
    // giggles at his own luck, head down, and shows the gap in his teeth
    (r, k) => [{ at: 0, u: { breath: 0.8 }, l: { breath: 0.8 }, gaze: 'board' }, { at: 0.45, u: { laugh: 0.8 }, l: { laugh: 0.75 * k + 0.1 }, laugh: 0.8, lids: 0.45, body: { pitch: 0.1, shrug: 0.02, roll: 0.05 }, gaze: 'down' }, { at: j(r, 1.3, 1.6), u: { grin: 0.9 }, l: { grin: 1 }, laugh: 0.3, lids: 0, body: { pitch: -0.05, shrug: 0.008 }, gaze: 'you' }, { at: 2.8, u: { smile: 0.8 }, l: { smile: 0.95 } }],
    // proud: sits up tall, nods to himself, tries to look as if it were nothing
    (r, k) => [{ at: 0, u: { breath: 0.7 }, l: { parted: 0.8 }, gaze: 'board' }, { at: 0.4, u: { brow: 0.4, smile: 0.4 }, l: { smirk: 0.9 * k }, body: { slump: -0.018, lean: -0.02, pitch: -0.06 }, gaze: 'you' }, { at: 1, body: { pitch: 0.09, slump: -0.016 }, u: { smile: 0.6 }, l: { smirk: 0.7 } }, { at: 1.35, body: { pitch: -0.04, slump: -0.016 }, l: { smirk: 0.6, smile: 0.3 }, u: { smile: 0.6 } }, { at: j(r, 1.8, 2.1), u: { grin: 0.95 }, l: { grin: 1 }, body: { roll: 0.06 }, do: 'tap', gaze: 'you' }, { at: 3, u: { smile: 0.7 }, l: { smile: 0.8 } }],
    // a gasp and a wriggle, eyes from the hole to you and back
    (r) => [{ at: 0, u: { breath: 1 }, l: { breath: 1 }, body: { lean: 0.04, breath: 0 }, gaze: 'board' }, { at: 0.55, gaze: 'you', u: { breath: 0.7, grin: 0.3 }, l: { breath: 0.5, grin: 0.5 }, body: { lean: 0.01, roll: -0.05 }, do: 'wriggle' }, { at: j(r, 1.2, 1.4), gaze: 'board', u: { grin: 0.8 }, l: { grin: 0.9 } }, { at: 1.9, gaze: 'you', u: { laugh: 0.7 }, l: { laugh: 0.6 }, laugh: 0.4, lids: 0.3 }, { at: 2.9, u: { smile: 0.8 }, l: { smile: 0.9 } }],
  ],
  ownTake: [
    (r, k) => [{ at: 0, u: { breath: 0.6 }, l: { breath: 0.6 }, body: { lean: 0.03 }, gaze: 'board' }, { at: 0.35, u: { grin: 0.8 }, l: { grin: 0.95 * k }, body: { pitch: -0.05, slump: -0.012 }, do: 'bounce', gaze: 'you' }, { at: j(r, 1.4, 1.7), u: { smile: 0.7 }, l: { smile: 0.9 }, body: { roll: 0.05 } }],
    // pow: a short hard nod after the disc that flew off
    (r, k) => [{ at: 0, u: { concentrate: 0.6 }, l: { pout: 0.4 }, body: { lean: 0.03 }, gaze: 'board' }, { at: 0.25, body: { pitch: 0.13, lean: 0.02 }, u: { concentrate: 0.4, grin: 0.4 }, l: { smirk: 0.9 * k } }, { at: 0.6, body: { pitch: -0.03 }, u: { grin: 0.7 }, l: { grin: 0.8 }, gaze: 'you' }, { at: j(r, 1.5, 1.8), u: { smile: 0.7 }, l: { smirk: 0.6, smile: 0.3 } }],
    (r, k) => [{ at: 0, u: { breath: 0.8 }, l: { breath: 0.7 }, gaze: 'board' }, { at: 0.5, u: { laugh: 0.6 }, l: { laugh: 0.6 * k }, laugh: 0.4, lids: 0.3, body: { shrug: 0.016 }, do: 'tap' }, { at: j(r, 1.3, 1.6), u: { grin: 0.7 }, l: { grin: 0.8 }, gaze: 'you' }],
  ],
  ownGood: [
    (r, k) => [{ at: 0.05, u: { smile: 0.6 }, l: { smile: 0.95 * k }, body: { slump: -0.008 } }, { at: j(r, 0.6, 0.9), u: { grin: 0.6 }, l: { grin: 0.6 * k }, gaze: 'you', body: { roll: 0.05 } }],
    (r, k) => [{ at: 0.05, u: { brow: 0.5 }, l: { smirk: 0.7 * k } }, { at: 0.5, body: { pitch: 0.08 }, u: { smile: 0.5 }, l: { smirk: 0.6 } }, { at: j(r, 0.85, 1), body: { pitch: -0.03 }, u: { smile: 0.6 }, l: { smile: 0.8 * k } }],
    (_r, k) => [{ at: 0.05, u: { breath: 0.5 }, l: { breath: 0.4 }, gaze: 'board', body: { lean: 0.025 } }, { at: 0.55, u: { smile: 0.7 }, l: { smile: 0.9 * k }, do: 'wriggle' }],
  ],
  // so close: he leans after it, everything stops, and then he comes down like a tent
  ownNear: [
    (r, k) => [{ at: 0, u: { breath: 1 }, l: { breath: 0.9 }, body: { lean: 0.05, breath: 0, roll: 0.05 }, gaze: 'board' }, { at: 0.45, u: { shut: 0.8, pout: 0.3 }, l: { pout: 0.8 }, lids: 1, body: { pitch: 0.2 * k, slump: 0.035 * k, lean: 0.01 }, do: 'flop' }, { at: j(r, 1.3, 1.6), lids: 0, u: { pout: 0.8 }, l: { pout: 0.8 }, body: { slump: 0.028, pitch: 0.08 }, gaze: 'you' }, { at: 2.4, u: { brow: 0.4, smile: 0.3 }, l: { rueful: 0.8 }, body: { slump: 0.01 }, gaze: 'you' }],
    // it cannot be true: looks closer, then at you
    (r, k) => [{ at: 0, u: { breath: 0.9 }, l: { breath: 1 }, body: { lean: 0.05, breath: 0 }, gaze: 'board' }, { at: 0.7, u: { worry: 0.8, breath: 0.2 }, l: { breath: 0.7 }, body: { lean: 0.06, pitch: 0.07 }, do: 'peer' }, { at: j(r, 1.5, 1.8), gaze: 'you', u: { pout: 0.7, breath: 0.2 }, l: { breath: 0.4, pout: 0.4 }, body: { roll: 0.08 * k } }, { at: 2.5, u: { smile: 0.5 }, l: { rueful: 0.7 }, body: { slump: 0.012 } }],
    // wriggles with it as if that would help
    (r, k) => [{ at: 0, u: { breath: 0.8, worry: 0.2 }, l: { breath: 0.7 }, body: { roll: 0.09, lean: 0.03, breath: 0 }, gaze: 'board' }, { at: 0.35, body: { roll: -0.09, lean: 0.04 }, u: { breath: 0.8 }, l: { parted: 0.9 } }, { at: 0.8, u: { concentrate: 0.8 }, l: { wince: 0.9 * k }, lids: 0.6, body: { pitch: 0.1, shrug: 0.022 } }, { at: j(r, 1.6, 1.9), lids: 0, u: { pout: 0.6 }, l: { pout: 0.6 }, body: { slump: 0.022 } }, { at: 2.6, u: { smile: 0.5, brow: 0.2 }, l: { smile: 0.5 }, gaze: 'you' }],
  ],
  ownPoor: [
    (r, k) => [{ at: 0.05, u: { pout: 0.6 * k }, l: { pout: 0.8 * k }, body: { slump: 0.018 } }, { at: j(r, 0.8, 1.1), u: { brow: 0.4 }, l: { rueful: 0.5 }, body: { roll: 0.06, slump: 0.008 }, gaze: 'you' }],
    (_r, k) => [{ at: 0.05, u: { concentrate: 0.6 }, l: { wince: 0.7 * k }, body: { yaw: 0.07, shrug: 0.012 } }, { at: 0.8, u: { pout: 0.4 }, l: { pout: 0.4 }, gaze: 'hand', body: { pitch: 0.05 } }, { at: 1.5, u: { smile: 0.3 }, l: { smile: 0.3 }, gaze: 'board' }],
    (r, k) => [{ at: 0.05, u: { breath: 0.4, brow: 0.2 }, l: { parted: 0.7 * k } }, { at: j(r, 0.6, 0.9), u: { brow: 0.4 }, l: { smirk: 0.5 }, body: { roll: -0.06, slump: 0.01 } }],
  ],
  // a miss: big, and over before you can comfort him
  ownMiss: [
    // sulks, arms' length of it: down in the seat with his lip out; the lip gives way first
    (r, k) => [{ at: 0, u: { breath: 0.6 }, l: { breath: 0.7 }, gaze: 'board' }, { at: 0.35, u: { pout: 0.9 }, l: { pout: 1 }, body: { slump: 0.038 * k, pitch: 0.12, lean: -0.02 }, gaze: 'down', do: 'flop' }, { at: j(r, 1.5, 1.8), gaze: 'you', u: { pout: 0.7 }, l: { pout: 0.8 }, body: { slump: 0.03, pitch: 0.08 } }, { at: 2.3, u: { smile: 0.5, brow: 0.2 }, l: { rueful: 0.9 }, body: { slump: 0.012, pitch: 0.02 }, gaze: 'you' }],
    // screws up his face, one eye open to see whether it really happened
    (r, k) => [{ at: 0, u: { concentrate: 0.7, shut: 0.3 }, l: { wince: 1 }, lids: 0.75, body: { shrug: 0.03 * k, pitch: 0.06, breath: 0 }, gaze: 'board' }, { at: 0.8, u: { brow: 0.8 }, l: { wince: 0.6 }, lids: 0, body: { shrug: 0.012, roll: 0.07 }, gaze: 'board' }, { at: j(r, 1.4, 1.7), u: { laugh: 0.5 }, l: { laugh: 0.45 }, laugh: 0.45, lids: 0.3, body: { pitch: 0.06 }, gaze: 'you' }, { at: 2.5, u: { smile: 0.6 }, l: { smile: 0.7 } }],
    // looks at the finger that did it
    (r, k) => [{ at: 0, u: { breath: 0.7 }, l: { parted: 0.9 }, gaze: 'board' }, { at: 0.6, gaze: 'hand', u: { concentrate: 0.7 }, l: { pout: 0.7 * k }, body: { pitch: 0.1, roll: 0.06 } }, { at: j(r, 1.5, 1.8), gaze: 'you', u: { brow: 0.6 }, l: { rueful: 0.8 }, body: { roll: 0.08, shrug: 0.01 } }, { at: 2.4, u: { smile: 0.6 }, l: { smile: 0.7 } }],
    // no no no, quick small shakes of the head
    (_r, k) => [{ at: 0, u: { breath: 0.8 }, l: { breath: 0.8 }, gaze: 'board', body: { lean: 0.03 } }, { at: 0.4, body: { yaw: 0.12 * k, pitch: 0.05 }, u: { worry: 0.8 }, l: { frown: 0.8 } }, { at: 0.62, body: { yaw: -0.12 * k, pitch: 0.05 }, u: { worry: 0.8 }, l: { frown: 0.8 } }, { at: 0.84, body: { yaw: 0.1 * k, pitch: 0.06 }, u: { worry: 0.8 }, l: { pout: 0.8 } }, { at: 1.1, body: { yaw: 0, slump: 0.026, pitch: 0.06 }, u: { pout: 0.6 }, l: { pout: 0.7 } }, { at: 2, u: { smile: 0.5 }, l: { rueful: 0.7 }, gaze: 'you' }],
  ],
  lostMany: [
    // counts them off with open mouth, then at you, half horrified, half thrilled
    (r, k) => [{ at: 0, u: { breath: 1 }, l: { breath: 1 }, body: { lean: 0.03, breath: 0 }, gaze: 'board' }, { at: 0.8, gaze: 'you', u: { breath: 0.8 * k }, l: { breath: 0.9 }, body: { lean: -0.02, pitch: -0.04 } }, { at: j(r, 1.5, 1.8), u: { laugh: 0.6 }, l: { laugh: 0.6 }, laugh: 0.45, lids: 0.25, body: { slump: 0.02, roll: 0.06 } }, { at: 2.7, u: { smile: 0.6 }, l: { rueful: 0.7 } }],
    // hey! hands open on the table
    (_r, k) => [{ at: 0, u: { breath: 0.8 }, l: { breath: 0.8 }, gaze: 'board' }, { at: 0.5, u: { brow: 0.6, breath: 0.3 }, l: { breath: 0.5, pout: 0.4 }, body: { shrug: 0.02 * k, roll: 0.06 }, do: 'palms', gaze: 'you' }, { at: 1.5, u: { pout: 0.6 }, l: { pout: 0.8 }, body: { roll: 0.08 } }, { at: 2.2, u: { smile: 0.6 }, l: { smile: 0.8 }, gaze: 'you' }],
    (r, k) => [{ at: 0, u: { breath: 0.7 }, l: { parted: 0.9 }, gaze: 'board' }, { at: 0.5, u: { pout: 0.9 }, l: { pout: 1 }, body: { slump: 0.04 * k, pitch: 0.14 }, do: 'flop', gaze: 'down' }, { at: j(r, 1.7, 2), gaze: 'you', u: { pout: 0.5, brow: 0.2 }, l: { rueful: 0.7 }, body: { slump: 0.02 } }, { at: 2.6, u: { concentrate: 0.5 }, l: { smirk: 0.6 }, body: { slump: 0, lean: 0.02 }, gaze: 'board' }],
  ],
  // yours went in: he is as happy as if it were his. Nearly
  yourTwenty: [
    (r, k) => [{ at: 0, u: { breath: 1 }, l: { breath: 1 }, body: { lean: 0.035, breath: 0 }, gaze: 'board' }, { at: 0.6, gaze: 'you', u: { breath: 0.95 * k }, l: { breath: 0.9 }, body: { pitch: -0.05, slump: -0.01 } }, { at: j(r, 1.2, 1.5), u: { grin: 0.8 }, l: { grin: 0.9 }, body: { pitch: 0.05 } }, { at: 2.5, u: { smile: 0.7 }, l: { smile: 0.8 } }],
    // how did you DO that: down to the hole and up again
    (_r, k) => [{ at: 0, u: { breath: 0.9 }, l: { breath: 0.8 }, gaze: 'board' }, { at: 0.5, u: { breath: 0.7, brow: 0.2 }, l: { parted: 1 }, do: 'peer', body: { pitch: 0.06 } }, { at: 1.7, gaze: 'you', u: { breath: 0.6, smile: 0.3 }, l: { laugh: 0.55 * k }, body: { pitch: -0.05 } }, { at: 2.6, u: { smile: 0.8 }, l: { smile: 0.9 } }],
    // shakes his head and laughs
    (r, k) => [{ at: 0, u: { breath: 0.8 }, l: { breath: 0.7 }, gaze: 'board' }, { at: 0.5, u: { shut: 0.4, laugh: 0.5 }, l: { laugh: 0.7 * k }, laugh: 0.6, lids: 0.6, body: { yaw: 0.08, pitch: 0.06 }, do: 'pat' }, { at: 0.9, body: { yaw: -0.08, pitch: 0.05 }, u: { laugh: 0.7 }, l: { laugh: 0.6 }, laugh: 0.5, lids: 0.3 }, { at: j(r, 1.5, 1.8), body: { yaw: 0 }, u: { grin: 0.7 }, l: { grin: 0.8 }, gaze: 'you' }],
    (r) => [{ at: 0, u: { breath: 0.9 }, l: { breath: 0.9 }, gaze: 'board', body: { breath: 0 } }, { at: 0.7, u: { pout: 0.6, brow: 0.3 }, l: { pout: 0.9 }, body: { pitch: 0.1 }, gaze: 'you' }, { at: 1.1, body: { pitch: -0.02 }, u: { pout: 0.5 }, l: { pout: 0.8 } }, { at: 1.45, body: { pitch: 0.09 }, l: { pout: 0.6, smile: 0.2 }, u: { smile: 0.4 } }, { at: j(r, 1.9, 2.2), body: { pitch: 0 }, u: { grin: 0.7 }, l: { grin: 0.8 } }],
  ],
  yourTake: [
    (r, k) => [{ at: 0, u: { breath: 0.8 }, l: { breath: 0.8 }, body: { roll: 0.05 }, gaze: 'board' }, { at: 0.55, gaze: 'you', u: { breath: 0.5, pout: 0.4 }, l: { pout: 0.8 * k } }, { at: j(r, 1.2, 1.5), u: { smile: 0.6 }, l: { smirk: 0.5, smile: 0.4 }, body: { roll: -0.04 } }],
    // follows the disc over the edge with his whole head
    (r, k) => [{ at: 0, u: { breath: 0.9 }, l: { breath: 0.7 }, body: { yaw: 0.12, roll: 0.06, lean: 0.03 }, gaze: 'board' }, { at: 0.7, u: { worry: 0.6 }, l: { wince: 0.7 * k }, body: { yaw: 0.04 } }, { at: j(r, 1.3, 1.6), gaze: 'you', u: { smile: 0.5, brow: 0.3 }, l: { rueful: 0.7 } }],
    (_r, k) => [{ at: 0, u: { breath: 0.7 }, l: { parted: 0.8 }, gaze: 'board' }, { at: 0.5, u: { concentrate: 0.7 }, l: { pout: 0.7 * k }, body: { slump: 0.016, pitch: 0.06 } }, { at: 1.3, u: { concentrate: 0.4, smile: 0.3 }, l: { smirk: 0.7 }, body: { lean: 0.02 }, gaze: 'you' }],
  ],
  yourGood: [
    (_r, k) => [{ at: 0.1, u: { breath: 0.5 * k }, l: { parted: 0.6 * k }, gaze: 'board' }, { at: 0.7, u: { smile: 0.4 }, l: { smile: 0.5 * k }, gaze: 'you' }],
    (_r, k) => [{ at: 0.1, u: { concentrate: 0.5 * k }, l: { smirk: 0.3, pout: 0.2 }, body: { lean: 0.025 }, gaze: 'board' }, { at: 1, u: { brow: 0.4 }, l: { smirk: 0.4 }, body: { roll: 0.05 } }],
    (_r, k) => [{ at: 0.1, u: { pout: 0.4 }, l: { pout: 0.6 * k }, body: { pitch: 0.06 } }, { at: 0.6, body: { pitch: -0.02 }, u: { smile: 0.4 }, l: { smile: 0.5 } }],
  ],
  // breath held, and then the relief is too big to hide
  yourNear: [
    (r, k) => [{ at: 0, u: { breath: 1 }, l: { breath: 0.9 }, body: { breath: 0, lean: 0.04 }, gaze: 'board' }, { at: 0.55, u: { shut: 0.6, smile: 0.3 }, l: { parted: 0.4, smile: 0.4 }, lids: 0.95, body: { slump: 0.03 * k, pitch: 0.06 } }, { at: 1.1, lids: 0, u: { grin: 0.7 }, l: { grin: 0.7 }, gaze: 'you', body: { slump: 0.01 } }, { at: j(r, 1.9, 2.2), u: { smile: 0.5, brow: 0.2 }, l: { rueful: 0.6 } }],
    (_r, k) => [{ at: 0, u: { breath: 0.9 }, l: { wince: 1 }, body: { shrug: 0.026 * k, breath: 0 }, gaze: 'board' }, { at: 0.7, u: { breath: 0.4, brow: 0.3 }, l: { breath: 0.6 }, gaze: 'you', body: { shrug: 0.004 } }, { at: 1.4, u: { laugh: 0.4 }, l: { laugh: 0.4 }, laugh: 0.35, lids: 0.2 }, { at: 2.2, u: { smile: 0.6 }, l: { smile: 0.6 } }],
    (_r, k) => [{ at: 0, u: { breath: 0.9, worry: 0.2 }, l: { breath: 0.8 }, gaze: 'board', body: { roll: 0.07, breath: 0 } }, { at: 0.65, u: { worry: 0.9 }, l: { frown: 0.6 * k }, gaze: 'you', body: { roll: 0.08 } }, { at: 1.5, u: { smile: 0.5 }, l: { smile: 0.55 } }],
  ],
  yourMiss: [
    // bites back a grin, and it gets out all the same
    (r, k) => [{ at: 0.05, u: { breath: 0.7 }, l: { parted: 0.8 }, gaze: 'board' }, { at: 0.5, u: { concentrate: 0.3, smile: 0.3 }, l: { rueful: 0.9 }, body: { pitch: 0.08, shrug: 0.012 }, gaze: 'down' }, { at: j(r, 1.1, 1.4), u: { laugh: 0.6 }, l: { laugh: 0.5 * k }, laugh: 0.45, lids: 0.35, body: { roll: 0.06, pitch: 0.02 }, gaze: 'you' }, { at: 2.2, u: { smile: 0.6 }, l: { smile: 0.7 } }],
    // means it kindly
    (r, k) => [{ at: 0.05, u: { breath: 0.8 }, l: { wince: 0.9 * k }, gaze: 'board' }, { at: 0.6, u: { worry: 0.8 }, l: { frown: 0.5 }, gaze: 'you', body: { roll: 0.09 } }, { at: j(r, 1.3, 1.6), u: { smile: 0.5 }, l: { smile: 0.65 } }],
    // my turn, my turn
    (_r, k) => [{ at: 0.05, u: { breath: 0.8 }, l: { breath: 0.6 }, gaze: 'board' }, { at: 0.5, u: { grin: 0.7 }, l: { smile: 0.9 * k }, do: 'wriggle', body: { lean: 0.03 } }, { at: 1.4, u: { concentrate: 0.4 }, l: { smirk: 0.7 }, gaze: 'board' }],
  ],
  roundWon: [
    (r, k) => [{ at: 0, u: { breath: 0.8 }, l: { breath: 0.8 }, gaze: 'board' }, { at: 0.35, u: { laugh: 0.8 }, l: { laugh: 0.85 * k }, laugh: 0.4, lids: 0.2, do: 'bounce', body: { pitch: -0.06, slump: -0.014 }, gaze: 'you' }, { at: j(r, 1.5, 1.8), u: { grin: 0.8 }, l: { grin: 0.95 }, body: { roll: 0.06 } }, { at: 2.6, u: { smile: 0.6 }, l: { smile: 0.7 }, gaze: 'board' }],
    (r, k) => [{ at: 0, u: { grin: 0.6 }, l: { grin: 0.8 * k }, gaze: 'you', do: 'tap', body: { shrug: 0.012 } }, { at: 0.8, body: { pitch: 0.1 }, u: { smile: 0.7 }, l: { smirk: 0.8 } }, { at: 1.2, body: { pitch: -0.05, slump: -0.015 }, u: { smile: 0.6, brow: 0.2 }, l: { smirk: 0.7, smile: 0.2 } }, { at: j(r, 2, 2.3), u: { smile: 0.5 }, l: { smile: 0.6 }, gaze: 'board' }],
    (r, k) => [{ at: 0, u: { breath: 0.9 }, l: { breath: 0.7 }, gaze: 'you', body: { slump: -0.01 } }, { at: 0.5, u: { laugh: 0.7 }, l: { laugh: 0.6 * k }, laugh: 0.7, lids: 0.5, body: { pitch: 0.12, shrug: 0.02 }, gaze: 'down' }, { at: j(r, 1.6, 1.9), u: { grin: 0.8 }, l: { grin: 0.9 }, lids: 0, gaze: 'you', do: 'wriggle' }],
  ],
  roundLost: [
    // down goes the head; up again it already has a plan
    (r, k) => [{ at: 0, u: { pout: 0.8 }, l: { pout: 0.95 * k }, body: { slump: 0.036 * k, pitch: 0.13 }, do: 'flop', gaze: 'down' }, { at: j(r, 1.1, 1.4), gaze: 'you', u: { pout: 0.6 }, l: { pout: 0.7 }, body: { slump: 0.026, pitch: 0.05 } }, { at: 2, u: { concentrate: 0.4, smile: 0.3 }, l: { smirk: 0.8 }, body: { slump: -0.006, lean: 0.02 }, gaze: 'you' }, { at: 2.7, u: { smile: 0.4 }, l: { smile: 0.5 }, gaze: 'board' }],
    (r, k) => [{ at: 0, u: { breath: 0.6 }, l: { parted: 0.7 }, gaze: 'board' }, { at: 0.4, u: { brow: 0.6 }, l: { pout: 0.8 * k }, do: 'palms', body: { roll: 0.08, shrug: 0.012 }, gaze: 'you' }, { at: j(r, 1.5, 1.8), u: { smile: 0.6 }, l: { rueful: 0.9 }, gaze: 'you' }],
    (_r, k) => [{ at: 0, u: { concentrate: 0.6 }, l: { wince: 0.8 * k }, body: { shrug: 0.022 }, gaze: 'board' }, { at: 0.7, u: { pout: 0.5 }, l: { pout: 0.6 }, body: { slump: 0.02, roll: -0.06 } }, { at: 1.5, u: { smile: 0.6 }, l: { smile: 0.7 }, gaze: 'you', body: { slump: 0 } }],
  ],
  // looks up from the count: again!
  afterWon: [
    () => [{ at: 0.1, u: { grin: 0.8 }, l: { grin: 0.9 }, gaze: 'you', do: 'wriggle' }, { at: 1.2, u: { smile: 0.6 }, l: { smile: 0.7 }, body: { lean: 0.02 }, gaze: 'board' }],
    () => [{ at: 0.1, u: { smile: 0.6, brow: 0.2 }, l: { smirk: 0.9 }, body: { slump: -0.014, pitch: -0.04 }, gaze: 'you' }, { at: 1.3, u: { smile: 0.5 }, l: { smile: 0.6 }, gaze: 'board' }],
  ],
  afterLost: [
    () => [{ at: 0.1, u: { concentrate: 0.6 }, l: { smirk: 0.7 }, body: { lean: 0.03, pitch: 0.05 }, gaze: 'you' }, { at: 1, u: { concentrate: 0.6 }, l: { pout: 0.3, smirk: 0.2 }, gaze: 'board', do: 'peer' }],
    () => [{ at: 0.1, u: { smile: 0.5 }, l: { rueful: 0.8 }, gaze: 'you', body: { roll: 0.06 } }, { at: 0.9, body: { slump: -0.01 }, u: { smile: 0.5 }, l: { smile: 0.6 } }, { at: 1.5, u: { concentrate: 0.4 }, l: { smile: 0.2 }, gaze: 'board' }],
  ],
  matchWon: [
    // cannot believe it, looks at you, believes it, and the chair suffers
    () => [{ at: 0, u: { breath: 1 }, l: { breath: 1 }, body: { breath: 0 }, gaze: 'board' }, { at: 0.55, gaze: 'you', u: { breath: 0.9 }, l: { laugh: 0.6, breath: 0.3 }, body: { slump: -0.014 } }, { at: 0.95, u: { laugh: 0.9 }, l: { laugh: 1 }, laugh: 0.6, lids: 0.25, body: { pitch: -0.08 }, do: 'bounce' }, { at: 2.5, u: { grin: 0.95 }, l: { grin: 1 }, body: { roll: 0.07 }, gaze: 'you' }, { at: 3.6, body: { pitch: 0.1 }, u: { smile: 0.8 }, l: { smile: 1 } }, { at: 4.1, body: { pitch: 0 }, u: { smile: 0.7 }, l: { smile: 0.9 } }],
    () => [{ at: 0, u: { laugh: 0.7 }, l: { laugh: 0.7 }, laugh: 0.9, lids: 0.6, body: { pitch: 0.14, shrug: 0.024 }, gaze: 'down' }, { at: 1.2, u: { grin: 1 }, l: { grin: 1 }, lids: 0, body: { pitch: -0.06, slump: -0.016 }, gaze: 'you', do: 'bounce' }, { at: 2.7, u: { grin: 0.8 }, l: { grin: 0.8 }, body: { roll: -0.06 } }, { at: 3.7, u: { smile: 0.7 }, l: { smile: 0.9 }, gaze: 'you' }],
    // tries to be a grown-up about it: a nod, very serious, for as long as it lasts
    () => [{ at: 0, u: { breath: 0.8 }, l: { breath: 0.7 }, gaze: 'board' }, { at: 0.6, u: { concentrate: 0.4 }, l: { rueful: 0.9 }, body: { slump: -0.018 }, gaze: 'you' }, { at: 1, body: { pitch: 0.13, slump: -0.012 }, u: { concentrate: 0.3 }, l: { rueful: 0.9 }, do: 'pat' }, { at: 1.5, body: { pitch: -0.02, slump: -0.016 }, u: { smile: 0.4 }, l: { rueful: 0.8 } }, { at: 2, u: { laugh: 0.9 }, l: { laugh: 0.9 }, laugh: 0.7, lids: 0.35, body: { pitch: 0.04, shrug: 0.018 } }, { at: 3.4, u: { grin: 0.8 }, l: { grin: 0.9 }, gaze: 'you' }],
  ],
  matchLost: [
    // a sigh, chin down, and then he wants to know: again?
    () => [{ at: 0, u: { pout: 0.8 }, l: { pout: 1 }, body: { slump: 0.036, pitch: 0.14, shrug: -0.006 }, gaze: 'down', do: 'flop' }, { at: 1.4, gaze: 'you', u: { pout: 0.5, brow: 0.2 }, l: { pout: 0.6 }, body: { slump: 0.026, pitch: 0.03 } }, { at: 2.2, u: { smile: 0.6 }, l: { rueful: 0.9 }, body: { slump: 0.006 } }, { at: 3, u: { grin: 0.7 }, l: { grin: 0.8 }, body: { slump: -0.01, lean: 0.03 }, gaze: 'you' }],
    // that was so good that losing hardly counts
    () => [{ at: 0, u: { breath: 0.9 }, l: { breath: 0.9 }, gaze: 'board' }, { at: 0.7, gaze: 'you', u: { breath: 0.6, smile: 0.3 }, l: { laugh: 0.6 }, body: { pitch: -0.04 }, do: 'pat' }, { at: 1.6, body: { pitch: 0.12 }, u: { smile: 0.7 }, l: { smile: 0.95 } }, { at: 2.1, body: { pitch: 0 }, u: { grin: 0.7 }, l: { grin: 0.8 } }, { at: 3.4, u: { smile: 0.6 }, l: { smile: 0.7 } }],
    () => [{ at: 0, u: { worry: 0.7, breath: 0.3 }, l: { wince: 0.8 }, body: { shrug: 0.022, slump: 0.01 }, gaze: 'board' }, { at: 0.8, u: { brow: 0.6 }, l: { pout: 0.8 }, do: 'palms', gaze: 'you', body: { roll: 0.08 } }, { at: 2, u: { laugh: 0.5 }, l: { laugh: 0.5 }, laugh: 0.4, lids: 0.2 }, { at: 3, u: { smile: 0.7 }, l: { smile: 0.85 }, gaze: 'you' }],
  ],
  ordinary: [
    () => [{ at: 0.15, l: { smirk: 0.35 }, u: { concentrate: 0.2 } }, { at: 0.9, l: { smile: 0.3 }, body: { roll: 0.05 } }],
    () => [{ at: 0.15, u: { brow: 0.35 }, l: { pout: 0.3 }, body: { roll: -0.06 } }],
    () => [{ at: 0.2, u: { breath: 0.3 }, l: { parted: 0.4 }, body: { lean: 0.02 }, gaze: 'board' }, { at: 1, l: { smile: 0.25 } }],
    () => [{ at: 0.15, l: { smile: 0.45 }, u: { smile: 0.3 }, gaze: 'you' }],
  ],
  // the six reactions a player can send
  nice: [
    () => [{ at: 0, u: { grin: 0.8 }, l: { grin: 0.9 }, gaze: 'you' }, { at: 0.2, body: { pitch: 0.16 }, u: { grin: 0.8 }, l: { grin: 0.9 } }, { at: 0.5, body: { pitch: -0.04 }, u: { grin: 0.8 }, l: { grin: 0.9 } }, { at: 0.8, body: { pitch: 0.12 }, u: { grin: 0.7 }, l: { grin: 0.8 } }, { at: 1.15, body: { pitch: 0 }, u: { smile: 0.7 }, l: { smile: 0.85 } }],
    () => [{ at: 0, u: { breath: 0.7 }, l: { breath: 0.7 }, gaze: 'you' }, { at: 0.45, u: { laugh: 0.6 }, l: { laugh: 0.6 }, body: { pitch: -0.05 }, do: 'pat' }, { at: 1.3, u: { smile: 0.7 }, l: { smile: 0.9 } }],
    () => [{ at: 0, u: { smile: 0.6, brow: 0.2 }, l: { smirk: 0.9 }, body: { roll: 0.08 }, gaze: 'you' }, { at: 0.6, u: { grin: 0.8 }, l: { grin: 0.9 }, body: { pitch: 0.09, roll: 0.04 } }, { at: 1.4, u: { smile: 0.7 }, l: { smile: 0.8 } }],
  ],
  wow: [
    () => [{ at: 0, u: { breath: 1 }, l: { breath: 1 }, body: { lean: 0.03, pitch: -0.05, breath: 0 }, gaze: 'board' }, { at: 0.6, gaze: 'you', u: { breath: 1 }, l: { breath: 1 }, body: { lean: 0 } }, { at: 1.2, u: { laugh: 0.8 }, l: { laugh: 0.8 }, laugh: 0.4, lids: 0.15 }, { at: 2.2, u: { grin: 0.7 }, l: { grin: 0.8 } }],
    () => [{ at: 0, u: { breath: 1 }, l: { breath: 0.9 }, body: { slump: -0.018, breath: 0 }, gaze: 'you' }, { at: 0.7, body: { yaw: 0.08, pitch: 0.04 }, u: { breath: 0.6, brow: 0.2 }, l: { laugh: 0.5 }, do: 'wriggle' }, { at: 1.1, body: { yaw: -0.08, pitch: 0.03 }, u: { grin: 0.7 }, l: { grin: 0.8 } }, { at: 1.8, body: { yaw: 0 }, u: { smile: 0.8 }, l: { smile: 0.9 } }],
    () => [{ at: 0, u: { breath: 0.9 }, l: { breath: 1 }, gaze: 'board' }, { at: 0.5, do: 'peer', u: { breath: 0.8 }, l: { parted: 1 } }, { at: 1.6, gaze: 'you', u: { grin: 0.9 }, l: { grin: 1 }, body: { pitch: -0.04 } }],
  ],
  oops: [
    () => [{ at: 0, u: { worry: 0.8 }, l: { wince: 1 }, body: { shrug: 0.032, pitch: 0.05 }, gaze: 'you' }, { at: 0.8, u: { breath: 0.4, brow: 0.3 }, l: { rueful: 0.8 }, body: { roll: 0.08, shrug: 0.01 } }, { at: 1.5, u: { laugh: 0.5 }, l: { laugh: 0.4 }, laugh: 0.35, lids: 0.2 }],
    () => [{ at: 0, u: { shut: 0.8, concentrate: 0.4 }, l: { wince: 0.9 }, lids: 1, body: { pitch: 0.12, shrug: 0.02 } }, { at: 0.75, lids: 0, u: { brow: 0.8 }, l: { wince: 0.5 }, body: { roll: 0.07 }, gaze: 'you' }, { at: 1.4, u: { smile: 0.5 }, l: { rueful: 0.8 } }],
    () => [{ at: 0, u: { breath: 0.8 }, l: { breath: 0.7 }, body: { shrug: 0.018 }, gaze: 'you', do: 'palms' }, { at: 0.9, u: { pout: 0.6 }, l: { pout: 0.8 }, body: { roll: 0.07 } }, { at: 1.6, u: { smile: 0.6 }, l: { smile: 0.7 } }],
  ],
  thinking: [
    () => [{ at: 0, u: { brow: 0.7 }, l: { smirk: 0.5, pout: 0.2 }, body: { roll: 0.1 }, gaze: 'away' }, { at: 1.3, u: { concentrate: 0.7 }, l: { pout: 0.4 }, body: { lean: 0.03 }, gaze: 'board' }],
    () => [{ at: 0, u: { concentrate: 0.9 }, l: { pout: 0.6 }, body: { pitch: 0.06, lean: 0.03 }, gaze: 'board', do: 'peer' }, { at: 1.8, u: { brow: 0.6 }, l: { smirk: 0.6 }, body: { roll: 0.06 }, gaze: 'away' }],
    () => [{ at: 0, u: { concentrate: 0.6 }, l: { smirk: 0.4, down: 0.3 }, body: { roll: -0.09, yaw: 0.06 }, gaze: 'board', do: 'tap' }, { at: 1.5, u: { breath: 0.6 }, l: { smile: 0.6 }, body: { roll: 0, slump: -0.01 }, gaze: 'you' }],
  ],
  // giggles: they come up in him, bend him over the table and start again just when they are over
  laugh: [
    () => [{ at: 0, l: { rueful: 0.9 }, u: { smile: 0.6 }, gaze: 'you' }, { at: 0.3, u: { laugh: 0.9 }, l: { laugh: 0.95 }, laugh: 1, lids: 0.6, body: { pitch: 0.16, lean: 0.03, shrug: 0.022 }, gaze: 'down' }, { at: 1.4, laugh: 1, u: { laugh: 0.9 }, l: { laugh: 0.9 }, lids: 0.45, body: { pitch: -0.1, roll: 0.06, shrug: 0.01 }, gaze: 'you' }, { at: 2.3, u: { grin: 0.8 }, l: { grin: 0.8 }, laugh: 0.15, lids: 0.1, body: { pitch: 0 }, gaze: 'you' }, { at: 2.8, u: { laugh: 0.7 }, l: { laugh: 0.65 }, laugh: 0.6, lids: 0.5, body: { pitch: 0.09, shrug: 0.016 } }, { at: 3.7, u: { smile: 0.8 }, l: { smile: 1 }, lids: 0, gaze: 'you' }],
    () => [{ at: 0, u: { breath: 0.7 }, l: { breath: 0.6 }, gaze: 'you' }, { at: 0.35, u: { laugh: 0.95 }, l: { laugh: 1 }, laugh: 1, lids: 0.4, body: { pitch: -0.12, lean: -0.02, roll: -0.05 }, do: 'bounce', gaze: 'you' }, { at: 1.6, laugh: 0.8, body: { pitch: 0.12, lean: 0.02, shrug: 0.02 }, u: { laugh: 0.8 }, l: { laugh: 0.75 }, lids: 0.7, gaze: 'down' }, { at: 2.7, u: { grin: 0.9 }, l: { grin: 1 }, lids: 0.1, gaze: 'you' }],
    () => [{ at: 0, l: { smirk: 1 }, u: { smile: 0.6 }, gaze: 'down' }, { at: 0.45, u: { shut: 0.3, laugh: 0.6 }, l: { rueful: 0.5, grin: 0.4 }, laugh: 0.6, lids: 0.7, body: { pitch: 0.1, shrug: 0.026 }, gaze: 'down' }, { at: 1.1, u: { laugh: 0.95 }, l: { laugh: 0.95 }, laugh: 1, lids: 0.45, body: { roll: 0.09, pitch: -0.06 }, do: 'pat', gaze: 'you' }, { at: 2.4, u: { grin: 0.8 }, l: { grin: 0.9 }, laugh: 0.2, lids: 0.1, body: { yaw: -0.05 } }],
  ],
  gg: [
    () => [{ at: 0, u: { grin: 0.9 }, l: { grin: 1 }, gaze: 'you' }, { at: 0.25, body: { pitch: 0.18 }, u: { grin: 0.8 }, l: { grin: 0.9 } }, { at: 0.75, body: { pitch: -0.03 }, u: { grin: 0.8 }, l: { grin: 0.9 }, do: 'bounce' }, { at: 1.8, u: { smile: 0.7 }, l: { smile: 0.9 } }],
    () => [{ at: 0, u: { smile: 0.8 }, l: { smile: 1 }, gaze: 'you' }, { at: 0.4, do: 'pat', body: { pitch: 0.13, roll: 0.06 }, u: { smile: 0.8 }, l: { smile: 1 } }, { at: 1.1, u: { grin: 0.8 }, l: { grin: 0.9 }, body: { pitch: -0.02 } }],
    // the grown-up nod, and then the gap in his teeth
    () => [{ at: 0, u: { concentrate: 0.3, pout: 0.2 }, l: { pout: 0.7 }, gaze: 'you' }, { at: 0.25, body: { pitch: 0.16 }, u: { pout: 0.4 }, l: { pout: 0.7 } }, { at: 0.8, body: { pitch: -0.02 }, u: { grin: 0.9 }, l: { grin: 1 } }, { at: 1.8, u: { smile: 0.7 }, l: { smile: 0.85 } }],
  ],
};

const MOODS: Record<Mood, MoodLook> = {
  waiting: { u: { smile: 0.14, breath: 0.06 }, l: { smile: 0.26 } }, aiming: { u: { concentrate: 0.62 }, l: { smirk: 0.28, pout: 0.24 }, body: { breath: 0.5 } } /* lips pressed to one side: this is hard work */, watching: { u: { breath: 0.34 }, l: { parted: 0.42 }, body: { lean: 0.02 } } /* mouth open */,
  happy: { u: { grin: 0.5 }, l: { grin: 0.6 }, body: { pitch: -0.03, slump: -0.006 } }, gutted: { u: { pout: 0.3 }, l: { pout: 0.35 }, body: { slump: 0.018, pitch: 0.04 } }, thinking: { u: { concentrate: 0.4, brow: 0.3 }, l: { smirk: 0.4 }, body: { roll: 0.07 } },
};

const flatR = lie(0.24, 0.545, 0.1, SHAPES.flat), flatL = lie(0.245, 0.54, 0.12, SHAPES.flat), apartR = lie(0.235, 0.55, 0.14, SHAPES.drape), apartL = lie(0.24, 0.545, 0.17, SHAPES.relaxed), tapR = lie(0.22, 0.548, 0.16, SHAPES.drape);
const openR = free([0.25, TABLE_TOP + 0.022, 0.54], [0.14, 0.05, -0.99], [0.5, -0.86, 0], SHAPES.offer), foldR = lie(0.092, 0.545, 0.3, SHAPES.over, [0.6, -0.75, 0.45]), foldL = lie(0.066, 0.54, 0.3, SHAPES.relaxed, [0.6, -0.75, 0.45]);
const never = (n: string): Move => ({ ...MOVES[n]!, often: 0 });
/** What he does while he waits, which is hard: he drums faster than anybody, bounces, wriggles, and lies almost on the table to see better. */
const HABITS: Record<string, Move> = {
  loosen: never('loosen'), sigh: never('sigh'),
  drum: { len: 3.6, often: 1.2, keys: [{ at: 0, r: tapR, l: apartL, body: { roll: 0.05 } }, { at: 0.4, drum: 1 }, { at: 1.3, drum: 0, body: { roll: -0.05, yaw: 0.05 } }, { at: 1.6, drum: 1 }, { at: 2.7, drum: 0, body: {} }] },
  // nose nearly on the rail, one eye along the line, then from the other side
  sight: { len: 5.4, often: 1.6, pace: 6, keys: [{ at: 0, r: flatR, l: flatL, body: { z: -0.06, y: -0.07, x: 0.04, roll: 0.12 }, look: [0.05, 0, 0.1] }, { at: 1.1, body: { z: -0.08, y: -0.11, x: 0.08, roll: 0.2, turn: -0.08 }, look: [0, 0, 0] }, { at: 2.3, body: { z: -0.08, y: -0.1, x: -0.08, roll: -0.18, turn: 0.08 }, look: [-0.05, 0, -0.1] }, { at: 3.6, body: { z: -0.02, y: 0.004 } }, { at: 4.3, body: {}, r: apartR, l: apartL }] },
  // what is that over there? And there?
  around: { len: 4.8, often: 1.3, keys: [{ at: 0, r: apartR, l: apartL, body: { yaw: 0.46, turn: 0.2, x: 0.02, y: 0.008 }, look: [1.6, 0.4, -0.6] }, { at: 1.4, body: { yaw: -0.4, turn: -0.18, x: -0.02, y: 0.008 }, look: [-1.5, 0.35, -0.7] }, { at: 3, body: { roll: 0.08 } }, { at: 3.8, body: {} }] },
  // sits on his hands' behalf: up and down, up and down
  bob: { len: 3.4, often: 1.3, keys: [{ at: 0, r: flatR, l: flatL, body: { y: 0.004 } }, { at: 0.3, bounce: 0.011 }, { at: 1.4, bounce: 0, body: { roll: 0.07 } }, { at: 1.9, bounce: 0.011, body: { roll: -0.05 } }, { at: 2.8, bounce: 0, body: {} }] },
  // from one cheek to the other: is it my turn yet
  fidget: { len: 4, often: 1.2, keys: [{ at: 0, r: apartR, l: apartL, body: { x: 0.045, roll: 0.1 } }, { at: 0.8, body: { x: -0.045, roll: -0.1 } }, { at: 1.6, body: { x: 0.035, roll: 0.06, shrug: 0.016 } }, { at: 2.4, body: { z: -0.03, y: -0.02, pitch: 0.04 } }, { at: 3.2, body: {} }] },

  // ---- gestures
  bounce: { len: 2.1, often: 0, keys: [{ at: 0, r: flatR, l: flatL, bounce: 0.02 }, { at: 1.3, bounce: 0.009 }, { at: 1.75, bounce: 0 }] },
  wriggle: { len: 1.7, often: 0, keys: [{ at: 0, r: apartR, l: apartL, body: { x: 0.02, roll: 0.09, shrug: 0.02 } }, { at: 0.35, body: { x: -0.02, roll: -0.09, shrug: 0.022 } }, { at: 0.7, body: { x: 0.016, roll: 0.07, shrug: 0.018 } }, { at: 1.05, body: {} }] },
  // everything goes out of him: down in the seat, hands slid out over the table
  flop: { len: 2.4, often: 0, pace: 6, keys: [{ at: 0, r: flatR, l: flatL, body: { y: -0.045, z: -0.01, shrug: -0.008 } }, { at: 1.5, body: { y: -0.02 } }, { at: 1.95, body: {}, r: apartR, l: apartL }] },
  peer: { len: 1.9, often: 0, keys: [{ at: 0, r: flatR, l: flatL, body: { z: -0.07, y: -0.055 } }, { at: 1.3, body: {} }] },
  tap: { len: 1.7, often: 0, keys: [{ at: 0, r: tapR, l: apartL }, { at: 0.25, drum: 0.9 }, { at: 1.2, drum: 0 }] },
  pat: { len: 1.7, often: 0, keys: [{ at: 0, r: tapR, l: apartL }, { at: 0.3, pat: 3 }] },
  palms: { len: 2.5, often: 0, pace: 7, keys: [{ at: 0, r: apartR, l: apartL } /* folded hands come apart before they turn over */, { at: 0.35, r: openR, l: openR }, { at: 1.8, r: apartR, l: apartL }] },
  fold: { len: 3, often: 0, pace: 5.5, keys: [{ at: 0, r: foldR, l: foldL }] },
};

export const MILO: Character = {
  ...RAY, id: 'milo', name: 'Milo', ownSmile: true, file: 'milo', dir: 'milo/',
  face: { open: 0.78, droop: 1.35, eyes: [698.5, 465.6, 495], mouth: [582, 722], split: [545, 635], tile: [0.2294521, 0.2568493, 0.5410959], lids: [0.27, 2.3, 0.3] },
  colors: { twill: 0.05, haircard: 0x3f2c22, lash: 0x1d130d, neckband: 0x26345c, sheen: [0.2, 0.3, 0.16], hairRough: 0.85, hairShine: 0.12, teeth: 0xc2b59f, mouth: 0x6e2c26 }, arms: { hair: 0, veins: 0, muscle: 0.12, size: [0.88, 0.76] },
  hair: { give: 0.42, pace: 13, fall: 0.02, shine: { pale: 0.012, deep: 0.45, root: 0.45 } }, build: { hipH: 0.072, cheek: 0.085, seatUp: 0.13, head: [-0.06, 0.065], reach: 0.444, hem: 0.41, joint: 0.011, follow: [0.6, 0.05] }, shirt: null,
  rests: { folded: { r: foldR, l: foldL }, apart: { r: apartR, l: apartL }, brace: { r: lie(0.265, 0.54, 0.08, SHAPES.drape, [0.7, -0.75, 0.3]), l: lie(0.27, 0.535, 0.08, SHAPES.flat, [0.7, -0.75, 0.3]) }, open: { r: openR, l: openR } },
  scripts: SCRIPTS, moods: MOODS, moves: HABITS, tense: { u: { breath: 0.5, brow: 0.2, worry: 0.15 }, l: { breath: 0.75 } },
};
