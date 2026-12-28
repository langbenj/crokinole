
## Rooms: bar and kitchen, shared background people (rooms-a)
- Background people (bartender, customer, darts player, sleeper, grandma, and in the bar Mel and Nana): bodies, skins, hair, clothes and rig from MakeHuman (makehumancommunity.org), released CC0 1.0 by Data Collection AB, Joel Palmius and Jonas Hauquier; some hair and dresses from the CC0 community asset packs (Elvaerwyn, culturalibre, RehmanPolanski, aethelraed and others). Taken as data files from the npm package `ara3d-data` 1.4.0 (CC0-1.0, see its LICENSE.txt). Shaped, dyed and re-rigged by tools/blender/rooms-a/humans.py; none of the package's motion capture is used.
- Surface photographs (dark planks, plaster, tiles, oak and so on): Poly Haven, CC0 1.0, via the npm package `fitout-assets` 1.2.0 (authors listed in its LICENSES.md: Amal Kumar, Rob Tuytel, Dimitrios Savva, Jenelle van Heerden, Charlotte Baglioni, James Ray Cock, Kuutti Siitonen and others).
- Curtain print, night street, garden, oak table top, sailing boat and pointer pictures, tabby cat mesh: generated for this project (docs: coordinator's concepts folder).
- Everything else in the two rooms: modelled here in Blender (barscene.py, kitchenscene.py).

## Interface and sound (ui)
- Young Serif (Copyright 2023 The Young Serif Project Authors) and Cabin (Copyright 2018 The Cabin Project Authors): SIL Open Font License 1.1, unmodified latin subsets from the npm packages `@fontsource/young-serif` and `@fontsource-variable/cabin`. Licences sit beside the files in packages/client/public/fonts.
- CROKINOLE wordmark, all icons, rule drawings and the paper texture: drawn or generated in code for this project. The wooden disc marker: rendered here in Blender.
- All sounds: synthesised. Impacts, ticks and phrases are computed in the browser (src/ui/audio/dsp.ts); the five ambience beds are rendered by src/ui/audio/tools/render_ambience.py from noise and oscillators. No recordings, no samples.
- packages/client/dev/bg: two pictures from the project's concept folder, used only on the interface dev page.

## Board
All board, peg and disc geometry, shaders and textures were made for this project: textures are computed by `tools/blender/board/build_textures.py`, geometry by `packages/client/src/board/geometry.ts`. No outside images, models or scans.
- Stained-glass board: the rose (tools/blender/board/glassrose.py) and its shader (packages/client/src/board/glass.ts) were written for this project. The way the glass is made to look like glass (colour deepening with path length, a tone and streak direction for every pane, light threads under ripples, glass darkening into the lead, coloured light carried to what stands near) is adapted from the player's own project, Stained Glass Destruction Derby (Shatterdrive).

## Rooms: cottage, hall and cafe (rooms-b)
- Background people (referee, players, coffee queue, waiter, couple with the rulebook, chess player, canoe owner): MakeHuman bodies, skins, hair, clothes and rig, CC0 1.0 (Data Collection AB, Joel Palmius, Jonas Hauquier), as data from the npm package `ara3d-data` (CC0-1.0). Built with rooms-a/humans.py; shirts, waistcoat and apron repainted by tools/blender/rooms-b/people_b.py, which also removes the MakeHuman logo from the clothes.
- Surface photographs (oak and walnut veneer, dark planks, oak floor, red brick, plaster, linen, velvet, leather, terrazzo) and models (display shelf, books, cushions, potted plants, industrial pendant, metal bar stool, small side table): Poly Haven, CC0 1.0, via the npm package `fitout-assets` 1.2.0; authors and source pages are listed in its LICENSES.md.
- Raccoon, goose and dog meshes, lake, forest path and street pictures, board game box pictures, framed prints, bar shelf picture, barn boards, vinyl floor and wall panelling pictures: generated for this project (coordinator's concepts folder). Skeletons and motion made here.
- All other geometry, small textures, light and animation: made here (tools/blender/rooms-b, packages/client/src/rooms/{cottage,hall,cafe}*).

## Opponent and player's hand (people)
- Head, body and hand source meshes with their textures, the face photograph, the twelve expression photographs, the side views and the two hand photographs: generated for this project (coordinator's concepts folder). He is an invented person.
- Clean head and hand topology, finger skeleton, skin weights, facial depth targets, eye iris photograph and tongue: MakeHuman hm08 base mesh, targets and rig data from github.com/makehumancommunity/mpfb2 (assets CC0 1.0, LICENSE.ASSETS.md), plus the eye and tongue files as shipped in Ubuntu's `makehuman-data` 1.1.1 package. That older package's own files are labelled AGPL; the same bundled assets were re-released as CC0 1.0 in September 2020 by the copyright holders (Data Collection AB, Joel Palmius, Jonas Hauquier; see LICENSE.md in github.com/makehumancommunity/makehuman and LICENSE.txt in npm `ara3d-data`, which carries the same files as CC0). No MakeHuman program code is used.
- Teeth, gums, eyeballs, lashes, wet line, hair cards, sweatshirt sleeve and its knit, T-shirt neckband, all shaders and all motion: made here (tools/blender/people, packages/client/src/people).
- Tools only, nothing of theirs ships: MediaPipe face and hand landmark models (Apache 2.0), OpenCV, SciPy, trimesh, Embree, Numba, Blender.
- Bar street and door: six passers-by from the same CC0 MakeHuman data (npm `ara3d-data`), with coats, hoods and skirts modelled here (tools/blender/rooms-a/street_people.py); shop fronts straightened from the project's own night street picture (street_facade.py); door and bus pictures rendered here (street_door.py); cars, bus, bicycle, umbrellas and rowing boat built in code.
- Cottage and hall walk-ons (angler, boy, swimmer, caretaker, organiser, child): the same CC0 MakeHuman data and tools/blender/rooms-a/street_people.py; jetty, heron, grill, ladder, side-table play and the disc costume built in code.
