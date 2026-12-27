# Asset manifest

Everything in the release, where it came from and whether it may be sold. Checked December 2026.

## Textures: `public/tex/` 
From [ambientCG](https://ambientcg.com) and [Poly Haven](https://polyhaven.com), all **CC0 1.0** (public domain, commercial use allowed, no credit required). Resized by `tools/fetch-textures.mjs`. Each has colour, normal and roughness.

| File | Source ID | Used for |
|---|---|---|
| carpet | Carpet012 | Carpets, under our own pattern |
| walnut | Wood027 | Furniture, doors, panelling |
| linen | Fabric036 | Bedding, curtains |
| weave | Fabric061 | Upholstery, wallpaper grain |
| leather | Leather030 | Headboard, chair, suitcase |
| marble | Marble012 | Vanity |
| checker | Tiles074 | Bathroom floor |
| tile | Tiles107 | Bathroom walls |
| metal | Metal009 | Brass, steel |
| plaster | Plaster001 | Ceilings, painted walls |
| paper | Paper003 | Documents |
| planks | Planks037A | Western, funhouse floors |
| brick | Bricks105 | Funhouse |
| stone | Bricks113A | Western |
| concrete | Concrete034 | Lab |
| peeling | PaintedPlaster014 | Ward walls |
| oldtile | Tiles133D | Ward floor |
| slab | Tiles141 | Train station |
| rubber | Rubber004 | Lab and train floors |
| sand | Ground080 | Western street |
| rust | Metal064 | Old metal |
| asphalt | Poly Haven [asphalt_02](https://polyhaven.com/a/asphalt_02) | Road in the opening |
| darkbrick | Poly Haven [dark_brick_wall](https://polyhaven.com/a/dark_brick_wall) | Street walls |
| pavement | Poly Haven [concrete_pavement](https://polyhaven.com/a/concrete_pavement) | Pavement |
| dirtycarpet | Poly Haven [dirty_carpet](https://polyhaven.com/a/dirty_carpet) | Old arcade floor |
| dirtyconcrete | Poly Haven [dirty_concrete](https://polyhaven.com/a/dirty_concrete) | Old arcade |
| damaged | Poly Haven [damaged_plaster](https://polyhaven.com/a/damaged_plaster) | Old arcade walls |

## Models: `public/models/`
All from [Poly Haven](https://polyhaven.com), **CC0 1.0** (commercial use and redistribution allowed, no credit required). Simplified and given 512 px textures by `tools/fetch-models.mjs`. Some are used in more than one room.

| Fetched for | Models |
|---|---|
| High Noon | [barrel_stove](https://polyhaven.com/a/barrel_stove), [wooden_crate_02](https://polyhaven.com/a/wooden_crate_02), [Rockingchair_01](https://polyhaven.com/a/Rockingchair_01) |
| High Noon | [wooden_lantern_01](https://polyhaven.com/a/wooden_lantern_01), [bull_head](https://polyhaven.com/a/bull_head), [dartboard](https://polyhaven.com/a/dartboard), [wooden_bucket_01](https://polyhaven.com/a/wooden_bucket_01), [fishermans_hat](https://polyhaven.com/a/fishermans_hat) |
| Hello, World | [metal_office_desk](https://polyhaven.com/a/metal_office_desk), [rubber_duck_toy](https://polyhaven.com/a/rubber_duck_toy), [gamepad](https://polyhaven.com/a/gamepad), [circuit_board](https://polyhaven.com/a/circuit_board), [security_camera_01](https://polyhaven.com/a/security_camera_01), [classic_laptop](https://polyhaven.com/a/classic_laptop), [potted_plant_04](https://polyhaven.com/a/potted_plant_04), [modern_arm_chair_01](https://polyhaven.com/a/modern_arm_chair_01), [industrial_microscope](https://polyhaven.com/a/industrial_microscope) |
| The Laughing Floor | [garden_gnome](https://polyhaven.com/a/garden_gnome), [bananas](https://polyhaven.com/a/bananas), [strawberry_chocolate_cake](https://polyhaven.com/a/strawberry_chocolate_cake), [plunger](https://polyhaven.com/a/plunger), [Megaphone_01](https://polyhaven.com/a/Megaphone_01), [CashRegister_01](https://polyhaven.com/a/CashRegister_01), [concrete_cat_statue](https://polyhaven.com/a/concrete_cat_statue), [carved_wooden_elephant](https://polyhaven.com/a/carved_wooden_elephant) |
| Ten Minutes | [street_rat](https://polyhaven.com/a/street_rat), [metal_toolbox](https://polyhaven.com/a/metal_toolbox), [pipe_wrench](https://polyhaven.com/a/pipe_wrench), [pliers](https://polyhaven.com/a/pliers), [korean_fire_extinguisher_01](https://polyhaven.com/a/korean_fire_extinguisher_01), [trashbag](https://polyhaven.com/a/trashbag) |
| The opening | [street_lamp_01](https://polyhaven.com/a/street_lamp_01), [metal_trash_can](https://polyhaven.com/a/metal_trash_can), [covered_car](https://polyhaven.com/a/covered_car), [power_box_01](https://polyhaven.com/a/power_box_01), [WetFloorSign_01](https://polyhaven.com/a/WetFloorSign_01), [water_manhole_cover](https://polyhaven.com/a/water_manhole_cover), [Television_01](https://polyhaven.com/a/Television_01), [sofa_02](https://polyhaven.com/a/sofa_02), [cardboard_box_01](https://polyhaven.com/a/cardboard_box_01), [utility_box_01](https://polyhaven.com/a/utility_box_01), [mounted_fluorescent_lights](https://polyhaven.com/a/mounted_fluorescent_lights), [wooden_stool_01](https://polyhaven.com/a/wooden_stool_01) |
| The Night Ward | [old_bed_frame](https://polyhaven.com/a/old_bed_frame), [wheelchair_01](https://polyhaven.com/a/wheelchair_01), [vintage_pocket_watch](https://polyhaven.com/a/vintage_pocket_watch), [medical_box](https://polyhaven.com/a/medical_box), [vintage_flashlight](https://polyhaven.com/a/vintage_flashlight), [gothic_statue](https://polyhaven.com/a/gothic_statue), [marble_bust_01](https://polyhaven.com/a/marble_bust_01), [vintage_crutches_01](https://polyhaven.com/a/vintage_crutches_01), [old_gas_mask](https://polyhaven.com/a/old_gas_mask), [wall_clock](https://polyhaven.com/a/wall_clock), [caged_hanging_light](https://polyhaven.com/a/caged_hanging_light) |

## Voices: `public/voice/`
Synthetic speech from [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M), **Apache-2.0**, recorded and given telephone and tape effects by `tools/voices.mjs`. Only the recordings ship, not the model.

| File | Voice |
|---|---|
| call | `bm_george` |
| desk | `bf_emma` |
| tape | `am_michael` |
| a.*, h.*, m.*, n.*, s.*, t.*, w.* and the rest: lines in `src/core/lines.ts` | Cast list in `tools/voices.mjs` |

## Made for this game
| | |
|---|---|
| Rooms, characters, cabinets, and every object not listed above | Generated in code: `src/rooms/`, `src/room614/`, `src/engine/geo.ts` |
| Wallpaper, carpet pattern, paintings, symbols, documents, labels, skyline | Drawn in code |
| Photographs in the case | Taken by the game, of its own rooms, at start-up |
| All sound effects, music and ambience | Synthesised in `src/engine/audio.ts` |
| Baked lighting, `public/bake/` | `npm run bake` |
| The Vale Hotel name and emblem, all writing | Original |

Fonts: system fonts only. Nothing is bundled.

## Considered and not used
Sketchfab: licences vary per model and downloads need an account.
