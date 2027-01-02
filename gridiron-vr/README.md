# Gridiron VR: Stadium Legends

A first-person VR American football game that runs in the web browser of an **Oculus Quest 1** (and newer Quests, the Rift and desktop browsers). You play quarterback in front of a packed crowd of about 118,000 fans. You can drop back, scramble, jump, juke, spin, truck, stiff-arm, shake off sacks and throw by swinging your arm.

> **An original game.** The Pro Gridiron League and its 16 teams, players, stadiums and logos are all fictional. This game is not affiliated with the NFL or any real league, team or game studio.

![Play call screen on the field](docs/playcall.jpg)
![Pre-snap view from the pocket with the full stadium](docs/presnap.jpg)
![Close-up of the line: glossy helmets, facemasks and jersey numbers](docs/players.jpg)
![Down the line of scrimmage: both lines in their stances on their own side of the ball](docs/line.jpg)

## Features

- **First-person QB.** You see through the facemask and your own body and hands (both can be turned off).
- **Real throwing.** Hold grip on the ball hand, swing and let go. Your hand's speed and direction set where the ball goes, and the Arm Power stat scales it. Aim assist (off, low, medium or high) nudges the ball toward the receiver you were throwing at. A soft flick hands the ball off.
- **Run however you want.** Push the left stick and pump your arms like a real runner: the faster you swing them, the faster you go, up to a full sprint (or hold the left trigger). Sprinting uses a stamina bar. You can also jump over divers (flick the right stick up), juke (X), spin (B) and truck (right-stick click). Playing receiver or back, press A to call for the ball. Or do it with your body: duck into a tackler to truck him, punch your free hand at him to stiff-arm, or step and turn for real jukes and spins.
- **Console-style menus.** A tile main menu, glossy ribbon headers, team cards with stars and OVR / OFF / DEF ratings, a game preview with a rankings table before kickoff, striped stat and standings tables, a Road to Glory player card with a level bar, and a TV-style scorebug on flat screens. The prompts along the bottom match your device (headset, phone or keyboard).
- **Hot routes.** Before the snap, press X (H on a computer, HOT on a phone) to change any receiver's route when you're the quarterback, or your own route when you play receiver or back. Pick from 17 routes (go, fade, slant, quick out, out, in, dig, curl, hitch, stick, comeback, post, corner, drag, flat, wheel, block). The new route shows on the field, and the snap count waits while the menu is up.
- **A quarterback you can read.** When a computer quarterback throws, you see it: they scan the field with their head going from receiver to receiver, set their feet, turn to the target and wind up, and the ball leaves their hand at the release. A yellow arrow appears over whoever the pass is meant for, and when it's you, you get a "QB LOOKING YOUR WAY" warning and a buzz in the controllers.
- **Instant replays.** Touchdowns, picks, sacks and 20-yard plays get a replay from TV cameras: a high sideline camera, then (for touchdowns and picks) a slow-motion second angle from behind the play or the end zone. In VR it plays on a screen in front of you and on the stadium video boards, so your own view never moves; on a computer or phone it fills the screen. Press A, the trigger, SPACE or tap to skip, or turn them off in Settings.
- **Ball locator.** While a pass, kickoff or punt is in the air, a yellow ring and light pillar on the turf mark where the ball comes down to catch height, so you know where to run. It grows with distance so you can spot it downfield; turn it off in Settings.
- **Officials, trash talk and celebrations.** A five-man crew in stripes works every game: the referee behind the offense, the umpire behind the defensive line, linesmen on both sidelines and a back judge deep. They run with the play, signal touchdowns and throw yellow flags where the foul happened. Between plays press B (T on a computer, TALK on a phone) to talk trash at the other team's bench, or after the whistle in the face of the player you just beat: he talks back. With an official within ten yards that's a real chance of a 15-yard unsportsmanlike flag, more each time. After your team scores, B celebrates and your teammates run over and mob you; do it in front of their bench or keep it going with an official watching and it's excessive celebration, 15 yards on the kickoff.
- **Close calls and booth reviews.** Drops, passes broken up and catches just out of bounds get a replay too. Goal-line spots, spots at the line to gain, fumbles and toe-tap catches go to the replay booth: UNDER REVIEW, the play again in slow motion, then the ruling stands or the call is reversed (a touchdown, a first down, down by contact, no catch).
- **Voices: yours (switched off for now).** Recorded voices are turned off at the moment (`VOICES_ON` in `js/core/voices.js`): the benches and players use the wordless crowd sounds and the Voice Booth is hidden. When on: everything the players yell is your own voice: 10 to 15 different people answer at once from the bench, 2 or 3 single players talk to you on the field, the referee warns and announces reviews, and the crowd and band dip while one of them talks. Record them in the **Voice Booth** on the start screen with the Quest's or a phone's microphone: pick a situation, yell your lines with a pause between them, and each line becomes its own voice (trimmed, evened out, saved on that device and used right away). DOWNLOAD MY VOICES saves them as a .zip. Voice memos work too: `audio/voices/SCRIPT.md` says what to record and `tools/voices/prepare.mjs` cuts and sorts them. No computer voices: without recordings the benches are a wordless roar.
- **Break sacks.** When you get wrapped up, shake both controllers hard (or mash Space on a computer) before the meter runs out.
- **Full games.** Coin toss, kickoffs and returns, a 45-play playbook across nine formations (Gun Spread, Trips, Bunch and Empty, Pistol, Pistol Heavy, I-Form and Singleback): quick game, intermediate and deep passes, play action, screens, power, toss, iso, zone and trap runs, read option, QB draws and sneak, punt and field goal, kick the PAT or go for two, a game clock with a two-minute warning, halftime, and a scoreboard and jumbotron.
- **Locker room.** Open it from Road to Glory or My Player: the menu sits on your left and your player stands in front of you, turning so you can see every side, and ZOOM steps them closer (full body, closer, close-up). The gear is in five tabs:
  - **Head:** helmet finish (gloss, matte, chrome or pearl), facemask colour (including chrome and gold), visor (clear, smoke, dark smoke, amber, gold, ice or rose mirror, or iridescent), eye black (classic, wide, drip or team stripe), mouthpiece (clear, black, white, team colour, fangs, gold grill or chrome), hair (short, locs, long locs, braids, twists or flow, in natural colours or with gold, red or team-colour tips), and what you wear under the helmet (turtleneck, neck gaiter, skull cap or balaclava) in five colours. With a clear visor you can see your player's eyes and eye black through the facemask.
  - **Body:** build (by position, lean, athletic, muscular, power or heavy), skin tone, back plate (black, white, team colour, chrome, gold chrome or team stripes), padded girdle, towels on either hip in five colours, and tattoos for bare arms.
  - **Arms:** arm sleeves (left, right or both, full or 3/4) and their colour, glove colour and style (team panel, solid, two-tone fingers or lineman pads, on your own first-person gloves too), a hand warmer at the waist, and bicep bands.
  - **Feet:** cleat colour, style (classic, two-tone, speed stripe or spatted) and an accent colour.
  - **Apparel:** pick one of the five makers (APEXA, VOLTRIX, ORBYN, TALONIX and NORVEX, all made up for this game), each with its own mark, worn on your chest and on the back of your gloves where you can see it in VR.
  Every team has a deal with one of the makers, and the other players wear their own mix of hair, eye black, mouthpieces, towels, back plates, sleeves, gloves and cleats.
- **Road to Glory.** A career at quarterback, running back, wide receiver, linebacker, cornerback or safety: a senior season at a small-town high school, a showcase camp, college offers, then a climb up the depth chart. See [Road to Glory](#road-to-glory) below.
- **Play both sides of the ball.** In Play Now and Season you also play defense when the other team has the ball: call the coverage, then line up at linebacker, cornerback or safety and make the stop. Pick the position under **Sides of the ball** in the game setup, or choose **Offense only** to have their drives simulated (you get a drive summary instead). In Road to Glory you play your own position's snaps.
- **Stadium sound.** A real marching band in the stands: recorded drumline cadences between plays, a brass stand tune when the other team has the ball, and a fanfare and band number after touchdowns, at kickoff, at halftime and at the final whistle. The band stops at the snap. The recordings are free (public domain, CC0) clips from Freesound, credited in `audio/band/CREDITS.md`. The home crowd roars and claps in rhythm when the visitors have the ball (and gets quiet for its own offense), and you hear thousands of people talking between plays. There's no announcer and no computer voices.
- **Your assignment on the field.** On defense, a red chevron ribbon runs from you to your man with a ring under him and a YOUR MAN marker over his head. It follows him after the snap. In zone, your area is outlined in glowing red with its name (Deep Third, Flat, Hook and so on); whoever runs into it gets the ring and marker. On a blitz, the arrow points to the quarterback. On offense, your route is drawn as a gold chevron ribbon. Everything fades once the ball is thrown or the runner is past the line.
- **Smarter defense.** Linemen beat blocks with swim, spin, rip and bull-rush moves you can see coming. Deep safeties and corners stay on top of vertical routes, man defenders backpedal to keep their cushion, and pursuers close on the ball carrier and lay out for diving tackles.
- **Every snap is graded.** After each play a card under the result gives you a letter grade (A+ to F) and the reason: a sack, blanket coverage, a tackle for a loss, or a missed tackle, your man open, a drop. Snaps where the ball never came your way count too: getting open, locking up your man, pressure on the quarterback, leaving your zone to blitz. The game grade on the final screen comes from all of them, graded like film so big plays count and quiet snaps don't drag you down. In Road to Glory it sets your coach's trust, adds XP, and can be one of your goals.
- **Releases and route running.** Corners press you at the line and jam you if you run straight into them: slowed and ridden toward the sideline, your timing gone. Beat the jam with a jab step one way and a burst the other (lean for real, or X), a swim (swing an arm up and over his hands) or a spin. Off the line, run your stem straight and fast, then cut hard: you plant, burst out of the break, and the man on you is a step late. Flick the stick (or jab) the other way first and he bites on the fake, sometimes slipping. Looking back at the QB doesn't spin you. Corners off the ball backpedal and keep a cushion that shrinks as you close. Win or lose at the line shows up in your snap grade, and if they keep jamming you, they'll press you more.
- **Game day (Road to Glory).** Walk the home locker room (wood lockers with your name on the plate, a game-plan TV, the team breaking it down around you) and run out of the tunnel through smoke and camera flashes, or bust through the paper banner in high school, with an objective checklist and a kickoff countdown.
- **Helmet cam.** Optional: see the game through your facemask.
- **The other team adjusts to you.** Blitz on defense and the back stays in to pick you up (beat him with a swim, spin or bull rush), and the quarterback gets it out quickly to the man you left. Blitz a lot and they go to quick throws and screens; fly downhill every snap and they call play action over your head. Catch everything on offense and a safety rolls over the top of you; run wild and they bring an eighth man into the box. A short scouting note before the snap tells you when they've adjusted.
- **Season mode.** A 10-game schedule against the rest of the league, standings, simmed results for every other game, sim-a-week if you want to skip, and a 4-team playoff ending in the Gridiron Bowl.
- **Practice** (any play, no clock) and a **Target Range** throwing challenge with moving rings and a saved best score.
- **Create your player.** Name, jersey number, team, height (5'5" to 6'10"), weight (150 to 400 lb), skin tone, glove and cleat colours, visor, throwing hand, an archetype (Pocket Passer, Scrambler, Dual Threat, Tank) and your own split of 485 attribute points across Speed, Agility, Strength, Arm Power, Accuracy and Stamina.
- **One master athlete.** Every player is the same detailed football player model (credited below) with its real textures: a mesh jersey with trim at the collar and sleeves, striped pants, belt, cleats, muscle and face detail, all recoloured per team. Heights run from 5'5" to 6'10" and weights from 150 to 400 lb, and each player fills out to match (belly, muscle, neck), so linemen look like linemen and corners like corners. Teams can have a two-colour trim, their own facemask and number colours, a plain or striped helmet and a wordmark across the chest. My Player → Body Types lines up eight frames, from a 5'9" back to a 6'6" tackle. The Bayou Cougars wear the model's original uniform: white with maroon and gold, and a gold helmet.
- **Career stats** and records are kept across games. Everything saves on the headset (browser local storage).
- **The stadium.** Over 110,000 animated, shaded fans who cheer, groan, do the wave and flash cameras with the game. Stairways, tunnel entrances, suites, LED ribbon boards, light banks with halos and beams through the night haze, video boards, both sidelines, and weather (night, day with clouds, rain with a wet glossy field, or snow).
- **Graphics.** Every player is one smooth, skinned body (no more stacked blocks) with a real skeleton: shoulder pads, glossy helmets that reflect the stadium lights, facemasks, chin straps, visors, jersey and sleeve numbers, gloves with fingers, wrist tape, knee pads, striped pants, socks and cleats. Coaches wear caps and headsets; some players have towels. Your own gloves fit a real hand (an anatomical hand and forearm with three-jointed fingers): a tacky palm with the maker's mark printed across it, stitched seams, ribbed knuckle pads, a team-colour back panel, a ribbed cuff with a team strap and wrist tape, and they wrap around the ball. Uniforms are matte fabric, not plastic. The crowd is 3D-rendered fans (men and women, different builds, hair, caps and beanies) clapping, cheering, pumping fists and waving signs, towels and foam fingers, all in team colours. The turf is real grass: a photographed lawn at blade scale over deep green mowing stripes that turn light or dark with the way you look down the field, with the paler sheen grass has toward the horizon. Day and sunset games play under real sky photos in an open college-style bowl: one deck all the way round, upper decks only along the sidelines, a glass-fronted press box across the field, light towers, video boards standing behind the end zones, a light concrete field wall with game staff in hi-vis vests and photographers along it, a team-colour surround under the benches, and trees over the end zone stands. The afternoon sun throws the press box side's shade across the far sideline in a cool blue-green, fans facing the sun light up while the stands with the sun at their backs fall into shade, and every player (you included, when you look down) throws a long, sharp shadow shaped like their pose, even on a Quest 1. Night, rain and snow games are played in the big three-deck bowl under its canopy. A pebbled-leather ball, real-time shadows (High), soft stadium-light shadows at night (Quest), haze, and a film tone curve (ACES) for broadcast-camera colour. On a computer at High, the picture also goes through post-processing (the open-source three.js effect add-ons): 4x anti-aliasing, ambient occlusion (GTAO) that grounds the players on the turf and darkens creases and contact points, bloom so the stadium lights, light banks, video boards and fireworks glow, and a broadcast-camera colour grade with a vignette.
- **Rendering techniques.** Eleven effects from modern games and film, each scaled to the headset (Quest 1 keeps its frame rate; Low skips the costly ones):
  - **HDRI skybox:** day, sunset and now night games play under real high-dynamic-range sky photos (night: a Milky Way sky from Poly Haven, CC0).
  - **Atmospheric scattering:** on High the haze thickens with distance and thins with height, turns blue-grey far away, and glows warm toward the sun (a Mie phase function), so the far stands sit in real air.
  - **HDR bloom:** the picture is drawn in high dynamic range, so only truly bright things (the sun, light banks, video boards) bloom.
  - **Volumetric light shafts:** god rays stream from the sun past the light towers and stands (High, on a computer), and the beams under the night canopy drift with slowly moving haze instead of a flat glow.
  - **Subsurface scattering:** skin lets light wrap round and glow through at thin edges (ears, fingers) instead of going hard black.
  - **Anisotropic reflections:** brushed-aluminium team benches and railings streak highlights along the grain (High).
  - **Greebling:** roof trusses, a catwalk and speaker clusters under the night canopy, railings along the upper decks, ladders and bracing on the light towers, air handlers and antennas on the press box roof, and slatted aluminium benches.
  - **Displacement mapping:** the ball's laces and seams are real geometry moved by a height map (raised laces, grooved panel seams), with the same map bumping the pebble grain.
  - **GPU instancing:** thousands of grass blades round your feet in one draw call (18,000 on High, 4,500 on Quest). They take the painted field's colours (white on the yard lines), sway in the wind, and fade into the flat turf further away.
  - **Voronoi fracture:** the high school paper banner tears into irregular Voronoi pieces where you hit it. The ends stay on the poles and the pieces flutter down and settle on the grass.
  - **Per-object motion blur:** a fast spiral smears round the ball, and faint copies trail it along the throw.
- **Animation.** Players walk, jog and sprint with proper knee drive and arm swing, lean into cuts, backpedal and shuffle in coverage, and turn their heads to track the ball. Linemen get down in real three-point and four-point stances, receivers and corners in two-point stances, linebackers in a crouch. Blockers punch and hand-fight, pass rushers swim, runners tuck the ball, receivers reach and catch, tacklers dive, and players fall forward or back and get up again. Moves blend smoothly into each other. Coaches fold their arms, players on the sideline clap and celebrate.
- **A legal line of scrimmage.** The offensive and defensive lines set up on their own side of the ball, with the neutral zone between them.
- **Comfort options.** Smooth turning (normal or fast, eased so it never jerks) or snap turning (30° or 45°), a comfort vignette, seated play, and moving toward where you look or where your hand points.

## How to get it on your Quest 1

The game is a web page (WebXR), so there is nothing to sideload and no developer account needed. That matters for the Quest 1, which no longer gets new store apps but still has the Meta Quest Browser.

1. **Put it online.** This repository serves its `main` branch on GitHub Pages. Once this folder is merged into `main`, the game is at
   **https://tresterling003.github.io/tresterlingiii/gridiron-vr/**
   (WebXR only works over HTTPS, which GitHub Pages gives you.)
2. On the headset, open **Browser** (Meta Quest Browser) and go to that address. Bookmark it, or use the browser menu to add it to your library or home screen if your version offers that.
3. Wait for "Stadium ready", then press **ENTER VR**. Allow the VR permission if asked.
4. Clear some space in your Guardian. If you'd rather sit, turn on **Settings → Seated play**: the game raises you to standing height.
5. If your Quest 1 gets choppy, go to **Settings → Graphics: Low**. That halves the crowd and cuts texture sizes.

Your player, settings, season and records are stored in that browser on that headset.

### Oculus Rift / Rift S

Use a PC browser that supports WebXR (Chrome or Edge) with the Oculus app set as the active OpenXR runtime (Oculus app → Settings → General → OpenXR Runtime). Open the same address and press ENTER VR.

### No headset?

Click **Play on this screen** to play with keyboard and mouse. It's handy for trying things out.

### On your phone

Open the same link on an iPhone or Android phone (or a tablet) and tap **Play on this phone**. You get touch controls:

![Touch controls on a phone](docs/phone.jpg)

- **Left thumb:** touch anywhere on the left half and drag to run. Push to the edge of the stick to sprint (the ring turns orange).
- **Right thumb:** drag anywhere on the right to look around.
- **HIKE / THROW:** the big orange button. Before the snap it hikes; with the ball it's THROW. Hold it to power up, slide your thumb to aim at a receiver, and let go.
- **Call for the ball:** playing receiver or back, the big button turns into CALL FOR BALL after the snap. If you're open, the QB throws to you.
- **Moves:** JUMP, JUKE (toward the side you push the stick), SPIN, TRUCK and STIFF ARM. PITCH shows up on run plays, FAIR CATCH and KNEEL on returns, and HOT ROUTE before the snap on pass plays. When a rusher wraps you up, JUMP turns into a flashing **BREAK FREE!** button: tap it fast.
- **Menus:** just tap them. The **II** button top-right pauses.

It plays best held sideways. Android goes full screen on its own; on iPhone, use Share → **Add to Home Screen** for a full-screen icon. Phones get the Medium graphics setting automatically; switch to Low in Settings if it stutters.

## Controls

| Action | Quest / Rift | Computer |
|---|---|---|
| Run | Left stick | WASD |
| Run speed | Pump your arms while you push the left stick: slow swings jog, fast swings sprint. A light tilt walks. | WASD runs |
| Sprint | Hold the left trigger (or click the left stick in) | Shift |
| Turn / look | Right stick (smooth by default; snap in Settings); your head | Mouse (click the game to lock the pointer) |
| Hike the ball | A | Space |
| Hot route (before the snap) | X | H |
| Throw | Hold grip on the ball hand, swing, let go | Hold left mouse button, release (aim with the ring) |
| Hand off / pitch | Let go of the ball with a soft, slow swing (under throwing speed) | H |
| Call for the ball (receiver or back) | A (after the snap) | Space |
| Jump | Flick the right stick up | V |
| Juke | X, or step and lean for real | Q |
| **Routes:** beat a press jam | Jab (X, or lean) one way, then run the other way; or swing an arm up and over (swim) | Q + A/D, then the other way; R swims |
| **Routes:** sell and cut | Run the stem straight and fast, then cut hard with the stick (flick it the other way first to fake) | Same with the stick / WASD |
| Spin | B, or spin your body | E |
| Truck | Right-stick click, or duck into the tackler | F |
| Stiff arm | Punch your free hand at the tackler | R |
| Break a sack | Shake both controllers hard | Mash Space |
| **Defense:** wrap-up tackle | Hold grip as you hit them | Hold right mouse button (or R) |
| **Defense:** dive tackle | X (lunges about two metres) | Q |
| **Defense:** big hit | Look down (head down) while sprinting into them, or click the right stick | F |
| **Defense:** swat the pass (breakup) | B as the ball arrives, or swipe your hand hard through it | E |
| **Defense:** shed a block | X swim, B spin, right-stick click bull rush | Q / E / F |
| Fair catch (returns) | Raise a hand above your head | C |
| Kneel for a touchback | Crouch down in the end zone | K |
| Pause | Y | Esc or P |
| Recenter view | Hold Y (or Pause → Recenter View) | — |
| Menus | Point the laser, pull the trigger | Mouse |

On a phone, see [On your phone](#on-your-phone) above.

Lefty? Set **My Player → LEFTY** and the ball goes in your left hand.

## Game modes

- **Play Now.** An exhibition game. Pick both teams, the stadium, difficulty (Rookie, Pro, All-Pro, Legend), quarter length, weather (day games are played open-air) and whether you play both sides of the ball.
- **Season.** Play as your player's team. Play or sim each week, see the standings, and win the top-4 playoff to lift the Gridiron Bowl.
- **Road to Glory.** Your own career at any position (see below).
- **Practice.** Call any play, see how it develops, and repeat it with no clock.
- **Target Range.** 10 throws at rings from 10 to 50 yards. Bullseyes count double. Later levels move the rings.

## Road to Glory

Start a career from the title screen. Your name, number and look come from **My Player**; then pick a position and your high school.

1. **Senior season.** Eight games against other small-town schools, played in town stadiums: aluminium bleachers with a press box, a chain-link fence, light poles, a tree line and the town water tower.
2. **Showcase camp.** College scouts time you in an empty college stadium: the 40-yard dash and the 5-10-5 shuttle (right cone, left cone, back through the middle), and quarterbacks also get a six-throw accuracy test. Your official times and your senior season make up a camp score and a star rating.
3. **Offers.** Up to five schools make offers, each with a role. Smaller programs may start you right away; the big ones sign you as a 2nd or 3rd stringer. Pick one and sign.
4. **Earn the job.** Starters play every snap. A 2nd stringer goes in for the second half and a 3rd stringer for the 4th quarter; until then you watch from the sideline while your team's drives are simulated (press **Skip to my snaps** to jump ahead). Each game earns **coach trust** from your grade (graded on the snaps you got) and wins; fill the bar to move up: 3rd String, 2nd String, Starter, Veteran Starter, Captain. College seasons are 10 games.

- **Quarterback.** You run the offense as in a normal game. The other team's drives are simulated.
- **Running back and wide receiver.** A computer quarterback runs the offense and you only play your own snaps. Call the play, line up where the arrow shows (your route is drawn on the field), and the ball is hiked on a count (or press hike once you're set). Run your route and catch the ball with your hands (grip on a controller, or just run under it on a computer), or take the handoff and find the hole. The QB looks your way first when you're open.
- **Linebacker, cornerback and safety.** You play the other team's drives on defense. Call the coverage (Cover 3, Cover 2, Cover 1 man, Quarters, Zero Blitz, or let the coach pick), and the field shows your job: a red ribbon and ring on your man, your zone outlined in red, or an arrow to the quarterback on a blitz. Tackle the ball carrier by running into them. Hold grip to wrap up (the surest tackle), press X to dive, or put your head down at full speed for a big hit that can knock the ball loose (but miss and you're on the turf). Swat passes down with B or a hard hand swipe for a breakup, or catch them for a pick. Swim, spin or bull rush to shed blockers. Your team's offense is simulated while you rest on the sideline.

**Game day.** Before every home game you walk through game day, with an OBJECTIVE checklist, your player card and a kickoff countdown along the top, and a gold diamond over where to go next. In the **locker room**: suit up at your locker (your jersey hangs there with your name on the plate; hold trigger, Space or SUIT UP, or press A, G or GEAR first to change your gear under a spotlight), study the game plan on the TV (it shows real keys from the opponent's ratings and your position), drink at the water station (your stamina drains 15% slower that game) and step onto the logo to break it down with the team (raise your hand, or press Space). Then head out the doors to the **tunnel**: walk up to the light as the crowd builds, then run out with the team through the smoke and the photographers' flashes. In high school it's the team's inflatable tunnel beside the goalpost and a paper banner across the end zone to bust through. Every step is optional. Hold B (Enter on a keyboard, SKIP on a phone) to go straight to kickoff, or turn it off with *Game day walk* in Settings.

**Game goals.** Before every game you get three goals for your position, like *Catch 3 passes*, *Run for 70 yards*, *Make 4 tackles* or *Win the game*. Each one you hit is a gold star: a banner pops up the moment you get it, and the pause menu shows your progress. In high school the stars are your **recruiting rating** (1 to 5 stars on the career hub, with the number of schools watching you), and they count toward your camp score and your offers. In college each star earns +70 coach trust and +50 XP. Goals scale to the quarter length and to how much of the game you play.

Every game earns XP for yards, touchdowns, catches, tackles, sacks, picks and wins, plus a game grade. Levelling up gives upgrade points to raise the attributes your position uses (Hands and Tackling join the usual Speed, Agility, Strength, Arm Power, Accuracy and Stamina). Your season and career stats are saved, and in college a new season starts after week 10. Careers from older versions carry over as college starters.

## Settings

Turning, comfort vignette, pump arms to run (on by default), aim assist, route lines, the ball locator, the yellow first-down line, instant replays, show my body, seated play, move direction (head or hand), crowd, effects and music volume, graphics quality (Auto, Low, Medium or High), the Road to Glory game day walk (on by default), and **helmet cam**: your facemask's top bar across the upper part of your view with the centre post rising to the padded brow, the side bars curving down the edges, in your team's facemask colour, and the helmet shell around the edges.

**Graphics:** Auto picks Medium on a Quest 1, Quest 2 or Quest Pro, and High on a Quest 3 or a computer. On Auto the game also watches its own frame rate: if frames keep coming too slowly it turns the costliest effects down one step at a time (ambient occlusion, player self-shadows, resolution, bloom, detailed players, post-processing, then a lighter setting) and shows SMOOTHER GRAPHICS once. Picking Low, Medium or High yourself turns this off.

| | Low | Medium (Quest 1/2) | High (PC, Quest 3) |
|---|---|---|---|
| Crowd | every fan, lighter crowd drawing | every fan | every fan, full detail |
| Players | simple | detailed | most detailed |
| Shadows | soft stadium shadows | soft stadium shadows | real-time shadows |
| Field texture | 2048 | 2048 | 4096, PBR turf |
| Light beams | off | some | all |
| VR resolution | 80% | 90% | 100% |
| Bloom, anti-aliasing, colour grade | off | off | on (flat screens only; never in VR, to keep the frame rate up) |

## Tips for a smooth Quest 1

- Close other browser tabs before entering VR.
- If the frame rate dips, use **Graphics: Low**. It keeps every fan but draws them more cheaply, with simpler players and a lower VR resolution.
- Re-centre with the Oculus button (hold it) if the field ends up off to one side.
- Adding `?q=low`, `?q=quest` (Medium) or `?q=high` to the address forces that quality for one visit.

## For developers

There is no build step. It's plain ES modules plus a vendored copy of three.js (r170), loaded through an import map. Serve the folder with any static server:

```bash
cd gridiron-vr
python3 -m http.server 8000
# open http://localhost:8000 in a desktop browser
```

**Testing on a Quest over USB** (developer mode on, adb installed): run `adb reverse tcp:8000 tcp:8000`, then open `http://localhost:8000` in the Quest Browser. Localhost counts as a secure origin, so WebXR works without HTTPS. Errors are printed in red at the bottom of the page, because a headset has no console.

**Unit tests** cover game logic: the yard mapping, throw physics helpers, the drive simulator, the playbook, archetypes and the save format. They run on Node 20 or newer with no dependencies:

```bash
cd gridiron-vr
node --test
```

### Layout

```
index.html            entry page, import map, VR/desktop buttons, on-screen error box
js/main.js            App: renderer, WebXR session, world building, modes, season, save, main loop
js/core/              util (coords, maths), gfx (graphics profiles, headset detection), input (XR controllers + keyboard/mouse),
                      audio (synth crowd and SFX), band (recorded marching band, crowd chants and babble), save, names
js/actors/            rig (19-bone skeleton and pose solver), anim (gaits, stances, tackles, celebrations, blending),
                      humanoid (all players in one skinned, instanced draw call with a per-player palette and numbers),
                      athlete (AI players), user (you: movement, moves, throwing, skinned gloves, body), ball
js/game/              data (teams, ratings, playbook, routes), play (one live play: AI, blocking, pass rush moves, coverage,
                      tackling, catching, the computer QB), match (game flow, clock, downs, scoring, defensive drives),
                      sim (opponent drives and simulated games), rtg (Road to Glory careers, offers, depth chart),
                      camp (showcase camp drills), targets (Target Range),
                      assign (your assignment drawn on the field: man ribbon and ring, zone outline, routes)
js/world/             stadium (the open day bowl with its press box, or the three-deck night bowl; aisles, tunnels, light banks,
                      beams), town (high school field: bleachers, press box, fence, light poles, water tower), trees (painted
                      tree line), crowd (instanced fans), field (turf + grass photo + detail shader),
                      landmark (ball locator ring), jumbotron, sideline, env (sky, lights, reflections, shadows, haze, weather), fx, post (ambient occlusion,
                      sun shafts, bloom, MSAA, grade), scatter (atmospheric scattering fog), grass (instanced blades),
                      greeble (merged stadium clutter, brushed metal), fracture (Voronoi cells), walkout (tunnel, paper banner)
js/ui/                panel (canvas-texture panels with laser/mouse/touch input, and the menu theme: plates, ribbons, team marks,
                      stars, rating boxes, button glyphs), screens (all menus), hud (wrist board in VR, scorebug on flat
                      screens, banners), touch (phone joystick and buttons)
fonts/                Jost and Teko (SIL Open Font License, see OFL-*.txt)
audio/band/           marching band recordings (CC0, from Freesound) and CREDITS.md
vendor/               three.module.min.js (r170) and its MIT licence; addons/ has the three.js post-processing passes and shaders
tests/                node:test unit tests
assets/               the master athlete model (models/athlete/), its untouched source (source/, not deployed), see assets/README.md
tools/                poses.html (every animation side by side) and gloves.html (first-person gloves), for checking art;
                      assets/ is the model import pipeline (Node: npm install, node import-player.mjs, see its README)
```

**Checking animations:** open `http://localhost:8000/tools/poses.html` to see a row of players in different animations. Pick them with the query string, for example `?modes=run:8.5,threepoint:OL,stance:LB,fallen:F&cam=side`. `cam` can be `side`, `front`, `three` or `close`.

Coordinates are in metres. The field runs along Z, and your offense always drives toward −Z.

## Credits

- **three.js** r170, MIT licence (see `vendor/three.LICENSE`). It handles all rendering and WebXR. The post-processing on High (EffectComposer, RenderPass, GTAOPass, UnrealBloomPass, OutputPass, ShaderPass and their shaders, in `vendor/addons/`) comes from the three.js examples, under the same licence; GTAOPass has a small marked patch so it can read the scene's own depth buffer.
- **Fonts** in `fonts/`: [Jost](https://github.com/indestructible-type/Jost) by indestructible type* (menus and scoreboards) and [Teko](https://github.com/googlefonts/teko) by Indian Type Foundry (the logo and the jumbotron), both under the SIL Open Font License 1.1 (`fonts/OFL-Jost.txt`, `fonts/OFL-Teko.txt`).
- **Marching band recordings** in `audio/band/`: excerpts of public-domain (CC0) recordings from [Freesound](https://freesound.org), trimmed, levelled and re-encoded. Each source and its author is listed in `audio/band/CREDITS.md`. Recordings tagged with real schools or their fight songs were left out.
- **Master athlete model** in `assets/models/athlete/`: made from ["American Football Player"](https://sketchfab.com/3d-models/american-football-player-10bf41a1c05a4c9cb74676b7dd8cb18e) by [blakeallen25](https://sketchfab.com/blakeallen25), licensed under [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). Modified: re-rigged onto the game's skeleton, reduced to four levels of detail (helmet shell rebuilt as a smooth surface), textures turned into a recolourable atlas with the maker's logos, numbers and lettering removed. The original is kept unchanged in `assets/source/players/` and the tools that convert it are in `tools/assets/`.
- **Athletic body** under the uniform: made from [MakeHuman](https://github.com/makehumancommunity/makehuman)'s base mesh, shape targets, skeleton and skin weights, released as CC0 (public domain). Shaped into an athletic build and fitted under the model's uniform by `tools/assets/lib/anatomy.mjs`. The same data makes the stadium crowd (`tools/assets/crowd-bake.mjs`) and the first-person hands inside the gloves (`tools/assets/hand-bake.mjs`).
- **Photo textures** in `assets/tex/` (the locker room's wood and carpet, the tunnel's concrete): CC0 public-domain textures from [Poly Haven](https://polyhaven.com), downscaled; the turf's grass ("Grass 004") is CC0 from [ambientCG](https://ambientcg.com). Listed in `assets/tex/CREDITS.md`.
- **Sky photos** in `assets/sky/` (day, sunset and the night Milky Way): CC0 public-domain HDRIs from [Poly Haven](https://polyhaven.com), tone-mapped and cropped to the upper half. Listed in `assets/sky/CREDITS.md`.
- Everything else (code, the synthesised crowd and sound effects, canvas-painted textures) was written from scratch for this project. I looked for an open-source VR football game to build on and didn't find one that is maintained and usable, so the gameplay, AI and stadium are original.
- Reference reading: Meta's WebXR documentation for the Quest Browser, and the WebXR Device API spec.
