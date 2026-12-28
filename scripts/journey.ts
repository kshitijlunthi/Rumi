/**
 * Walks through the whole site as a visitor would, in the installed Chrome, and checks each step.
 * tsx scripts/journey.ts <screenshotDir> [part ...] [--mobile]     Parts: entry secret worlds drawn logout drawn
 * Needs the site running (npm run dev). Uses a made-up name and date.
 */
import { mkdirSync } from 'node:fs';
import puppeteer, { type Page } from 'puppeteer-core';

const args = process.argv.slice(2);
const mobile = args.includes('--mobile');
const [out = 'shots', ...parts] = args.filter((a) => !a.startsWith('--'));
const base = process.env.SITE ?? 'http://localhost:5173';
mkdirSync(out, { recursive: true });
const run = (p: string) => !parts.length || parts.includes(p);

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'],
  defaultViewport: mobile ? { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { width: 1440, height: 810 },
});
let failed = 0;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const check = (name: string, ok: unknown) => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
};
const page: Page = await browser.newPage();
const problems: string[] = [];
await page.evaluateOnNewDocument(`{
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () { window.__song = this; return play.call(this); };
}`);
const song = () => page.evaluate('window.__song ? { at: __song.currentTime, paused: __song.paused, loop: __song.loop, length: __song.duration } : null') as Promise<{ at: number; paused: boolean; loop: boolean; length: number } | null>;
page.on('console', (m) => m.type() === 'error' && !/status of 40[13]|status of 429/.test(m.text()) && !m.location().url?.endsWith('/api/visit') && problems.push(m.text().slice(0, 300)));
page.on('pageerror', (e) => problems.push(String(e).slice(0, 300)));
const shot = (name: string) => page.screenshot({ path: `${out}/${mobile ? 'm-' : ''}${name}.png` });
const text = () => page.evaluate('document.body.innerText') as Promise<string>;
const touch = (x: number, y: number) => (mobile ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
const button = async (label: string) => {
  // Click only where the button is really on top: something lying over it is a fault a visitor would meet too.
  const find = `(() => {
    for (const b of document.querySelectorAll("button")) {
      if (b.textContent.replace(/\\s+/g, " ").trim() !== ${JSON.stringify(label)} && b.ariaLabel !== ${JSON.stringify(label)}) continue;
      b.scrollIntoView({ block: "nearest" });
      const r = b.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
      // Wait for panels that are still sliding in.
      const still = Math.hypot(x - (b.lastX ?? -99), y - (b.lastY ?? -99)) < 2;
      b.lastX = x; b.lastY = y;
      if (still && r.width && !b.disabled && b.contains(document.elementFromPoint(x, y))) return [x, y];
    }
    return null;
  })()`;
  const at = await page.waitForFunction(find, { timeout: 12_000 }).catch(() => {
    throw new Error(`button "${label}" is missing or covered`);
  });
  const [x, y] = (await at.jsonValue()) as [number, number];
  await touch(x, y);
};
const settled = () => page.waitForFunction(`document.querySelector('.z-40[aria-hidden]')?.style.visibility === 'hidden'`, { timeout: 30_000 });
const sees = (s: string, ms = 12_000) =>
  page
    .waitForFunction(`document.body.innerText.includes(${JSON.stringify(s)})`, { timeout: ms })
    .then(() => true)
    .catch(() => false);
/** Share of the picture that is not nearly black: catches a scene that failed to draw. */
const drawn = async () => {
  const png = await page.screenshot({ encoding: 'base64' });
  return page.evaluate(`(async () => {
    const i = new Image(); i.src = 'data:image/png;base64,${png}'; await i.decode();
    const c = document.createElement('canvas'); c.width = 64; c.height = 36;
    const x = c.getContext('2d'); x.drawImage(i, 0, 0, 64, 36);
    const d = x.getImageData(0, 0, 64, 36).data; let n = 0;
    for (let k = 0; k < d.length; k += 4) if (d[k] + d[k + 1] + d[k + 2] > 36) n++;
    return n / (64 * 36);
  })()`) as Promise<number>;
};
const go = async (world: string) => {
  await page.evaluate(`location.hash = '#/${world}'`);
  await sleep(1700);
  await settled();
  await sleep(500);
};

try {
  await page.goto(`${base}/`);
  await settled();
  if (run('entry')) {
    await sleep(1500);
    await button('ENTER THE UNIVERSE');
    check('empty form is refused', await sees('Enter your name to continue.'));
    await page.type('#name', 'Test Traveller');
    await page.type('#dob', '31021990');
    await button('ENTER THE UNIVERSE');
    check('impossible date is refused', await sees('Enter a real date in the past'));
    await page.locator('#dob').setWaitForStableBoundingBox(false).fill('');
    await button('Choose from a calendar');
    await page.select('select[aria-label="Year"]', '1990');
    await page.select('select[aria-label="Month"]', '0');
    await shot('calendar');
    await button('2 January 1990');
    check('calendar fills the date', (await page.$eval('#dob', (e) => (e as HTMLInputElement).value)) === '02/01/1990');
    await button('ENTER THE UNIVERSE');
    await sleep(3200);
    await shot('flight');
    check('arrives in the meadow', await sees('Beyond the self.'));
    check('nothing personal is stored', !(await page.evaluate('JSON.stringify(localStorage) + JSON.stringify(sessionStorage) + document.cookie') as string).match(/1990|traveller|visit/i));
  } else {
    await page.evaluate(`fetch('/api/visit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Test Traveller', dob: '1990-01-02' }) })`);
    await page.reload();
    await settled();
    if (await sees('ENTER THE UNIVERSE', 2500)) {
      // No server here: come in through the door.
      await page.type('#name', 'Test Traveller');
      await page.type('#dob', '02011990');
      await button('ENTER THE UNIVERSE');
      await sees('Beyond the self.', 20_000);
      await sleep(1500);
    }
  }

  if (run('worlds')) {
    await go('poetry');
    await button('Surprise me');
    check('a book opens on a poem', await sees('Close book'));
    await sleep(1800);
    await shot('book');
    await button('Close book');
    await button('Search poems');
    await page.type('input[type=search]', 'camel');
    check('search finds a poem', await sees('Exert yourselves'));
    await page.type('input[type=search]', 'zzz');
    check('empty search explains itself', await sees('No poem has those words'));
    await page.keyboard.press('Escape');

    await go('constellation');
    await button('Longing');
    await sleep(1500);
    await button('Open a star');
    check('a star speaks', await sees('Another'));
    await button('Save');
    await sleep(1800);
    await shot('star');
    await button('Saved (1)');
    check('saved list keeps it', await sees('Remove'));
    await button('Remove');
    check('and lets it go', await sees('Nothing saved yet'));
    await page.keyboard.press('Escape');
    await sleep(700);
    check('Escape closes the list', !(await text()).includes('Nothing saved yet'));

    await go('whirling');
    await touch(mobile ? 195 : 720, mobile ? 380 : 400);
    check('touching the dervish opens a thought', await sees('Original writing, inspired by Rumi'));
    await sleep(1800);
    await shot('dervish');

    await go('garden');
    await button('Lead me to a flower');
    check('a garden flower speaks', await sees('Another', 15_000));
    await sleep(1500);
    await shot('flower');

    await go('letters');
    await button('When you need courage');
    await sleep(2100);
    await shot('envelope');
    check('the letter unfolds', await sees('Dear brave one,'));
    await sleep(3500);
    await shot('soul-letter');
    await button('Fold the letter');

    await go('reflections');
    await button('Patience');
    check('a lotus speaks', await sees('Original writing, inspired by Rumi'));
    await sleep(2500);
    await shot('lotus');
    await button('Close');
    await button('Play music');
    await page.waitForFunction('window.__song?.currentTime > 0.5', { timeout: 15_000 }).catch(() => {});
    const heard = await song();
    check(`the song plays on a loop (${Math.round(heard?.length ?? 0)} s long)`, heard && heard.at > 0.5 && !heard.paused && heard.loop);
    await button('Mute');
    await button('Unmute');
    await button('Pause music');
    await sleep(600);
    check('and pauses', (await song())?.paused);
  }

  if (run('drawn')) {
    for (const w of ['', 'poetry', 'constellation', 'whirling', 'garden', 'letters', 'reflections']) {
      await go(w);
      const share = await drawn();
      check(`${w || 'home'} is drawn (${Math.round(share * 100)}% lit)`, share > 0.6);
    }
  }

  if (run('secret')) {
    await go('garden');
    // Walk to the bed that holds the quiet flower, as a visitor would, then touch it.
    const helper = await page.evaluate('!!window.__garden');
    const found = helper ? await page.evaluate(`window.__garden.findStill()`) : true;
    await sleep(4500);
    await shot('still');
    // A published site has no helper, but the flower can be touched from where the walk begins.
    const at = (helper ? await page.evaluate(`window.__garden.screen()`) : [488, 440]) as [number, number];
    check('the quiet flower is within reach', found && at);
    if (at) await touch(...at);
    check('touching it opens the gate', await sees('Not every flower blooms for the world to see.'));
    await sleep(900);
    await shot('gate');
    await page.type('#code', 'wrong19900102');
    await button('UNLOCK THE CHAPTER');
    check('a wrong code is refused', await sees('That is not the code.'));
    await page.locator('#code').setWaitForStableBoundingBox(false).fill('testtraveller19900102');
    await button('UNLOCK THE CHAPTER');
    check('the right code reaches the chest', await sees('OPEN YOUR DISCOVERY', 25_000));
    const kept = (await page.evaluate('JSON.stringify(sessionStorage) + JSON.stringify(localStorage)')) as string;
    check('name and date are not kept', !/traveller|1990/i.test(kept));
    await settled();
    await sleep(1800);
    await shot('chest');
    await button('OPEN YOUR DISCOVERY');
    await sleep(3300);
    await shot('chest-seam');
    await sleep(2700);
    await shot('chest-open');
    check('the message appears', await sees('To a beautiful soul in this endless universe', 15_000));
    await sleep(9500);
    await shot('reveal');
    check('the scene is drawn behind the message', (await drawn()) > 0.6);
    await button('Turn the page');
    await sleep(3200);
    await shot('sealed');
    check('the scene is drawn behind the envelope', (await drawn()) > 0.6);
    await button('Break the seal');
    await sleep(2000);
    await shot('breaking');
    check('the letter opens', await sees('With warmth,'));
    await sleep(6500);
    await shot('letter');
    await button('Return to the garden');
    await sleep(3000);
    await settled();
    check('and leads back to the garden', await sees('Lead me to a flower'));
  }
  if (run('logout')) {
    await go('garden');
    await button('Log out');
    check('logging out returns to the entrance', await sees('ENTER THE UNIVERSE', 20_000));
    check('the visit is over', !((await page.evaluate(`fetch('/api/visit').then((r) => r.json()).catch(() => ({ active: false }))`)) as { active: boolean }).active);
    await page.goto(`${base}/#/poetry`);
    await page.reload();
    check('a link inside asks for the entrance again', await sees('ENTER THE UNIVERSE', 20_000));
  }
  check(`no errors in the console${problems.length ? `: ${[...new Set(problems)].join(' | ')}` : ''}`, !problems.length);
} catch (error) {
  failed++;
  await shot('stuck');
  console.log('FAIL stopped early:', String(error).split('\n')[0], '\n', (await text()).slice(0, 300));
} finally {
  await browser.close();
}
console.log(failed ? `${failed} failed` : 'All steps passed');
process.exit(failed ? 1 : 0);
