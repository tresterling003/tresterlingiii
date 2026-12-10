# Lobby TV

Free, ad-free lobby screens for the facility. The front desk changes everything from a phone or computer, and a Fire TV or Google TV stick on each lobby TV shows it full screen over Wi-Fi (no computer needed), turning the TV on and off at set times. It costs $0 a month, using the free plans of Vercel and Supabase.

- **Website:** https://lobby-tv-sigma.vercel.app (admin) and `/tv/<code>` (each TV)
- **Fire TV app:** https://lobby-tv-sigma.vercel.app/lobbytv.apk (source in [`firetv/`](firetv/))
- **Set it up:** [SETUP.md](SETUP.md) (owner, once)
- **Use it:** [SECRETARY_GUIDE.md](SECRETARY_GUIDE.md) (front desk, one page)

## What it does

**Admin website** (password login, built for phones and computers)
- **Slideshow:** photos, videos, designed text slides (12 templates: Headline, Centered, Split, Game Day, Big Number, Countdown, Quote, Poster, Big Type, Spotlight, Final Score, Clean, Scrolling Text, Records Board; with about 70 icons, backgrounds, patterns, fonts and colors, and a live preview) and a styled week-schedule slide. **Text on top** of any slide (up to 6 boxes) with animations: fade, rise, slide, line by line, word by word, typewriter, pop, focus, wipe, liquid morph, zoom, glitch, end credits and ticker, plus **QR codes**. **Slides from a roster** (paste or CSV: one roster slide, or a Spotlight per athlete with their photo matched by name or number). Make a copy of any slide. Drag to reorder; set how long each picture shows; switch slides on and off; give them start and end dates. You can have several slideshows.
- **Photos & Videos:** upload by dragging files in or from the camera roll, with a progress bar. Photos are shrunk in the browser before upload. Warnings in plain words for files that are too big or in the wrong format, with how to fix them. A storage meter.
- **Schedule:** *Today's list* (times, titles and places; on the TV the current item is marked **NOW**; copy another day's entries) and the *Calendar* (events with date, times, place and a coloured category, and weekly repeats).
- **Messages & Alerts:** a scrolling ticker (three speeds), an **urgent alert** that takes over every TV at once, and **automatic weather warnings** from the National Weather Service (a red bar; a tornado warning fills the screen).
- **Live Score:** keep score from a phone (sport presets, big + buttons, periods or innings); the TVs show a score box or a big scoreboard within a second or two. Save it as a Final Score slide that turns itself off after a week.
- **Calendar links:** paste an iCal (.ics / webcal) link from a schedule website or Google Calendar; its events are copied in and kept up to date every hour (repeats, moved and cancelled games included).
- **Phone notifications:** web push to admins' phones when a TV goes offline or comes back, and when a weather warning starts (quiet 10 PM to 6 AM).
- **TVs:** add a TV to get its 6-digit code, see whether each TV is online and when it last checked in, restart it remotely, and pick a slideshow and layout for it. **Put it on a screen** gives step-by-step help for a Fire TV or Google TV stick (and which ones can install the app), a computer (install as an app, F11, or a Windows start-up shortcut in kiosk mode) or a smart TV browser, with a copyable message.
- **TV power hours:** the TVs turn on and off by themselves at set times and days, and **Turn all TVs on/off now** works from a phone. An urgent alert or a live score keeps them on.
- **People:** invite someone by link (they choose their own password, no email needed), make password reset links, see who has joined, remove access.
- **Getting started:** a checklist on Home for a new facility. The menu is grouped into *What's on the TVs* and *Setup*; on a phone, four tabs plus **More**.
- **Look & Logo:** name, logo, colours (or exact color codes), layout, fonts (7 headline and 5 text fonts, all bundled so TVs work offline), side panel and heading styles, your own panel and ticker labels, slide transitions and speed, and time zone, with a live preview that is the real TV page.

**TV page** (`/tv/<code>`, designed for 1920×1080)
- **Layout:** the slideshow (about 70%) and a side panel (left or right) with the logo, a large clock, date and weather, today's schedule with **NOW**, and the next 7 days. Or **Frame** (slides in a 16:9 window, the panel beside it and today's schedule along the bottom), or full screen.
- **Transitions:** fade, push, rise, zoom, a team-color sweep, cut, or a mix, at three speeds; optional slow zoom on photos.
- **Clock, date & weather box:** shown in the side panel, or moved onto the pictures (six spots), with its own size, colors, see-through level and corners. Weather comes from the US National Weather Service (free, no key).
- **Updates:** within seconds, using Supabase Realtime plus a once-a-minute check-in.
- **Offline:** the page, its data and all media are saved on the TV. If the internet drops, it keeps playing and is never blank.
- **Light on the Fire TV:** preloads the next slide, hides the cursor and stays awake. It reloads itself nightly.
- **Power hours:** outside the set times the page goes black (it works this out itself, so it keeps to the times offline) and tells the app, which lets the stick sleep.
- **In a normal browser:** a short hint says to click for full screen (and offers **Install as an app**, which opens with no address bar). `/tv/` remembers the screen's code.

**Fire TV / Google TV app** ([`firetv/`](firetv/), Kotlin, 75 KB)
- A fullscreen WebView of the TV page. On first start it asks for the TV's code with the remote, then remembers it.
- **Stays up:** opens on boot, comes back after it is closed or crashes, and keeps the screen on. **Back** doesn't exit by accident.
- **TV on and off:** at the off time it lets the stick sleep (right away, with an optional screen-lock permission), and HDMI-CEC turns the TV off with it. An alarm wakes both at the on time, even offline; while asleep it asks `/api/power` every 5 minutes so **Turn all TVs on now** works.
- **Hidden menu:** hold OK to reload, change the code or website, check auto-start, let it turn the TV off right at the off time, or exit for 30 minutes.

## How it fits together

```
 Phone / computer                 Supabase (free)                          Fire TV stick
 ─────────────────                ───────────────────────────────────      ───────────────────────────
 Admin website  ── sign in ──▶    Auth + Postgres with row-level security   Lobby TV app
 (React, Vercel)  ── upload ──▶   Storage bucket "media" (public files)     └ WebView: /tv/<code>
                                  display_payload(code) ◀── TV page ──────    (Vercel, plain TypeScript)
                                  display_ping(code)    ◀── every 60 s ──     + service worker + cache
                                  Realtime "content_version" ── push ──▶
```

- **Background checks:** once a minute the database (Supabase `pg_cron` + `pg_net`, scheduled by [`scripts/vercel-db-setup.mjs`](scripts/vercel-db-setup.mjs) on each production deploy) calls [`api/tick.ts`](api/tick.ts), which looks for TVs that went offline or came back, sends weather warnings to phones, and updates calendar links hourly. Phone notifications use Web Push with a key the server makes once and keeps in a table only the server can read ([`supabase/migrations/20261212000000_game_day.sql`](supabase/migrations/20261212000000_game_day.sql)).
- TVs never sign in, and can't read any table. They only call two locked-down functions with their code.
- Only emails on the `admin_emails` allow-list can change anything. Admins add people with invite links ([`api/join.ts`](api/join.ts), a Vercel Function that sets the password with the server key; [`supabase/migrations/20261209000000_people.sql`](supabase/migrations/20261209000000_people.sql)).
- Schema, security rules and storage: [`supabase/migrations/20261204000000_lobby_tv.sql`](supabase/migrations/20261204000000_lobby_tv.sql). Fonts, transitions, panel styles and slide designs: [`supabase/migrations/20261210000000_designs.sql`](supabase/migrations/20261210000000_designs.sql) (designs are a checked `jsonb` column, read safely by [`src/shared/design.ts`](src/shared/design.ts)). Text on top lives in `design.layers`, checked by [`src/shared/layers.ts`](src/shared/layers.ts) and drawn on the TV by [`src/display/layers.ts`](src/display/layers.ts) (CSS animations, Web Animations for credits and tickers, an SVG filter for the liquid morph).

## Develop and test

See [SETUP.md → For developers](SETUP.md#9-for-developers). In short:

```bash
npm ci && npx supabase start && npm run test:rls && node tests/seed-demo.mjs && npm run dev
```

Checks:
- `npm test`: unit tests.
- `npm run test:rls`: database security tests.
- `npm run test:e2e`: browser tests of the TV page and the admin site (after `npm run build && npm run preview`).
- `cd firetv && ./gradlew testDebugUnitTest lintRelease`: Fire TV app checks.
