# Case format, version 1

A case is plain data (`CaseData` in `src/core/types.ts`). It contains no code, so a future creator tool can share cases safely.

```jsonc
{
  "format": 1,
  "id": "room614",
  "seed": null,                      // or the text that generated it
  "title": "Room 614",
  "time": { "hour": 8, "minute": 35, "pm": true },
  "order": ["tree", "moon", "bird", "eye"],
  "numbers": { "tree": 2, "moon": 4, "bird": 9, "eye": 7 },
  "paintings": { "southWall": "moon", "desk": "tree", "corridor": "bird", "bathroom": "eye" },
  "code": "2497",                    // always derived from order + numbers
  "contents": {
    "drawer": ["key"],
    "suitcase": ["uv", "photo", "message"],
    "safe": ["keycard", "cassette", "photo2"]
  },
  "text": { "note": "...", "message": "...", "guest": "..." },
  "actions": [ /* below */ ],
  "goal": "escaped"
}
```

## Actions
```jsonc
{
  "id": "suitcase.unlock",
  "label": "Unlock the suitcase with the brass key",
  "requires": ["have:key"],          // the game enforces these
  "knows": [],                       // only the solver enforces these
  "adds": ["open:suitcase"],
  "consumes": [],
  "hints": ["subtle", "directional", "explicit"]
}
```
Facts are strings by convention: `have:` items, `open:` containers and doors, `know:` information.

A room's puzzle may also use `at` (the thing a hint points at), `route` (this step ends the escape, by this way out) and `secret` (hints never suggest it until it is the only step left). The newer rooms use the smaller `Puzzle` type: id, title, goal and actions.

## Validation (`validate` in `src/core/solver.ts`)
A case is rejected if the goal cannot be reached by reasoning, if any reachable state is a dead end, if an item is missing or duplicated, if the code contradicts the clues, or if a needed painting is not on a wall. The generator retries up to 200 times and then uses the handcrafted case.

Limits today: random variations and the full format 1 describe variations of Room 614 only. Room layout is code. Making layouts into data belongs to the Creator milestone.
