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
src/engine    geometry, materials, stage, physics, hands, audio, desktop input, VR input
src/room614   the room: architecture, furniture, documents, interactive props, window
src/ui        captions, belt, menus (HTML on desktop, a floating panel in VR)
src/game.ts   connects touches to puzzle actions and puzzle results to the world
```

**State is a set of facts** (`open:safe`, `have:key`, `know:order`). Actions need facts and add facts. The running game, the hints, the solver, the save file and the developer viewer all use the same action list, so they cannot disagree.

**One hand.** The mouse crosshair, controllers and tracked hands all fill in a `Hand` (position, direction, pressed, held). `Interactions` only sees hands. That is why a desktop playthrough also tests most of the VR game.

**Saves** store the completed actions plus item places. Loading replays the actions; impossible or damaged progress is ignored.

## Lighting
Bounced light is computed offline and stored in four separately dimmable groups (bedside lamps, ceiling, bathroom, window), so switches and lightning work without real-time lights. Static objects read it from vertices and an atlas; moving objects read a 3D grid of light probes. The only real-time light is the ultraviolet torch. A signature of the geometry detects a stale bake.

**The mirror** is an opening onto a reversed copy of the bathroom, which costs one extra room rather than a second full render.

## Performance design
Target: 72 frames per second on Quest 3S. **Not yet measured on a headset.** What is in place: baked light, merged static meshes, room-by-room culling, fixed foveation, a constant number of lights, no shadow maps, no post-processing. The bathroom view (with its reflection) is the heaviest: 115 draw calls and 199,000 triangles.

## Tests
| | Covers |
|---|---|
| `npm test` | Rules, solver, 300 generated rooms, hints, saves |
| `playtest` | Real page and input events, start to end card. Only stands where the player could walk |
| `xrtest` | Emulated Quest 3: start to hallway with controllers, basics with tracked hands |
| `smoke` | The release build from a sub-path: menus, settings, hint, pause, resume |
