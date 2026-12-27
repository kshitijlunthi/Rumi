/**
 * Takes screenshots of the running dev site with the installed Chrome.
 * tsx scripts/look.ts <outDir> [world ...]   Options: --mobile --tablet --reduced --wait=ms --quality=low|medium|high
 */
import { mkdirSync } from 'node:fs';
import puppeteer, { type Page } from 'puppeteer-core';

const args = process.argv.slice(2);
const flags = Object.fromEntries(args.filter((a) => a.startsWith('--')).map((a) => a.slice(2).split('=') as [string, string?]));
const [out = '.', ...worlds] = args.filter((a) => !a.startsWith('--'));
const base = process.env.SITE ?? 'http://localhost:5173';
mkdirSync(out, { recursive: true });

export const browser = await puppeteer.launch({
  executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'],
  defaultViewport: 'mobile' in flags ? { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : 'tablet' in flags ? { width: 820, height: 1180, isMobile: true, hasTouch: true, deviceScaleFactor: 1 } : { width: 1440, height: 810 },
});

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function open(path: string) {
  const page = await browser.newPage();
  page.on('console', (m) => {
    if (['error', 'warn'].includes(m.type())) console.log(`[${m.type()}]`, m.text().slice(0, 700));
  });
  page.on('pageerror', (e) => console.log('[pageerror]', String(e).slice(0, 700)));
  if ('reduced' in flags) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await page.goto(base + path);
  return page;
}
// Passed as text because the TypeScript runner rewrites functions in ways the page cannot run.
const fps = (page: Page) =>
  page.evaluate(`new Promise((done) => {
    let n = 0;
    const start = performance.now();
    const tick = () => { n++; performance.now() - start < 2000 ? requestAnimationFrame(tick) : done(Math.round(n / 2)); };
    requestAnimationFrame(tick);
  })`);
process.on('uncaughtException', (e) => {
  console.error(e);
  void browser.close().finally(() => process.exit(1));
});

const wait = Number(flags.wait ?? 6000);
const q = flags.quality ? `?quality=${flags.quality}` : '';
for (const world of worlds) {
  const page = await open(`/${q}`);
  if (world !== 'entry') {
    await page.evaluate(() =>
      fetch('/api/visit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Test Traveller', dob: '1990-01-02' }) }),
    );
    await page.goto('about:blank');
    await page.goto(`${base}/${q}#/${world === 'home' ? '' : world}`);
  }
  await sleep(wait);
  await page.screenshot({ path: `${out}/${world}.png` });
  console.log(world, 'fps', await fps(page));
  await page.close();
}
await browser.close();
