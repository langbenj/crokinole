# Polish pass, 29 December 2026
Restore point: `before-polish` / commit d5f8a80. Branch: `polish`.

## What changed, and where (packages/client/src unless said)
- Camera: `game/view.ts`, `lean.ts`. Four stations (seat, room, look, play); count from straight above.
- Aiming: `game/guides.ts`, `controls.ts`, `people/hand.ts`, `aimpose.ts`. Arrow, power band, exact number.
- Rulings: `game/marks.ts`, `table.ts`, `ui/hud.ts`. Discs and boards: `board/*`.
- Twenty hole: `board/geometry.ts`, `materials.ts`, `game/twenty.ts`, `playback.ts`.
- Count of a round: `ui/count.ts`, `game/lights.ts`. Sound and vibration: `ui/audio/*`.
- Score sign and tray: `game/tabletop.ts`, `keep.ts`. Buttons, focus, margins: `ui/press.ts`, `style.css`, `sheets.ts`.
- The opponent: `people/moments.ts`, `gaze.ts`, `face.ts`. Background: `rooms/gags.ts`, `film*.ts`, `petfilm.ts`, `kitchen.ts`, `kit.ts`, `public/films`.
- Physics and rules (`packages/shared/src`): not changed; `test/validation.test.ts` added.

## Speed: RTX 4080 Super, 1920x1080 (step ms / draw+gpu ms / worst ms / draw calls)
| room | live d5f8a80 | polished fd3e28d |
|---|---|---|
| bar | 1.00 / 3.50 / 11.8 / 172 | 0.90 / 3.20 / 11.1 / 163 |
| kitchen | 0.90 / 2.90 / 9.8 / 148 | 1.00 / 2.60 / 11.6 / 139 |
| cottage | 1.20 / 3.90 / 15.5 / 166 | 1.20 / 4.40 / 18.4 / 170 |
| hall | 0.90 / 4.60 / 23.5 / 172 | 0.90 / 4.50 / 18.5 / 162 |
| cafe | 0.80 / 5.10 / 14.2 / 173 | 1.10 / 5.00 / 16.7 / 171 |

## Tests
402 pass, 3 skipped. Played on the test copy by script: a match at 1280x720, a match at 390x760, shots by simulated touch, part of an online round between two browser tabs, rejoining after a reload.

## Not tested, or not perfect
Real phones (speed, vibration, sound delay), a full online match, left-handed play in pictures, sounds by ear. The hole's light is faint on Maple. A few chosen disc and board pairs still have a soft edge (ebony, ivory, flower on Maple). On 740x360 the sign's letters were about 11.5 px. On the smallest phones they can drop to about 10 px when looking far up.
