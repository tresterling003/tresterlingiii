# Architecture

## Why the web
The development machine has no game engine, GPU or headset. A browser game can be built, played and tested automatically here, runs in the Quest browser and on PC VR from one address, and has no install step. The cost is less headroom than a native Quest app. The puzzle core has no rendering code, so it could move to a native engine.

| Part | Choice |
|---|---|
| Rendering, VR | Three.js, WebXR |
| Physics | Rapier, only for dropped and thrown objects and line of sight |
| Build, tests | Vite, Vitest, Playwright (installed globally), IWER (Quest 3 emulator) |
| Light baking | `tools/bake.c`, our own path tracer, run offline |

## Layers
```
src/core      puzzle engine, solver, generator, hints, saves   no rendering, no DOM
src/rooms     the arcade and the five newer rooms, on one small framework
src/engine    geometry, materials, stage, physics, hands, audio, desktop input, VR input
src/room614   the room: architecture, furniture, documents, interactive props, window
src/ui        captions, belt, menus (HTML on desktop, a floating panel in VR)
src/shell.ts  what every room shares: menus, hints, saving, endings, captions, the frame
src/show.ts   the unseen host: tension, music, and when a room does something by itself
src/game.ts   Room 614's own rules
src/cut.ts    scenes without words: camera moves and events on a time line; hands over to the player's own eyes
src/vortex.ts being pulled through a screen, which also hides loading
src/film.ts   the film look on ordinary screens: soft glow, grain, darker corners
src/app.ts    one renderer, one headset session, one pair of hands; swaps rooms without leaving VR
```

**State is a set of facts** (`open:safe`, `have:key`, `know:order`). Actions need facts and add facts. The running game, the hints, the solver, the save file and the developer viewer all use the same action list, so they cannot disagree.

**A room** is one file in `src/rooms` (fixed geometry, a class with the moving things and what each puzzle action does) plus its puzzle in `src/core/cases`. `src/core/rooms.ts` is the catalogue: titles, ways out, secrets and the unlocking order.

**What cannot be seen is never offered.** Pointing checks the line of sight against walls, furniture, doors and drawers. `tools/seen.mjs` checks this against what is really drawn.

**The whole game** is `src/core/night.ts` (rules, memories, endings) and `App.startNight`, `fellIn`, `enterRoom`, `onward`. It runs `prologue` (the street and the old arcade), then `arcade` with `app.night` set (his arcade), then a room, then his arcade again. The same `arcade` file without a night is the ordinary hub. A room knows it is part of it by `Shell.night`, and is then saved under `night.<room>`, apart from single play.

**Every clue can be seen.** `tools/clues.mjs <room> <dir>` stands at the nearest spot with a clear view of each sign, note and label, hides it, and fails if nothing changes. It also saves the views, because only a person can say whether a clue is clear. Use `Builder.lift` to raise a clue out of the dark.

**One hand.** The mouse crosshair, controllers and tracked hands all fill in a `Hand` (position, direction, pressed, held). `Interactions` only sees hands. That is why a desktop playthrough also tests most of the VR game.

**Saves** store the completed actions plus item places. Loading replays the actions; impossible or damaged progress is ignored.

## Lighting
Bounced light is computed offline for each room and stored in four separately dimmable groups (in Room 614: bedside lamps, ceiling, bathroom, window), so switches and lightning work without real-time lights. Static objects read it from vertices and an atlas; moving objects read a 3D grid of light probes. Wet ground in the opening is reflected analytically from a list of lamps (`src/rooms/wet.ts`), so it costs no second render. The only real-time lights are the ultraviolet torch and the flashlight in the ward. A signature of the geometry detects a stale bake.

**The mirror** is an opening onto a reversed copy of the bathroom, which costs one extra room rather than a second full render.

## Performance design
Target: 72 frames per second on Quest 3S. **Not yet measured on a headset.** What is in place: baked light, merged static meshes, room-by-room culling, fixed foveation, a constant number of lights, no shadow maps, and no post-processing in the headset. On ordinary screens the film look is on by default, can be switched off, and switches itself off when frames are slow. The opening street is at most 145 draw calls and 99,000 triangles. The bathroom view of Room 614 (with its reflection) was the heaviest when measured: 115 draw calls and 199,000 triangles. Leaving a room frees its memory.

## Tests
| | Covers |
|---|---|
| `npm test` | Rules, solver, 300 generated rooms, hints, saves |
| `rooms <room> <way out>` | Each newer room by each way out, with all secrets and a save and reload half way |
| `hub` | Unlocking, dial, hint budgets, free play, the black box, visiting every room in one sitting |
| `seen <room>` | Everything offered can be seen, with all doors shut and all open |
| `playtest` | Room 614 with real page and input events, all three ways out. Only stands where the player could walk |
| `night` | The whole game from start to each ending; `rooms --night` plays each room for real inside it; `night intro` walks the opening |
| `xrrooms` | The five newer rooms solved in the emulated Quest 3 by touching, gripping, carrying and throwing |
| `holes` | Missing walls, floors and ceilings, with every door open |
| `nurse` | How often careful and careless players are caught |
| `xrtest` | Emulated Quest 3: Room 614 with controllers, basics with tracked hands, and `--tour`: arcade to every room and back without leaving VR |
| `smoke` | The release build from a sub-path: menus, settings, hint, pause, resume |
