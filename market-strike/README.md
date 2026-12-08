# MARKET STRIKE

An electronic tactical board game for reviewing a **Savings Accounts & Stock Market** unit (grades 9–12).
Teams hide financial "assets" on a radar grid and earn every shot by answering review questions.
It is played pass-and-play on one Chromebook.

**Play:** open `index.html` in Chrome. It is a single self-contained file with no internet, accounts or installs.
Once this folder is on the main branch, GitHub Pages should serve it at
https://tresterling003.github.io/tresterlingiii/market-strike/.

## What's in the game

- **Formats:** 1 vs 1, 2 vs 2 or 3 vs 3 on one device. Team names and student names are custom, and commander duty rotates each turn.
- **Match types:**

  | Type | Grid | Assets | Clock |
  |---|---|---|---|
  | Quick | 7×7 | Blue-Chip 4, Portfolio 3, CD 2, HYSA 2 | 30 min |
  | Standard | 8×8 | Blue-Chip 5, Portfolio 4, CD 3, HYSA 3, Penny Stock 2 | 45 min |
  | Classic | 10×10 | Standard fleet | 60 min |
  | Custom | any grid | either fleet | any clock |

- **Deployment:** drag-and-drop, tap-to-place, keyboard, rotate, or random. Privacy screens between teams use hold-to-confirm.
- **Strikes:** a wrong answer ends the turn and shows the correct answer with an explanation.

  | Strike | Question | Reward | Timer |
  |---|---|---|---|
  | Standard | vocabulary / stock concepts | 1 attack | 25 s |
  | Tactical | savings scenario / GameStop case | attack **or** 2×2 radar scan | 45 s |
  | Double | calculation, numeric keypad | 2 attacks | 60 s |

- **Abilities:**
  - Shield blocks the next hit. The square stays targetable and both sides are told.
  - Radar reports undamaged contact only, never the exact square.
  - Repair can be used once per match, cannot revive a destroyed asset, and makes the repaired square targetable again.
  - Market Intelligence reveals enemy asset sizes, never coordinates.
  - A supply drop arrives every 3 correct answers.
- **Market Events:** optional and off by default. Earnings, Expense, Dividend and Volatility events affect both sides equally and never damage fleets.
- **Winning:** destroy every enemy asset. If the clock runs out, the current round finishes so both sides get equal turns. The tiebreakers are fleet health, then accuracy (needs at least 1 answer), then sudden death.
- **Results:** stats, a suggested Sterling Cash reward (10 per winning student, 5 per opponent), concept review of missed questions, final fleets, and a printable report.
- **Teacher tools:**
  - Question bank viewer with filters and search.
  - Printable answer key with worked solutions.
  - Optional PIN.
  - Pause, save and resume (autosaves to the browser), end match early, rematch.
  - Sound and fullscreen toggles.
  - A tutorial of under 3 minutes and a 60-second quick start.

## Question bank

121 original questions. Every question has an explanation, and calculations include worked solutions.

| Category | Count | Used by |
|---|---|---|
| Vocabulary & terms | 27 | Standard Strike |
| Stock market concepts | 22 | Standard Strike |
| Savings & banking scenarios | 27 | Tactical Strike |
| GameStop case study & risk | 12 | Tactical Strike |
| Financial calculations (30 numeric entry) | 33 | Double Strike |

Answer positions are shuffled each time. Questions do not repeat within a match until a pool is used up. Numeric answers accept `$1,498`, `1498` or `1498.00` within a small tolerance.

## Source layout

```
src/questions.js    question bank
src/engine.js       rules engine (pure, testable in Node)
src/ui-core.js      sound, 7-segment digits, ship art, boards
src/ui-app.js       screens, input, animations
src/styles.css      command-console styling
src/template.html   page shell
build.py            inlines src/ into index.html
```

After editing anything in `src/`, rebuild:

```bash
python3 build.py
```

## Tests

```bash
node tests/engine.test.js
```

```bash
node tests/e2e.js
```

```bash
node tests/e2e-more.js
```

- `engine.test.js` covers:
  - The bank structure.
  - Every calculation answer, recomputed independently.
  - Placement, every ability and the timers.
  - Tiebreakers and sudden death.
  - Save and restore.
  - 144 full simulated matches with invariant checks.
- `e2e.js` and `e2e-more.js` drive the real page in Chromium with Playwright at 1366×768 and 1366×657. They cover:
  - Setup, drag and touch placement, and the privacy screens.
  - All three strikes, radar, shield, repair, intel, supply drops and market events.
  - Pause, reload and resume.
  - Time expiry, sudden death and results.
  - The tutorial and teacher tools.

  Screenshots go to `tests/shots/` (ignored by git) unless you pass a folder.
