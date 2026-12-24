# Game assets

Everything the game loads is local to this folder; nothing comes from an external URL.

| Folder | What goes here |
| --- | --- |
| `source/` | Original downloads, untouched (models under `source/players/`). Not deployed with the game (`.vercelignore`). |
| `models/athlete/` | The master athlete, made from a source model by `tools/assets/import-player.mjs`: `athlete_lod0-3.glb` (about 5,000 / 9,800 / 19,400 / 34,400 triangles: far players use the small ones, the players nearest you the big ones), the texture atlas made from the model's own textures (`athlete_albedo_*.jpg` colour, `athlete_normal_*.jpg` surface detail, `athlete_mr_*.jpg` roughness and metal, `athlete_mask_*.png` team-colour areas) and `manifest.json` (sizes, credits, skeleton). |
| `textures/` | Future shared textures (stadium, turf, crowd). |
| `animations/` | Future animation clips. The game animates players procedurally today (`js/actors/anim.js`). |

To bring in another model, see `tools/assets/README.md`.

## The master athlete

"American Football Player" by blakeallen25 (https://sketchfab.com/blakeallen25), licensed under
CC BY 4.0 (http://creativecommons.org/licenses/by/4.0/). Modified for the game: re-rigged onto the
game's 19-bone skeleton, reduced to four levels of detail (the helmet shell rebuilt as a smooth
surface), and its textures converted into a recolourable atlas, with the maker's logos, numbers
and lettering removed.
