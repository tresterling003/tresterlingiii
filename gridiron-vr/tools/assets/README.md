# Asset pipeline

Turns a downloaded, Mixamo-rigged character model into the game's athlete. Runs in Node (no
Blender needed).

```
cd tools/assets
npm install
node import-player.mjs                        # configs/american_football_player.json
node import-player.mjs configs/<model>.json   # another model
VERBOSE=1 node import-player.mjs              # triangle counts per part
```

It takes about a minute, and writes into `assets/models/athlete/`:

- `athlete_lod0.glb` to `athlete_lod3.glb`: one skinned mesh each on the game's skeleton
  (`js/actors/rig.js`), with the palette slot, jersey-number coordinates, baked occlusion and atlas
  coordinates of every vertex. The skeleton, sized to the model, rides in the file. The game draws
  the players nearest you with the big ones and everyone else with the small ones.
- `athlete_albedo_2048.jpg`, `athlete_albedo_1024.jpg`: the source's real colours (the game
  recolours jersey, pants and trim per team, and keeps everything else as it is).
- `athlete_normal_2048.jpg`, `athlete_normal_1024.jpg`: surface detail (mesh, seams, folds).
- `athlete_mr_1024.jpg`: roughness (green) and metal (blue) of every material.
- `athlete_mask_1024.png`, `athlete_mask_512.png`: which team colour each pixel takes (red = trim
  colour 1, green = trim colour 2, blue = white accent, black = the part's own colour).
- `manifest.json`: credits, sizes and the skeleton.

The source file is only read, never changed. Keep originals in `assets/source/`.

## Adding a model

1. Put the file in `assets/source/players/` (GLB, Mixamo skeleton: `mixamorig:Hips`, `Spine`,
   `LeftArm`, ...).
2. Copy `configs/american_football_player.json` and change `source`, `id` and `title`.
3. `rules`: one entry per mesh (regular expression on the mesh name, first match wins). `group`
   is the part (helmet, shirt, pants, skin, shoes ...), and each group gets a share of the triangle
   budget (`budget`). Give a fixed `slot` (see `js/actors/slots.js`) or a `classify` rule (`shoe`,
   `pants`, `shirt`, `skin`). `attach: "head"` makes an unskinned helmet follow the head; `var: 1`
   hides a part on coaches; `drop` leaves a mesh out. `keep` skips hidden-triangle removal (thin
   parts seen through others, such as the visor behind the facemask); `flip` turns a part inside
   out (a visor whose surface faces the wearer's eyes); `flatColor` paints a part one colour (a
   hex colour, or `"skin"`); `rough` and `metal` set its finish (the source's clearcoat is not
   read). `wrap` rebuilds a part instead of simplifying it, for a source mesh of overlapping,
   non-manifold patches that no simplifier can reduce (this model's helmet): a smooth surface is
   shrink-wrapped onto its outside, cut where the part ends, with an optional dark `inner` liner
   (`{"res": 192, "jump": 0.18, "inner": "#141416", "thickness": 0.008}`).
4. `atlas` (optional): one cell per textured material. `classes` are the colours in the source
   texture: `base` takes the part's colour (jersey, pants, skin ...), `trim1` and `trim2` the team's
   trim colours, `accent` white. `mode: "chroma"` tells colours apart by tint (white and grey are
   the same colour, only shaded); `"rgb"` by plain colour; `"single"` for skin. `erase` lists boxes
   (u0, v0, u1, v1 in the source texture, 0 to 1) to paint out: logos, numbers, lettering. The
   game draws numbers and wordmarks itself, and real brands must not end up in the game.
5. Run the import and look at the result in the game (My Player → Body Types shows eight body
   types side by side).

## Licence

Credit every model you use. The current one: "American Football Player" by blakeallen25
(https://sketchfab.com/blakeallen25), CC BY 4.0. The credit is in the game (Body Types screen),
in the main README and in `manifest.json`.
