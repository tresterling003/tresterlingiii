# BlockLife

A 3D town builder for the browser: Minecraft-style voxel building plus a Sims-style life sim, with a purpose. You found a town,
furnish homes and workplaces, and grow it from a Hamlet to a Metropolis while keeping residents happy and the books balanced.
Built with Vite + TypeScript + three.js. Smooth play on phones and desktop is the #1 priority.

## Play it

**https://blocklife-gold.vercel.app**: open it on a phone or computer.

- **Add it to your home screen** to get an app icon and full screen with no browser bars.
  - **iPhone/iPad:** open the link in Safari, tap Share, then *Add to Home Screen*.
  - **Android:** open the link in Chrome, tap ⋮, then *Add to Home screen* (or *Install app*).
  - **Computer:** in Chrome or Edge, click the install icon in the address bar.
- **Updates:** each time a new version is published, the app picks it up the next time you open it. If you're already playing, a *New version ready* banner offers a restart. Settings shows which version you're on.
- **Offline:** once opened, the game starts without a connection too.
- **One file:** `npm run build` also writes `dist/blocklife.html`, the whole game in a single file that opens straight from a download, no server needed. It has no offline install or auto-updates.

Hosting: Vercel project `blocklife` (root directory `blocklife/`, settings in `vercel.json`). It builds from GitHub: publishing an update means pushing, then creating a production deployment of that commit (Vercel dashboard → blocklife → Deployments, or the Vercel API).

## Run it

```bash
cd blocklife
npm install
npm run dev          # http://localhost:5173 (also on your LAN, so you can open it on a phone)
npm run build        # type-check + production build in dist/
npm run preview      # serve the production build
npm test             # unit tests (mesher, DDA picking, physics, generation, building detection, town sim)
npm run build && npm run smoke              # headless Chromium: load, town (work, resident, report), walk, build, undo, catalog, perf
npm run build && MOBILE=1 npm run smoke     # same, emulating a phone in landscape
npm run build && QS='&mode=plot' npm run smoke   # same on the Startup Plot
```

URL options for development: `?seed=some-seed`, `?mode=plot|city` (city is the default until the main menu lands in phase 4) and `?creative=1` to start in Creative mode (free, everything unlocked, flying, no needs). Creative mode can also be switched in the pause menu.

## Controls

| | Desktop | Mobile |
|---|---|---|
| Move | WASD / arrows | Left thumb: floating joystick |
| Look | Mouse (click to lock the pointer) | Drag on the right side |
| Build / Break (or pick up furniture, 75% back) | Left click / right click (hold to repeat) | Build / Break buttons (hold to repeat) |
| Use furniture (sleep, eat, work…) | E (aim at it) | Use |
| Jump / fly up | Space | Jump |
| Fly toggle / down | F / Shift | Fly / Down |
| Hotbar | 1–9, mouse wheel | Tap a slot |
| Build catalog | B (or the grid button) | Grid button |
| Town panel (goals, people, buildings) | T (or the house button, or tap the goals) | House button / goals |
| Rotate a kit or furniture | R | ⟳ button (shows while a kit or furniture is selected) |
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

(Phase 3 replaced the paid tier unlocks with town levels, and the Home / Tech tabs with Home / Work / Power furniture.)

### Phase 3 — Grow the town ✅
The game now has a goal. **You found a town and grow it**, with some pressure along the way.

- **Furniture** (26 pieces in Home / Work / Power tabs, each a little box model with a 3D thumbnail): beds, toilet, fridge, stove, shower, sofa, TV, tables, chairs, lamps, plants, bookshelf, hot tub; computer desk, shop counter and shelf, café counter and tables, park bench, arcade, server rack, statue; solar panel, generator, wind turbine. Ghost preview, R to turn, snaps against walls and down onto the floor, right-click picks it up for 75% back, undo/redo.
- **Buildings are recognised from what you put in them.** Furniture inside walls and a roof makes a building (each tower floor is its own): bed + toilet + fridge/stove = **home**, computer desks = **office**, counter + shelf = **shop**, café counter + café table = **café**, arcade machines = **arcade**, a bench near trees = **park**. Aim at furniture to see what its building still needs.
- **Residents** move into free beds in homes (one every couple of hours while the town is doing well), take jobs at desks and counters, and wander around their home or go to work from 8 to 5. Each has a happiness score from their home's comfort (decor, sofa, windows, space), having a job, a shop and something fun within 60 m, power, and whether the town is in debt or broke a promise. Two unhappy mornings in a row and they move out.
- **Town levels**: Hamlet → Village (4 residents) → Town (12) → City (30) → Metropolis (60). Each level pays a bonus and unlocks the next tier of furniture, kits and materials.
- **Goals**: story goals guide the start (move in, work, build a home for someone, give them a job, open a shop, reach Village). After that, residents make **timed requests** (a job, a shop nearby, something fun, more comfort, power at night, spare beds) with rewards. Miss the deadline and they get upset. Up to three at once, shown on the left of the screen and in the Town panel.
- **Day/night clock**: a day lasts 8 real minutes. Each **morning report** (6 AM, the clock stops while it's open) adds up rent, taxes, shop/café/arcade takings, office and server income, minus upkeep and generator fuel. Money can go negative (debt makes everyone unhappy).
- **Power**: the old town grid gives 4 ⚡; beyond that, solar works only in daylight, wind varies, generators are steady but cost fuel. Workplaces draw power during work hours, homes all the time. Short at night or in a power cut: residents are unhappy and powered things stop working.
- **Your needs**: energy, hunger, fun and hygiene drain over time. Use furniture to refill them: sleep (skips about 6 hours), eat, relax, shower. Below 20, you move slower and earn half pay. **Working at your desk** pays $12 and takes an in-game hour.
- **Two starts**: Modern City gives you a furnished house next to empty houses, shops and offices to fill. Startup Plot gives you $450 and your bed, fridge and desk free: build a room and move in.
- Town panel (T): goals, demand bars (homes, jobs, shops, fun), money forecast, power, residents with their moods and complaints, and every building with what it's missing.

Stubbed until later phases: "Save & quit" just resumes (phase 4: saving), residents switch between home and work instead of walking the streets (phase 5), no sound yet (phase 5), tower stacking only knows floors you placed this session.

### Graphics pass ✅
Less "Minecraft squares", same building blocks.

- **Smooth ground and foliage.** Grass, dirt, sand, stone, leaves and hedges are meshed as one smooth surface (surface nets with relaxation, shared normals across chunk borders, flat ground merged into crack-free fans), so hills roll, trees are round and hedges are soft. Everything you build stays a crisp block. Settings → *Smooth ground* switches back to classic cubes.
- **Real light.** Every surface is lit by its own normal: a cool sky light from above, warm light bounced off the ground, and the sun, with a soft highlight shoulder so whites don't clip. Dawn, day, dusk and night still follow the clock.
- **Sun shadows** on Medium and High: one shadow map that follows you (snapped to texels so edges don't crawl), soft 4-tap edges, fading in after sunrise. Buildings, trees, furniture and people cast them; glass and water let the sun through, so sunlight falls through windows onto the floor.
- **Surfaces without the grid.** No more per-block checkerboard or grid lines: natural ground gets soft noise patches and grain, built materials keep their bricks, planks and tiles. Windows have one frame per pane instead of one per block, and reflect the sky. Water has rippling normals, sky reflections and a sun glint, matching the ocean.
- **Crisp on every device.** Antialiasing is always on. **Dynamic resolution** renders a little softer while frames are slow and sharpens again when there's headroom; only if that isn't enough does quality step down (once). Settings: *Sun shadows*, *Smooth ground*, *Auto resolution*.
- The smooth mesher adds a few ms per chunk in the workers (about 6–7 ms per chunk vs 3–4 ms for cubes on a desktop CPU).

Still blocky after this pass: stepped roofs (fixed in the detail pass below), and the 0.5 m terraces of the terrain show as soft contour lines when the sun is low.

### Detail pass ✅
- **Rounder ground and trees.** Where the smooth surface curves, the mesher adds points along the bend (curved-surface interpolation from the shared normals), so tree crowns, hedges and hilltops are round instead of faceted. Flat ground costs nothing extra, and both sides of a chunk border add the same points, so no cracks. The amount follows the quality setting: off on Low, some on Medium, the most on High.
- **Sloped roofs.** Roof blocks that step diagonally are drawn as real slopes: the notch above each step and the one below it are filled with a slanted surface, with end caps at the gables and a flat ridge on top. The stair faces underneath aren't drawn. Collision and building still use the blocks; it's only how they look.
- **Rounded block edges.** The outer edges of anything built catch the light like toy bricks: the mesher marks which edges of each face are real outer edges, and the shader bends the normal over a thin band there. Edges against other blocks, the ground or a roof slope stay flat, so there's no grid, and the effect fades out in the distance before it could shimmer.
- **Faces on people.** Residents have eyes that blink, brows and a mouth that follow their mood (a smile when happy, a straight mouth when fine, a frown with sad brows when unhappy, cross brows when a request was missed), plus a nose, ears, hair (short or long, in 8 colours), trousers, a belt, sleeves and shoes. Arms and legs swing as they walk and heads turn while they stand. Everyone is still one draw call: the shader does the posing and picks the face.
- Cost: meshing a city chunk takes about the same time as before (the slopes add about 4% more triangles). Rounder surfaces add about 1 ms per chunk on hilly ground and 1.5–2× the triangles where ground and trees curve.

## Project layout
```
src/
  engine/   shader materials (lighting), sun shadows, sky, input, touch controls, player physics, DDA raycast
  world/    block registry, chunk constants, main-thread World (data, edits, worker pool, meshes),
            mesher (greedy cubes with outer-edge flags, roof slopes, smooth surface nets), worker entry + message protocol
  gen/      seeded RNG, terrain generators (Startup Plot, Modern City), shared features (trees…)
  build/    kits, builder (placement, ghost, stacking), undo/redo, hotbar items (blueprints in phase 4)
  sim/      economy, furniture defs + instanced renderer, building detection, town sim (residents,
            goals, power, morning report), little people, player needs
  ui/       HUD, catalog sheet, material picker, 3D thumbnails, Town panel, morning report, overlays, icons, styles
  save/     settings (phase 4: IndexedDB worlds, autosave, export/import)
tests/      vitest unit tests
scripts/    smoke.mjs (Playwright), icons.mjs (app icons), single.mjs (one-file build)
```

## Licenses
three.js, simplex-noise and nipplejs are MIT; idb-keyval is Apache-2.0. The Fredoka font is SIL OFL 1.1. See `THIRD_PARTY_NOTICES.md`.
