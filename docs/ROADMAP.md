# PEAKFALL – roadmap

How to use this file:
- Work top-down. `/nasta` builds the next milestone with unticked boxes.
- A milestone too big for one go? Ship a playable slice, commit, and continue in the next `/nasta`.
- Tick boxes as they're done. Every milestone ends **playable on PC and iPhone**, committed, and reported to Alfred in Swedish together with its playtest list.

---

## M1 – First run ("Första åket")
Goal: Alfred carves down an endless mountain on his iPhone in the very first session.

- [ ] Setup: check Node (install LTS via winget if missing), Vite + TypeScript strict + Three.js, `.gitignore`, git init, npm scripts (dev `--host`, typecheck, test, build, preview, smoke), Vitest, Playwright smoke script, `docs/CHANGELOG.md`
- [ ] Mobile shell: fullscreen canvas, `viewport-fit=cover`, safe areas, no zoom/selection, rotate-phone overlay, pause when hidden, audio unlock on first tap, "TAP TO DROP IN" title screen
- [ ] Core: fixed 60 Hz sim + interpolation, slow-mo support, seeded RNG, `tuning.ts` + lil-gui panel (`?debug` / three-finger tap) with **Copy settings**, FPS and draw-call stats in debug
- [ ] Terrain v1: deterministic heightfield along a winding course spine, valley-shaped, rolls and bumps, chunk streaming, slope-based colors (snow/rock), gradient sky + fog, sun + hemisphere light, shadow that follows the player
- [ ] Props: instanced pines and rocks with colliders (spatial hash), kept off the main line
- [ ] Riding physics: gravity along the slope, carving with grip, drag, tuck, snow types (powder/groomed/ice zones), charged ollie, leaving the ground over crests, landing (absorb or crash)
- [ ] Controls: left-thumb floating steer; right-thumb hold = tuck/charge, release = ollie; keyboard fallback
- [ ] Placeholder rider in Alfred's colors (low-poly; procedural lean, crouch, arm balance, landing squash) on a blue board
- [ ] Camera rig: spring follow, speed-based FOV, terrain avoidance
- [ ] Crash & respawn (tumble 1–1.5 s, back to the last safe point)
- [ ] FX/audio v1: carve spray, landing puff, wind by speed, carve scrape, pop, thump
- [ ] Autopilot bot (`?autopilot`) that rides the line – used by the smoke test and later the title screen

**Done when:** 60 s of carving feels smooth and fast at ~60 fps on iPhone, no console errors, smoke screenshots look right.
**Playtest (Alfred):** steering (too twitchy or too slow?), sense of speed, jump height, are crashes fair?

## M2 – Cliffs & wingsuit (the heart)
Goal: ride → cliff → wings → fly → flare → land → ride, unbroken.

- [ ] Cliff bands (near-vertical faces 30–150 m, rock wall meshes) with steep powder landing slopes; orange exit flags + wind sock; canyon sections with walls
- [ ] Free-fall detection + WINGS button (≥ 12 m clearance), two-thumb spread gesture, E key
- [ ] Flight model (energy-based arcade glider): pitch sets glide path, dive = speed, pull up = altitude, banked turns, stall < 70 km/h, tuck dive, barrel roll
- [ ] Proximity (multi-ray vs heightfield + obstacles): CLOSE/TIGHT/INSANE, points per second, wingtip contrails, edge speed lines, whoosh, slight shake
- [ ] Ground warning (time-to-impact < 1.2 s): red edge + beep
- [ ] Landing marker (green/yellow/red), FLARE swipe, PERFECT/CLEAN/SKETCHY/BAIL grading, wings fold, powder explosion, camera dip, slow-mo on PERFECT; speed carries into riding
- [ ] Rider wingsuit pose + membranes; flight camera (more distance, roll with bank)
- [ ] Autopilot can fly a basic line and flare (for the smoke test)

**Done when:** a full cliff-to-landing sequence works 10/10 times without pops or glitches, feels spectacular, and every number is tunable.
**Playtest (Alfred):** deploy timing, flight speed, turning, how close proximity feels, is the flare window fair?

## M3 – Tricks, combos & score
- [ ] Kickers on the course + natural hits
- [ ] Spins (180 steps), flips, six grabs with tweak, switch; landing rules; automatic names ("SWITCH BACKSIDE 900 MELON")
- [ ] Rails/boxes with balance; nose/tail presses
- [ ] Score + combo pot × variety multiplier, repeat decay, 2.5 s combo timer, bank/lose; flight keeps the combo alive; PERFECT FLARE bonus
- [ ] HUD: trick feed, combo pot + multiplier, banked score, speed; in flight: altitude and proximity meter
- [ ] Combo audio: rising ticks, bank chord, bail crunch
- [ ] Vitest for scoring, combo and naming rules

**Done when:** one run can chain riding → tricks → flight → landing into a single combo, and the score feedback feels great.
**Playtest (Alfred):** are tricks easy to do? fun to chain? is the HUD readable while moving?

## M4 – First Tracks (vertical slice)
- [ ] An authored line on a fixed seed: start gate, tutorial sections with contextual tips (steer, tuck, ollie, spin, grab, rail, cliff, wings, flare), finish line
- [ ] Set pieces: big kicker, rail garden, first cliff with exit flags, canyon with six gold rings, ice arch ("thread the needle")
- [ ] Run timer, results screen (score, best combo, longest flight, medal), instant restart, personal best saved
- [ ] Three star challenges for the line

**Done when:** someone who has never seen the game learns it in a minute and wants "one more run".
**Playtest (Alfred):** let a friend try it without explaining anything – where do they get stuck?

## M5 – On Alfred's iPhone as an app (PWA)
- [ ] Web app manifest, generated icon set + splash, theme colors, fullscreen standalone, offline service worker (vite-plugin-pwa), Apple meta tags
- [ ] Deploy to free HTTPS hosting – already done: GitHub Pages via `.github/workflows/pages.yml` on every push to `main`
- [ ] Guide Alfred in Swedish: open the link in Safari → Dela → Lägg till på hemskärmen
- [ ] "Update available – tap to reload" toast
- [ ] Tilt steering option (permission button) now that we have HTTPS

**Done when:** PEAKFALL launches full screen from the iPhone Home Screen and works offline.

## M6 – Juice & polish
- [ ] SEND meter + SEND MODE
- [ ] Camera polish (exit slow-mo pull-out, look-ahead, landing dip), more particles (tree snow puff on near-miss, falling snow, sparkle), wind streaks
- [ ] Audio pass, music slot, volume settings
- [ ] UI animation pass (big numbers, medal stamps); haptics hooks (no-op on web)
- [ ] Performance pass: quality presets, dynamic resolution, profile on Alfred's iPhone

## M7 – Game structure & progression
- [ ] Title screen with an autopilot run in the background, mountain map, pause menu
- [ ] Settings: sensitivity, invert pitch, tilt steering, landing assist, quality, sound
- [ ] Coins, XP & levels, shop (boards and wingsuits with stats; cosmetics: colors, goggles, trails, landing FX), three daily missions, save system v2

## M8 – More mountains & modes
- [ ] Pine Ridge, Norrsken (aurora night), Glacier Canyon, Avalanche Peak (avalanche chase)
- [ ] Free Ride (endless) and Daily Drop (date seed, local best)
- [ ] Skis as the second sport (its own trick vocabulary)
- [ ] Secrets: hidden lines, five golden goggles per mountain

## M9 – Native iPhone app (TestFlight / App Store)
- [ ] Follow `docs/IPHONE.md`: Capacitor iOS, haptics, status bar, landscape lock, icons; cloud build (Alfred has no Mac); TestFlight on Alfred's iPhone

## M10 – Real rider model
- [ ] GLB rider pipeline for Alfred's snowboarder: RiderVisual GLB implementation, skeleton + animation set (idle, carve L/R, crouch, ollie, grabs, wingsuit, tumble), LOD
