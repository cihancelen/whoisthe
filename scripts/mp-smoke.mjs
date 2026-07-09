// Multiplayer duman testi: relay'i başlatır, iki tarayıcı sayfasıyla
// oda kur → katıl → çift yönlü aksiyon senkronunu doğrular.
import { spawn } from 'node:child_process';
import puppeteer from 'puppeteer-core';

const BASE = process.env.SMOKE_BASE ?? 'http://localhost:5174';
const RELAY_PORT = 8788;
const SHOTS = process.env.SHOTS ?? './';
const errors = [];

const relay = spawn('node', ['server/relay.mjs'], { env: { ...process.env, PORT: String(RELAY_PORT) } });
relay.stderr.on('data', (d) => errors.push('relay: ' + d));
await new Promise((r) => setTimeout(r, 600));

const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: 'new',
  args: ['--window-size=1440,900'],
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function newPage(tag) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${tag} console: ` + m.text()); });
  page.on('pageerror', (e) => errors.push(`${tag} pageerror: ` + e.message));
  await page.goto(`${BASE}/?relay=ws://localhost:${RELAY_PORT}`, { waitUntil: 'networkidle0' });
  await sleep(300);
  return page;
}

async function clickText(page, sel, text) {
  const ok = await page.evaluate((s, t) => {
    const n = [...document.querySelectorAll(s)].find((x) => x.textContent.includes(t));
    if (n) { n.click(); return true; }
    return false;
  }, sel, text);
  if (!ok) errors.push(`clickText failed: ${sel} "${text}"`);
  await sleep(350);
}

// --- A: oda kur ---
const a = await newPage('A');
await clickText(a, '.menu-item', 'Arkadaşlarla Oyna');
await a.waitForSelector('.mp-name', { timeout: 5000 });
await a.type('.mp-name', 'Ada');
await clickText(a, '.mp-create', 'Oda Kur');
await a.waitForSelector('.world-canvas', { timeout: 8000 });
const badge = await a.$eval('.case-shell__badge--room', (n) => n.textContent);
const code = badge.trim().slice(-4);
await a.screenshot({ path: SHOTS + 'mp1-host-world.png' });

// --- B: katıl ---
const b = await newPage('B');
await clickText(b, '.menu-item', 'Arkadaşlarla Oyna');
await b.waitForSelector('.mp-name', { timeout: 5000 });
// Aynı tarayıcı profili: isim alanı A'nın kaydettiği adla dolu gelir — temizle.
await b.$eval('.mp-name', (n) => (n.value = ''));
await b.type('.mp-name', 'Berk');
await b.type('.mp-code', code);
await clickText(b, '.mp-join', 'Katıl');
await b.waitForSelector('.world-canvas', { timeout: 8000 });
const joinBadge = await b.$eval('.case-shell__badge--room', (n) => n.textContent.trim().slice(-4));

// Presence: B, A'nın dedektifini sahnede görmeli (A hâlâ dünyada)
let peerVisible = false;
try {
  await b.waitForFunction(
    () => document.querySelector('.world-stage')?.dataset.peers === '1',
    { polling: 200, timeout: 6000 },
  );
  peerVisible = true;
} catch { errors.push('presence: misafir hostu sahnede görmedi'); }
// A biraz yürüsün ki ekran görüntüsünde iki dedektif ayrışsın
await a.bringToFront();
await a.keyboard.down('d');
await sleep(600);
await a.keyboard.up('d');
await sleep(400);
await b.screenshot({ path: SHOTS + 'mp2-guest-world.png' });

// --- A delil inceler → B'de kilit açılmalı (A→B senkron) ---
await clickText(a, '.case-nav__tab', 'Deliller');
await a.waitForSelector('.evidence-card', { timeout: 5000 });
await clickText(a, 'button.evidence-card', 'Olay Yeri');
await sleep(600);

await clickText(b, '.case-nav__tab', 'Deliller');
let pillOnGuest = false;
try {
  await b.waitForFunction(
    () => [...document.querySelectorAll('.evidence-card__title')].some((n) => n.textContent.includes('İlaç Şişesi')),
    { polling: 250, timeout: 8000 },
  );
  pillOnGuest = true;
} catch { errors.push('A→B senkron: ilaç şişesi misafirde açılmadı'); }
await b.screenshot({ path: SHOTS + 'mp3-guest-evidence.png' });

// --- B not ekler → A'da görünmeli (B→A senkron) ---
await clickText(b, '.case-nav__tab', 'Defter');
await b.waitForSelector('.notebook-input', { timeout: 5000 });
await b.type('.notebook-input', 'senkron-test: Berk buradaydı');
await clickText(b, '.btn--primary', 'Ekle');
await sleep(600);

await clickText(a, '.case-nav__tab', 'Defter');
let noteOnHost = false;
try {
  // Notlar textarea.value içinde yaşar — textContent'e yansımaz.
  await a.waitForFunction(
    () => [...document.querySelectorAll('.note-card__text')].some((t) => t.value.includes('senkron-test: Berk buradaydı')),
    { polling: 250, timeout: 8000 },
  );
  noteOnHost = true;
} catch { errors.push('B→A senkron: not hostta görünmedi'); }
await a.screenshot({ path: SHOTS + 'mp4-host-notebook.png' });

// --- Reconnect: B'nin soketi düşer, o sırada A aksiyon üretir,
// --- B geri bağlanınca kaçırdığı aksiyonu log diliminden almalı ---
await b.evaluate(() => window.__cfNet.simulateDrop());
await sleep(200);
await clickText(a, '.case-nav__tab', 'Defter');
await a.waitForSelector('.notebook-input', { timeout: 5000 });
await a.type('.notebook-input', 'kopukken-yazildi');
await clickText(a, '.btn--primary', 'Ekle');

let reconnected = false;
let missedNoteOnGuest = false;
try {
  // İlk deneme ~800ms sonra; toast 'Yeniden bağlandı' düşer
  await b.waitForFunction(
    () => document.body.textContent.includes('Yeniden bağlandı'),
    { polling: 200, timeout: 10000 },
  );
  reconnected = true;
  await clickText(b, '.case-nav__tab', 'Defter');
  await b.waitForFunction(
    () => [...document.querySelectorAll('.note-card__text')].some((t) => t.value.includes('kopukken-yazildi')),
    { polling: 250, timeout: 6000 },
  );
  missedNoteOnGuest = true;
} catch { errors.push('reconnect: yeniden bağlanma ya da kaçan aksiyon senkronu başarısız'); }
await b.screenshot({ path: SHOTS + 'mp5-reconnected.png' });

console.log(JSON.stringify({ code, joinBadge, peerVisible, pillOnGuest, noteOnHost, reconnected, missedNoteOnGuest, errors }, null, 2));

await browser.close();
relay.kill();
process.exit(errors.length ? 1 : 0);
