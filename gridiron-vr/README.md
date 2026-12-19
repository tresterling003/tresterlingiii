# Gridiron VR: Stadium Legends

A first-person VR American football game that runs in the web browser of an **Oculus Quest 1** (and newer Quests, the Rift and desktop browsers). You play quarterback in front of a packed crowd of about 118,000 fans. You can drop back, scramble, jump, juke, spin, truck, stiff-arm, shake off sacks and throw by swinging your arm.

> **An original game.** The Pro Gridiron League and its 16 teams, players, stadiums and logos are all fictional. This game is not affiliated with the NFL or any real league, team or game studio.

![Play call screen on the field](docs/playcall.jpg)
![Pre-snap view from the pocket with the full stadium](docs/presnap.jpg)

## Features

- **First-person QB.** You see through the facemask and your own body and hands (both can be turned off).
- **Real throwing.** Hold grip on the ball hand, swing and let go. Your hand's speed and direction set where the ball goes, and the Arm Power stat scales it. Aim assist (off, low, medium or high) nudges the ball toward the receiver you were throwing at. A soft flick hands the ball off.
- **Run however you want.** Left stick to run, sprint with a stamina bar, jump over divers (A), juke (X), spin (B) and truck (right-stick click). You can also do it with your body: duck into a tackler to truck him, punch your free hand at him to stiff-arm, or step and turn for real jukes and spins.
- **Break sacks.** When you get wrapped up, shake both controllers hard (or mash Space on a computer) before the meter runs out.
- **Full games.** Coin toss, kickoffs and returns, a 20-play playbook (passes, play action, screens, runs, read option, QB draw and sneak, punt, field goal), kick the PAT or go for two, a game clock with a two-minute warning, halftime, a scoreboard and jumbotron, and a PA announcer.
- **Defense is simulated.** When the other team has the ball, the game simulates their drive, shows a drive summary, then hands you the ball back.
- **Season mode.** A 10-game schedule against the rest of the league, standings, simmed results for every other game, sim-a-week if you want to skip, and a 4-team playoff ending in the Gridiron Bowl.
- **Practice** (any play, no clock) and a **Target Range** throwing challenge with moving rings and a saved best score.
- **Create your player.** Name, jersey number, team, height, skin tone, glove and cleat colours, visor, throwing hand, an archetype (Pocket Passer, Scrambler, Dual Threat, Tank) and your own split of 485 attribute points across Speed, Agility, Strength, Arm Power, Accuracy and Stamina.
- **Career stats** and records are kept across games. Everything saves on the headset (browser local storage).
- **The stadium.** 118,674 animated fans in one draw call who cheer, groan and roar with the game. Also two benches with your sideline, lights, a jumbotron, end-zone art and weather (night, day, rain or snow).
- **Comfort options.** Snap turning (30° or 45°) or smooth turning, a comfort vignette, seated play, and moving toward where you look or where your hand points.

## How to get it on your Quest 1

The game is a web page (WebXR), so there is nothing to sideload and no developer account needed. That matters for the Quest 1, which no longer gets new store apps but still has the Meta Quest Browser.

1. **Put it online.** This repository serves its `main` branch on GitHub Pages. Once this folder is merged into `main`, the game is at
   **https://tresterling003.github.io/tresterlingiii/gridiron-vr/**
   (WebXR only works over HTTPS, which GitHub Pages gives you.)
2. On the headset, open **Browser** (Meta Quest Browser) and go to that address. Bookmark it, or use the browser menu to add it to your library or home screen if your version offers that.
3. Wait for "Stadium ready", then press **ENTER VR**. Allow the VR permission if asked.
4. Clear some space in your Guardian. If you'd rather sit, turn on **Settings → Seated play**: the game raises you to standing height.
5. If your Quest 1 gets choppy, go to **Settings → Graphics: Low**. That halves the crowd and cuts texture sizes.

Your player, settings, season and records are stored in that browser on that headset.

### Oculus Rift / Rift S

Use a PC browser that supports WebXR (Chrome or Edge) with the Oculus app set as the active OpenXR runtime (Oculus app → Settings → General → OpenXR Runtime). Open the same address and press ENTER VR.

### No headset?

Click **Play on this screen** to play with keyboard and mouse. It's handy for trying things out.

## Controls

| Action | Quest / Rift | Computer |
|---|---|---|
| Run | Left stick | WASD |
| Sprint | Click left stick, or hold left trigger | Shift |
| Turn / look | Right stick (snap or smooth); your head | Mouse (click the game to lock the pointer) |
| Hike the ball | A | Space |
| Throw | Hold grip on the ball hand, swing, let go | Hold left mouse button, release (aim with the ring) |
| Hand off / pitch | Let go of the ball with a soft, slow swing (under throwing speed) | H |
| Jump | A (after the snap) | Space |
| Juke | X, or step and lean for real | Q |
| Spin | B, or spin your body | E |
| Truck | Right-stick click, or duck into the tackler | F |
| Stiff arm | Punch your free hand at the tackler | R |
| Break a sack | Shake both controllers hard | Mash Space |
| Fair catch (returns) | Raise a hand above your head | C |
| Kneel for a touchback | Crouch down in the end zone | K |
| Pause | Y | Esc or P |
| Menus | Point the laser, pull the trigger | Mouse |

Lefty? Set **My Player → LEFTY** and the ball goes in your left hand.

## Game modes

- **Play Now.** An exhibition game. Pick both teams, difficulty (Rookie, Pro, All-Pro, Legend), quarter length and weather.
- **Season.** Play as your player's team. Play or sim each week, see the standings, and win the top-4 playoff to lift the Gridiron Bowl.
- **Practice.** Call any play, see how it develops, and repeat it with no clock.
- **Target Range.** 10 throws at rings from 10 to 50 yards. Bullseyes count double. Later levels move the rings.

## Settings

Turning, comfort vignette, aim assist, route lines, the yellow first-down line, show my body, seated play, move direction (head or hand), crowd, effects and music volume, PA announcer, and graphics quality (Auto, Low or High). Auto picks Quest-friendly settings on a Quest and full detail elsewhere.

## Tips for a smooth Quest 1

- Close other browser tabs before entering VR.
- If the frame rate dips, use **Graphics: Low**.
- Re-centre with the Oculus button (hold it) if the field ends up off to one side.
- Adding `?q=low` to the address forces Low quality for one visit.

## For developers

There is no build step. It's plain ES modules plus a vendored copy of three.js (r170), loaded through an import map. Serve the folder with any static server:

```bash
cd gridiron-vr
python3 -m http.server 8000
# open http://localhost:8000 in a desktop browser
```

**Testing on a Quest over USB** (developer mode on, adb installed): run `adb reverse tcp:8000 tcp:8000`, then open `http://localhost:8000` in the Quest Browser. Localhost counts as a secure origin, so WebXR works without HTTPS. Errors are printed in red at the bottom of the page, because a headset has no console.

**Unit tests** cover game logic: the yard mapping, throw physics helpers, the drive simulator, the playbook, archetypes and the save format. They run on Node 20 or newer with no dependencies:

```bash
cd gridiron-vr
node --test
```

### Layout

```
index.html            entry page, import map, VR/desktop buttons, on-screen error box
js/main.js            App: renderer, WebXR session, world building, modes, season, save, main loop
js/core/              util (coords, maths), input (XR controllers + keyboard/mouse), audio (synth crowd/SFX/announcer), save, names
js/actors/            humanoid (instanced player bodies), athlete (AI players), user (you: movement, moves, throwing, body), ball
js/game/              data (teams, ratings, playbook, routes), play (one live play: AI, blocking, tackling, catching),
                      match (game flow, clock, downs, scoring), sim (opponent drives and simulated games), targets (Target Range)
js/world/             stadium, crowd (instanced fans), field, jumbotron, sideline, env (sky, lights, weather), fx
js/ui/                panel (canvas-texture panels with laser/mouse input), screens (all menus), hud (wrist board + desktop HUD)
vendor/               three.module.min.js (r170) and its MIT licence
tests/                node:test unit tests
```

Coordinates are in metres. The field runs along Z, and your offense always drives toward −Z.

## Credits

- **three.js** r170, MIT licence (see `vendor/three.LICENSE`). It handles all rendering and WebXR.
- Everything else (code, models, the synthesised crowd and sound effects, textures) was written from scratch for this project. I looked for an open-source VR football game to build on and didn't find one that is maintained and usable, so the gameplay, AI and stadium are original.
- Reference reading: Meta's WebXR documentation for the Quest Browser, and the WebXR Device API spec.
