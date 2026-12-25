# Assets

Shapes, sounds and icons are original and made in code. Surface pictures come from ambientCG, which releases everything under CC0 1.0 (public domain: free to use, sell and change, no credit needed). No model or sound files are used.

| Asset | Source |
|---|---|
| Terrain, water, sky, clouds, floating rock | `src/view/land.ts`, `src/view/sky.ts` |
| Six tree and bush species, three rock shapes, grass, flowers | `src/view/nature.ts` |
| Houses (seeded variation), cafe, grocer, boathouse, lighthouse, lamps, benches, fountain, boats, pier, roads | `src/view/village.ts` |
| People: body parts, six hairstyles, hat | `src/view/folk.ts` |
| Icons | `src/ui/icons.ts` |
| Sound effects and ambience | `src/ui/audio.ts` |
| Bricolage Grotesque typeface | SIL OFL 1.1, see `THIRD_PARTY_NOTICES.md` |

## Surface pictures (ambientCG, CC0 1.0)
Downloaded on 25 December 2026 as 1K JPG sets. `scripts/pack-textures.py` turns them into the four files in `src/assets/`.

| Material | Source | Used for |
|---|---|---|
| Grass004 | https://ambientcg.com/a/Grass004 | grass |
| Ground054 | https://ambientcg.com/a/Ground054 | beach sand |
| Rock051 | https://ambientcg.com/a/Rock051 | cliffs, boulders, underside |
| Ground103 | https://ambientcg.com/a/Ground103 | bare soil, garden beds |
| Asphalt031 | https://ambientcg.com/a/Asphalt031 | flat roofs |
| Bricks108A | https://ambientcg.com/a/Bricks108A | pavements, stone bases, castle |
| PavingStones070 | https://ambientcg.com/a/PavingStones070 | streets |
| RoofingTiles014A | https://ambientcg.com/a/RoofingTiles014A | roof tiles |
| WoodFloor051 | https://ambientcg.com/a/WoodFloor051 | timber, floors, furniture |
| Plaster001 | https://ambientcg.com/a/Plaster001 | plastered walls, rooms |
| Bricks105 | https://ambientcg.com/a/Bricks105 | brick walls, chimneys |
| Bark014 | https://ambientcg.com/a/Bark014 | tree bark |
| Fabric030 | https://ambientcg.com/a/Fabric030 | clothes |
| LeafSet016 | https://ambientcg.com/a/LeafSet016 | oak leaves |
| LeafSet024 | https://ambientcg.com/a/LeafSet024 | birch leaves |
| LeafSet019 | https://ambientcg.com/a/LeafSet019 | pine boughs |
| LeafSet022 | https://ambientcg.com/a/LeafSet022 | bush leaves |
| LeafSet023 | https://ambientcg.com/a/LeafSet023 | bush leaves |
| Foliage001 | https://ambientcg.com/a/Foliage001 | grass blades, palm fronds |
| Foliage003 | https://ambientcg.com/a/Foliage003 | grass seed heads |

Made here by the same script: painted wall boards, sea ripples, blossom petals.

To rebuild: download each `<Material>_1K-JPG.zip`, unpack each into a folder named after the material, then run `python3 -I scripts/pack-textures.py <folder>` (needs Pillow and NumPy).
