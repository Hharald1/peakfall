# PEAKFALL – changelog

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
