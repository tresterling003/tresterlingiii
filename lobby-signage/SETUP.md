# Lobby TV setup guide (for the owner)

This guide gets Lobby TV running from start to finish. Steps 1 and 2 are already done; the rest takes about **15 minutes**, plus about 10 minutes for each TV.
You do it once. After that, the front desk uses the website (see [SECRETARY_GUIDE.md](SECRETARY_GUIDE.md)).

**What you end up with**

| Piece | Where | What it does |
|---|---|---|
| Website | **https://lobby-tv-sigma.vercel.app** (already live on your Vercel account, project `lobby-tv`) | The front desk signs in here, on a phone or a computer, to change what the TVs show. Each TV's page is at `/tv/<6-digit code>`. |
| Database and file storage | Supabase (free), connected to the Vercel project through the Vercel Marketplace (steps 1 and 2). | Keeps the photos, videos, schedule and settings. |
| Lobby TV app | On a Fire TV or Google TV stick behind each TV. The file is at **https://lobby-tv-sigma.vercel.app/lobbytv.apk** | Opens the TV page full screen over Wi-Fi, starts by itself, keeps playing with no internet, turns the TV on and off at the times you set, and never shows ads. No computer needed. |

---

## What it costs: $0 a month, and how far the free plans go

| Free plan | Limit | What that means for you |
|---|---|---|
| Supabase file storage | 1 GB in total; 50 MB per file | Photos are shrunk automatically when they are uploaded (a 12 MB phone photo becomes about 0.3 MB), so **about 3,000 photos** fit. Video is the thing to watch: 1080p video is about 35 MB a minute, so **about 25 minutes of video in total**, and **about 1 minute per clip** (the 50 MB limit). The website shows a storage meter and explains how to shrink a video that's too big. |
| Supabase downloads (egress) | 5 GB a month | Each TV downloads each file **once** and keeps it, so it doesn't re-download it on every loop. Example: 3 TVs and 300 MB of new photos and videos a month is about 1 GB. |
| Supabase database | 500 MB | The schedule, calendar and messages are only text, so this is years of use. |
| Supabase live updates | 200 connections at once | One for each TV that is switched on. |
| Supabase "pause" rule | Free projects pause after 7 days with no activity | Every TV checks in once a minute, which counts as activity, so the project stays awake. If every TV is off for over a week (a holiday closure, say), Supabase emails you. Open the project and click **Restore**. TVs keep showing their saved content in the meantime. |
| Vercel Hobby (the website) | 100 GB of traffic a month | The website is tiny, and photos and videos come from Supabase, not from Vercel. |
| Vercel Hobby (functions) | 1 million calls and 4 hours of busy time a month | The once-a-minute background check is about 45,000 calls a month, each a fraction of a second, mostly waiting on the network. A stick asleep for the night (TV power hours) checks in every 5 minutes: about 4,000 calls a month per TV. |

> **Business use and Vercel:** Vercel's free **Hobby** plan is meant for personal, non-commercial projects. If your facility is a business, Vercel expects the Pro plan ($20/month). The free alternative that allows business use is **Cloudflare Pages**. Moving the site there takes a developer about 30 minutes: the build is `npm run build` with output folder `dist`, and the rule that sends `/tv/<code>` to `/tv/index.html` has to be recreated. After moving, change each TV's website address in the app menu (hold OK → *Change website*).

---

## 1. Connect Supabase to Vercel (done)

This is already done for `lobby-tv`. To do it again (for a new project, say):

1. Go to **https://vercel.com** → project **lobby-tv** → **Storage** → **Create Database**, or **Marketplace** → **Supabase**.
2. Pick the **Free** plan and the region closest to the facility, accept Supabase's terms and click **Create**.
3. Connect it to the project **lobby-tv** for **Production** and **Preview**.

Vercel then gives the website its Supabase address and keys by itself (variables named `SUPABASE_…`, `NEXT_PUBLIC_SUPABASE_…` and `POSTGRES_…`). You never copy a key by hand.

**To open the Supabase dashboard:** Vercel → **lobby-tv** → **Storage** → the Supabase database → **Open in Supabase**.

## 2. The database sets itself up (done)

Each time the website is published (a production deployment), it first checks the database:
- It creates or updates every table and security rule, a public storage bucket called `media`, a starter slideshow and sports-style calendar categories. Anything already up to date is skipped.
- It also sets up the **background checks**: once a minute the database calls the website's `/api/tick` (Supabase's `pg_cron` and `pg_net` extensions). That is what sends **phone notifications** when a TV goes offline, sends weather warnings to phones, and keeps **calendar links** up to date every hour. The build log says `background checks run every minute`. If it says they were *not scheduled*, turn on **pg_cron** and **pg_net** in Supabase → **Database → Extensions**, then redeploy. The TVs (and their own weather warnings) work either way.
- If this step fails, the deployment fails and the live site stays as it was. The deployment's build log shows lines starting with `[lobby-tv db]`.

**The first login was made the same way.** These variables were added once under Vercel → **lobby-tv** → **Settings** → **Environment Variables** (Production only):

| Key | What it did |
|---|---|
| `LOBBY_SETUP_ADMIN_EMAIL` | Put this email on the allow-list of people who can make changes. |
| `LOBBY_SETUP_PASSWORD` | Created that email's login with this starting password. Change it under **My Account** on the website. |
| `LOBBY_SETUP_TIMEZONE` | Set the TVs' time zone (`America/Chicago`). You can change it later on the website. |

This runs **once per email**. Later deployments don't touch the login, the password or the time zone. You can delete these three variables now; nothing else uses them.

## 3. Add the other people who can make changes (1 minute each)

Do this on the website; there's nothing to do in Supabase.

1. Sign in and open **People** (on a phone: **More → People**).
2. Type their email and click **Make invite link**.
3. Click **Share…**, **Copy message** or **Email it**, and send it to them. The message has the link and a few words on what to do.
4. They open the link, choose a password and are signed in straight away. No confirmation email is involved, so nothing lands in spam.

Links work **once**, for **7 days**. The People list shows who has joined and whose link is still open.
- **Forgot a password?** Anyone on the list clicks **Password reset link** next to that person and sends it to them.
- **Removing someone:** click **Remove**. Their access stops at once. (You can't remove yourself, or the last person.)
- Only send a link to the person it is for: whoever opens it chooses the password for that email.

## 4. Tidy up Supabase's sign-in settings (3 minutes)

**a) Turn off public sign-ups.** Go to **Authentication** → **Sign In / Providers**, switch **Allow new users to sign up** off, and click **Save**.
(Even with it on, a stranger who signed up could change nothing, because they aren't on the allow-list. Turning it off just keeps things tidy.)

**b) Point password emails at your website.** Go to **Authentication** → **URL Configuration**:
- **Site URL:** `https://lobby-tv-sigma.vercel.app`
- **Redirect URLs** → **Add URL:** `https://lobby-tv-sigma.vercel.app/**`

> **Forgotten passwords.** The easiest way: someone else on the **People** page makes a **Password reset link**. (The sign-in page also has a "Forgot password?" link, but on the free plan Supabase's built-in email sender only delivers to members of your Supabase organization.)

> **About the keys.** Only the Supabase address and the *publishable* key are built into the website. They are meant to be public, since every visitor's browser uses them, and the database's security rules protect your data. Vercel also holds the *secret* key. Only the publishing step (to set up the database and the first login) and the small invite function `/api/join` (to set a password from an invite link) use it, on Vercel's servers. It never reaches the website or a browser.

## 5. First look (5 minutes)

1. Sign in. Open **TVs** → **Add a TV**, name it (for example "Front Lobby") and click **Get code**. You get a 6-digit code.
2. On a computer, open `https://lobby-tv-sigma.vercel.app/tv/<that code>`. That is exactly what the TV will show. Click anywhere on it for full screen. (**TVs → Put it on a screen** has step-by-step help for a Fire TV stick, a computer or a smart TV, including how to make the address bar go away for good.)
3. Open **Look & Logo** to upload the logo and pick colours, and **Photos & Videos** to upload a few pictures. The TV page updates within seconds.

---

## 6. Put the app on a Fire TV or Google TV stick (10 minutes per TV)

A small streaming stick behind each TV is the way to run Lobby TV **without a computer**: it plugs into the TV's HDMI port, uses the Wi-Fi, keeps playing with no internet, starts by itself after a power cut, and turns the TV on in the morning and off at night (step 6f).

**Which stick to use**

| Works | Doesn't work |
|---|---|
| **Fire TV Stick 4K Max**, **Fire TV Stick 4K Plus**, **Fire TV Cube**, and older Fire TV sticks that run **Fire OS** | **Fire TV Stick 4K Select** (2025) and the **Fire TV Stick HD** (2026): they run **Vega OS**, which can't install apps from outside Amazon's store |
| **Google TV** devices: **onn 4K** (Walmart), **Google TV Streamer**, **Chromecast with Google TV**, or a TV with Google TV built in | Roku, Apple TV, the older Chromecast without a remote |

Amazon has said its future Fire TV sticks will use Vega OS, so check before you buy. **To check a Fire TV:** **Settings → My Fire TV → About**: the software must say **Fire OS**. (Google has also announced extra checks for installing apps from outside the Play Store on Google-certified Android devices, starting outside the US in late 2026. Fire OS sticks aren't affected. If it ever reaches Google TV in the US, Google says there will still be a way to install.)

**On Google TV**, steps a) and b) are a little different: turn on developer mode with **Settings → System → About → Android TV OS build → press OK 7 times**, install **Downloader** from the **Play Store**, then allow it under **Settings → Apps → Security & restrictions → Unknown sources → Downloader**. Steps c) to f) are the same.

**a) Turn on developer options** (once per stick)
1. **Settings → My Fire TV → About**.
2. Highlight the first line (the stick's name, for example *Fire TV Stick 4K*) and press **OK 7 times**, until it says *"You are now a developer"*.
3. Press **Back**. **Developer Options** now appears under **My Fire TV**.

**b) Install the Downloader app**
1. On the home screen, open **Find → Search** and type **Downloader**. Pick the orange **Downloader** app (by AFTVnews) → **Get**.
2. Go to **Settings → My Fire TV → Developer Options → Install unknown apps**, and switch **Downloader** to **ON**.
   (On older sticks, the setting is called **Apps from Unknown Sources → ON** instead.)

**c) Install Lobby TV**
1. Open **Downloader**. Allow it to access files if asked.
2. In the address box type **`lobby-tv-sigma.vercel.app/lobbytv.apk`** and press **Go**.
3. When the download finishes, choose **Install** → **Done** → **Delete** (this deletes only the downloaded file; the app stays).

**d) Open it and type the TV's code**
1. Open **Lobby TV** (home screen → **Apps** (the three squares) → move it to the front row if you like).
2. Type the 6-digit code from the website (**TVs** page) with the on-screen keypad, then choose **OK**.
3. The slideshow starts. The stick remembers the code from now on.

**e) Make it start by itself after a power cut**
Hold **OK** on the remote for 2 seconds to open the Lobby TV menu, and look at **"Starts by itself after a power cut"**:
- **ON:** nothing to do. This is normal on older sticks (Fire OS 7 and earlier).
- **OFF (fix it):** select it. If a settings screen opens, switch Lobby TV on and press Back. On most newer sticks (Fire OS 8), Amazon hides that screen, so it takes one command from a computer, once:
  1. On the stick: **Settings → My Fire TV → Developer Options → ADB debugging → ON**. Then find the stick's address under **Settings → My Fire TV → About → Network** (for example `192.168.1.57`).
  2. On a computer on the **same Wi-Fi**, install Google's free *Android SDK Platform-Tools* (search "platform-tools download"; or on a Mac, `brew install android-platform-tools`). Open a terminal in that folder and run:
     ```
     adb connect 192.168.1.57:5555
     adb shell appops set com.lobbytv.display SYSTEM_ALERT_WINDOW allow
     adb disconnect
     ```
     The first time, the TV asks **"Allow USB debugging?"**. Tick **Always allow** and choose **OK**, then run the command again.
     (No computer? The free Android phone app **Remote ADB Shell** can run the same command over Wi-Fi.)
  3. Switch **ADB debugging** back **OFF**. Hold OK in Lobby TV again; it should now say **ON**.

**f) The TV turns on and off by itself (TV power hours)**
1. **On the TV, turn on HDMI-CEC.** It's in the TV's settings, under a brand name: Samsung *Anynet+*, LG *SimpLink*, Sony *BRAVIA Sync*, Vizio, TCL and Hisense *CEC*. This lets the stick switch the TV on and off through the HDMI cable.
2. **On the Fire TV: Settings → Display & Sounds → HDMI CEC Device Control → ON.** (Google TV: **Settings → Display & Sound → HDMI-CEC**, or **Settings → Inputs → HDMI control**: turn on HDMI control, *Device auto power off* and *TV auto power on*.)
3. **Power the stick from its own wall plug** (the adapter in the box), not from the TV's USB port. A stick powered by the TV loses power when the TV is off, and can't turn it back on.
4. On the website: **TVs → Turn the TVs on and off** → switch on **Turn the TVs on and off by themselves**, and pick the times and days (for example 6:30 AM to 10:00 PM, Monday to Friday).
5. Optional, to turn the TV off right at the off time: hold **OK** → **TV off right at the off time** → **Activate**. Without it, the screen goes black at the off time and the stick falls asleep by itself about 20 minutes later. The TV turns off with it either way.
6. **Test it once:** on the website press **Turn all TVs off now**: the screen goes black, and the TV turns off within about 20 minutes (30 seconds with step 5). Then press **Turn all TVs on now**: the TV comes back on within about 5 minutes. If the TV stays off, check steps 1 and 2. Some TVs don't follow HDMI-CEC well; for those, use the TV's own **On Timer / Off Timer** (in its clock or time settings, with the On Timer set to the stick's HDMI input) at the same times.

How it works: the times are kept on the TV itself, so it keeps to them **with no internet**. An **urgent alert** or a **live score** turns the TVs on. A TV asleep for the night isn't reported as offline in phone notifications.

**Settings that keep the TV on during the day**
- **The TV's own power saving:** many TVs switch off after about 4 hours without a remote button press. In the TV's menu, turn off **Auto Power Off**, **Eco / Energy saving → Auto power off**, **Sleep timer** and **No-signal power off** (the names vary by brand). Lobby TV turns the TV off at night instead.
- Leave the stick's own screen saver and sleep settings as they are. The app keeps the screen awake while the TVs are on, and the stick needs its sleep setting to fall asleep at night. (On Google TV, check **Settings → System → Power & energy**: the sleep time must not be *Never*, or use step 5.)
- Optional: **Settings → Preferences → Featured Content →** turn off video and audio autoplay, so the home screen is silent if it ever shows.

**g) No stick yet? A laptop works in the meantime**
Plug the laptop into the TV with an HDMI cable and follow the website's **TVs → Put it on a screen → Computer** steps. Then stop it from sleeping, or the TV goes dark:
- **Windows:** **Settings → System → Power → Screen and sleep**: set the *plugged in* times to **Never**. If the lid is closed: **Control Panel → Power Options → Choose what closing the lid does → When I close the lid: Do nothing** (plugged in).
- **Mac:** **System Settings → Lock Screen**: *Turn display off on power adapter when inactive*: **Never**. **Battery → Options** (or **Displays → Advanced** on a desktop Mac): **Prevent automatic sleeping on power adapter when the display is off: ON**.
- Put the Lobby TV shortcut in the Startup folder (the website shows how) so it opens by itself after a restart or a Windows update.
With TV power hours on, a laptop shows a black screen at night instead of turning the TV off.

**How the app behaves**
- Once step 6e shows **ON**, it **opens by itself** when the stick turns on. If someone closes it, it **comes back within 5 minutes**. If it crashes, it restarts in seconds.
- **Back** doesn't leave the slideshow; it shows a hint instead.
- **Hold OK for 2 seconds** (or press the ☰ menu button) for the Lobby TV menu: *Reload the screen, Change TV code, Change website, Starts by itself after a power cut, TV off right at the off time, Exit Lobby TV for 30 minutes.*
- With **TV power hours** on, it goes black at the off time and lets the stick (and the TV) sleep, then wakes both at the on time, even with no internet. **Turn all TVs on now** on the website wakes a sleeping stick within about 5 minutes.
- If the Wi-Fi drops, the TV **keeps playing what it already has** and catches up when the internet returns. It never goes blank.
- It refreshes itself **every night at about 3 AM**, and right away when a new version of the website is published.
- From the website (**TVs** page) you can see if each TV is online, when it last checked in, and **restart** it remotely.

---

## 7. Keeping it running

**Normal week:** nothing to do. The front desk changes content on the website, and the TVs update within seconds.

**Updating the website:** the code lives in GitHub (`tresterling003/tresterlingiii`, folder `lobby-signage/`). The Vercel project `lobby-tv` builds from that folder.
- It's live from branch `claude/quirky-turing-ce127v` for now. **Merge that branch into `main`** (open a pull request on GitHub and merge it). After that, every change merged into `main` publishes automatically, and the TVs pick it up by themselves.
- Until then, other changes to `main` also trigger a `lobby-tv` build that fails, because the folder isn't on `main` yet. A failed build doesn't change the live site.

**Using your own web address** (for example `tv.yourfacility.com`): in Vercel → **lobby-tv** → **Settings → Domains**, add it and follow the DNS instructions. Then:
- Update the **Site URL** in Supabase (step 4b).
- On each TV, hold OK → **Change website** and type the new address.

**Updating the Fire TV app:** this is rarely needed, since almost everything lives in the website. If a new `lobbytv.apk` is published, open Downloader on each stick and install it the same way, over the old one. The TV keeps its code.
- **Version 1.1 (December 2026)** adds TV power hours (the TV turns on and off by itself). Sticks that still run 1.0 just show a black screen at night. The **TVs** page says when a stick needs this update.

**Keep the app's signing key safe.** The release key (`lobbytv-release.keystore` and `keystore.properties`) was handed over separately and is **not** in GitHub. Updates to the app must be signed with the same key. If the key is lost, each stick needs Lobby TV uninstalled and the new version installed fresh. That works, but it's a few extra minutes per TV.

---

## 8. Troubleshooting

| What you see | What to do |
|---|---|
| Website says it **isn't connected yet** | Supabase isn't connected to the Vercel project (step 1). Connect it, then **Redeploy** the top deployment under **Deployments**. |
| Signed in, but it says **"Almost there"** | That email isn't on the People list. Someone on the list invites them (step 3); they open the link. |
| TV says **"Almost ready! No TV in Lobby TV has this code"** | The code was mistyped, or that TV was deleted on the website. Hold OK → **Change TV code**. |
| TV says **"Waiting for the internet"** | The stick is offline. Check the Wi-Fi under **Settings → Network**. The TV starts by itself when it reconnects. |
| TV shows the Fire TV home screen after a power cut | Do step 6e ("Starts by itself"). |
| TV turns itself off after a few hours | Turn off the TV's own auto power off (step 6f). |
| Screen is black during the day | Look at **TVs → Turn the TVs on and off**. If it says *Turned off*, press **Turn all TVs on now** or **Back to the usual times**. Check the times and days. |
| TV doesn't turn off at night, or on in the morning | Turn on HDMI-CEC on the TV **and** on the stick (step 6f), power the stick from its own wall plug, and update the app to 1.1. Some TVs ignore HDMI-CEC: use the TV's own On Timer / Off Timer instead. |
| The laptop's TV goes dark | The laptop went to sleep. Step 6g. |
| A video won't upload or is "too big" | Keep clips under 50 MB, about 1 minute of 1080p. The upload screen explains how to shrink one (Canva → MP4 1080p, or the free HandBrake app → "Fast 1080p30"). |
| An iPhone photo (HEIC) won't upload from a computer | Upload it from the iPhone itself (it converts automatically), or on the iPhone set **Settings → Camera → Formats → Most Compatible**. |
| Supabase emailed that the project is **paused** | Open the project in Supabase and click **Restore project**. The TVs keep showing their saved content while it is paused. |
| No phone notifications | On the phone: **My Account → Phone notifications** should say *Notifications are on for this phone*; tap **Send a test**. On iPhone, Lobby TV must be opened from its **Home Screen** icon. Check the phone's own notification settings for the browser or the Lobby TV icon. Nothing is sent from 10 PM to 6 AM. |
| A calendar link shows an error | Open **Schedule → Calendar → Calendar links**: it says what went wrong. Copy the link again from the schedule website (it must be the calendar's *iCal / .ics / webcal* link, not the web page). |
| Storage meter is nearly full | Delete old videos in **Photos & Videos**. Videos take the most space. |

---

## 9. For developers

**Stack.**
- **Web:** Vite 8 + TypeScript. Admin in React 19 (`index.html`, `src/admin/`); TV page in plain TypeScript (`tv/index.html`, `src/display/`), with code shared in `src/shared/`.
- **Backend:** Supabase (Postgres, Auth, Storage, Realtime).
- **Fire TV app:** Kotlin, using only the Android framework (no AndroidX), in `firetv/`.

**Security model.**
- **Admins:** read and write everything. Row-level security checks `public.is_admin()`, which looks up the signed-in email in `admin_emails`.
- **TVs:** never sign in and can't read any table. They call `security definer` functions with their code:
  - `display_payload(code)` returns everything that screen needs.
  - `display_ping(code, info)` is a heartbeat that returns the content version.
  - `display_power(code)` says whether the TVs are on (TV power hours). The app asks it through `api/power.ts` while the stick sleeps.
- **TV power hours:** the rules live in `lobby_private.tv_power(at)` and, the same, in `src/shared/power.ts` (the TV page works them out itself, so they hold offline). Admins call `tv_power_now('on' | 'off' | 'auto')`. `lobby_screen_check()` doesn't report a TV as offline while it is off, or for 15 minutes after it turns on.
- **Media:** in a public bucket, but only admins can upload or delete.
- **People:** admins call `create_invite(email)`, `admin_people()` and `remove_person(email)`. Invite codes are stored only as a SHA-256 hash in `lobby_private.invites` (not reachable through the API), work once and expire after 7 days. The join page reads `invite_info(code)`; the password is set by the Vercel Function `api/join.ts`, which alone can call `invite_for_join` / `invite_used` (granted to `service_role`) and uses the Auth admin API with `SUPABASE_SECRET_KEY` (or `SUPABASE_SERVICE_ROLE_KEY`).
- **Tests:** `tests/rls.test.mjs` checks all of this.

**How TVs update.**
- Every admin change bumps `content_version`.
- TVs listen for that over Realtime, and also ping every 60 s as a fallback.
- TVs keep the last content in `localStorage`, and media in the Cache Storage.
- The service worker `/tv/sw.js` caches the page itself, so the TV starts with no internet.

**Publishing on Vercel.**
- The website reads the Supabase address and publishable key from `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY`, or else from the `NEXT_PUBLIC_SUPABASE_*` variables the Marketplace connection adds (`envPrefix` in `vite.config.ts`). Never widen that prefix to `SUPABASE_`: the secret key would end up in the browser.
- `npm run build` first runs `scripts/vercel-db-setup.mjs`. On Vercel production builds only, it applies new or changed files from `supabase/migrations/` (tracked in `lobby_private.migrations`, one transaction each) and does the one-time `LOBBY_SETUP_*` setup. Everywhere else it does nothing.

**Run it locally** (needs Node 20+ and Docker):

```bash
cd lobby-signage
npm ci
npx supabase start                 # local Postgres/Auth/Storage in Docker; applies the migration
npx supabase status -o env         # copy API_URL and PUBLISHABLE_KEY into .env.local:
#   VITE_SUPABASE_URL=...  VITE_SUPABASE_PUBLISHABLE_KEY=...
npm run test:rls                   # security tests; also creates the login secretary@example.com / test-password-1
node tests/seed-demo.mjs           # demo content: TVs 246810 (Front Lobby) and 135791 (Gym Hallway)
npm run dev                        # http://localhost:5173  and  http://localhost:5173/tv/246810
```

Invite links need the server key on the local server too (Vite serves `/api/join` in dev and preview):
`SUPABASE_URL=<API_URL> SUPABASE_SECRET_KEY=<SECRET_KEY> npm run dev` (values from `npx supabase status -o env`).

**Tests:**
- `npm test` runs the unit tests.
- `npm run test:rls` runs the database security tests.
- `npm run build && npm run preview` (in another terminal, with `SUPABASE_URL` and `SUPABASE_SECRET_KEY` set as above), then `npm run test:e2e`: browser tests of the TV page and the admin site, using Playwright and Chrome. Add `LOBBY_ALLOW_LOCAL_CALENDARS=1` to the preview's environment so the calendar-link test can use a calendar served from your computer (never set it on Vercel).

The test scripts read the local keys from `npx supabase status` and never point at a real project.

**Build the Fire TV app** (needs JDK 17+ and the Android SDK with platform 35; Gradle 8.14 or the included `./gradlew`):

```bash
cd lobby-signage/firetv
echo "sdk.dir=/path/to/Android/sdk" > local.properties
# keystore.properties next to settings.gradle.kts (never commit it):
#   storeFile=lobbytv-release.keystore
#   storePassword=...
#   keyAlias=lobbytv
#   keyPassword=...
./gradlew testDebugUnitTest assembleRelease -PlobbyServerUrl=https://lobby-tv-sigma.vercel.app
cp app/build/outputs/apk/release/app-release.apk ../public/lobbytv.apk
```

- `-PlobbyServerUrl` is the website the app opens by default. Leave it out, and the app asks for the address on first start.
- Before a new release, raise `versionCode` in `app/build.gradle.kts`.
- To create a new key: `keytool -genkeypair -keystore lobbytv-release.keystore -storetype PKCS12 -alias lobbytv -keyalg RSA -keysize 3072 -validity 36500`.
