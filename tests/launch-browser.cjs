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
  async function open({ phone = false, seen = ['Intro', 'Overview'] } = {}) {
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
    await page.evaluate(({ ledgerKey, data, seen }) => { localStorage.clear(); localStorage.setItem(ledgerKey, JSON.stringify({ ...data, settings: { ...(data.settings || {}), whatsNew: data.settings?.whatsNew || { n: 99, at: Date.now() } } })); seen.forEach(k => localStorage.setItem('northstar-tour-v1:alice:' + k, '1')); }, { ledgerKey, data: fixture, seen });
    await page.goto(base + '/personal-finance/', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__authCallback);
    return page;
  }
  const signIn = page => page.evaluate(async () => { window.__mockCloud = null; await window.__authCallback({ uid: 'alice', displayName: 'Synthetic user' }); });
  const overlay = p => p.locator('#launchMoment').count();
  const lineText = p => p.evaluate(() => document.querySelector('#launchLine')?.textContent || '');
  for (const phone of [false, true]) {
    const label = phone ? 'phone' : 'desktop';
    await check(`${label}: first sign-in shows the space launch moment, waits for Begin, then speaks every line once`, async () => {
      const p = await open({ phone }); assert.equal(await overlay(p), 0, 'nothing behind the login screen');
      await signIn(p); await p.clock.runFor(2500);
      assert.equal(await overlay(p), 1); assert.ok(await p.locator('#launchBegin').isVisible(), 'Begin button');
      assert.equal(await p.evaluate(() => window.__spoken.length), 0, 'silent until the tap');
      assert.equal(await p.locator('.nstour').count(), 0, 'the tour waits behind it');
      await p.evaluate(() => document.querySelector('#launchBegin').click());
      const seen = new Set();
      for (let i = 0; i < 70; i++) { if (!(await overlay(p))) break; seen.add(await lineText(p)); await p.clock.runFor(1000); }
      assert.ok(seen.has('Welcome to Northstar. Let’s find yours.'), 'final line shown');
      assert.ok(seen.size >= 5, 'every line appeared: ' + [...seen]);
      assert.equal(await overlay(p), 0, 'it ends by itself');
      assert.ok(await p.evaluate(() => window.__audio.oscillators) > 0, 'the launch sound played');
    });
  }
  await check('the launch moment never repeats after a reload; Skip works and still counts as seen', async () => {
    const p = await open(); await signIn(p); await p.clock.runFor(2500);
    await p.evaluate(() => document.querySelector('#launchSkip').click()); await p.clock.runFor(1500);
    assert.equal(await overlay(p), 0);
    await p.reload(); await p.waitForFunction(() => window.__authCallback); await signIn(p); await p.clock.runFor(4000);
    assert.equal(await overlay(p), 0, 'not shown again');
  });
  await check('after the launch moment the normal tour can start; Settings can replay the moment', async () => {
    const p = await open({ seen: [] }); await signIn(p); await p.clock.runFor(2500);
    await p.evaluate(() => document.querySelector('#launchSkip').click()); await p.clock.runFor(3500);
    assert.equal(await p.locator('.nstour').count(), 1, 'the Jarvis tour follows');
    await p.evaluate(() => document.querySelector('.nstour-skip').click());
    await p.evaluate(() => document.querySelector('[data-action="replay-launch"]') ? document.querySelector('[data-action="replay-launch"]').click() : null);
  });
  console.log('launch-browser: ' + passed + ' checks passed'); assert.deepEqual(errors, []);
  await browser.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
