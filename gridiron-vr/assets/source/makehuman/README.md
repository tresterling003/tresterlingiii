# MakeHuman data (CC0)

From https://github.com/makehumancommunity/makehuman (branch `master`, folder `makehuman/data/`),
released as CC0 1.0 (public domain) by the MakeHuman team; see `LICENSE.md`.

- `base.obj`: the base human mesh (decimetres, Y up).
- `targets/`: the shape targets used for the athletic body (folder names joined with `__`):
  macro targets (young male and female, muscle, weight, height, ideal proportions) and detail targets
  (torso V-shape, pecs, lats, neck, arm and leg muscle, buttocks, stomach, pelvis tone).
- `default.mhskel`, `default_weights.mhw`: the default skeleton and its skin weights.
- `modeling_modifiers.json`: MakeHuman's list of shape sliders (for reference).

Only this data is used. The game's own code in `tools/assets/lib/makehuman.mjs` and
`tools/assets/lib/anatomy.mjs` reads and blends it; `tools/assets/crowd-bake.mjs` and
`tools/assets/hand-bake.mjs` use it for the crowd and the first-person hands.
