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

/** Daktilo efektini atlayıp hedef seçim görünene dek bekler, sonra tıklar. */
async function clickChoice(text) {
  await page.waitForFunction(
    (t) => {
      const log = document.querySelector('.dialogue-log');
      if (log) log.click(); // yazımı atla
      return [...document.querySelectorAll('.dialogue-choice, .dialogue-choices .btn')].some((n) =>
        n.textContent.includes(t),
      );
    },
    { polling: 200, timeout: 8000 },
    text,
  );
  await clickText('.dialogue-choice, .dialogue-choices .btn', text);
}

await page.goto(BASE, { waitUntil: 'networkidle0' });
await sleep(400);
await shot('main-menu');

// Vaka seçimi
await clickText('.menu-item', 'Vaka Seç');
await page.waitForSelector('.case-card', { timeout: 5000 });
await shot('case-select');

// Vakayı başlat — dünya-öncelikli sunum: mekânda başlar
await clickText('.case-card .btn--primary', 'Soruşturmayı Başlat');
await page.waitForSelector('.world-canvas', { timeout: 5000 });
await shot('world');
await clickText('.case-nav__tab', 'Masa');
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
await clickChoice('Sorguya başla');
await clickChoice('kamera var mı');
await sleep(400);
await shot('dialogue-cctv');
// Sorguyu tamamla (dialogue/complete -> suçlama kapısı açılır)
await clickChoice('Devam et');
const cctvToast = await page.evaluate(() => document.body.textContent.includes('Kamera Kaydı'));
await clickChoice('Sorguyu bitir');
await clickChoice('Sorguyu Bitir');
await page.waitForSelector('.person-item', { timeout: 5000 });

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
await page.waitForSelector('.world-canvas', { timeout: 5000 });
await clickText('.case-nav__tab', 'Masa');
await page.waitForSelector('.desk', { timeout: 5000 });
await shot('resume-dashboard');
// pano durumu korunmuş mu
await clickText('.case-nav__tab', 'Pano');
await sleep(400);
const pinsAfterResume = await page.evaluate(() => document.querySelectorAll('.board-pin').length);
await shot('board-resume');

// Suçlama akışı: önce yanlış suçlama (ret beklenir), sonra doğru (Ferda)
await clickText('.case-nav__tab', 'Masa');
await page.waitForSelector('.desk', { timeout: 5000 });
await clickText('.desk-item--accuse', 'Suçlama');
await page.waitForSelector('.accuse', { timeout: 5000 });
await shot('accuse-form');
await clickText('.accuse-suspect', 'Emre Tan');
await clickText('.accuse-evidence', 'Viski');
await clickText('.accuse-evidence', 'Otopsi');
await clickText('.accuse__submit', 'Savcıya Sun');
await sleep(300);
await clickText('.accuse-confirm .btn--primary', 'Onayla');
await sleep(400);
const failShown = await page.evaluate(() => document.body.textContent.includes('İddianame Reddedildi'));
await shot('accuse-fail');
await clickText('.accuse-result .btn', 'Soruşturmaya Dön');
await sleep(300);
await clickText('.accuse-suspect', 'Ferda Aksoy');
await clickText('.accuse-evidence', 'Kamera');
await clickText('.accuse-evidence', 'Viski');
await clickText('.accuse__submit', 'Savcıya Sun');
await sleep(300);
await clickText('.accuse-confirm .btn--primary', 'Onayla');
await sleep(400);
const solvedShown = await page.evaluate(() => document.body.textContent.includes('Vaka Kapandı'));
const explanationShown = await page.evaluate(() => document.body.textContent.includes('Olayın Aslı'));
const rankShown = await page.evaluate(() => {
  const medal = document.querySelector('.rank__medal');
  return medal ? medal.textContent.trim() : null;
});
await shot('accuse-success');
// masada çözüldü bandı
await clickText('.case-nav__tab', 'Masa');
await sleep(400);
const solvedBanner = await page.evaluate(() => Boolean(document.querySelector('.desk-solved')));
await shot('dashboard-solved');

console.log(JSON.stringify({ pillUnlocked, cctvToast, pinCount, stringCount, continueEnabled, pinsAfterResume, failShown, solvedShown, explanationShown, rankShown, solvedBanner, errors }, null, 2));
await browser.close();
process.exit(errors.length ? 1 : 0);
