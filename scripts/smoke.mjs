import puppeteer from 'puppeteer-core';

const BASE = process.env.SMOKE_BASE ?? 'http://localhost:5174';
const SHOT_DIR = (process.env.SMOKE_SHOTS ?? new URL('.', import.meta.url).pathname).replace(/\/?$/, '/');
const errors = [];
let step = 0;

const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new',
  args: ['--window-size=1440,900'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push('console: ' + msg.text());
});
page.on('pageerror', (err) => errors.push('pageerror: ' + err.message));

async function shot(name) {
  step += 1;
  await page.screenshot({ path: `${SHOT_DIR}${String(step).padStart(2, '0')}-${name}.png` });
  console.log('shot', name);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function clickText(selector, text) {
  const ok = await page.evaluate(
    (sel, t) => {
      const nodes = [...document.querySelectorAll(sel)];
      const node = nodes.find((n) => n.textContent.includes(t));
      if (node) { node.click(); return true; }
      return false;
    },
    selector,
    text,
  );
  if (!ok) errors.push(`clickText failed: ${selector} "${text}"`);
  await sleep(350);
}

await page.goto(BASE, { waitUntil: 'networkidle0' });
await sleep(400);
await shot('main-menu');

// Vaka seçimi
await clickText('.menu-item', 'Vaka Seç');
await page.waitForSelector('.case-card', { timeout: 5000 });
await shot('case-select');

// Vakayı başlat
await clickText('.case-card .btn--primary', 'Soruşturmayı Başlat');
await page.waitForSelector('.desk', { timeout: 5000 });
await shot('dashboard');

// Delil ekranı + inceleme
await clickText('.case-nav__tab', 'Deliller');
await page.waitForSelector('.evidence-card', { timeout: 5000 });
await shot('evidence');
await clickText('button.evidence-card', 'Olay Yeri');
await sleep(400);
await shot('evidence-detail');
// pill bottle unlock kontrolü (examine crime scene -> ev-pill-bottle açılmalı)
const pillUnlocked = await page.evaluate(() =>
  [...document.querySelectorAll('.evidence-card__title')].some((n) => n.textContent.includes('İlaç Şişesi')),
);
// Panoya sabitle
await clickText('.evidence-detail .btn--primary', 'Panoya Sabitle');
await sleep(300);

// Kişiler + sorgu
await clickText('.case-nav__tab', 'Kişiler');
await page.waitForSelector('.person-item', { timeout: 5000 });
await shot('people');
await clickText('.person-item', 'Nadir');
await sleep(250);
await clickText('.btn', 'Sorgula');
await page.waitForSelector('.dialogue-log', { timeout: 5000 });
await shot('dialogue');
await clickText('.dialogue-choice', 'Sorguya başla');
await clickText('.dialogue-choice', 'kamera var mı');
await sleep(400);
await shot('dialogue-cctv');
const cctvToast = await page.evaluate(() => document.body.textContent.includes('Kamera Kaydı'));

// Zaman çizelgesi
await clickText('.case-nav__tab', 'Zaman');
await page.waitForSelector('.timeline-slot', { timeout: 5000 });
// click-to-place: kartı seç, slota tıkla
await clickText('.event-card', 'Davetliler');
await page.click('.timeline-slot:nth-child(1) .timeline-slot__drop');
await sleep(300);
await shot('timeline');

// Pano
await clickText('.case-nav__tab', 'Pano');
await page.waitForSelector('.board-viewport', { timeout: 5000 });
await sleep(300);
// tepsiden 2 öğe ekle
await clickText('.board-tray__item', 'Selim');
await clickText('.board-tray__item', 'Ferda');
await sleep(300);
const pinCount = await page.evaluate(() => document.querySelectorAll('.board-pin').length);
// ip bağla: ilk pinin kafasına tıkla, ikinci pine tıkla
await page.evaluate(() => {
  const pins = document.querySelectorAll('.board-pin');
  pins[0].querySelector('.board-pin__head').click();
});
await sleep(150);
await page.evaluate(() => {
  const pins = document.querySelectorAll('.board-pin');
  const rect = pins[1].getBoundingClientRect();
  pins[1].dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: rect.x + 10, clientY: rect.y + 10 }));
});
await sleep(300);
const stringCount = await page.evaluate(() => document.querySelectorAll('.board-string').length);
await shot('board');

// Defter
await clickText('.case-nav__tab', 'Defter');
await page.waitForSelector('.notebook-input', { timeout: 5000 });
await page.type('.notebook-input', 'Ferda 21:34te kapıdaydı — ifadesiyle çelişiyor.');
await clickText('.btn--primary', 'Ekle');
await sleep(300);
await shot('notebook');

// Save + devam et: menüye dön, Devam Et aktif mi
await clickText('.case-shell__menu-btn', '');
await sleep(400);
const continueEnabled = await page.evaluate(() => {
  const item = [...document.querySelectorAll('.menu-item')].find((n) => n.textContent.includes('Devam Et'));
  return item && !item.disabled;
});
await clickText('.menu-item', 'Devam Et');
await page.waitForSelector('.desk', { timeout: 5000 });
await shot('resume-dashboard');
// pano durumu korunmuş mu
await clickText('.case-nav__tab', 'Pano');
await sleep(400);
const pinsAfterResume = await page.evaluate(() => document.querySelectorAll('.board-pin').length);
await shot('board-resume');

console.log(JSON.stringify({ pillUnlocked, cctvToast, pinCount, stringCount, continueEnabled, pinsAfterResume, errors }, null, 2));
await browser.close();
process.exit(errors.length ? 1 : 0);
