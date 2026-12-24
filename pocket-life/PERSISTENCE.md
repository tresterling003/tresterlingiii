# Persistence

- **What is saved:** every entity, exact heights and ground types, roads, history, clock, random state, id counter, and where you left the view.
- **What is not:** navigation, held ground, meshes, grass and flowers. They are rebuilt from the above. Undo steps are not kept.
- **Where:** the browser's IndexedDB. Each write is one transaction. Autosave every 45 seconds and when the page is hidden; at most every 5 minutes the previous save becomes a backup (latest five kept).
- **Files:** export and import from the menu. Use this to move between a computer and a headset, and before clearing browser data.
- **Checks on load:** format, version, checksum, then `checkWorld` (positions, homes, owners, relationships). A damaged save is skipped in favour of a backup and the player is told.
- **Versions:** `SAVE_VERSION` is 1. `MIGRATIONS[n]` upgrades version n to n+1.
- **Separate worlds** never overwrite one another. This is the groundwork for alternate timelines.
- **Inspecting:** press F2 and type an id or name to see a raw record and its history.

Automated tests confirm that a reloaded world is identical and then lives two further days identically to one that was never closed. Object ownership transfer, money and perspective switching have no tests because those systems do not exist yet.
