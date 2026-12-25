# Development log

## Session 4, 25 December 2026
**Asked for:** keep going and make it better.

**Built:** residents with purses; nine kinds of place to buy and improve; a garden with five crops; a courier round; parties on the green with a band, cake, lanterns, dancing residents and a rhythm game; remarks as you pass; two chapters, with a carousel to ride and a castle.

**Saves:** version 4. Older islands upgrade on opening, tested from version 1.

**Checked:** 55 unit tests; browser checks for shaping, saving, touch, living, goals and the new town suite (garden, dance, courier round on foot, buying the cafe); the emulated headset. No physical headset.

**Next:** richer graphics from free sources.

## Session 3, 24 December 2026
**Asked for:** objectives, missions and rewards, because it was not much fun yet.

**Built:** five chapters of goals with unlocks; ranks and stars; three daily tasks; favours from residents; golden shells; fishing; the Lighthouse Dash; a balloon and Ferris wheel to ride; statue, fireworks and rainbow; furniture, wallpaper and a bicycle by post; a goal list, journal, guide arrow and celebrations. Save version 3.

**Checked:** 47 unit tests; browser checks including a full run through goal, favour, shell, fish, race and catalogue with real input; emulated headset. No physical headset.

**Next:** more chapters and events, residents who earn and spend.

## Session 2, 24 December 2026
**Asked for:** adding land, people, buildings, animals and weather, and entering the world to live in it.

**Built:** a wider sea (257 grid) with a tool for new land; nine placeable building kinds, roads, newcomers who find homes and jobs, eight animal kinds, six kinds of weather with lying snow, removal and undo for all of it. Life mode: a character, a continuous flight from miniature to full size, collisions, rooms behind the real walls and windows, drawers and lights, a bag, grocer, cafe job, money ledger, cooking, eating, sleep, conversations and gifts that people remember. The same in the emulated headset with stick walking and snap turns.

**Saves:** version 2. Islands from the first release open unchanged, tested with a real file from that release.

**Checked:** 35 unit tests, browser checks for shaping, saving, touch and living, 32 checks in an emulated Quest 3. No physical headset.

**Fixed on the way:** a tap shorter than one frame did nothing; goods on shop shelves were colourless; lights did not come on when you walked in at night.

**Next:** residents using the same money and shops, furniture you can arrange, more interiors.

## Session 1, 24 December 2026
**Built:** the project; a deterministic simulation core (entities, terrain, navigation, clock, citizens, history, saves); the island, village and people in original procedural geometry; full day and night lighting; desktop, phone, VR and passthrough controls; a tool board held in the left hand; saves with backups; developer inspector.

**Checked:** 16 unit tests, including 25 generated islands and an exact save-and-continue comparison. 16 desktop and phone checks with real input events. 22 checks in an emulated Quest 3. No physical headset.

**Measured on the build machine (CPU only):** new island 0.2 s, one simulated day 78 ms, load 56 ms, one sculpt step 2 ms, save file about 330 KB.

**Fixed on the way:** woodland spots nobody could reach on some seeds; slow world generation (0.8 s to 0.2 s); planting speed that depended on frame rate; a crash in the island's underside on some seeds.

**Next:** try it on a Quest, then finish Milestone 2 with resource gathering and construction.
