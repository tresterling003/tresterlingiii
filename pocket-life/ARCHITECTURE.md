# Architecture

## Stack: Three.js, WebXR, TypeScript, Vite
Chosen after inspecting the environment (Linux container, Node 22, Chromium, no engine, GPU or headset) and the repository, which is browser-based and already ships a Quest title through WebXR.
- One codebase covers Quest standalone, PC VR, passthrough, desktop and phones, with no store or install step.
- Everything can be built, run and tested here.
- **Trade-off:** a browser has less headroom than a native engine. The simulation has no rendering dependency, so it can move to a native client if measured headset performance demands it.

Godot 4 was the runner-up: strong native Quest export, but its editor and exports could not be downloaded or exercised in this environment.

## Layers
```
input/ (mouse, touch, keys, controllers, hands) --commands--> sim/World --changes--> view/ (Three.js)
ui/ (page)  and  input/palette (board in the headset)            |
                                                            storage/ (IndexedDB)
```
| Folder | Role |
|---|---|
| `src/sim` | Authoritative world: entities, terrain, navigation, clock, citizens, generation, saves. No rendering or browser UI. |
| `src/life` | Living on the island: what is in reach, conversations, shifts. Shared by page and headset. Changes go to the simulation as `live` commands. |
| `src/view` | Draws the world. `Stage` owns the single scene, with everything under one scaled root. |
| `src/input` | Turns gestures into `Toolbox` strokes, which become world commands. |
| `src/ui` | Page interface, sound, developer panel (F2). |
| `src/storage` | Browser database with backups. |

## Choices
- **Heightfield, 257 x 257 at 1 m**, drawn in 64 chunks; flat seabed chunks use two triangles. Cheap to edit, query and save. No overhangs or caves; those will need separate meshes.
- **Materials** live in `src/view/look.ts`. One sheet of 14 pictures serves every surface; `Geo` stores which picture and where on it per corner, so a whole village is still one draw. `SKIN` names them, colours pick a default, `wear()` overrides.
- **Sky light** is baked from the sky itself about five times a game hour (`SkyView.reflect`).
- **Camera effects** are in `src/view/post.ts`, used on computers only and never in a headset. `Governor` drops the dearest first when frames are slow.
- **Water** samples the live height texture, so shorelines and foam follow edits at once.
- **Instancing** for trees, rocks, grass and people; the village is a single merged mesh.
- **Fixed 5-second ticks.** Same results at any frame rate, speed or after a reload.
- **Own A\* grid** instead of Recast: the terrain changes under people's feet, and patching a small grid takes about 2 ms.
- **Room units are metres.** The root's scale is the miniature's size, so entering life mode is a change of scale, not of world. On a screen the camera flies in without a cut; in a headset it blinks, to avoid sickness.
- **Rooms** are built inside the real building only while you are in it, behind one-sided outer walls and windows, so you look out at the real street.
