# Stacked: money coach, no bank login

Stacked tells you **what to do with every paycheck, when to do it, and how much you can spend today**. It **cuts you off** when your fun money runs out and makes you **pay real-money penalties** when you break your own rules. The **Invest** side shows realistic, boring ways to build passive income.

**Live:** https://stacked-sigma.vercel.app

Built from the brief in [`PROMPT.md`](PROMPT.md).

- **No bank connection, no account, no server.** Everything is saved on your phone (browser storage). Back it up from *Profile → Backup*.
- **Works like an app.** Open it on your phone, then *Share → Add to Home Screen*. It works offline.
- **Plain HTML/CSS/JS.** No build step and no dependencies.

## What's in it

**Setup (about 3 minutes).** Paycheck (with a take-home calculator), bills with due days, monthly spending categories ("Suggest amounts from my income" sizes them for you), a savings goal ("where do I want to be this time next year"), debt and 401(k) questions, your weak spots, and your rules and penalties. It ends with your paycheck split. If the goal doesn't fit, it gives one-tap fixes: cut wants, or move the goal date.

**Home**
- **Available to spend today:** what's left in your categories ÷ days to payday, shown like a bank balance.
- **Action items:** payday transfers, penalties owed, holds ready for a decision, bills due soon or overdue.
- **Payday transfers:** move $X to savings first, put $Y on your spending card, send extra to the next step, sweep last paycheck's leftovers. Checking a step updates your balances.
- **Budget:** groceries, gas, eating out, fun, gifts. Bars go blue → amber (low) → red, and fun categories show **Locked** at $0.
- **Check a purchase:** checks it against your money: **Within budget**, **Hold for 48 hours** (over your limit), **Insufficient budget**, or **Spending locked**. It also shows the price in hours of your work and what it would be worth invested.
- **Holds:** purchases over your limit wait 48 hours (adjustable). Then buy with no penalty or skip, and move the money you kept to savings. "Saved by skipping purchases" shows the running total.

**Cut-offs and penalties (real money, not XP)**

Breaking a rule means overspending a fun category, buying while spending is locked, skipping a hold, or releasing a hold early. When you do:
1. The overspend comes out of **next paycheck's fun money**, automatically.
2. A **penalty** ($5/$10/$20, or whatever you overspent) is taken out of your fun money right away. It goes to **your savings**, **your accountability buddy** (their Venmo/Cash App/PayPal link) or **an anti-charity**. A red notice stays on Home until you pay it.
3. **Text your buddy and confess** with one tap (a pre-written message).
4. **3 strikes** in one paycheck → next paycheck's fun money is **cut in half**.

The app can't freeze your card. *Profile → Make the cutoff real* walks you through the setup that does: a free second checking account whose debit card holds only your fun money (when it's empty, it declines), removing your main card from shopping apps, bank alerts and card lock, and an automatic savings transfer.

**Reminders.** *Profile → Reminders → Add reminders to my calendar* downloads a calendar file with payday money moves, bill due dates (alert the day before), a nightly reminder to add transactions, a Sunday review, your goal date and hold end times. Your phone's calendar sends the notifications. On a home-screen install, the app icon also shows a badge with the number of open to-dos (where supported).

**Invest side** (education, not financial advice)
- **Your next step:** the standard order: $1,000 starter emergency fund → 401(k) match → high-interest debt → 3 months of expenses → Roth IRA → 15% for retirement → brokerage account. It shows your progress on each step and what to do *this week*.
- **Growth projection:** a growth calculator with honest presets (savings 4%, cautious 5%, middle 7%, stock history 10%). It shows what you put in vs. growth, and the monthly passive income the balance could pay under the 4% rule.
- **Cost of a habit:** your weekly fast-food spending, invested for 10, 20 or 30 years.
- **Options explorer:** HYSA, CDs, T-bills, I Bonds, money market funds, 401(k), Roth IRA, HSA, target-date funds, index funds, dividend ETFs, bond funds and REITs. Each one shows whether it's guaranteed, a realistic return, how fast you can get the money out, and how to start.
- **What to avoid:** day trading, options, meme coins, "passive income" courses, dropshipping hype and stock tips from social media.
- Retirement limits come from IRS announcements: 2026 401(k) $24,500 / IRA $7,500 / HSA $4,400; 2027 401(k) $25,500 / IRA $7,500 / HSA $4,500. Update `LIMITS` in `js/money.js` each November.

## Run it

```bash
cd stacked
python3 -m http.server 8080   # then open http://localhost:8080
npm test                      # money-math tests (Node 20+, no install needed)
```

Any static host works: GitHub Pages, Vercel or Netlify. On GitHub Pages, from `main`, it's served at `/tresterlingiii/stacked/`.

## Files

| File | What it does |
|---|---|
| `index.html` | App shell |
| `styles.css` | All styling (light, bank-style, mobile-first) |
| `js/money.js` | All money math: pay periods, plan, envelopes, carry-over, strikes, safe-to-spend, rules, payday steps, to-dos, calendar file, growth. Pure functions, tested |
| `js/content.js` | Coaching tips, cutoff steps, investing options, the skip list |
| `js/app.js` | Screens, sheets and actions |
| `sw.js`, `manifest.webmanifest`, icons | Offline support and the home-screen app |
| `tests/money.test.mjs` | `node --test` suite |
