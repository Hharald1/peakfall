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

  const shots = [2, 8, 16, 25];
  let last = 0;
  for (const t of shots) {
    await page.waitForTimeout((t - last) * 1000);
    last = t;
    await page.screenshot({ path: `${OUT}/run-${String(t).padStart(2, '0')}s.png` });
    console.log(`t=${t}s`, JSON.stringify(await info()));
  }
  const end = await info();
  if (!end) errors.push('game did not start (window.peakfall missing)');
  else {
    if (end.distance < 60) errors.push(`rider barely moved: ${end.distance.toFixed(1)} m`);
    if (end.calls > 150) errors.push(`too many draw calls: ${end.calls}`);
  }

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
