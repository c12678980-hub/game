/**
 * End-to-end regression check for Nation Life RP.
 *
 * Boots the real server (or targets BASE_URL), signs in with the demo president
 * account, waits for the world to finish streaming, then opens every HUD panel
 * and asserts it actually renders its content.
 *
 * Usage:  node scripts/e2e.mjs                 # local server on a temp data dir
 *         BASE_URL=https://... node scripts/e2e.mjs
 */
import { spawn } from 'node:child_process';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
function loadPlaywright() {
  const candidates = [
    process.env.PLAYWRIGHT_PATH,
    'playwright',
    '/opt/appjet/browser/node_modules/playwright/index.js',
  ].filter(Boolean);
  for (const c of candidates) {
    try {
      return require(c);
    } catch {
      /* try next */
    }
  }
  throw new Error('playwright is not available in this environment');
}

const failures = [];
const check = (label, ok, detail = '') => {
  if (ok) {
    console.log(`PASS ${label}`);
  } else {
    console.log(`FAIL ${label}${detail ? ` — ${detail}` : ''}`);
    failures.push(label);
  }
};

const PORT = Number(process.env.PORT || 3111);
const EXTERNAL = process.env.BASE_URL || '';
const BASE = EXTERNAL || `http://127.0.0.1:${PORT}`;

async function waitForServer(url, timeoutMs = 30000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`server did not become ready at ${url}`);
}

let server = null;
if (!EXTERNAL) {
  const dataDir = await mkdtemp(join(tmpdir(), 'nation-life-e2e-'));
  server = spawn('node', ['server/index.js'], {
    env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir },
    stdio: 'ignore',
  });
  await waitForServer(`${BASE}/`);
}

const { chromium } = loadPlaywright();
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(e.message));

/** Panels expose either a .panel-close button or a header action button. */
async function closePanel() {
  for (const sel of ['.panel-close', '.panel-head-actions .icon-btn']) {
    const el = page.locator(sel).first();
    if (await el.count()) {
      await el.click({ timeout: 5000 }).catch(() => {});
      if (!(await page.locator('.panel').count())) return;
    }
  }
  await page.keyboard.press('Escape');
  if (await page.locator('.panel').count()) {
    await page.waitForSelector('.panel', { state: 'detached', timeout: 10000 }).catch(() => {});
  }
}
const phaseLog = [];
page.on('console', (m) => {
  const text = m.text();
  if (text.startsWith('BUILD_PHASE')) phaseLog.push(text.replace('BUILD_PHASE ', ''));
});

try {
  await page.goto(`${BASE}/`, { waitUntil: 'load' });
  await page.fill('input[placeholder="your username"]', 'president');
  await page.fill('input[placeholder="••••••••"]', 'aventia2026');
  await page.click('button:has-text("Enter Aventia")');

  // The world streams in progressively; wait until the loading veil is gone.
  await page.waitForSelector('.hud-top', { timeout: 30000 });
  await page.waitForSelector('.loading-veil', { state: 'detached', timeout: 90000 });
  check('login reveals the in-world HUD', await page.locator('.hud-top').isVisible());
  check('minimap canvas renders', await page.locator('.minimap').first().isVisible());
  const worldText = await page.locator('body').innerText();
  check('country banner shows the republic', /REPUBLIC OF AVENTIA/i.test(worldText));
  check('presidential identity is loaded', /Alexander Voss/i.test(worldText));

  const panels = [
    { nav: 'MAP', expect: /country map|republic of aventia/i, label: 'map' },
    { nav: 'BANK', expect: /move funds/i, label: 'bank' },
    { nav: 'GARAGE', expect: /./, label: 'garage' },
    { nav: 'PROPERTY', expect: /./, label: 'property' },
    { nav: 'BUSINESS', expect: /./, label: 'business' },
    { nav: 'FRIENDS', expect: /./, label: 'friends' },
    { nav: 'WORLDS', expect: /./, label: 'worlds' },
    { nav: 'GOVERNMENT', expect: /./, label: 'government' },
    { nav: 'SECURITY', expect: /./, label: 'security' },
    { nav: 'CITIZEN', expect: /./, label: 'citizen' },
    { nav: 'SETTINGS', expect: /./, label: 'settings' },
  ];

  for (const p of panels) {
    await page.click(`button.nav-btn:has-text("${p.nav}")`);
    await page.waitForSelector('.panel', { timeout: 15000 });
    const head = await page.locator('.panel-head').first().innerText();
    const body = await page.locator('.panel').first().innerText();
    check(`${p.label} panel opens with content`, head.trim().length > 0 && body.length > 40, head.trim());
    check(`${p.label} panel shows expected content`, p.expect.test(body), body.slice(0, 80).replace(/\n/g, ' | '));
    await closePanel();
    check(`${p.label} panel closes`, (await page.locator('.panel').count()) === 0);
  }

  check('no uncaught page errors', pageErrors.length === 0, pageErrors.join('; '));
  if (phaseLog.length) console.log('BUILD_PHASES ' + phaseLog.join(' '));
} finally {
  await browser.close();
  if (server) server.kill();
}

if (failures.length) {
  console.log(`\n${failures.length} check(s) failed`);
  process.exit(1);
}
console.log('\nAll end-to-end checks passed');
