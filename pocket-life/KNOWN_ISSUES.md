# Known issues and limits

## Not verified
- **No real headset has run this.** VR and passthrough were exercised only in an emulated Quest 3. Frame rate, comfort, controller angles and passthrough appearance are unknown.
- Bare-hand input is written but untested.
- Frame rate on a real GPU is unmeasured. This environment renders on the CPU. The scene is roughly 50 to 90 draws and 200k to 330k triangles, shadow pass included in the higher figures.

## Limits of this build
- Building interiors do not exist. People inside a building are not drawn.
- Buildings, roads and props cannot be added, moved or removed, and the ground beside them cannot be sculpted.
- All water is at sea level: no sloping rivers or mountain lakes. No caves or overhangs.
- People at benches and tables stand rather than sit.
- The village plan is the same on every island; land, trees, colours and house details vary.
- Food and company needs steer choices, but nothing is bought, earned or eaten.
- Mixed reality places the island in front of you; it does not detect tables or remember its place in the room.
- Undo is cleared when the game closes.
- History and entity counts have no upper limit yet.
- Saves belong to one browser on one device. Export to move them.
