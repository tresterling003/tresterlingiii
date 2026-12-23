# After Hours: Blackbriar High VR

The original game, now playable in a VR headset (WebXR) as well as on a normal screen. Same school, monster, story and saves.

## Play it on a Quest

VR only starts from `https://` or `localhost`.

- **Easiest:** on a computer, unzip this, go to https://app.netlify.com/drop and drag the folder in. Open the link it gives you in the Quest browser and press **Enter VR**. Anyone with that link can open it.
- **With a cable (developer mode on):** in this folder run `npx http-server -p 8080 -c-1`, then `adb reverse tcp:8080 tcp:8080`, and open `http://localhost:8080` in the Quest browser.
- **PC VR:** run the same server and open `http://localhost:8080` in Chrome.

## Controls

| | |
|---|---|
| Left stick | Walk. Click to run |
| Right stick | Turn. Pull down to crouch (or really crouch) |
| Grip (either hand) | Grab: doors, bolt, lockers, computer, cart, bins. Hold to unscrew vents and to hold the office door |
| Right trigger | Vacuum / mop, and select in menus |
| Left trigger | Flashlight |
| A | Use what you point at. B: change tool |
| X | Hide in a locker / step out |
| Y | Backpack. Hold for pause |

Pause has VR comfort options: snap or smooth turn, teleport, seated, hand swap, height, recenter, edge darkening, gentler jump scares.

## Not tested or not finished

- Built and tested in an emulated Quest 3, not a real one. Comfort, frame rate and controller angles need a real headset.
- Tested solo. Co-op between VR and flat players uses the same code as before but has not been tried.
- Tracked controllers only, no bare-hand tracking. Tools are one-handed.
- The first seconds after Enter VR may stutter while the headset prepares graphics.
- "Quit to title" and "Leave" reload the page, which exits VR.
- If it runs slowly, set Quality to Low in Pause and reload.

VR code is in `client/vr/`. `client/vendor/meshopt_simplifier.js` is meshoptimizer (MIT, Arseny Kapoulkine).
