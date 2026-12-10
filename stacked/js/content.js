// Stacked: coaching copy and investing education. Plain data, no DOM.
// Investing content is general education, not personal financial advice.

export const WEAK_SPOTS = [
  { id: 'bored', label: 'Buying when I\'m bored', emoji: '🥱' },
  { id: 'tiktok', label: 'Stuff I see on TikTok / IG', emoji: '📱' },
  { id: 'gifts', label: 'Random gifts for people', emoji: '🎁' },
  { id: 'fastfood', label: 'Fast food and DoorDash', emoji: '🍟' },
  { id: 'latenight', label: 'Late-night shopping', emoji: '🌙' },
  { id: 'friends', label: 'Keeping up with friends', emoji: '👯' },
  { id: 'sales', label: 'Sales and "limited drops"', emoji: '🏷️' },
];

export const REASONS = [
  { id: 'bored', label: 'I\'m bored' },
  { id: 'tiktok', label: 'Saw it on TikTok' },
  { id: 'gift', label: 'Gift for someone' },
  { id: 'sale', label: 'It\'s on sale' },
  { id: 'treat', label: 'Treat myself' },
  { id: 'need', label: 'I actually need it' },
];

export const TIPS = {
  bored: [
    'Bored? Set a 10-minute timer and do anything else first: walk, shower, text someone. The urge usually passes.',
    'Shopping apps are built for boredom. Move them off your home screen into a folder on the last page.',
  ],
  tiktok: [
    'See it on TikTok? Screenshot it and put it in Impulse Jail instead of tapping Buy. Most things look worse in 48 hours.',
    'Turn off TikTok Shop and Instagram shopping notifications. Fewer pings, fewer buys.',
  ],
  gifts: [
    'Gifts come out of your Gifts envelope, not your fun money. When it\'s empty, write a card instead.',
    'Random gifts feel good for a day. A planned birthday gift means more. Put the idea in Jail and save it for the real day.',
  ],
  fastfood: [
    'Fast food adds up fast. Check the Invest tab to see what your weekly habit would be worth invested.',
    'Keep one no-cook backup meal at home (frozen, instant, sandwich) for the nights you\'d otherwise drive through.',
  ],
  latenight: [
    'Rule: no buying after 10pm. Anything you want at night goes to Jail until morning.',
    'Log out of shopping apps so buying at night takes more than one tap.',
  ],
  friends: [
    'Suggest the free version: a park, someone\'s place, a game night. Good friends don\'t need you to spend.',
    'Decide what you\'ll spend before you go out, and leave the main card at home.',
  ],
  sales: [
    '"40% off" still means spending 60%. If you weren\'t going to buy it yesterday, it isn\'t a deal.',
    'Unsubscribe from store emails. Every "last chance" email is built to make you buy now.',
  ],
  general: [
    'Pay yourself first: savings moves happen on payday, before anything else.',
    'Your spending card only holds fun money. When it declines, the system worked.',
    'Log every buy, even the small ones. $6 a day is $180 a month.',
  ],
};

// Steps that make the cutoff real without connecting a bank to this app.
export const CUTOFF_STEPS = [
  { id: 'second', title: 'Open a free second checking account with its own debit card', detail: 'Most banks and online banks have free checking with no minimum. This becomes your spending card. Your main account keeps bills and savings money.' },
  { id: 'funonly', title: 'On payday, put only your fun money on that card', detail: 'Stacked tells you the exact amount each payday. When it\'s empty, the card declines. That\'s the real cutoff.' },
  { id: 'wallet', title: 'Remove your main card from Apple Pay, Amazon, TikTok Shop, Shein and food apps', detail: 'Only the spending card gets saved anywhere. If buying with the main card takes 2 minutes of typing, you won\'t do it on impulse.' },
  { id: 'lock', title: 'Turn on your bank\'s purchase alerts and card-lock switch', detail: 'Most bank apps can text you on every purchase and lock a card instantly. Lock the spending card when you hit 3 strikes.' },
  { id: 'auto', title: 'Set an automatic transfer to savings on payday', detail: 'Set it up in your bank app for the amount on your plan. Automatic beats willpower.' },
  { id: 'buddy', title: 'Pick an accountability buddy', detail: 'Someone who will actually call you out. Add their number and pay link in Me → Rules & penalties.' },
];

// Savings and investing options. Returns are rough ranges, not promises.
export const OPTIONS = [
  {
    group: 'Guaranteed: safe, lower return',
    blurb: 'You can\'t lose the money you put in. These are the "for sure" options. They grow slowly but steadily.',
    items: [
      { id: 'hysa', name: 'High-yield savings account (HYSA)', safe: 'FDIC insured up to $250,000', ret: 'About 4% a year (late 2026 top rates; it changes with the Fed)', access: 'Anytime (transfers take 1–2 days)', best: 'Emergency fund and goals in the next 1–3 years', how: 'Open one at an online bank. Check that it\'s FDIC insured, has no monthly fee and no minimum. Compare APYs on the bank\'s own site.' },
      { id: 'cd', name: 'Certificate of deposit (CD)', safe: 'FDIC insured', ret: 'Rate locked for the term (3 months to 5 years)', access: 'Locked. Cashing out early costs some interest.', best: 'Money you know you won\'t touch until a set date', how: 'Offered by the same banks as HYSAs. A "CD ladder" splits money across several end dates.' },
      { id: 'tbill', name: 'U.S. Treasury bills', safe: 'Backed by the U.S. government', ret: 'Close to the Fed rate; no state income tax on the interest', access: '4 to 52 weeks, or sell early at a brokerage', best: 'Parking cash safely for a few months', how: 'Buy at TreasuryDirect.gov or inside any brokerage account.' },
      { id: 'ibond', name: 'I Bonds', safe: 'Backed by the U.S. government', ret: 'Rate tied to inflation, so your money keeps its buying power', access: 'Locked for 1 year; cash out before 5 years and you lose the last 3 months\' interest', best: 'Beating inflation with zero risk', how: 'TreasuryDirect.gov only. Up to $10,000 a year.' },
      { id: 'mmf', name: 'Money market fund', safe: 'Not FDIC insured, but very low risk', ret: 'Similar to Treasury bills', access: 'Anytime', best: 'Cash waiting inside an IRA or brokerage account', how: 'At any brokerage. It\'s often the default "cash" spot inside a Roth IRA.' },
    ],
  },
  {
    group: 'Account types: where you invest',
    blurb: 'These are containers, not investments. You open the account, then buy funds inside it. Opening a Roth IRA and leaving the money as cash is the #1 beginner mistake.',
    items: [
      { id: '401k', name: '401(k) at work', safe: 'Depends what you pick inside it', ret: 'The match is an instant 50–100% on the matched dollars. Nothing else beats it.', access: 'Retirement money: withdrawing before 59½ usually costs tax plus a 10% penalty', best: 'Everyone whose job offers a match', how: 'Ask HR or check your benefits site. Contribute at least enough to get the full match. Pick a target-date fund inside it if you\'re unsure.', limit: 'k401' },
      { id: 'roth', name: 'Roth IRA', safe: 'Depends what you pick inside it', ret: 'Everything it earns is tax-free in retirement', access: 'You can take out what you put in (not the growth) anytime without penalty', best: 'Young people and anyone in a lower tax bracket now', how: 'Open one at a big low-cost brokerage (e.g. Fidelity, Schwab or Vanguard). You need earned income. Set an auto-deposit, then buy a target-date or total-market index fund.', limit: 'ira' },
      { id: 'hsa', name: 'HSA (health savings account)', safe: 'Depends what you pick inside it', ret: 'Triple tax break: in, growth and medical spending are all untaxed', access: 'For medical costs anytime; anything else at 65', best: 'People on a high-deductible health plan', how: 'Only if your health plan is HSA-eligible. Check your benefits.', limit: 'hsa' },
      { id: 'brokerage', name: 'Regular brokerage account', safe: 'Depends what you pick inside it', ret: 'No tax breaks, no limits', access: 'Anytime (you pay tax on gains when you sell)', best: 'After you\'ve done the retirement steps', how: 'Same brokerages as above. Same index funds.' },
    ],
  },
  {
    group: 'Grows long-term: market risk',
    blurb: 'Not guaranteed. These can drop 20–50% in a bad year. Over 10+ years, broad index funds have historically beaten everything above. Only invest money you won\'t need for at least 5 years.',
    items: [
      { id: 'tdf', name: 'Target-date index fund', safe: 'Market risk; gets safer as the year gets closer', ret: 'Somewhere between stocks and bonds', access: 'Anytime (in a brokerage account)', best: 'The "one fund and done" choice for beginners', how: 'Pick the fund with the year you\'ll be about 65 (e.g. 2065 or 2070). Look for "index" in the name and a fee (expense ratio) under 0.20%.' },
      { id: 'index', name: 'Total-market or S&P 500 index fund', safe: 'Market risk', ret: 'About 10% a year on average over the long run (roughly 7% after inflation), but some years are −30%', access: 'Anytime', best: 'Long-term growth with very low fees', how: 'Buy a total U.S. market or S&P 500 index fund or ETF. Fees should be tiny (around 0.03%). Buy on a schedule and don\'t sell when it drops.' },
      { id: 'dividend', name: 'Dividend ETFs', safe: 'Market risk; dividends can be cut', ret: 'Pays roughly 2–4% a year in cash, plus price changes', access: 'Anytime', best: 'The classic "paid while you sleep" income once your balance is big', how: 'Broad dividend ETFs hold hundreds of dividend-paying companies. Reinvest the dividends while you\'re building.' },
      { id: 'bonds', name: 'Bond index fund', safe: 'Lower risk than stocks; prices fall when rates rise', ret: 'Roughly the current bond yield (around 4–5%)', access: 'Anytime', best: 'Smoothing out the ride as your balance grows', how: 'Target-date funds already include bonds. On its own, a total bond market index fund.' },
      { id: 'reit', name: 'REIT index fund (real estate)', safe: 'Market risk; can swing like stocks', ret: 'Rent-based dividends, often 3–5%', access: 'Anytime', best: 'Owning real estate without being a landlord', how: 'A REIT index fund holds apartments, warehouses, data centers and more. Keep it a small slice.' },
    ],
  },
];

export const SKIP = [
  { name: 'Day trading', why: 'Studies of day traders find most of them lose money. It\'s a full-time job with bad odds, not passive income.' },
  { name: 'Options and leverage', why: 'You can lose 100% in days. Fun to watch on TikTok, brutal with rent money.' },
  { name: 'Meme coins and crypto hype', why: 'Prices run on hype. If you ever buy, treat it like a casino budget, never your savings.' },
  { name: '"Passive income" courses and signal groups', why: 'The course is the seller\'s passive income. Real investing info is free.' },
  { name: 'Dropshipping and reselling get-rich plans', why: 'Can be a side hustle, but it\'s a job, not passive, and most stores fail.' },
  { name: 'Stock tips from social media', why: 'By the time it\'s on your FYP, the people posting it already bought. One index fund owns all of those companies anyway.' },
];

export const PRESETS = [
  { id: 'hysa', label: 'Savings', rate: 4, note: 'About what a top high-yield savings account pays now. Guaranteed, but rates change.' },
  { id: 'safe', label: 'Cautious', rate: 5, note: 'A bond-heavy mix. Steadier, lower growth.' },
  { id: 'mid', label: 'Middle', rate: 7, note: 'A common planning number for a stock index fund after inflation. Not guaranteed.' },
  { id: 'stock', label: 'Stock history', rate: 10, note: 'Roughly the long-run average of the U.S. stock market before inflation. Real years range from −35% to +35%.' },
];

// What to do this week for each investing ladder step.
export const LADDER_HOW = {
  starter: { why: 'Without a cushion, one flat tire goes on a credit card at 24% interest. $1,000 stops that.', do: ['Open a high-yield savings account (FDIC insured, no fees). Keep it at a different bank from your checking so it\'s harder to grab.', 'Move your payday savings amount there every payday.', 'Don\'t invest yet. Finish this first.'] },
  match: { why: 'A 401(k) match is free money: an instant 50–100% return on the matched dollars.', do: ['Ask HR or your benefits site: "What\'s the 401(k) match, and how much do I have to put in to get all of it?"', 'Set your contribution to at least that percent of your pay.', 'Inside the 401(k), pick the target-date fund closest to the year you\'ll be about 65.'] },
  debt: { why: 'Credit cards charge around 20–30% a year. Paying them off is a guaranteed return no investment can match.', do: ['List each card with its balance and interest rate.', 'Pay the minimums on all of them, and put every extra dollar on the highest rate (the "avalanche").', 'Stop using the cards for anything you can\'t pay off in full that month.'] },
  full: { why: 'Three months of essentials means losing a job or a big repair doesn\'t wreck you or your investments.', do: ['Keep sending your payday savings to your high-yield savings account.', 'Put your Impulse Jail "kept" money and leftover sweeps there too.', 'Grow it toward 6 months if your income is irregular.'] },
  roth: { why: 'Money in a Roth IRA grows tax-free forever. Starting at 20 instead of 30 can roughly double what you end up with.', do: ['Open a Roth IRA at a big low-cost brokerage (e.g. Fidelity, Schwab or Vanguard). It takes about 15 minutes.', 'Set an automatic monthly deposit, even $50.', 'IMPORTANT: buy a fund with it, e.g. a target-date index fund. Cash sitting in a Roth doesn\'t grow.'] },
  more: { why: 'Saving 15% of your pay for retirement is the standard target for retiring comfortably.', do: ['Raise your 401(k) contribution 1% each time you get a raise.', 'If your health plan is HSA-eligible, fund the HSA and invest it.', 'Keep the Roth IRA going every year.'] },
  brokerage: { why: 'Once the tax-advantaged accounts are humming, extra money goes to a regular account you can reach anytime.', do: ['Open a regular brokerage account at the same place as your Roth IRA.', 'Buy the same broad index funds on autopilot.', 'This is how the "passive income" balance gets big: years of boring, steady buys.'] },
};
