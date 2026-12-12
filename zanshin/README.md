# ZANSHIN: Shinobi Universe Online

An original anime ninja open-world action RPG for the browser. Play it on a computer with keyboard and mouse, on a phone or tablet with touch controls, or with any standard game controller.

It plays like a superhero action MMO: you build a character, pick a path, a mentor, an element and a weapon, and fight through four lands with combos, jutsu and an ultimate. It is single-player and runs entirely in the browser, with no account and no server. Progress saves on the device.

**Play:** https://tresterling003.github.io/tresterlingiii/zanshin/play/ (live once this folder is merged to `main`).

![Title screen over Sakuramori](docs/title.jpg)

## What's in it

**Character creation.** You choose:
- **Path:** Guardian or Outlaw. NPCs speak to each path differently.
- **Mentor:** one of six, each with a bonus to critical chance, jutsu damage or health.
- **Element:** Fire, Water, Lightning, Wind or Earth.
- **Weapon:** katana, kunai, staff or fists.
- **Movement style:** Wind Glide, Flash Step or Shadow Leap.
- **Look:** build, hair, colours, masks, headband, scarf and coat.

**Combat**
- **Melee:** light chains, launchers (light, light, heavy), slams, air combos, dive attacks and a charged crescent wave.
- **Defence:** lock-on, soft targeting, and blocking with a parry on a well-timed block. Dodge rolls or blinks, with slow motion on a perfect dodge. When knocked down you can substitute (a log decoy).
- **Jutsu:** each element has four jutsu with ki costs, cooldowns and ranks.
- **Ultimates:** a full-screen anime cut-in, such as Crimson Starfall, Leviathan Surge, Heaven's Wrath, Tempest Dragon or Titan's Fist.
- **Feel:** hitstop, screen shake, damage numbers, a combo counter and weapon trails.

**Movement.** Sprint, triple jump, glide, air dash, wall-run, wall-jump and vault. Rooftops and cliffs are all reachable.

**Enemies.** Melee fighters, kunai throwers, sand slingers, armoured brutes with unblockable charges, Syndicate agents that blink and vanish, golems, wraiths and enforcers. Enemies share "attack tokens" so a group circles you instead of piling in at once.

**Bosses.** There are five boss fights with telegraphed patterns, enrage phases, poise breaks and summons:
- **Gorrum the Iron Oni:** quakes and charges.
- **Zaruk of the Dunes:** burrows, spikes and tornadoes.
- **Mizuchi:** a water serpent that rises from the lake.
- **The Hollow Mask,** fought twice: at Rainspire's Monolith, then in the finale with clones, meteors and a fire dragon.

**The world**
- **Sakuramori:** a walled village under the Guardian Overlook, with a training ground, gate, market, forge and pagoda.
- **Sunscar Canyon:** red-rock sand villages.
- **Mirror Falls:** a lake ringed by waterfalls, where you can meditate behind the falls.
- **Rainspire:** a neon city in endless purple rain.
- **The finale:** the village at night under a rain of fire.

**RPG systems**
- **Levels and skills:** levels 1–30, skill points, and six skill trees (Might, Vitality, Ki Flow, Agility, Precision, Overdrive). Jutsu go up to rank 5.
- **Gear:** six slots across five rarities, with a Combat Rating.
- **Story:** seven story quests with dialogue.
- **Side content:** bounties, 20 Spirit Shards to find, and feats.
- **Craft & Forge:** recipes and blueprints, plus an Inventory & Weight system with bags.
- **Marketplace:** buy and sell, with search and category, rarity and price filters.

| Combat | Character | Craft & Forge |
|---|---|---|
| ![Combat](docs/combat.jpg) | ![Character](docs/hub.jpg) | ![Forge](docs/forge.jpg) |
| **Marketplace** | **Rainspire** | **The village at night** |
| ![Market](docs/market.jpg) | ![Rainspire](docs/rain.jpg) | ![Night siege](docs/night.jpg) |
| **Phone (touch)** | **Controller** | **Map & fast travel** |
| ![Phone](docs/phone-landscape.jpg) | ![Controller](docs/gamepad.jpg) | ![Map](docs/map.jpg) |

## Controls

| Action | Keyboard & mouse | Controller | Touch |
|---|---|---|---|
| Move | WASD | Left stick | Floating stick (left half) |
| Camera | Mouse (click to capture) | Right stick | Drag on the right side |
| Light / heavy attack (hold heavy = charge) | Left / right mouse | X / Y | ⚔ / 💥 |
| Jump (double, triple; hold = glide) | Space | A | ⤒ |
| Dodge (hold = sprint) · air dash · substitution | Shift | B | 💨 (full tilt on the stick also sprints) |
| Block (tap on impact = parry) | Q or Ctrl | LB | 🛡 |
| Jutsu 1–4 | 1 2 3 4 | Hold RB + X / Y / B / A | 1–4 |
| Ultimate | R | RB + LB | 奥 |
| Throw shuriken | F | RT | ✴ |
| Lock-on / switch target | Tab · Z / X | LT · D-pad ← → | ◎ |
| Interact / talk | E | D-pad ↑ | ✋ (appears when near) |
| Ration / ki pill | H | D-pad ↓ | 🍙 |
| Menu · Map · Bag | Esc · M · I | Start · View | ☰ 🗺️ 🎒 |

Menus work with the mouse, touch, the arrow keys and Enter, or the D-pad and A/B, with LB/RB to switch tabs. Settings cover graphics quality, camera sensitivity, invert Y, camera distance, volumes, touch button size and opacity, rumble, and an FPS counter.

## Run it locally

```bash
cd zanshin
npm install
npm run dev          # http://localhost:5173
npm test             # unit tests (stats, inventory, crafting, quests, feats, saves, data integrity)
npm run build        # type-check + production build into dist/
npm run smoke        # plays the built game in headless Chromium: desktop, phone touch, simulated gamepad
npm run build:live   # rebuild the GitHub Pages copy in play/
```

`npm run smoke` needs Playwright and Chromium available to Node. It checks the title screen, character creator, movement, combos and jutsu, quest dialogue, every pause-menu tab, the forge, the market, travel and the night siege. Then it plays on a phone in landscape and portrait (stick, buttons, menu) and with a simulated controller (menus, stick, RB + X jutsu, Start/B). `SHOTS=docs npm run smoke` refreshes the screenshots in `docs/`.

Two developer pages are served by `npm run dev` but are not part of the build. `gallery.html` shows characters and their animation poses, and `zoneview.html?z=desert` renders a zone from a set camera (add `&night=1` for the night village).

## How it's built

TypeScript, [three.js](https://threejs.org) and Vite. Nothing is downloaded at runtime, because every asset is generated in code:
- **Characters:** skinned meshes with procedural animation.
- **Rendering:** toon shading with ink outlines.
- **World:** zones built from heightfields and instanced props.
- **Effects:** particles, trails, slashes and sigils.
- **Audio:** music and sound synthesised with the Web Audio API.

| Folder | Contents |
|---|---|
| `src/core` | input (keyboard, mouse, touch, Gamepad API), audio synth, saves, RNG, maths |
| `src/three` | toon materials, character rig and animation clips, camera rig, VFX |
| `src/world` | collision, zone builder, props, sky and weather, the four zones |
| `src/entities` | player controller, enemy AI, bosses, NPCs, projectiles, loot |
| `src/game` | the game loop, combat resolution, jutsu system, quests and camps |
| `src/systems` | levels, stats, gear, inventory, crafting, quests, feats (pure logic, unit tested) |
| `src/data` | jutsu, creator options, items and recipes, enemies, quests |
| `src/ui` | HUD, touch controls, menus, screen effects |

This is an original game. Its characters, story, world and art are made for this project, and it is not affiliated with any existing franchise.
