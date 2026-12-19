// Renders the rider's model sheet (see src/debug/riderSheet.ts) to PNG files.
// usage: npm run build && node scripts/sheet.mjs <outdir>
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
const out = process.argv[2] ?? '.smoke';
mkdirSync(out, { recursive: true });
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', '4181', '--strictPort'], { stdio: 'ignore' });
for (let i = 0; i < 60; i++) {
  // wait for the preview server
  try {
    if ((await fetch('http://localhost:4181/peakfall/')).ok) break;
  } catch {
    // not up yet
  }
  await new Promise((r) => setTimeout(r, 250));
}
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failed = false;
for (const mode of ['', '&night']) {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1400 }, deviceScaleFactor: 1 });
  page.on('console', (m) => m.type() === 'error' && (failed = true, console.log('ERR', m.text())));
  page.on('pageerror', (e) => (failed = true, console.log('PAGEERR', e.message)));
  await page.goto(`http://localhost:4181/peakfall/?sheet${mode}`);
  await page.waitForFunction(() => window.sheetReady === true, null, { timeout: 30000 });
  await page.screenshot({ path: `${out}/sheet${mode ? '-night' : ''}.png` });
  await page.close();
}
await browser.close();
server.kill();
process.exit(failed ? 1 : 0);
