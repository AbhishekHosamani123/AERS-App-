// Drives the real app against the real database rules (in-memory Postgres). Run: npm run test:e2e
import assert from 'node:assert/strict';
import { existsSync, mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { startServer } from '../scripts/local-backend.mjs';

const BASE = process.env.BASE ?? 'http://127.0.0.1:5274';
const [width, height] = (process.env.PHONE ?? '390x844').split('x').map(Number);
const SHOTS = process.env.SHOTS;
const exe = [process.env.BROWSER, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find((p) => p && existsSync(p));
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const step = (t) => console.log(`✔ ${t}`);

const be = await startServer(54321);
const browser = await puppeteer.launch({ executablePath: exe, headless: true });
const problems = [];
let n = 0;

/** A separate device: its own storage, its own sign-in. */
async function device(name) {
  const page = await (await browser.createBrowserContext()).newPage();
  page.setDefaultTimeout(30000);
  await page.setViewport({ width, height, isMobile: true, hasTouch: true });
  page.on('pageerror', (e) => problems.push(`${name}: ${e.message}`));
  page.on('dialog', (d) => d.accept());
  const text = () => page.evaluate(() => document.body.innerText);
  const d = {
    page, text,
    go: (p) => page.goto(BASE + p, { waitUntil: 'domcontentloaded' }),
    async see(t) { await page.waitForFunction((x) => document.body.innerText.toLowerCase().includes(x.toLowerCase()), {}, t).catch(async () => assert.fail(`${name}: no "${t}" in: ${(await text()).slice(0, 300)}`)); },
    async click(t) {
      const h = await page.waitForFunction((x) => [...document.querySelectorAll('button,a')].find((e) => e.offsetParent && !e.disabled && e.innerText.trim().toLowerCase().startsWith(x.toLowerCase())), {}, t).catch(() => assert.fail(`${name}: no "${t}" to click`));
      await h.evaluate((e) => { e.scrollIntoView({ block: 'center' }); e.click(); });
    },
    async type(placeholder, v) { const h = await page.waitForSelector(`input[placeholder="${placeholder}"]`); await h.click({ count: 3 }); await h.type(v); },
    async login(email, password) { await d.type('you@example.com', email); await d.type('Your password', password); await d.click('Log in'); },
    async shot(label) {
      await sleep(500);
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (wide > 1) problems.push(`${name}: ${label} scrolls sideways by ${wide}`);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${String(++n).padStart(2, '0')}.png` });
    },
  };
  return d;
}
const saved = async (email) => (await be.db.query('select s.data from app_state s join auth.users u on u.id = s.user_id where u.email = $1', [email])).rows[0]?.data ?? {};
async function until(fn, why) { for (let i = 0; i < 60; i++) { if (await fn()) return; await sleep(250); } assert.fail(why); }

const EMAIL = 'asha@example.com', PASS = 'a-test-pass-1';
try {
  const a = await device('phone A');
  await a.go('/journey'); await a.see('Welcome aboard'); await a.shot('login');
  await a.login('nobody@example.com', 'wrong-pass-1'); await a.see('do not match');
  await a.click('Create account'); await a.see('Create your account'); await a.shot('signup');
  await a.type('Your name', 'Asha Kumar'); await a.type('you@example.com', EMAIL); await a.type('At least 8 characters', PASS);
  await a.click('Create account'); await a.see('tick the box');
  await a.page.click('input[type=checkbox]'); await a.click('Create account');
  await a.see('Verify your email'); await a.shot('code');
  const code = be.codes.get(EMAIL);
  await a.page.type('.otp-field__input', code === '000000' ? '111111' : '000000'); await a.see('wrong or has expired');
  await a.page.type('.otp-field__input', code);
  await a.see('Asha'); await a.shot('home');
  step('sign-up with an emailed code opens your Home screen');

  const b = await device('phone B');
  await b.go('/'); await b.login(EMAIL, PASS); await b.see('Already in use on another device'); await b.shot('refused');
  await a.go('/home'); await a.see('Asha');
  step('a second device is refused and the first stays logged in');

  for (const [path, label] of [['/journey', 'journey'], ['/offers', 'offers'], ['/help', 'help'], ['/account', 'account'], ['/notifications', 'updates'], ['/journey/level/2', 'lesson'], ['/journey/passport', 'passport'], ['/account/settings', 'settings']]) {
    await a.go(path); await until(async () => (await a.text()).length > (label === 'updates' ? 20 : 60), `${label} is empty`); if (label === 'journey') await sleep(1800); await a.shot(label);
  }
  step('every original screen opens');

  for (const [path, fake] of [['/home', 'Aarav'], ['/account', 'Resume builder'], ['/offers', 'Prof.'], ['/notifications', 'Google Meet']]) {
    await a.go(path); await sleep(700); assert.ok(!(await a.text()).includes(fake), `sample content on ${path}: ${fake}`);
  }
  for (const path of ['/dashboard', '/booking/payment']) { await a.go(path); await until(() => a.page.url().endsWith('/home'), `${path} still opens`); }
  await a.go('/account'); await a.see('0%');
  await a.go('/offers'); await a.see('Nothing here yet');
  step('no sample people, scores or fake payment screens are reachable');

  await a.go('/journey/level/1'); await a.page.waitForSelector('[aria-label=Worksheet]'); await a.page.click('[aria-label=Worksheet]'); await sleep(500);
  assert.equal(await a.page.evaluate(() => [...document.querySelectorAll('.lvl1-worksheet-fields-stack textarea')].filter((e) => e.value).length), 0, 'worksheet is pre-filled');
  await a.shot('worksheet'); await a.page.click('[aria-label=Evidence]'); await a.click('Use my worksheet');
  await a.page.click('.lvl1-checkbox-label input'); await a.shot('finish'); await a.click('Finish level'); await a.see('Level 01 done!'); await a.shot('done');
  await until(async () => JSON.parse((await saved(EMAIL)).aers_journey_progress_v4 ?? '{}').completedLevels?.join() === '1', 'finished level was not saved');
  await a.go('/offers'); await a.see('Discovering Myself'); await a.shot('my work'); await a.go('/account'); await a.see('4%');
  step('finishing a level is saved and shows in My work and the Passport');

  await a.go('/onboarding'); await a.page.waitForSelector('input[type=checkbox]');
  await a.page.click('input[type=checkbox]');
  await until(async () => JSON.parse((await saved(EMAIL)).aers_onboarding_v1 ?? '{}').consent === true, 'onboarding was not saved');
  await a.page.evaluate(() => { const k = 'aers_journey_progress_v4'; const j = JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify({ ...j, completedLevels: [1, 2, 3], currentLevel: 4 })); });
  await until(async () => JSON.parse((await saved(EMAIL)).aers_journey_progress_v4 ?? '{}').currentLevel === 4, 'journey was not saved');
  step('onboarding and journey progress are saved in the database');

  await a.go('/account/settings'); await a.click('Log out'); await a.see('Welcome aboard');
  assert.deepEqual(await a.page.evaluate(() => Object.keys(localStorage).filter((k) => /^(aers_|busgo|aers\.)/.test(k))), [], 'data left on the device');
  await b.click('Back to login'); await b.login(EMAIL, PASS); await b.see('Asha');
  const j = await b.page.evaluate(() => JSON.parse(localStorage.getItem('aers_journey_progress_v4')));
  assert.equal(j.currentLevel, 4); assert.equal(j.learnerName, 'Asha Kumar');
  assert.equal(await b.page.evaluate(() => JSON.parse(localStorage.getItem('aers_onboarding_v1')).consent), true);
  step('after log out, another device can log in and gets the same progress');

  await be.signUp('ravi@example.com', PASS, { full_name: 'Ravi Rao' });
  await a.login('ravi@example.com', PASS); await a.see('Ravi');
  assert.equal(await a.page.evaluate(() => JSON.parse(localStorage.getItem('aers_journey_progress_v4')).currentLevel), 1, "saw another student's progress");
  step('a different student on the same phone starts with their own progress');

  await b.page.setOfflineMode(true);
  await b.page.evaluate(() => { const k = 'aers_journey_progress_v4'; localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k)), currentLevel: 6 })); });
  await sleep(2600); assert.equal(JSON.parse((await saved(EMAIL)).aers_journey_progress_v4).currentLevel, 4);
  await b.page.setOfflineMode(false); await b.go('/journey');
  await until(async () => JSON.parse((await saved(EMAIL)).aers_journey_progress_v4).currentLevel === 6, 'offline work was lost');
  step('work done offline is saved when the internet returns');

  await b.go('/account/settings'); await b.click('Delete my account'); await b.see('Type DELETE');
  await b.page.type('.settings__delete input', 'DELETE'); await b.page.evaluate(() => document.querySelector('.settings__delete button').click());
  await b.see('Welcome aboard');
  assert.equal((await be.db.query('select 1 from auth.users where email = $1', [EMAIL])).rows.length, 0);
  assert.deepEqual(await saved(EMAIL), {});
  step('deleting the account removes the data');

  for (const [p, t] of [['/privacy', 'Privacy Policy'], ['/delete-account', 'Delete your AERS account'], ['/reset', 'expired'], ['/forgot', 'Forgot password']]) { await b.go(p); await b.see(t); await b.shot(p); }
  step('public pages open without logging in');
  assert.deepEqual(problems, []);
  step('no errors, nothing scrolls sideways');
} finally {
  await browser.close();
  be.server.close();
}
process.exit(0);
