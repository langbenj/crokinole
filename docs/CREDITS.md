
## Rooms: bar and kitchen, shared background people (rooms-a)
- Background people (bartender, customer, darts player, sleeper, grandma): bodies, skins, hair, clothes and rig from MakeHuman (makehumancommunity.org), released CC0 1.0 by Data Collection AB, Joel Palmius and Jonas Hauquier; some hair and dresses from the CC0 community asset packs (Elvaerwyn, culturalibre, RehmanPolanski, aethelraed and others). Taken as data files from the npm package `ara3d-data` 1.4.0 (CC0-1.0, see its LICENSE.txt). Shaped, dyed and re-rigged by tools/blender/rooms-a/humans.py; none of the package's motion capture is used.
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

## Rooms: cottage, hall and cafe (rooms-b)
- Background people (referee, players, coffee queue, waiter, couple with the rulebook, chess player, canoe owner): MakeHuman bodies, skins, hair, clothes and rig, CC0 1.0 (Data Collection AB, Joel Palmius, Jonas Hauquier), as data from the npm package `ara3d-data` (CC0-1.0). Built with rooms-a/humans.py; shirts, waistcoat and apron repainted by tools/blender/rooms-b/people_b.py, which also removes the MakeHuman logo from the clothes.
- Surface photographs (oak and walnut veneer, dark planks, oak floor, red brick, plaster, linen, velvet, leather, terrazzo) and models (display shelf, books, cushions, potted plants, industrial pendant, metal bar stool, small side table): Poly Haven, CC0 1.0, via the npm package `fitout-assets` 1.2.0; authors and source pages are listed in its LICENSES.md.
- Raccoon, goose and dog meshes, lake, forest path and street pictures, board game box pictures, framed prints, bar shelf picture, barn boards, vinyl floor and wall panelling pictures: generated for this project (coordinator's concepts folder). Skeletons and motion made here.
- All other geometry, small textures, light and animation: made here (tools/blender/rooms-b, packages/client/src/rooms/{cottage,hall,cafe}*).
