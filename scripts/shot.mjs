// usage: node shot.mjs <outdir> <name:seconds:timeOfDay>...
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
const [out, ...specs] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', '4180', '--strictPort'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 1500));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1 });
page.on('console', (m) => m.type() === 'error' && console.log('ERR', m.text()));
page.on('pageerror', (e) => console.log('PAGEERR', e.message));
await page.goto('http://localhost:4180/peakfall/?autopilot&smoke' + (process.env.LEVEL ? '&level=' + process.env.LEVEL : ''));
let t = 0;
for (const spec of specs) {
  const [name, secs, tod, close] = spec.split(':');
  if (close) await page.evaluate(() => { const c = window.peakfall.tuning.camera; c.distance = 2.6; c.height = 1.1; });
  await page.waitForTimeout((Number(secs) - t) * 1000); t = Number(secs);
  if (tod) { await page.evaluate((v) => { window.peakfall.setTimeOfDay(Number(v)); }, tod); await page.waitForTimeout(300); }
  await page.screenshot({ path: `${out}/${name}.png` });
  console.log(name, JSON.stringify(await page.evaluate(() => { const i = window.peakfall.debugInfo; return { mode: i.mode, calls: i.calls, tris: i.triangles, d: Math.round(i.distance) }; })));
}
await browser.close(); server.kill(); process.exit(0);
