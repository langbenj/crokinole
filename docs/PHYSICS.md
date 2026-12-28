# Physics

Purpose-built simulation of 32 x 10 mm wooden pucks, in `packages/shared/src/physics.ts` (`friction.ts` and `dmath.ts` beside it). Every tunable is in the `PHYS` block with its unit and reason. No material constant was measured on a real board: values marked "assumed" are engineering estimates.

## Model

- **Motion.** Between contacts a disc moves in a straight line with friction found by the midpoint rule. Base step 1/480 s. Inside each step the exact moment of the next contact is solved (closed form, then Newton on the decelerating path), everything is moved to that moment, the collision is resolved, and the rest of the step continues. Coming to rest is also an event.
- **Spin.** Coulomb friction is integrated over a bearing ring of 7 to 14.5 mm, giving coupled force and torque from a 512-entry table (Farkas et al., PRL 90, 248302, 2003). A spinning disc slides further, and slide and spin stop together.
- **Disc on disc.** Restitution 0.90 at a crawl, 0.83 at 1.5 m/s, 0.79 at 4.5 m/s. Friction 0.18 with stick or slip, including spin, so cuts throw and spin transfers.
- **Several contacts at once.** The fastest-closing contact is resolved first and hands its momentum on, which gives Newton's cradle. Contacts closing equally fast are solved together. Discs are ordered by distance from the shot, so ids and board order cannot matter.
- **Pegs.** Rubber: restitution 0.70 falling to 0.60, friction 0.6.
- **The 20 hole.** The disc becomes a tilting body (height and two tilts besides its flat motion) touching the lip, the hole floor and the wood at up to 12 points, in fine substeps that end on each blow. Tipping, dropping, catching on the far lip, lip-outs and rattling come from this geometry. A blow against the lip is a stiff spring, not a perfectly hard stop (0.6 ms, assumed), so a fast disc rides over with a small hop.
- **Edge.** The disc falls when its centre leaves the surface, then bounces and settles in the ditch. This part is for show and cannot touch play.
- **Determinism.** Inputs are rounded to 1e-6, and only + - * / and square root are used, with our own sine, cosine, power and arctangent.

### When does a disc tip into the hole?
The brief says "when the centre passes the edge". The geometry says otherwise: a 32 mm disc over a 34.9 mm hole is still held at the two points where its rim crosses the lip. It tips only when its centre is within **8.9 mm** of the hole's centre (lip at 17.5 mm). The simulation follows the geometry. The figure depends on how rounded the edges are taken to be: 7.0 mm for razor-sharp edges, 8.9 mm with the 0.45 mm rounding used here on lip and disc, 10.5 mm if the disc only bears out to 14.5 mm. A disc can therefore rest with its centre a little inside the lip, and scores 15.

## Evidence

**Step size.** Furthest any disc ends from the same shot at 1/7680 s; 250 random shots per row, resting positions rounded to 0.01 mm.

| Discs on board | median | 90 % | 95 % | shots off by over 1 mm or with another outcome |
|---|---|---|---|---|
| 0 | 0 | 0 | 0 | 0 |
| 1 | 0 | 0 | 0 | 3 |
| 4 | 0 | 0 | 0.01 mm | 0 |
| 8 | 0 | 0.01 mm | 0.01 mm | 1 |
| 15 | 0 | 0.01 mm | 0.01 mm | 2 |

Shots over the hole are the sensitive ones: of 800 aimed at it, 5 changed between sunk and not sunk against 1/3840 s; the rest that stayed up differed by 0.42 mm (median) and 3.2 mm (95 %). At 1.7 m/s the 95 % figure is 12 mm. The step is the same on every machine, so this is a limit of accuracy, not of agreement.

**Fastest speed at the hole that still sinks**

| Off centre, mm | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
|---|---|---|---|---|---|---|---|---|---|
| m/s | 0.88 | 0.74 | 0.64 | 0.40 | 0.30 | 0.28 | 0.28 | 0.26 | 0.18 |

**Open 20 from the shooting line**, percent sunk of 600, by speed aimed for:

| Error (aim, power) | 1.15 | 1.20 | 1.25 | 1.30 | 1.35 | 1.40 m/s |
|---|---|---|---|---|---|---|
| none | 100 | 100 | 100 | 100 | 100 | 100 |
| 0.3 deg, 2 % | 78 | 95 | 90 | 77 | 60 | 35 |
| **0.6 deg, 4 % (skilled)** | 58 | **67** | 59 | 46 | 33 | 20 |
| 1.0 deg, 6 % | 37 | 44 | 39 | 32 | 21 | 13 |
| 1.6 deg, 12 % | 19 | 19 | 18 | 17 | 14 | 11 |

**Takeout**, skilled error, one opposing disc on the centre line 15 cm from the middle: hit 100 %; knocked off the board 59 % at 1.8 m/s, 100 % at 2.4, 99 % at 3.2. The shooting disc stayed on the board every time.

**Spin**: at 0.8 m/s a disc slides 148 mm without spin, 154 at 20 rad/s, 173 at 40, 251 at 80.

**Speed**: crowded and hole shots together, median 0.4 ms, 99 % under 2 ms (best of 4 runs each, on a busy two-core machine).

The tests also check: 90 degrees after an elastic frictionless cut (1e-7), cut angle at 0.4 to 4.5 m/s (1e-6), momentum and angular momentum (1e-9), energy never growing, cradle, symmetric break, throw within the friction angle, slide with spin against a separate fourth-order integration (0.05 mm), no missed contact in 400 full-power shots, 500 random crowded boards, and 1500 passes over the hole with none left hanging.

## Limits

- A disc cannot flip over or stand on edge; tilt stops at 0.45 (24 degrees).
- Friction of a disc leaning in the hole is set low on purpose (0.05), so the real-life "hanger", half in and half out, never happens.
- Collisions are flat: tilt of a disc in the hole does not change how another disc strikes it.
- Contact is instantaneous. Two contacts a hair apart in time are treated one after the other; real wood blends them.
- Ditch motion is simplified, and discs piling on top of one another there is not modelled.
- Identical results were checked in Node 22 and headless Chrome 159: 2,000 shots, every bit of every path and event. Both use the same engine family (V8). Firefox and Safari were not run; see below for why they should agree.
- The speed at which a disc hops over the hole, and how high, has not been compared with a real board. Hops reach about 2 cm at worst near 1.6 m/s and are under 1 mm at full power.

## Independent review

Checked with separate code written from first principles, not with the helpers above.

- **Agreed with the simulation.** 3,000 random cuts with spin on both discs and 3,000 peg hits against the closed solution (worst 4e-6 m/s); 1,192 random touching clusters (momentum 1e-8, energy never up); slide plus spin against a patch-by-patch integral (0.03 mm); 36 symmetric breaks, mirror images; the tipping point by brute-force support geometry; 12,000 rulings against a second judge.
- **Wrong, now fixed.**
  1. A disc crossing the hole fast was thrown up to 6 cm high and could fly off past the rail. Smallest case: one disc 30 mm from the centre, straight at it, 3 m/s. The hard-stop lip gave a full kick to a rim only 0.04 mm low. Now `lipGive`.
  2. Such a disc ignored the edge of the board while in the air. It now falls into the ditch from where it is.
  3. A disc landing slantwise sank up to 2 mm into the wood, because its lowest point could lie between the points tested. That point is now always tested; `rockLoss` makes the rattle die out.
- **Stress.** After the last change 25,000 adversarial shots (touching clusters, discs on pegs, on the lip, at the line, least and full power): no lost disc, no bad number, no jump between frames, overlap at rest under 0.015 mm (the 0.01 mm grid), longest 1.2 s, 99 % under 2 ms.
- **Power.** The pull that sinks an open 20 was 13 of 188 pixels wide. The exponent was already the best one for that range, so the range was narrowed: `minSpeed` 0.3 to 0.5, `maxSpeed` 4.5 to 4, `powerExponent` 1.6 to 1.7. It is now 16 pixels, and 1 % of pull changes the speed by 2.5 % instead of 3.1 %.

**Operations and other browsers.** The simulation uses + - * /, comparisons, `| 0`, Math.sqrt, round, floor, ceil, min and max, typed arrays, and sorts with full tie-breaks. ECMAScript fixes all of these exactly except Math.sqrt, which it leaves to the engine; every current engine uses the processor's square root, which IEEE 754 fixes. No other Math function is called on the way from shot to result.
