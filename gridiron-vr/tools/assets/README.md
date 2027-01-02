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
   `atlas.fabric` (optional, `lib/fabric.mjs`) finishes one cell's cloth, here the jersey: the
   source's fine rib knit (which turns into stripes in game) is taken out and its diamond mesh
   kept faint, trims come out clean, and folds are sculpted in the way a jersey hangs on pads
   (sag under the pads, pulls from the armpits, a curtain down the back, bunching above the
   belt). The folds are laid out on the body in 3D, so they run straight across UV seams; their
   valleys are shaded a little in the albedo too. `flatten` lists atlas boxes (pixels) of print
   leftovers, such as a nameplate's stitched outline, to fill with plain fabric.
   Texels with no real normal are padded from the good ones beside them in every cell, so seams
   never sample the source's grey background. `padEmpty: true` does the same for a cell's empty
   (black) background in colour, here the pants, whose pieces sit on black.
4b. `roundShoulders` (optional): rounds the hard outer corner of the shoulder pads in the front
   view (`r` radius in metres, `corner` its offset from the shoulder joint). Pads, jersey, sleeves
   and arm move by the same smooth warp, so nothing pokes through.
5. `anatomy` (optional): a body config (see `configs/athlete_body.json`). The model then wears its
   uniform on an anatomical athletic body instead of its own (step 3b, `lib/anatomy.mjs`):
   - The body is made from MakeHuman's CC0 base mesh and shape targets
     (`assets/source/makehuman/`, read by `lib/makehuman.mjs`): `body` holds MakeHuman's sliders
     (muscle, weight, height, proportions, 0 to 1) and `local` the detail targets and their
     weights (V-shaped torso, pecs, lats, arm and leg muscle ...). `shoulders` narrows (below 1)
     or widens the shoulders. `node body-preview.mjs out.glb` writes the bare body to look at.
   - The game skeleton takes the body's own proportions; the head is kept where the model's was.
     The model moves onto it (limbs stretched to the new lengths). Its head, hands, helmet and
     cleats keep their shape.
   - The skin takes the body's surface. Pants and socks fit tight (football pants are stretch
     fabric) over thigh, knee and hip pads. The jersey keeps the model's own cut and only moves
     out where the new body needs room, draped like fabric (no abs or pecs showing through).
     Round the waist, jersey, belt and pants keep the layering they had on the model.
   - `shirtFit` (optional) pulls the jersey tight below the pads, the way a game jersey is
     stretched over the body and tucked in: `k` is the share of the model's bagginess taken out
     (all of it from `to` metres below the shoulders, fading in from `from`), `off` the least gap
     left over the torso, and `tuck` how much wider than the belt the jersey may get per metre
     above it, so the hem meets the belt instead of flaring over it. The log prints how far the
     jersey sits off the torso before and after.
   - Pants and jersey take normals from their fitted surface (not the nearest body point, which
     jumps from leg to leg between the thighs).
   - Fitted parts take the body's own bone weights, so seats and knees bend cleanly.
6. Run the import and look at the result in the game (My Player → Body Types shows eight body
   types side by side).

## Other bakes from the same MakeHuman data

- `node crowd-bake.mjs [outdir]` renders the stadium crowd atlas (`assets/textures/crowd_a.png`,
  `crowd_b.png`): eight fans (men and women, several builds, hair styles, caps and beanies) in
  eight cheering poses (clapping, arms up, fist pump, signs, foam fingers, towels...), posed on
  the game skeleton, lit with ambient occlusion and a soft sun shadow and rasterised in software.
  Colour channels are masks (shirt, skin, hair, second colour, white, shade), so the crowd shader
  dresses every fan in team colours. About a minute.
- `node hand-bake.mjs [out.js]` bakes the first-person glove hand (`js/actors/handmesh.js`): the
  athletic body's right hand and forearm, re-rigged onto three bones per finger and the thumb,
  with the coordinates the glove shader uses for seams, knuckle pads, cuff, tape and tattoos.

## Licence

Credit every model you use. The current one: "American Football Player" by blakeallen25
(https://sketchfab.com/blakeallen25), CC BY 4.0. The credit is in the game (Body Types screen),
in the main README and in `manifest.json`.

The athletic body comes from MakeHuman's base mesh, shape targets, skeleton and skin weights
(https://github.com/makehumancommunity/makehuman, `makehuman/data/`), released as CC0 (public
domain); see `assets/source/makehuman/LICENSE.md`. Only the data is used: the code that reads and
blends it is the game's own (MakeHuman's program code is under a different licence).
