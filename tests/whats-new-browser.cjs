/* Optional Chromium checks for the Jarvis tours and sound.
 * The Worker, Firebase and market feeds are mocked; this is not a live-data or Safari test.
 * Run: node tests/jarvis-tour-browser.cjs   (Playwright with its bundled Chromium)
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.join(__dirname, '..'), ledgerKey = 'northstar-finance-v1:local';
const assets = new Set(['fx.mjs', 'launch-countdown.mjs', 'index.html', 'vault-crypto.mjs', 'csv-export.mjs', 'split.mjs', 'portfolio.mjs', 'recurring.mjs', 'finance-graphs.mjs', 'financial-graphs-view.mjs', 'financial-graphs.css', 'stock-watchlist.mjs', 'stock-watchlist-view.mjs', 'stock-history.mjs', 'stock-chart-view.mjs', 'jarvis-tour.mjs', 'launch-moment.mjs', 'whats-new.mjs', 'friendly-errors.mjs', 'jarvis-voice.mjs', 'jarvis-orb.mjs', 'theme-1.css','ink-a.webp','ink-b.webp', 'demo-data.mjs', 'stock-watchlist.css']);
const WORKER = 'https://northstar-finance-ai.camc-cf76.workers.dev/';
const firebase = {
  'firebase-app.js': 'export function getApps(){return []} export function initializeApp(){return {}}',
  'firebase-auth.js': 'export function getAuth(){return {get currentUser(){return window.__mockCurrentUser??null}}} export function onAuthStateChanged(auth,cb){window.__authCallback=user=>{window.__mockCurrentUser=user?{uid:user.uid}:null;return cb(user)};cb(null)} export class GoogleAuthProvider{} export function getRedirectResult(){return Promise.resolve(null)}',
  'firebase-firestore.js': `export function getFirestore(){return {}} export function doc(){return {}}
    export async function getDocFromServer(){if(window.__mockReadError){const e=new Error('synthetic read failure');e.code=window.__mockReadError;throw e}const raw=window.__mockCloud??null;return {exists:()=>raw!==null,data:()=>raw}}
    export async function runTransaction(db,callback){if(window.__mockWriteError){const e=new Error('synthetic write failure');e.code=window.__mockWriteError;throw e}const raw=window.__mockCloud??null;let payload,options;
      await callback({get:async()=>({exists:()=>raw!==null,data:()=>raw}),set:(_ref,value,opts)=>{payload=value;options=opts}});
      if(payload!==undefined){
        const map=value=>value&&typeof value==='object'&&!Array.isArray(value);
        const merge=(before,after)=>{
          if(!map(after))return structuredClone(after);
          const keys=Object.keys(after);if(!keys.length)return {};
          const result=map(before)?structuredClone(before):{};
          for(const key of keys)result[key]=merge(map(before)?before[key]:undefined,after[key]);
          return result;
        };
        (window.__cloudWrites??=[]).push(structuredClone(payload));
        window.__mockCloud=options?.merge?merge(raw,payload):structuredClone(payload);
      }}
  `,
};
const server = http.createServer((req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  if (pathname === '/blank') return void res.end('<!doctype html><title>Setup</title>');
  const filename = pathname === '/personal-finance/' ? 'index.html' : pathname.replace('/personal-finance/', '');
  if (!pathname.startsWith('/personal-finance/') || !assets.has(filename)) return void res.writeHead(404).end('Not found');
  res.writeHead(200, { 'Content-Type': filename.endsWith('.webp') ? 'image/webp' : filename.endsWith('.mjs') ? 'application/javascript' : filename.endsWith('.css') ? 'text/css' : 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(fs.readFileSync(path.join(root, filename)));
});


const fixture = { version: 1, accounts: [{ id: 'a1', name: 'Checking', type: 'Checking', balance: 1234 }], transactions: [], budgets: [], goals: [], purchases: [], recurring: [], holdings: [], portfolioHistory: [], settings: { currency: 'USD', goalSounds: false, stockWatchlist: [] } };
(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  let browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const errors = []; let passed = 0;
  async function check(name, fn) { if (process.env.ONLY && !name.includes(process.env.ONLY)) return; try { await fn(); console.log('PASS', name); passed++; } catch (e) { console.error('FAIL', name); throw e; } }
  async function open({ phone = false, seen = ['Intro', 'Overview'], blank = false, whatsNew = null } = {}) {
    const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage(); page.setDefaultTimeout(10000);
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errors.push(m.text()); });
    await page.addInitScript(() => {
      window.__audio = { made: 0, sources: 0, oscillators: 0 };
      const Real = window.AudioContext;
      if (Real) window.AudioContext = class extends Real { constructor(...a) { super(...a); window.__audio.made++; const cs = this.createBufferSource.bind(this), co = this.createOscillator.bind(this); this.createBufferSource = () => { window.__audio.sources++; return cs(); }; this.createOscillator = () => { window.__audio.oscillators++; return co(); }; } };
    });
    await page.addInitScript(() => {
      window.__spoken = []; window.__cancels = 0;
      window.SpeechSynthesisUtterance = function (t) { this.text = t; };
      const synth = { paused: false, getVoices: () => [], addEventListener() {}, resume() {}, speak: u => { window.__spoken.push({ text: u.text, rate: u.rate, volume: u.volume }); }, cancel: () => { window.__cancels++; } };
      Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
    });
    await page.clock.install();
    await page.route('**/*', route => {
      const url = route.request().url();
      if (url.startsWith(base + '/') || url.startsWith('data:')) return route.continue();
      const name = Object.keys(firebase).find(n => url.endsWith('/' + n));
      if (name) return route.fulfill({ status: 200, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: firebase[name] + (name === 'firebase-auth.js' ? ' export async function signInWithPopup(){return {}} export async function signOut(){}' : '') });
      return route.abort();
    });
    await page.goto(base + '/blank');
    await page.evaluate(({ ledgerKey, data, seen }) => { localStorage.clear(); localStorage.setItem('northstar-launch-v1:alice', '1'); localStorage.setItem(ledgerKey, JSON.stringify(data)); seen.forEach(k => localStorage.setItem('northstar-tour-v1:alice:' + k, '1')); }, { ledgerKey, data: (() => { const d = JSON.parse(JSON.stringify(fixture)); if (blank) { ['accounts','transactions','goals','holdings','purchases','budgets','recurring'].forEach(k => { d[k] = []; }); } d.settings = { ...(d.settings || {}) }; if (whatsNew) d.settings.whatsNew = whatsNew; return d; })(), seen });
    await page.goto(base + '/personal-finance/', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__authCallback);
    return page;
  }
  const signIn = page => page.evaluate(async () => { window.__mockCloud = null; await window.__authCallback({ uid: 'alice', displayName: 'Synthetic user' }); });

  const open_ = p => p.locator('#whatsNew').count();
  const stored = p => p.evaluate(() => { try { return JSON.parse(Object.entries(localStorage).filter(([k]) => k.startsWith('northstar-finance-v1'))[0][1]).settings.whatsNew || null; } catch (e) { return 'err'; } });
  const DAY = 86400000;
  for (const phone of [false, true]) {
    await check((phone ? 'phone' : 'desktop') + ': an existing person gets the 1.0 major announcement once after signing in', async () => {
      const p = await open({ phone }); await signIn(p); await p.clock.runFor(2500);
      assert.equal(await open_(p), 1); assert.match(await p.locator('.wn-meta').first().innerText(), /MAJOR UPDATE/); assert.match(await p.locator('.wn-title').first().innerText(), /Northstar 1\.0/);
      assert.equal(await p.locator('.nstour').count(), 0, 'tour waits behind it');
      await p.evaluate(() => document.querySelector('#wnOk').click()); await p.clock.runFor(1500);
      assert.equal(await open_(p), 0); const saved = await stored(p); assert.ok(saved && saved.n >= 3, 'saved as seen: ' + JSON.stringify(saved));
    });
  }
  await check('it never repeats after Got it and a reload', async () => {
    const p = await open(); await signIn(p); await p.clock.runFor(2500);
    await p.evaluate(() => document.querySelector('#wnOk').click()); await p.clock.runFor(1500);
    await p.reload(); await p.waitForFunction(() => window.__authCallback); await signIn(p); await p.clock.runFor(4000);
    assert.equal(await open_(p), 0);
  });
  await check('a brand-new person with no data sees no What’s New', async () => {
    const p = await open({ blank: true }); await signIn(p); await p.clock.runFor(3000); assert.equal(await open_(p), 0);
  });
  await check('someone away for months sees every missed note; a frequent visitor sees one', async () => {
    const away = await open({ whatsNew: { n: 0, at: Date.now() - 90 * DAY } }); await signIn(away); await away.clock.runFor(2500);
    assert.equal(await away.locator('.wn-card').count(), 3); assert.match(await away.locator('.wn-lead').innerText(), /missed/);
    const often = await open({ whatsNew: { n: 1, at: Date.now() - 2 * DAY } }); await signIn(often); await often.clock.runFor(2500);
    assert.equal(await often.locator('.wn-card').count(), 1);
  });
  await check('Settings can reopen every note without changing what was seen', async () => {
    const p = await open({ whatsNew: { n: 3, at: Date.now() } }); await signIn(p); await p.clock.runFor(2500);
    assert.equal(await open_(p), 0);
    await p.evaluate(() => { const b = document.querySelector('[data-action="whats-new"]'); if (b) b.click(); });
    const hasBtn = await p.evaluate(() => !!document.querySelector('[data-action="whats-new"]'));
    if (!hasBtn) { await p.evaluate(() => { const n = [...document.querySelectorAll('[data-page]')].find(x => /settings/i.test(x.textContent)); n && n.click(); }); await p.clock.runFor(800); await p.evaluate(() => document.querySelector('[data-action="whats-new"]').click()); }
    await p.clock.runFor(500); assert.equal(await open_(p), 1); assert.equal(await p.locator('.wn-card').count(), 3);
    await p.evaluate(() => document.querySelector('#wnOk').click()); await p.clock.runFor(800);
  });
  console.log('whats-new-browser: ' + passed + ' checks passed'); assert.deepEqual(errors, []);
  await browser.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
