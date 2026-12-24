# Development log

## Session 1, 24 December 2026
**Built:** the project; a deterministic simulation core (entities, terrain, navigation, clock, citizens, history, saves); the island, village and people in original procedural geometry; full day and night lighting; desktop, phone, VR and passthrough controls; a tool board held in the left hand; saves with backups; developer inspector.

**Checked:** 16 unit tests, including 25 generated islands and an exact save-and-continue comparison. 16 desktop and phone checks with real input events. 22 checks in an emulated Quest 3. No physical headset.

**Measured on the build machine (CPU only):** new island 0.2 s, one simulated day 78 ms, load 56 ms, one sculpt step 2 ms, save file about 330 KB.

**Fixed on the way:** woodland spots nobody could reach on some seeds; slow world generation (0.8 s to 0.2 s); planting speed that depended on frame rate; a crash in the island's underside on some seeds.

**Next:** try it on a Quest, then finish Milestone 2 with resource gathering and construction.
