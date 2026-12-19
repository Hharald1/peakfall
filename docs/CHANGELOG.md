# PEAKFALL – changelog

## Ride School, butters, landing on his feet · 2026-12-19
Alfred: wings and speed are good now. New: in the wingsuit he should "turn round to snowboard stance so he lands nicely", more tricks "such as butter – drag down on the right side before you jump", and "some kind of instruction in the game, a tutorial map" as the first run.
- **Wingsuit landing** (`animator.ts`, `tuning.flare.standUp*`): about 0.9 s before touchdown he swings out of the flying pose, gets the board under him and comes in standing in his snowboard stance, arms out, knees bent.
- **Butter** (`stepButter` in `rider.ts`, `tuning.butter`): hold the right thumb and drag it down (or up) on the snow and he presses on the tail (nose) – now called TAIL BUTTER / NOSE BUTTER. Steer while holding it and the board spins flat on the snow while he keeps sliding the same way: BUTTER 180, 360, 540… (250 points per half turn). Every half turn the stance flips, so stopping after 180 leaves him riding switch. Let go and the board swings back in line; jump mid-butter and it comes round in the air.
- **Ride School** (`src/ui/tutorial.ts`, first run in `levels.ts`): a gentle, open run with kickers and one cliff near the end. A tip under the score teaches one move at a time – steer, kick, brake, jump, spin, flip, grab, butter, butter spin, wingsuit, landing – and only moves on when you've done the move (it gets ticked off). The wingsuit and landing tips come up when you're in the air off the cliff, whatever lesson is up. Touch and keyboard wording.

### Decisions
- Ride School is optional: it is run 1 and where a new player starts, but First Tracks is open from the start too, and saved progress is untouched.
- In a butter the stick spins the board instead of steering; the path stays straight, so it is safe to learn.
- A butter is drawn around the middle of the board (the stance flip every half turn stays seamless that way).

## Kick: push the stick forward · 2026-12-19
Alfred: "Nu har vi bromsfunktionen, men lägg till också så att han kan kicka framåt ifall man drar pilen framåt."
- **Kick** (`tuning.kick`, `rider.ts`): left stick forward past 30 % (keyboard W / arrow up) and he pushes himself along, in a rhythm of 1.5 pushes a second. Strong from a standstill (5.5 m/s²), fading to nothing at 54 km/h. The knob turns green; he pumps with his knees in time with the pushes. Nothing happens while braking.

### Decisions
- The kick fades out with speed, so it gets you going and across flats but is not a boost at full speed (Alfred had the carve boost removed in round 5; top speed still comes from the slope and the tuck).

## Ragdoll, clearer wingsuit, softer landings, four more runs · 2026-12-19
Alfred's notes: ragdoll when he crashes, more runs, a little faster, the wings should read as a wingsuit, and the wingsuit landing "isn't good – he should angle up as he nears the ground".
- **Ragdoll** (`animator.ts`, `primitiveRider.ts`, `tuning.crash`): on a crash the body goes limp and rolls over the nose – one to three rolls depending on speed, around a slightly different axis each time – with arms, legs, board and head flopping, small bounces, and he ends up lying in the snow before he's back on his feet (1.7 s, was 1.2).
- **Wingsuit you can see** (`buildWings` in `riderBody.ts`): big striped orange/cream wings with a dark leading edge – arm wings out past the hands down to the feet, and a tail wing to the board. The flight camera sits closer and higher so you look down on the open wings.
- **Landing in the wingsuit** (`rider.ts`, `landing.ts`, `tuning.flare`): he lifts his chest as the snow gets close, and flares by himself just before touchdown if you don't (your own well-timed flare is still the only way to a PERFECT). The flare rounds out toward the snow ahead instead of the snow below, and a soft touchdown at a bad angle is SKETCHY, not a crash. Measured with the bot not flaring at all: 0 bails in 16 landings (before, about half ended in a crash).
- **A little faster:** air drag down 20 % (about 78 km/h standing, 110 in a tuck on the base slope).
- **Four more runs** (nine + Free Ride): Kicker Park (jump after jump at midday), Thunder Bowl (big rolls in a snowstorm), Needle Gorge (narrow canyon flights), Peakfall (the whole mountain, 4.2 km, dawn to dusk). The title screen shows the runs as ten small cards (5 × 2).

### Decisions
- The auto-flare never gives PERFECT (it is graded CLEAN at best), so timing the flare yourself still pays.
- The wings are bigger than a real suit on purpose: from the chase camera they have to read as wings.
- Ragdoll is animation only: the crash physics (slide to a stop, respawn at the last safe point) are unchanged apart from a slightly longer slide.

## Rider level: XP, boards and suits · 2026-12-19
Alfred said yes to a level for the rider (XP that unlocks boards and suits).
- **XP after every run** (`src/core/profile.ts`): points / 25 + metres / 10 + 60 per star at the finish. Leaving a run early (restart, back to the runs, Free Ride) still pays for the points and metres.
- **Rider level 1–12**; each level takes 200 XP more than the last (300 to level 2, 14 300 in total to level 12). Shown with an XP bar on the title screen and on the results screen (+XP, LEVEL UP, new gear).
- **Gear** (looks only): six boards (Ridgeline, Sorbet, Polar, Lava, Aurora, Solid Gold) and six suits (Trail Teal, Sunburst, Glacier, Ember, Moss, Midnight). Something new opens at every level from 2 to 9, then 11 and 12. GEAR button on the title screen; the picture slides up so the rider is visible while you choose, and he changes at once.
- **How gear is drawn:** a suit is a swap of the model sheet's swatches on the rider's vertex colours (`recolor` in `riderParts.ts`, scarf and wingsuit included); a board is the same deck graphic repainted with other colours (`repaintDeck`).

- **Sound on/off button** (Alfred: "måste finnas ett sätt att stänga av ljudet"): a speaker button, top right on the title screen and next to the pause button during a run. It turns red and crossed out when off, and the choice is saved on the device.

### Decisions
- Gear has no stats yet – that belongs with coins and the shop in M7; XP and levels are in place for it.
- Sunburst (yellow jacket, the look from Alfred's action pictures) is the first unlock, at level 2, about one finished run in.
- The smoke test earns no XP, so it never changes a saved profile.

## The rider from Alfred's model sheet · 2026-12-19
Alfred sent three pictures – a model sheet (front, side, back, head close-ups, board, colour swatches) and two action shots – and asked for the rider and board to be rebuilt to match: still built in code, same skeleton and moves, with a scarf and pompom that move in the wind, good on an iPhone by day and by night.
- **New look** (`src/rider/riderBody.ts`, helpers in `riderParts.ts`): faceted low-poly like the sheet. Slouchy beanie with a cream stripe and a big pompom, shaggy hair, cream-framed goggles with an orange lens and a cut-out for the nose, a face (nose, smile), neck gaiter, teal puffer jacket with hood, zip, pocket zips and cream sleeve stripes, dark cuffs and big mittens, baggy cargo pants with orange pocket flaps, chunky boots with a pale sole in bindings with orange straps. Every colour is one of the sheet's swatches (`SWATCH`).
- **Board** (`src/rider/boardDeck.ts`): blunt twin-tip with sidecut and raised ends. The graphics are painted in code into one small texture – mountains with snow caps and diagonal stripes on top, a three-stripe zigzag on the base, orange edge.
- **Scarf and pompom** (`src/rider/riderExtras.ts`): two scarf tails stream behind him and flutter with speed, hang down his back when he stands still, and whip round in spins and flips; the pompom leans back in the wind and bobs after pops and landings. Both are driven only by how his neck and head move through the world.
- **Skeleton and animation untouched:** `RIG`, the IK and every pose in `primitiveRider.ts` are exactly as before (a test pins the skeleton numbers); only the meshes changed.
- **Day and night:** the rider's materials carry a little light of their own (14 % of each colour), so the dark jacket and pants still read in shade and under the moon.
- **Model sheet view:** open the game with `?sheet` (or `?sheet&night`) to see him from the front, side and back, close-ups, the board, and six poses from the game. `npm run sheet` saves it as pictures. Used to compare against Alfred's sheet until the two agreed.

### Decisions
- The sheet (teal jacket, the swatches) is the reference for clothes and colours; the two action pictures show the same rider in a yellow jacket and were used for the poses and the scarf. One line in `COLORS` swaps the jacket.
- The shoulders are a little wider and squarer than on the sheet, and he stands in his riding stance: both come from the skeleton, which was to stay exactly as it was.
- Boots are part of the board mesh (his feet never leave the bindings), so they add no draw calls.
- Cost: the rider is ~4 500 triangles as before (3 more meshes: deck, pompom, scarf); a run stays around 100 draw calls. The deck texture is 256×512 and painted once at start-up (about 25 ms).
- New tests (`tests/riderLook.test.ts`): swatch colours on the right parts, board outline and graphics, triangle budget, and that the scarf streams, flutters without jumping, survives a respawn, and the pompom stays on the beanie.
## M4 slice 1: runs and a level system · 2026-12-19
Alfred: "kör på – skapa olika banor, vill ha ett level system."
- **Five runs + Free Ride** (`src/world/levels.ts`): First Tracks (gentle morning, 900 m), Pine Ridge (winding forest), Golden Canyon (cliff after cliff at golden hour), Dusk Drop (steep, sunset into night), Moonlight Peak (long night run in snowfall). Each is a seed plus a small tuning patch on top of the base tuning, so every number is still in `tuning.ts`.
- **Finish line** with a gate and banner; the HUD counts down the metres left. The line is moved past a cliff zone if it would land in one.
- **Results screen:** score, 1–3 stars (1 = finished, 2 and 3 = score goals), NEW BEST, what you unlocked, NEXT RUN / RETRY / RUNS. Stars and best scores are saved on the device.
- **Run picker** on the title screen (replaces TAP TO DROP IN): a run opens when the one before is finished; Free Ride opens after First Tracks. Total stars shown.
- **Pause button** (top right) with RESUME / RESTART / RUNS.
- `?level=2` (number or id) starts a run directly; the smoke test now also rides First Tracks to the finish and checks the results screen.

### Fixes found while testing every run with the bot
- **Trapped below a cliff:** a failed wingsuit landing put you back *above* the cliff, so a hard landing could loop forever. Now you get up where you came down (or on the course line beside it).
- **Stuck in a dip:** on the flatter run-out below a cliff the big terrain rolls could become uphills where the rider stopped dead. Rolls are now calmer on run-outs, and below 3.5 m/s (when not braking) the rider skates himself along the course (`riding.skateBelow`, `riding.skateAccel`).

### Decisions
- "Level system" = runs that unlock in order with stars, not an XP level for the rider (that is M7 with coins and the shop).
- The first star is for finishing, so nobody is locked out of the next run by score; score goals give the replay value. Goals were set from bot scores (8k–50k) and need tuning from Alfred's real scores.
- Cliff spacing per run is kept above ~4.7 × the biggest drop so cliff zones never overlap.

## Look & feel round: living sky, softer mountain, rounder rider · 2026-12-19
Alfred: "make the game better – good 3D models, a better mountain and graphics, check the physics", with imaginative, atmospheric mountain games as the mood to aim for.
- **Time of day** (`src/world/atmosphere.ts`, `tuning.sky`): a run starts in the morning and the day moves on – midday blue, golden hour, sunset, a starry moonlit night, dawn again (one day = `dayLength` 300 s). Sky, fog, sun/moon light and snow colours all blend together. The sun now sits ahead of the rider, so slopes are backlit with long shadows.
- **Sky** (`src/world/sky.ts`): sun/moon disc with glow, stars, and three layers of mountain ranges with snowy tops and mist at their feet, all drawn in the sky shader (no extra draw calls).
- **Mountain:** terrain is smooth-shaded with normals that match across tiles (no seams), blue shade in hollows and bright crests, and rock that blends in by steepness with layered bands and snow on ledges.
- **Trees and rocks:** snow-laden pines with drooping tiers, each one a slightly different shape and shade; boulders are uneven with snow on top.
- **Rider:** rounded limbs, jacket with hood and zip, beanie with pompom, wrap-around goggles, neck warmer, mittens; board with round raised nose and tail, sidecut, bindings and boots. Same rig and animation as before.
- **Board track + snowfall:** the board leaves a line in the snow (thin in a carve, wide in a skid, deeper in powder; `fx.trackLength`), and light snow drifts past the camera (`fx.snowfall`).
- **Physics check:** measured a 3.6 km autopilot run on the real mountain – no micro-hops off the snow, median 57 km/h, top riding speed ~74 km/h (p90), no unexplained crashes. Nothing changed in the feel Alfred approved.

### Decisions
- Kept the low-poly look but moved from flat-shaded grey to smooth snow with coloured light; the mood comes from light and silhouettes, not detail.
- Night is moonlit and bright enough to ride; the cycle is tunable or can be frozen (`dayLength` 0).
- Cost: ~350–400k triangles (was ~250k) and still under 110 draw calls. Dynamic resolution stays as the safety net; M6 has the real performance pass.
- `scripts/shot.mjs` takes screenshots at chosen times of day and with a close-up camera (uses `peakfall.setTimeOfDay`).

## Feedback round 5: real carving, braking, the right hand in the snow · 2026-12-18
Alfred: turning left he puts the wrong arm in the snow; the carve boost is wrong – read up on how carving really works and build that; and he wants to brake: pull the left stick back and he skids ("kasar") to slow down a little. (Kept: hand in the snow only near full stick; edge changes are fast enough.)
- **Right hand in the snow:** the hand on the inside of the turn goes down – rear hand on the toe side, front hand on the heel side, so turning left puts the left hand down (both stances). On the heel side the shoulders open toward the nose so the front hand reaches the snow; each hand eases on its own, so they hand over smoothly at the edge change, and the hand lifts off with the shoulder as he rises out of the carve.
- **Real carving instead of the boost** (`src/player/edge.ts`, `tuning.carving`): a carving board runs along its edge like a rail, so a turn costs no speed – carving never makes you faster, gravity does. The edge only holds so much: no tighter than the board's sidecut (`minRadius` 3.5 m) and no harder than the rider can stand (`grip` 2.2 g on groomed snow), so at high speed the same stick gives a wider turn. Turning across the hill is how you control speed. Steering hard, the board may lead its path by up to `slipDeg` (3°) – a touch of skid that costs a little speed and throws spray; ease the stick over and the carve is clean.
- **Rebound:** a deep, clean carve (stick in the orange zone) bends the board; switch edge and it springs back – legs stretch, a puff of snow, a soft snap, and a small push (up to `reboundSpeed` 1 m/s). Rhythm pays a little, no more coloured BOOST levels.
- **Brake – "kasa":** pull the left stick back (the knob turns red; B on a keyboard). The board swings across its path (`brake.angleDeg` 80°) and skids on the edge; the further back, the harder it bites (from ≈ holding speed to a hockey stop from 50 km/h in ~1.5 s). Lean the stick to a side to choose which way, else he skids on his heel edge. He sits into the hill with his arms out in front, and the skid sprays snow the way he's sliding. Let go and he rides on.
- **Spray and sound follow the edge:** a clean carve throws a little snow and hisses; a skid or brake sprays and scrapes.

### Decisions
- Research (Wikipedia "Carved turn", physics papers on carving skis/boards, instructor manuals on rebound and the eurocarve): carving adds no energy; skidding scrubs speed; speed is controlled by turn shape; real carve radii are limited by sidecut and g-force; board flex stored in a carve releases at the edge change (rebound). The model follows these, with game-friendly numbers.
- Normal steering always carves (the board can't twist far off its path); skidding on purpose is the brake. That keeps the stick forgiving on a phone: flicking it doesn't throw you into big slides, it just gives a slightly skiddy, spray-throwing turn.
- The board's turning now starts and stops over a few frames (`riding.turnAccel`), so brake swings and sudden stick changes don't pop.
- Brake comes from the touch stick's pull-back only (keyboard: B), so holding Down/S to charge an ollie never brakes.

## Feedback round 4: flow, hand in the snow, progressive steering · 2026-12-18
Alfred: happy with the flip, but the legs should look like his picture (knees tucked up); more "flow" – he moves jerkily, should move like a person; in a carve he should put his hand down in the snow; turns should follow how far you drag – only carve when the stick is pulled far.
- **New rider rig:** the same blocky rider, now with knees and elbows that bend (two-bone IK with a soft reach, so limbs never snap straight). He crouches, tucks, grabs and reaches like a person.
- **Tucked flips:** knees pulled to the chest, board up close, leading arm straight out, trailing hand on the shin – like the picture.
- **Flow:** every pose value eases with critically damped smoothing (keeps its speed, never jumps). Edge changes blend from toe to heel instead of switching poses; the hand lifts before the edge change. Spins and flips wind up and slow down (`tricks.spinEase`, `tricks.flipEase`; a flip still takes `flipTime`). In a spin he turns his head and shoulders toward the landing, so landing switch no longer snaps the body round. Snapping onto a rail and lining up after a wingsuit landing are eased in. Knees spring a little on landings.
- **Progressive steering:** board angle = stick^`steerCurve` (1.6) × `maxCarveDeg`, so half a drag is a gentle ~20° turn and only near full lock you carve. The board settles softly onto its angle (`steerEase`). The stick ring now matches the thumb range, and the knob glows orange past `carveThreshold` (72 %) = carve zone.
- **Hand in the snow:** in a real carve (stick ≥ 72 %, board ≥ 30° across, ≥ 8 m/s – the same as what charges the boost) he banks up to 52° and drags his trailing hand in the snow, with a spray from the hand. Gentle turns lean ~14° (`lightLeanDeg`) with both hands up.
- **Wingsuit pose:** the board sits up behind the legs, edge-on to the camera, so it no longer blocks the view.

### Decisions
- The trailing hand drags on both edges: it's the one that reaches the snow naturally on toe and heel side; the leading arm balances.
- The carve zone on the stick, the deep lean and boost charging all start at the same point, so what you see matches what you get.
- A hand that must touch something (board in a grab, snow in a carve) may stretch the forearm a little – invisible on this rider, but contact is guaranteed.
- New tests check that no body part jumps between frames (S-carves, a 180 to switch), that the hand only touches the snow in deep carves, and that every grab reaches the board.

## Feedback round 3: deeper carves, real backflips · 2026-12-18
Alfred: the carve doesn't really look like a carve, he must lean more; the backflip looks odd, he should turn 90° to look down the hill and bend his legs while flipping.
- **Carve bank:** rider and board now bank into the turn together, pivoting on the edge, up to `riding.maxLeanDeg` (52°). The angle mixes the real turn (tan lean = speed × turn rate / g) with the thumb so it answers instantly; knees bend more the deeper the carve.
- **Flips:** when a flip starts the rider turns 90° to face down the hill (board across), tucks the knees, and flips head-over-heels like a gymnast; he turns back just before landing. Front and back flips both use it.

## Feedback round 2: carve boost · 2026-12-17
Alfred: carving should give speed, like a short drift boost.
- **Carve boost:** hold a deep carve (board ≥ 30° across the course, above ~30 km/h). The edge spray turns **blue** after 0.7 s, **orange** after 1.5 s and **pink** after 2.4 s, with a blip for each level. Switch edge or straighten out and you get **BOOST / SUPER BOOST / ULTRA BOOST**: +3.5 / +6 / +9 m/s over 0.6 s, a whoosh, a burst of sparks and a glowing trail.
- Leaving the snow (ollie, kicker) drops an uncashed charge, so you cash in before the jump.
- All numbers in `tuning.boost`.

### Decisions
- Tuned so rhythmic S-carves with boosts are a bit faster on average than straight-lining (about 57 vs 45 km/h on a gentle slope), while carving without boosting stays slower. Carving well is now the skill that pays.

## M3 – Tricks, combos & score · 2026-12-17
- **Kickers** (orange lip) and **rails/boxes** on the course every ~120 m, kept away from cliffs; the slope is calmed around them so hits are predictable (≈1.1–1.6 s of air, 3–4 m high).
- **Air tricks:** swipe left/right = +180° spin per swipe, swipe up/down = front/back flip, hold the right thumb = grab (drag direction picks INDY/NOSE/TAIL/MELON/METHOD/STALEFISH, holding longer = tweak). Land backwards and you ride switch. Names are built automatically ("SWITCH BACKSIDE 900 MELON", "DOUBLE BACKFLIP INDY").
- **Landing rules:** still holding a grab or a flip that hasn't come round = crash. Spins within 35° count.
- **Rails & boxes:** land on or ride onto them, a balance meter appears – steer against the wobble. Nose/tail press on the snow (drag the right thumb up/down, or I/K).
- **Score:** combo pot × multiplier (number of different tricks), repeats give less (50/25/10 %), 2.5 s timer bar; ride calmly to bank, crash and the pot is lost. Wingsuit flight, proximity and PERFECT FLARE (+1000) keep the combo alive. HUD: score counter, pot ×multiplier, trick feed, balance meter. Sounds: rising ticks, bank chord, bail crunch.
- Autopilot lines up with kickers/rails, spins and grabs depending on the air it has, and balances on rails; the smoke test now requires landed tricks and a score.

### Decisions
- One swipe = one 180 (instead of "hold to keep spinning"): easier on a phone and easy to count.
- A grab only starts if the hold began in the air, so holding for an ollie never turns into an accidental grab that makes you crash.
- Rails and boxes start low, so you can ride straight onto them or jump on; jumping on sideways gives a boardslide.
- The multiplier counts distinct trick names; a jump with no trick but more than 1.2 s of air is "BIG AIR" (small points), so big airs still feed the combo.

## Fix: Home Screen app cut off the rider · 2026-12-17
Alfred: started from the Home Screen (landscape), only the top of the rider was visible.
- Cause: iOS Home Screen apps can report a portrait size at launch and skip the resize event after rotating; the canvas kept a tall inline pixel size and overflowed the screen.
- Fix: the canvas is now sized by CSS (100% of the screen), and every frame the game compares the real on-screen size with the drawing buffer and camera and fixes any mismatch. Also listens to `orientationchange` and `visualViewport` resize.

## M2 – Cliffs & wingsuit · 2026-12-17
- **Cliff bands** every ~520 m: a near-vertical wall (40–110 m total drop), a steep powder landing slope, then a flatter run-out through a **canyon** (the valley narrows). The course line runs straight through each cliff zone so exits face down the mountain. Boulders cover the cliff faces; orange **exit flags** and a **wind sock** mark every edge.
- **WINGS**: a pulsing button appears when you're falling with ≥ 12 m of air below you. Also: pull both thumbs apart, or press E. The suit snaps open with a short slow-mo (first time per cliff) and a speed kick so you fly instead of stall.
- **Flight model** (energy-based glider): left thumb up = pull up, down = dive, sideways = bank and turn; hold right thumb = arms in, dive faster; swipe left/right = barrel roll. Neutral glide ≈ 3:1 at ~160 km/h, 110–220 km/h range, stall under 70 km/h (pull up while stalled and you tumble).
- **Proximity** (7 rays + trees): CLOSE / TIGHT x2 / INSANE x4 on the HUD, wingtip contrails, speed lines, whoosh, a little shake. **Ground warning** under 1.2 s to impact: red edge + beep.
- **Landing**: a ring on the snow shows where you'll touch down, green/yellow/red for how a flare *now* would land. **Swipe up = FLARE** (or I). PERFECT / CLEAN / SKETCHY / BAIL; PERFECT gives slow-mo, a speed boost and a chord. Wings fold, powder explodes, camera dips, and you ride on at the same speed. Flight camera: further back, rolls with the bank, wider FOV.
- Autopilot now opens the wings, glides, dives and flares; the smoke test checks that it flies.

### Decisions
- **Flare = committed settle:** while flaring the suit stops gliding and your speed into the slope settles to ~1.5 m/s. Flare too early and it runs out before the snow (the marker turns yellow).
- **Angle error** for landings is how far you point away from straight down the slope, scaled by steepness – landing across a steep slope is hard, on the flat run-out direction barely matters. Hitting a wall is always a BAIL.
- Each passed cliff leaves the mountain lower (prefix sums), so the terrain stays continuous forever.

## Feedback round 1 · 2026-12-17
Alfred: "Gillar hoppen, styrningen är väldigt konstig, han hamnar i snön ifall man styr tillräckligt mycket – där måste finnas en max styrning."
- **Max steering:** the thumb now sets a carve angle relative to the course direction, capped at `riding.maxCarveDeg` (62°). Before, holding the stick turned the board round and round until it was across or up the hill and stopped. Let go and the board swings back down the line.
- **Air steering** keeps the board within `riding.airMaxAngleDeg` (25°) of the flight direction, so steering in the air can no longer make you land sideways and crash.
- **Spawn/respawn fix:** the start speed now follows the slope, so you no longer pop into the air (and sometimes crash) right after a wipeout.
- Rider lean toned down (max ~18°) so he doesn't look like he's lying in the snow.

## M1 – First run ("Första åket") · 2026-12-16
- Vite 8 + TypeScript 7 (strict) + Three.js 0.187. Scripts: dev, typecheck, test (Vitest), build, preview, smoke (Playwright).
- Mobile shell: fullscreen canvas, safe areas, no zoom/selection, rotate-phone screen, pause on hide (tap to resume), audio unlock on first tap, "TAP TO DROP IN" title with the autopilot riding behind it.
- Core: fixed 60 Hz sim + interpolated render, slow-mo time scale, seeded RNG/noise, `tuning.ts` mirrored in a lil-gui panel (`?debug`, three-finger tap, F1) with Copy settings, Reset, and FPS/draw-call stats. Panel edits are saved on the device.
- Terrain v1: pure `height(x, z)` around a winding spine, valley walls, macro rolls, seeded rollers (crests that send you), small bumps; 64 m tiles streamed ahead; snow/powder/ice/rock colors; gradient sky + fog; sun shadow following the rider.
- Props: instanced pines and rocks (2 draw calls total), kept off the line, colliders in a spatial hash.
- Riding: gravity along the slope, grip-based carving that rotates velocity (no free speed), friction per snow type, drag, tuck, charged ollie (0.8–1.8 m), leaving the ground over crests, landing (±35°, switch allowed) or crash on bad angle/hard impact/trees.
- Controls: left thumb floating steer, right thumb hold = tuck/charge, release = ollie; keyboard fallback (A/D/arrows, Space, R, F1).
- Placeholder rider in Alfred's colors on a blue board with white mountains; procedural lean, crouch, arm balance, landing squash, crash tumble.
- Camera: spring follow, speed FOV 60→82°, terrain avoidance, landing/crash shake. FX/audio: carve spray, landing puff, wind by speed, carve scrape, pop, thump, crash.
- Autopilot (`?autopilot`) drives the smoke test and the title screen.

### Decisions
- **Hosting:** GitHub Pages via Actions (Alfred works only from his iPhone). CI runs typecheck, tests, build and the smoke test on every PR.
- **Carving bug found in testing:** the first carve model added speed when turning in circles; grip now only rotates the velocity and bleeds a little speed.
- **Rollers instead of kickers for M1:** smooth crests across the course give natural air before kickers arrive in M3.
- **Switch landings** quietly turn the rider around for now; switch scoring comes with tricks in M3.
