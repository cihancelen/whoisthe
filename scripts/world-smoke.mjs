// WorldScreen spike doğrulaması: sekme → sahne → yürü → delil incele → NPC ile konuş
import puppeteer from 'puppeteer-core';

const BASE = 'http://localhost:5174';
const SHOTS = process.env.SHOTS ?? './';
const errors = [];

const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new',
  args: ['--window-size=1440,900'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function clickText(sel, text) {
  const ok = await page.evaluate((s, t) => {
    const n = [...document.querySelectorAll(s)].find((x) => x.textContent.includes(t));
    if (n) { n.click(); return true; }
    return false;
  }, sel, text);
  if (!ok) errors.push(`clickText failed: ${sel} "${text}"`);
  await sleep(350);
}
async function hold(key, ms) {
  await page.keyboard.down(key);
  await sleep(ms);
  await page.keyboard.up(key);
  await sleep(80);
}
const prompt = () => page.evaluate(() => {
  const p = document.querySelector('.world-prompt');
  return p && p.style.display !== 'none' ? p.textContent : null;
});

await page.goto(BASE, { waitUntil: 'networkidle0' });
await sleep(400);
await clickText('.menu-item', 'Vaka Seç');
await page.waitForSelector('.case-card', { timeout: 5000 });
await clickText('.case-card .btn--primary', 'Soruşturmayı Başlat');
// Dünya-öncelikli: vaka doğrudan mekânda başlar
await page.waitForSelector('.world-canvas', { timeout: 5000 });
const tabVisible = await page.evaluate(() =>
  [...document.querySelectorAll('.case-nav__tab')].some((t) => t.textContent.includes('Mekân')));
await sleep(500);
await page.screenshot({ path: SHOTS + 'w1-world-enter.png' });

// Click-to-move: davetli listesi hotspot'una tıkla → yürüsün, varınca incelesin
const guestPx = await page.evaluate(() => {
  const r = document.querySelector('.world-canvas').getBoundingClientRect();
  return { x: r.left + (12.5 / 20) * r.width, y: r.top + (8.5 / 12) * r.height };
});
await page.mouse.click(guestPx.x, guestPx.y);
await sleep(1800);
await page.screenshot({ path: SHOTS + 'w2-near-guestlist.png' });
const promptGuest = await prompt(); // otomatik examine sonrası "İncelendi ✓ — …" beklenir
const promptAfterExamine = promptGuest;
await page.screenshot({ path: SHOTS + 'w3-examined.png' });

// Meral'e yürü: (12.5,8.5) → sol ~8 tile, yukarı ~5 tile
await hold('a', 1650);
await hold('w', 1050);
await page.screenshot({ path: SHOTS + 'w4-near-meral.png' });
const promptMeral = await prompt();

// E ile konuş → sorgu ekranı
await page.keyboard.press('e');
await page.waitForSelector('.dialogue-log', { timeout: 5000 });
await page.screenshot({ path: SHOTS + 'w5-dialogue.png' });

// Delil gerçekten examine edildi mi? (state üzerinden dolaylı: Deliller ekranı)
await clickText('.case-nav__tab', 'Deliller');
await sleep(400);
const examinedInList = await page.evaluate(() =>
  [...document.querySelectorAll('.evidence-card')].some((c) =>
    c.textContent.includes('Davetli') && !c.textContent.includes('Kilitli')));

// Nav hotspot: mekâna dön (spawn'a döner), masaya yürü → Masa ekranı açılmalı
await clickText('.case-nav__tab', 'Mekân');
await page.waitForSelector('.world-canvas', { timeout: 5000 });
await sleep(300);
await hold('a', 1030);
await hold('w', 420);
const promptDesk = await prompt();
await page.screenshot({ path: SHOTS + 'w6-near-desk.png' });
await page.keyboard.press('e');
await page.waitForSelector('.desk', { timeout: 5000 });
const deskOpened = true;

// Kapı geçişi: mekâna dön, batı duvarındaki mutfak kapısına yürü → sahne değişmeli
await clickText('.case-nav__tab', 'Mekân');
await page.waitForSelector('.world-canvas', { timeout: 5000 });
await sleep(300);
await hold('a', 1900);
await hold('w', 1080);
const promptDoor = await prompt();
await page.keyboard.press('e');
await sleep(700);
const locationAfterDoor = await page.evaluate(() => document.querySelector('.world-location')?.textContent);
await page.screenshot({ path: SHOTS + 'w7-kitchen.png' });

console.log(JSON.stringify({ tabVisible, promptGuest, promptAfterExamine, promptMeral, examinedInList, promptDesk, deskOpened, promptDoor, locationAfterDoor, errors }, null, 2));
await browser.close();
process.exit(errors.length ? 1 : 0);
