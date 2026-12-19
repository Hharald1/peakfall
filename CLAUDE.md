# PEAKFALL – project guide for Claude Code

PEAKFALL (working title) is a 3D snowboard game for iPhone: ride and trick down a mountain, jump off cliffs, fly a wingsuit through canyons, flare, land in powder and ride on – one unbroken run. It ships first as a web game (Safari, then installable on the Home Screen) and later as a native iPhone app.

- **What we build:** `docs/GAME_DESIGN.md` (Swedish, with an English technical appendix) – the vision. Read the parts a task touches.
- **What's next:** `docs/ROADMAP.md` – milestones with checkboxes and done-criteria.
- **iPhone path:** `docs/IPHONE.md` (GitHub Pages in Safari now → Home Screen app → TestFlight/App Store).
- **History & decisions:** `docs/CHANGELOG.md` (create it in M1, one entry per round).

## Who you work with
Alfred, in Sweden. He is **not a programmer** and right now works **only from his iPhone** (no computer). He also has a Windows PC (no Mac) that we may use later.
- Talk to Alfred in **Swedish** – short, friendly, no jargon. Code, comments and commit messages in English.
- Never ask Alfred to edit code or config. When he must do something (install, click "Tillåt", open a link on his phone, log in to a service), give numbered steps with the exact words to click or type.
- Make technical decisions yourself. Ask Alfred only about taste and feel – at most two options, with your recommendation.
- End every round with: what's new (max 5 bullets), how to play it (`/spela`), what to try, and 1–2 questions about the feel.

## How we work now (iPhone only)
- Claude works in cloud sessions on the GitHub repo `Hharald1/peakfall`. Every change goes through a pull request.
- `.github/workflows/pages.yml` runs typecheck, tests and build on every pull request, and on every push to `main` it builds and publishes the game to **GitHub Pages: https://hharald1.github.io/peakfall/** (Vite `base: '/peakfall/'`).
- **"Test" / "spela" means:** Alfred opens that link in Safari on his iPhone (landscape). After a merge, the new version is live in ~1–2 minutes; tell him to reload the page.
- One milestone at a time, in roadmap order. When a milestone is done and every check is green, merge the PR to `main` yourself so the game updates.
- Run the smoke test in the cloud session when Playwright/Chromium is available (CI runs it too once it exists); skip it only if it can't run.
- The Windows/LAN workflow below is kept for later, when Alfred works from the PC again.

## Alfred's commands (project skills in `.claude/skills/`)
`/nasta` build the next milestone · `/spela` give him the link to play (GitHub Pages; LAN dev server only when on the PC) · `/feedback <text>` playtest notes → changes · `/iphone` get it onto the iPhone · `/status` where we are

## Tech stack (decided – don't switch without asking)
- TypeScript (strict) + Vite + Three.js, latest stable versions. No game engine, no React.
- Custom arcade physics on a heightfield (no physics engine unless clearly needed).
- UI as an HTML/CSS overlay on top of the canvas. Audio with the Web Audio API (procedural placeholders).
- Tuning/debug: lil-gui. Unit tests: Vitest. Smoke test: Playwright (headless Chromium) with screenshots.
- PWA: vite-plugin-pwa (M5). Native iOS: Capacitor (M9).
- Saves: localStorage behind a small `save.ts` interface (swap for Capacitor Preferences later).

## Scripts (create them in M1)
- `npm run dev` – Vite on the LAN (`--host`); prints the URLs (PC workflow, later)
- `npm run typecheck` · `npm test` · `npm run build` · `npm run preview`
- `npm run smoke` – build, open the game headless with `?autopilot&smoke`, fail on console errors, save screenshots to `.smoke/` – then **look at them**
- `npm run sheet` – build and save the rider's model sheet (`?sheet`, `?sheet&night`: front, side, back, close-ups, board, poses) to `.smoke/` – look at it after any change to the rider's look

## Architecture (keep files focused, roughly < 400 lines)
```
src/
  main.ts          boot + app state machine (title, run, results, menus)
  core/            loop (fixed 60 Hz sim + interpolated render), time (slow-mo), rng (seeded), events, save
  config/tuning.ts EVERY gameplay number, typed and grouped, mirrored in the debug panel
  input/           pointer zones, gestures, keyboard → abstract actions
  world/           terrain height function, chunk streaming, course spine, features (kicker, rail, ring, arch, exit flag, gates), props (instanced trees/rocks), sky, biomes
  player/          state machine (Riding, Airborne, Grinding, Wingsuit, Crashed), physics, landing grading
  tricks/          trick detection + naming, combo, scoring
  camera/          camera rig
  fx/              particles, trails, screen effects
  audio/           procedural audio engine
  ui/              HUD, menus, strings.ts (all UI text – English now, Swedish later)
  debug/           debug panel (`?debug` or three-finger tap), stats, autopilot bot
  rider/           RiderVisual interface + code-built rider: skeleton and poses (primitiveRider), meshes (riderBody, boardDeck), scarf and pompom (riderExtras); GLB rider later (M10)
```

## Golden rules
1. **The game always runs.** Commit only when typecheck, tests and build pass (and smoke, once it exists). Keep `main` playable.
2. **Mobile first:** touch controls, landscape, iPhone safe areas, 60 fps on an iPhone 12-class phone. Keep keyboard controls for desktop testing.
3. **Feel over realism.** Every number lives in `tuning.ts` and the debug panel. The panel has **Copy settings** (JSON to clipboard) so Alfred can paste his values into `/feedback`.
4. **Fixed timestep, deterministic world:** same seed = same mountain.
5. **Performance budget:** ≤ 150 draw calls, InstancedMesh for vegetation, one shadow-casting light with a tight frustum following the player, DPR capped at 2 with dynamic resolution, no heavy post-processing by default (quality setting).
6. **iOS Safari:** resume the AudioContext on the first touch; `touch-action: none`; no pinch/double-tap zoom, no text selection or callouts; pause + mute on `visibilitychange`; portrait shows a "rotate your phone" screen; motion sensors need a permission tap and HTTPS.
7. **Everything original:** no real brands, resorts, or other games' names, characters, logos or music. Placeholder art and sound are generated in code.
8. Small, focused commits with clear English messages. Never commit `node_modules`, `dist` or `.smoke`.
9. Big milestone? Deliver a playable slice first, commit, then continue.
10. When the design is unclear, choose what makes the game more fun and note the decision in `docs/CHANGELOG.md`.

## Windows notes (for later, when Alfred uses the PC)
- If `node -v` fails: install Node.js LTS with `winget install OpenJS.NodeJS.LTS` (Alfred approves the prompt), then ask Alfred to restart Claude Code.
- The first LAN dev server triggers a Windows Firewall popup – Alfred must click **Tillåt åtkomst** (private networks).
- Run long-lived processes (the dev server) in the background so the session stays usable.
