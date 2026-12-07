# BlockLife

A chill 3D sandbox for the browser: Minecraft-style voxel building plus Sims-style life sim.
Built with Vite + TypeScript + three.js. Smooth play on phones and desktop is the #1 priority.

## Run it

```bash
cd blocklife
npm install
npm run dev          # http://localhost:5173 (also on your LAN, so you can open it on a phone)
npm run build        # type-check + production build in dist/
npm run preview      # serve the production build
npm test             # unit tests (mesher, DDA picking, physics, generation)
npm run build && npm run smoke              # headless Chromium: load, walk, build kits, undo, catalog, perf
npm run build && MOBILE=1 npm run smoke     # same, emulating a phone in landscape
npm run build && QS='&mode=plot' npm run smoke   # same on the Startup Plot
```

URL options for development: `?seed=some-seed`, `?mode=plot|city` (city is the default until the main menu lands in phase 4) and `?creative=0` to play with money and tiers. Creative mode can also be switched in the pause menu.

## Controls

| | Desktop | Mobile |
|---|---|---|
| Move | WASD / arrows | Left thumb: floating joystick |
| Look | Mouse (click to lock the pointer) | Drag on the right side |
| Build / Break | Left click / right click (hold to repeat) | Build / Break buttons (hold to repeat) |
| Use | E | Use |
| Jump / fly up | Space | Jump |
| Fly toggle / down | F / Shift | Fly / Down |
| Hotbar | 1–9, mouse wheel | Tap a slot |
| Build catalog | B (or the grid button) | Grid button |
| Rotate a kit | R | ⟳ button (shows while a kit is selected) |
| Kit material | Material chip above the hotbar, or the catalog | same |
| Undo / Redo | Ctrl+Z / Ctrl+Y (or the arrow buttons) | Arrow buttons |
| Pause | Esc | ❚❚ button |

## Progress

### Phase 1 — Engine ✅
- **Half-size blocks** (0.5 m, so twice the detail of a classic voxel game; the player is 3.6 blocks tall). The world is 512×96×512 blocks (256 m across) in 32×32×96 chunks (`Uint8Array`), streamed by view distance.
- Generation **and** meshing in a pool of Web Workers (1–3 depending on cores). Each worker keeps a mirror of the world, generated from the seed plus edits, so mesh jobs only send coordinates.
- Greedy meshing with per-vertex ambient occlusion and AO-aware quad flipping. 12-byte packed vertices, one opaque + one transparent mesh per chunk, one shared shader material each. Edited chunks (and border/corner neighbours) jump the queue.
- Custom shaders: per-block colour variation, procedural patterns (speckle, brick, planks, tile, glass frame, log rings, water shimmer) that keep greedy merging intact, soft block edges, radial fog, emissive lamps.
- Voxel DDA picking, fixed-timestep physics with swept AABB collision, auto step-up onto 1-block (0.5 m) ledges with camera smoothing, flying and swimming.
- Startup Plot island: gentle hills, beach, trees, a pond, ocean all around.
- Desktop (pointer lock) and mobile (nipplejs joystick, look drag, big buttons, hold-to-repeat) controls. No page scroll or zoom; safe areas respected.
- Sky dome with day colours, sun, drifting toy clouds.
- FPS counter, Low/Medium/High graphics (view distance, pixel ratio, AA, shader patterns), auto-drop to Low below 45 fps.

Measured in headless Chromium (software GL, so GPU numbers are pessimistic) at Medium: first playable frame ≈ 0.6–0.9 s, ≈ 3–4 ms per 32×32 chunk mesh job (off the main thread), ≈ 60–95 draw calls and ≈ 60–100k triangles, 0.5–1.3 ms of main-thread CPU per frame.

### Phase 2 — Kits, catalog, Modern City ✅
- 15 build kits drawn at half-block detail: wall, window wall, door wall, column, floor, stairs, flat roof, picket fence, peaked roof, full room, full house, road tile, pool, tree and a stackable tower floor. Window frames and sills, door frames, eaves, a chimney, porch canopy and lamps.
- Ghost preview of the whole kit (green when you can afford it, red when you can't or it's locked), auto-facing from where you look, R / ⟳ to turn it, price tag by the crosshair. Aim anywhere at a tower floor and the next one snaps on top.
- Kits are placed in one go, carve their doorways and interiors, never touch bedrock, and push you up if they land on you. Single blocks are never placed inside you.
- Undo / Redo (last 30 actions) refunds or re-charges exactly what the action cost.
- Build catalog bottom sheet with Kits / Blocks / Home / Tech tabs, real 3D kit thumbnails (rendered in one offscreen batch, one read-back), prices and lock badges. Material picker in the catalog and a quick material chip above the hotbar.
- Money and unlock tiers: Starter → Home ($400) → Tech ($1,500) → Mega ($5,000), unlocked from the catalog. Modern City starts with $500, Startup Plot with $300. Creative makes everything free and unlocked and allows flying.
- Modern City: a 6×6 road grid with asphalt, dashed centre lines, curbs, zebra crossings and lamp posts with arms; houses with hedges, flower beds and mailboxes; apartment blocks with balconies and lobbies; shop rows with striped awnings and lit signs; glass office towers; a central park with a two-tier fountain and a pond. You start on the sidewalk outside your own house (gold mailbox).
- Default hotbar: wall, window wall, door wall, floor, flat roof, stairs, tree, plaster, glass.

Stubbed until later phases: Home and Tech tabs are empty (props come in phase 3), the Upgrades button opens the catalog, Use does nothing yet, "Save & quit" just resumes (phase 4), tower stacking only knows floors you placed this session.

## Project layout
```
src/
  engine/   renderer materials, sky, input, touch controls, player physics, DDA raycast
  world/    block registry, chunk constants, main-thread World (data, edits, worker pool, meshes),
            greedy mesher, worker entry + message protocol
  gen/      seeded RNG, terrain generators (Startup Plot, Modern City), shared features (trees…)
  build/    kits, builder (placement, ghost, stacking), undo/redo, hotbar items (blueprints in phase 4)
  sim/      economy (money, tiers); phase 3: props, needs, power, upgrades, day/night
  ui/       HUD, catalog sheet, material picker, 3D kit thumbnails, overlays, icons, styles
  save/     settings (phase 4: IndexedDB worlds, autosave, export/import)
tests/      vitest unit tests
scripts/    smoke.mjs (Playwright)
```

## Licenses
three.js, simplex-noise and nipplejs are MIT; idb-keyval is Apache-2.0. The Fredoka font is SIL OFL 1.1. See `THIRD_PARTY_NOTICES.md`.
