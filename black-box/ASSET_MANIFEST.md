# Asset manifest

Everything in the release, where it came from and whether it may be sold. Checked December 2026.

## Textures: `public/tex/` (3.2 MB)
All from [ambientCG](https://ambientcg.com), **CC0 1.0** (public domain, commercial use allowed, no credit required). Resized by `tools/fetch-textures.mjs`. Each has colour, normal and roughness.

| File | ambientCG ID | Used for |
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

## Voices: `public/voice/`
Synthetic speech from [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M), **Apache-2.0**, recorded and given telephone and tape effects by `tools/voices.mjs`. Only the recordings ship, not the model.

| File | Voice |
|---|---|
| call | `bm_george` |
| desk | `bf_emma` |
| tape | `am_michael` |

## Made for this game
| | |
|---|---|
| All 3D models | Generated in code: `src/room614/`, `src/engine/geo.ts` |
| Wallpaper, carpet pattern, paintings, symbols, documents, labels, skyline | Drawn in code |
| Photographs in the case | Taken by the game, of its own rooms, at start-up |
| All sound effects and ambience | Synthesised in `src/engine/audio.ts` |
| Baked lighting, `public/bake/` | `npm run bake` |
| The Vale Hotel name and emblem, all writing | Original |

Fonts: system fonts only. Nothing is bundled.

## Considered and not used
Poly Haven and Kenney (both CC0) were blocked by the build machine's network settings when the room was made; ambientCG and our own models cover the same needs. Sketchfab was avoided: licences vary per model and downloads need an account.
