// Smoke test: serve the built game, ride it headless with the autopilot,
// fail on console errors, and save screenshots to .smoke/ (look at them!).
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const PORT = 4179;
const URL = `http://localhost:${PORT}/peakfall/?autopilot&smoke`;
const OUT = '.smoke';
mkdirSync(OUT, { recursive: true });

const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
const stop = () => server.kill();
process.on('exit', stop);

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`http://localhost:${PORT}/peakfall/`);
      if (r.ok) return;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('preview server did not start');
}

const errors = [];
let browser;
try {
  await waitForServer();
  browser = await chromium.launch({
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  const page = await browser.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1 });
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  await page.goto(URL);
  const info = () => page.evaluate(() => window.peakfall?.debugInfo);

  // Ride for a while; take timed shots plus shots of the first flight and landing.
  const DURATION = 55;
  const shots = new Set([2, 12, 30, 55]);
  let flightShots = 0;
  let lastMode = '';
  let trickShot = false;
  let grindShot = false;
  let maxCalls = 0;
  for (let t = 0.5; t <= DURATION; t += 0.5) {
    await page.waitForTimeout(500);
    const i = await info();
    if (!i) continue;
    maxCalls = Math.max(maxCalls, i.calls);
    const name = (n) => page.screenshot({ path: `${OUT}/${n}.png` });
    if (shots.has(t)) {
      await name(`run-${String(t).padStart(2, '0')}s`);
      console.log(`t=${t}s`, JSON.stringify(i));
    }
    if (i.mode === 'air' && !trickShot && i.speedKmh > 20) {
      await name('trick-air');
      trickShot = true;
    }
    if (i.mode === 'grinding' && !grindShot) {
      await name('grind');
      grindShot = true;
    }
    if (i.mode === 'wingsuit' && flightShots < 3) {
      // first frames of flight, then mid-flight
      if (lastMode !== 'wingsuit' || flightShots === 1) {
        await name(`flight-${flightShots + 1}`);
        flightShots++;
        console.log('flight shot', JSON.stringify(i));
      }
    }
    if (lastMode === 'wingsuit' && i.mode !== 'wingsuit') {
      await name('landing');
      console.log('landed', JSON.stringify(i));
    }
    lastMode = i.mode;
  }
  const end = await info();
  if (!end) errors.push('game did not start (window.peakfall missing)');
  else {
    if (end.distance < 150) errors.push(`rider barely moved: ${end.distance.toFixed(1)} m`);
    if (maxCalls > 150) errors.push(`too many draw calls: ${maxCalls}`);
    if (end.flights < 1) errors.push('autopilot never opened the wingsuit');
    if (end.tricks < 1) errors.push('autopilot landed no tricks');
    if (!(end.score > 0)) errors.push('score stayed at 0');
  }

  // One page at a time: software rendering can't keep several games running at once.
  await page.close();

  // A course with a finish line: the bot must reach it and get the results screen.
  const run = await browser.newPage({ viewport: { width: 844, height: 390 } });
  run.on('pageerror', (e) => errors.push(`pageerror (level): ${e.message}`));
  await run.goto(`${URL}&level=first-tracks`);
  let done = null;
  let gateShot = false;
  for (let t = 0; t < 110 && !done; t++) {
    await run.waitForTimeout(1000);
    const i = await run.evaluate(() => window.peakfall?.debugInfo);
    if (i && !gateShot && i.finishAt - i.distance < 70) {
      await run.screenshot({ path: `${OUT}/finish-gate.png` });
      gateShot = true;
    }
    if (i?.state === 'results') done = i;
  }
  if (!done) errors.push('level 1: the bot never reached the finish line');
  else {
    await run.waitForTimeout(1500);
    await run.screenshot({ path: `${OUT}/results.png` });
    console.log('finished', JSON.stringify(done));
    if (done.stars < 1) errors.push('level 1: no star for finishing');
  }

  await run.close();

  // Title screen screenshot too.
  const title = await browser.newPage({ viewport: { width: 844, height: 390 } });
  title.on('pageerror', (e) => errors.push(`pageerror (title): ${e.message}`));
  await title.goto(`http://localhost:${PORT}/peakfall/`);
  await title.waitForTimeout(3000);
  await title.screenshot({ path: `${OUT}/title.png` });
} catch (e) {
  errors.push(String(e));
} finally {
  await browser?.close();
  stop();
}

if (errors.length) {
  console.error('SMOKE FAILED:\n' + errors.join('\n'));
  process.exit(1);
}
console.log(`Smoke OK – screenshots in ${OUT}/`);
process.exit(0);
