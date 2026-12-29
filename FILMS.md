# Filmed people

## 1. Who is in the rooms now (the list to make clips from)

Measured in the running rooms from the "sitting back" camera, which is what the player looks through while the other
one shoots (while he aims he sees only the board). `px` = height on screen from the crown to the floor line, **desk** at
1920x1080, **phone** at 390x844 x3 (1170x2532). `x` = where on screen, in per cent from the left; "off" = outside the picture.

Room space is board space: metres, y up, board at 0,0,0. Floor y = -0.79 (table top is -0.052). The usual player (seat 0,
always the case against the computer) sits at +z and looks at the **-z half**. The +z half is seen only by the second player
of an online game (seat 1), so do the -z people first.
Facing: "to us" = to the camera of the player who sees them; left/right = screen left/right.

**Camera to film from (all rooms):** eye 1.43 m above the floor on a desk (looks 19 deg down, lens 66 deg vertical), 1.94 m on
a phone (32 deg down). So: film from about 1.5 m high, 3.5 to 4.5 m away, tilted down about 10 deg; clearly seen tops of tables and
shoulders, not a flat front view. A clip is a flat plane that turns a little toward the eye; feet and seat height must be right.

**Clip pixels:** a person 420 px tall on a phone needs about 480 px of person in the clip; 720 px clip height (matte below: 1440 frame)
is enough for everybody here.

### Bar (night, warm lamp from the front/above, blue-red neon behind; exposure 1)

| name (`replaces`) | where x,z | facing | sits/stands | desk px, x | phone px, x | in front of him |
|---|---|---|---|---|---|---|
| `actor-bartender` | -2.42, -3.34 (walks -3.0..-0.85 in the aisle) | to us | stands, 1.75 m | 365, 19% | 565, **off** left | the counter hides him below 1.07 m (only the top 0.7 m shows: desk about 150 px); beer taps left of him |
| `actor-rolf` | 0.76, -3.42 | to us, 30 deg to the right | on a chair, seat 0.45 | 275 (1.27 m seated), 55% | 400, 56% | round table 0.74 m high at 1.06,-2.95; the opponent (Walt) hides part of him on a desk; the dog; Ines when she serves |
| `actor-paula` | 1.38, -3.42 | to us, 30 deg to the left | on a chair | 250, 59% | 365, 66% | same table, dog, Ines |
| `actor-ines` waitress | walks: counter -1.2,-1.9, their table 0.70,-2.16, far table 2.04,-1.80 | three-quarter back when she serves | walks/stands 1.62 m | 395, 37..78% | 500 | nothing (she is the nearest); crosses behind the opponent |
| dog (not a person, stays) | 1.20, -2.46 | to us | sits 0.75 m | 160, 60% | 215, 67% | |
| street: `street-lena/ken/bram/push/ada/kid` | behind the wet window z -4.21, x 0.42..2.92 | walk past | drawn into the window picture, small and rain-blurred | about 120 | about 180 | wet glass. **Leave them.** |

Rolf + Paula are best as **one clip of two people behind a table edge** (one plane at z -3.35, their own table in the clip or cut at the table line).
What they do:
- **bartender** idle: wipes the counter, leans on it, looks round. Jobs: dries a glass and holds it to the lamp; tosses a bottle, pours a short and drinks it himself after a look left and right; types at the till; chin on hand watching the TV, then the game. Gags: `neon` turns round, slaps the flickering sign, it dies (10 s); `cocktail` shakes harder and harder, then decorates the glass with one umbrella, another, all of them (21 s); `mouse` (rare) a mouse on the counter behind his back.
- **Rolf** (dry, green cardigan) and **Paula** (loud, red top) idle: talk in turns, nod, laugh, sip beer about every 20 s, glance at our board. Gags: `table-slap` he says one dry thing, she laughs and slaps the table three times, his glass hops to the edge and he catches it below the table without looking (10.5 s); `toast` both raise glasses to us, clink, drink (8 s); `sausage-thief` the dog steals the sausage, he suspects Paula, she lifts both hands; next time it was her (13 s). They look up at the cat with sausages and the goose.
- **Ines** collects an empty glass, takes it to the counter, leans there and talks with the barman, carries a full one back on a tray, wipes the far table with a rag, crouches and strokes the dog. She walks a loop, so as film: either one clip "comes in, serves, goes" played as a gag in front of the couple, or keep her out.

### Kitchen (morning sun from the back left window, light walls; exposure 1)

| name | where x,z | facing | | desk px, x | phone px, x | in front |
|---|---|---|---|---|---|---|
| `actor-grandma` | 1.30, -2.03 | to us | stands 1.54 m | 415, 67% | 565, 82% | her white work table (z -1.7..-1.3, top 0.80 m) hides the middle; legs show under it past the shelf |
| `actor-pip` boy, 9 | 0.58, -1.60, on a red stool 0.21 m high | to the right (side view, 85 deg) | stands 1.35 m | 400, 59% | 545, 63% | nothing; bowl and table to his right. Opponent hides a strip left of him |
| `actor-opa` in the garden | -1.35, -3.70 walks x -3.1..0.9 outside, ground 0.17 lower | right / to us when he waves | stands 1.82 m | 330, seen only through the two windows (sill 1.05 m): top 0.7 m | 500 | window frame, lace, counter, cat |
| cat (stays) | -1.6, -2.6 on the counter | | | 60 | off | |
| seat 1: `actor-grandma` | 1.30, 2.02 | to the right in side view, turned to the fridge/counter | stands | 415, 30% | 585, off left | nothing |
| seat 1: `actor-pip` | 0.62, 2.10 | back to us | stands 1.32 | 325, 37% | 455, 8% | nothing, the empty chair's edge |

- **grandma** kneads, rolls out, cuts cookies, puts them on the tray, goes to the oven and back; tastes what Pip stirs; wipes her brow with the back of the hand; rinses hands at the sink; looks at our game and nods. Gags: `sneeze` Pip fights a sneeze and wins, she sneezes instead, flour cloud, all white (19 s); `cookie-heist` she reads the ceiling while a small hand comes up from below for a cookie, tap with the spoon, at the end she pushes the tray to him (27 s); rare `dance` Opa comes in and dances with her (35 s). Seat 1: `grandma-pie` eats pie from the tin with a fork, caught, freezes (14 s); `fridge-drawing` rehangs a drawing that keeps falling (11 s); `pot-lid` lid, look, lid, finger, lid (27 s).
- **Pip** stirs with a wooden spoon, a finger in the bowl and quickly in the mouth, watches us and hops, flies a paper plane round the kitchen. In both gags above.
- **Opa** passes with a rake over the shoulder and waves through the window; trims the rose bush under the left window. Gag `long-ladder`: the front of a ladder, the ladder, the ladder, and at the other end him again (20 s).

Grandma + Pip share bowl, dough and gags: **one clip of both behind their table** is the better buy (plane about 1.6 m wide centred x 0.95, z -1.75).

### Cottage (golden evening, low sun from the right/behind; exposure 0.8)

| name | where x,y,z | facing | | desk px, x | phone px, x | in front |
|---|---|---|---|---|---|---|
| `actor-otis` neighbour | -0.90, deck -0.83, -3.70 | half left, to Paula | stands 1.89 m, right forearm on the rail | 348, 36% | 536, 5% | porch wall hides him below 0.95 m; a post at his left edge; insect screen |
| `actor-paula` | -2.06, -0.83, -3.70 | half right, to Otis | stands 1.61 m, left forearm on the rail | 296, 27% | 450, off left | seen in full through the open screen door |
| `actor-lake-angler` | 6.90, -0.88, -9.68 | to the left | sits on a box on the jetty 1.25 m | 98, 73% | 158, off right | screen, posts |
| `actor-lake-boy` | comes to 4.37, -0.88, -10.35 | to the left | stands 1.35 m | 102, 63% | 167, 79% | screen |
| `actor-lake-swimmer` | swims x -12..12, z -12.9 | | head and arms | 20 | 30 | water |
| `actor-rolf` (only in `one-foot`) | 4.6..11, -10.4 | | 1.90 | 141 | 232 | |
| seat 1: `actor-bert` at the grill | 1.98, floor -0.87, 4.32 | to us, half right | stands 1.85 m | 304, 30% | 477, off left | porch wall below 0.95 m, screen, posts; the grill at 1.72,3.86 |
| canoe man `actor-../../cottage/wader` | gag `canoe` only, far out | | | small | small | |

- **Otis and Paula** lean on the rail and talk in turns, look at the lake, nod; after about a minute they walk off left and come back later. Gag `screen-door` three rounds: he shuts the door and it opens again; he leans on it and falls out; it comes off in his hands; she laughs (21 s). Rare `procession`: three raccoons on the rail while they are away.
- **angler** sits, rod in both hands, lifts it now and then; `the-catch` pulls up a boot, then the other: a pair (15.5 s). **boy** runs in, skips stones, hands on hips, runs off; `cannonball` jumps in, the angler gets wet (11 s). `one-foot` a man with one foot on the jetty and one in a canoe (19 s). At about 100 px these gain least: do them last.
- **Bert** turns sausages, tastes, fans smoke; `flare-up` flame, lid at arm's length, "everything is fine", his hat smokes (18 s).

One clip for Otis + Paula: plane 2.2 m wide centred x -1.48, z -3.70, feet at y -0.83.

### Hall (flat white fluorescent light; exposure 0.92)

| name | where x,z | facing | | desk px, x | phone px, x | in front |
|---|---|---|---|---|---|---|
| `actor-../../hall/walt` | -1.55, -2.90 | left (side view) | on a folding chair, 1.28 m | 278, 25% | 405, off left | table side, thin legs; the opponent touches his right edge |
| `actor-../../hall/olga` | -3.55, -2.90 | right (side view) | on a folding chair, 1.26 m | 271, 7% | 394, off left | table end |
| `actor-hall-organiser` lady in red | tours 0.95,-4.55 / 2.70,-3.98 / -2.45,-3.95 | to the trophy table (back) or to us | stands 1.72 m | 270, 54% | 418, 54% | chairs of the empty table, opponent's head |
| `actor-hall-caretaker` | sweeps x 5.3..-3.9, z -2.7..-4.0 | left, then right | walks 1.82 m | 336, all over | 517 | tables |
| `actor-hall-girl` | runs through; `walking-table` | | 1.25 m | 209 | 314 | |
| `actor-hall-mascot` | rare gag | | | | | |
| seat 1: `actor-../../hall/gus` | -1.02, 3.10 | half away, to the urn table on the right | stands 1.90 m | 380, 59% | 577, 65% | nothing |

- **Walt and Olga** play crokinole at the side table: lean, look, flick. (`referee-cheek` is switched off.) One clip of both with a gap in the middle: plane 2.6 m wide centred x -2.55, z -2.90. Their table, board and discs stay 3D.
- **organiser** walks from table to table with a clipboard, straightens the cup, folds hands. `the-cup` lifts the trophy, admires herself, plays champion, somebody claps (23 s, 3 versions). `walking-table` the trophy table creeps away with the child under it (26 s).
- **caretaker** sweeps with a broom from right to left and back. `the-tube` ladder, taps the flickering tube, it works, folds the ladder, it flickers (24 s, 3 versions).
- **girl** runs up and down; seat 1 `cookies` steals cookies behind Gus' back (19 s). **Gus** fills a cup at the urn.
- Rare `the-mascot`: a beaver suit dances through (21 s). `banner` has no people.

### Cafe (grey daylight from behind the player, warm lamps at the back; exposure 1.22)

| name | where x,z | facing | | desk px, x | phone px, x | in front |
|---|---|---|---|---|---|---|
| `actor-../../cafe/sol` barista | -3.60, -2.98 | right and a little to us | stands 1.67 m | 368, 4% | 550, off left | bar counter 1.05 m: only the top 0.6 m |
| `actor-../../cafe/kofi` tall, purple jumper | -0.80, -4.18 (stands -0.96,-4.46, later on the chair) | left, to the tower | sits, then stands 1.79 m, then on the chair 0.46 higher | 234, 37% | 357, 9% | small table and tower at -1.28,-3.90; the opponent's left shoulder |
| `actor-../../cafe/mira` orange jumper | -1.78, -3.68 (stands -1.80,-4.12) | right, to the tower | same, 1.58 m | 232, 32% | 350, off left | table; the wooden post at the far left |
| `actor-../../cafe/greta` green cardigan | wanders: 0.45,-4.62 / 2.35,-4.55 / -1.95,-4.62 at the shelves, 1.62,-1.78, -0.05,-3.1 | back to us at the shelves | 1.64 m | 244, 56% | 379, 59% | table and chairs at 1.72,-2.52; opponent |
| seat 1: `actor-../../cafe/chessman` | 2.43, 2.00 | right (side view) | on a chair 1.24 m | 329, 14% | 450, off left | chess table; the dog opposite (stays) |

- **Mira and Kofi** build a block tower that grows all match, three blocks at a time, in turns, holding their breath; when it is high they stand, then climb on the chairs. `tower-wobble` it sways, hands up, nobody breathes, high five nearly fells it (11 s); `tower-falls` the last piece, they turn round for applause, it comes down (26 s). The 3D tower grows by code: a clip needs **its own tower in the picture** at one height (then the 3D tower is hidden: see "props").
- **Sol** wipes the bar, steams milk, polishes a cup. **Greta** looks for a red die that is stuck in her hair: stoops, scratches her head, searches the shelves; `cat-and-box` the cat pushes a box off the shelf, she tidies up (17 s).
- **chessman** thinks, moves a piece; `chess-dog` the dog moves and wins (36 s); `missing-bishop` (25 s). The dog and the pieces are 3D, so film him alone, idle only.

### Order I would make them in
Bar couple (+ their three gags), kitchen pair, bar barman, cottage pair, hall Walt + Olga, cafe Mira + Kofi, Sol, organiser, then walkers, then the +z half.

## 2. How to add somebody

Raw clip: 24 fps, plain green (or blue) behind, camera fixed, first pose = last pose, all clips of one figure from the same shot.

1. Pack the idle clip, with the gags after `--also` so that raised arms fit in, then each gag with `--like`. This is how the bar was made:

```
python3 tools/films/pack.py couple_idle.mp4 packages/client/public/films/bar/couple-idle.mp4 --key green --poster --beer --ground .16 --solid 440,488,85,45 --also couple_slap.mp4 couple_toast.mp4
python3 tools/films/pack.py couple_slap.mp4 packages/client/public/films/bar/couple-slap.mp4 --like packages/client/public/films/bar/couple-idle.json    # couple_toast.mp4 the same way
python3 tools/films/pack.py barman_idle.mp4 packages/client/public/films/bar/barman-idle.mp4 --key green --poster
```

   The other rooms (every clip at the size it was filmed, crf 18):

```
P=tools/films/pack.py; O=packages/client/public/films
python3 $P kitchen_idle.mp4 $O/kitchen/bakers-idle.mp4 --key blue --poster --pure .93 --high .7 --shrink 1 --keep-green --solid 128,632,152,202 --also kitchen_cookie.mp4
python3 $P kitchen_cookie.mp4 $O/kitchen/bakers-cookie.mp4 --like $O/kitchen/bakers-idle.json
python3 $P cottage_idle.mp4 $O/cottage/neighbours-idle.mp4 --key green --poster --crop 264,2,600,832    # their railing only as far as they cover ours
python3 $P hall_idle.mp4 $O/hall/players-idle.mp4 --key green --poster          # the same for organiser_idle, cafe_idle (builders) and sol_idle
```

   Try the settings on a still first (`pack.py kitchen.png /tmp/k.mp4 --poster`, look at /tmp/k.webp). `--ground .16`: half-clear things in the lowest
   16 % are shadow. `--solid x,y,w,h`: a shiny table top that mirrors the screen. `--beer`: amber, not green. Blue jeans on blue
   (kitchen.png): `--pure .93 --high .7 --keep-green --solid 200,1000,240,328`. `--loop` only if first and last pose differ.
2. Add him to `packages/client/public/films/<room>.json` (`px`, `column` as pack.py prints them):

```
{ "id": "barman", "pos": [-1.75, -0.08, -3.34], "size": [0.673, 1.086], "px": [400, 640], "floorRow": 640, "column": 0.496, "turn": 0.25,
  "idle": "bar/barman-idle.mp4", "poster": "bar/barman-idle.webp",
  "gags": [{ "id": "name", "src": "bar/name.mp4", "weight": 1, "cues": ["miss", "twenty", "win"] }],
  "light": { "exposure": 1.5, "tint": [1, 0.86, 0.68], "black": 0.04, "saturation": 0.95, "shadow": 0 },
  "replaces": ["actor-bartender"], "hides": [] }
```

   - a gag with `"answer": true` is a reaction (applause, a wince): it plays only on its `cues`, at once and as often as they come; `"anywhere": true` lets it cut into the idle clip.
     Film it from the first frame of the PACKED idle clip on green, then `pack.py --like` and `align.py` it onto the idle clip: the model hands it back about 2 % smaller.
   - `pos`: [x, z] on the floor, or [x, y, z] for where row `floorRow` of the picture is. `size`: metres of the whole picture: measure something known
     in it (table 0.74 m, chin to crown 0.23 m) and scale. Cut at the thigh behind a counter: `floorRow` = the last row, y = that height.
   - `extend`: metres missing below a clip that was cut above the feet; its last row runs down to the floor. `legs`: [[from, to, how far], ..] (parts of the width) if only
     legs may do so and not a shelf between them (kitchen). Better: film with the feet and 5 % of floor in the picture.
   - `light`: `exposure`/`tint` against the room, `black` = screen value that counts as black (a brightened dim clip needs about 0.06), `shadow` 0..1, `shadowSize` [w, d].
   - `replaces`: 3D people (names in the tables above); what they carry and the gags they are in go with them. `hides`: other things by object name, for furniture
     the clip brings along (bar: `couple-chairs`, `couple-table`, `couple-shadows`, `sausage-plate`; cafe: `tower`, `tower-chairs`, `tower-table`, `tower-shadows`; hall: `side-table`, `side-discs`; kitchen: `work-table`, `stool`). Give a thing a `.name` if it has none.
   - `turn`: how far (rad) the plane may follow the eye. `yaw`: which way it faces at rest, if not to the player. `off: true`: leave him out for now.
3. No manifest, a broken entry, or neither clip nor still: the 3D people stay.
