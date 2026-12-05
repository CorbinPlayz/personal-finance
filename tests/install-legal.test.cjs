const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const html = read('index.html');
const pngSize = f => { const b = fs.readFileSync(path.join(root, f)); assert.equal(b.toString('latin1', 1, 4), 'PNG'); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
test('manifest makes Northstar installable and fully standalone', () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.equal(m.display, 'standalone'); assert.equal(m.name, 'Northstar'); assert.equal(m.background_color, '#000000');
  assert.ok(m.start_url.startsWith('.') && m.scope.startsWith('.'), 'relative so /test-branch/ works too');
  for (const i of m.icons) { const [w, h] = pngSize(i.src); assert.equal(`${w}x${h}`, i.sizes); }
  assert.ok(m.icons.some(i => i.purpose === 'maskable') && m.icons.some(i => i.sizes === '192x192') && m.icons.some(i => i.sizes === '512x512'));
  assert.deepEqual(pngSize('apple-touch-icon.png'), [180, 180]);
});
test('the page links the manifest, home-screen icon and registers the worker', () => {
  assert.match(html, /<link rel="manifest" href="manifest\.webmanifest">/); assert.match(html, /<link rel="apple-touch-icon" href="apple-touch-icon\.png">/);
  assert.match(html, /apple-mobile-web-app-capable/); assert.match(html, /serviceWorker'\)?.*register\('sw\.js'\)|register\('sw\.js'\)/);
});
test('the service worker caches nothing so launch reloads never serve stale code', () => {
  const sw = read('sw.js'); assert.match(sw, /addEventListener\('fetch'/); assert.ok(!/caches\.|cache\.put|cache\.add/.test(sw));
});
test('Settings can install the app and the login screen links privacy and terms', () => {
  assert.match(html, /data-action="install-app"/); assert.match(html, /case'install-app':installNorthstar\(\)/); assert.match(html, /beforeinstallprompt/);
  assert.match(html, /<a href="privacy\.html">PRIVACY<\/a> · <a href="terms\.html">TERMS<\/a>/);
  assert.match(html, /href="privacy\.html">Privacy<\/a>/);
});
test('privacy and terms are plain-language, honest about Jarvis, and link back', () => {
  const p = read('privacy.html'), t = read('terms.html');
  for (const w of ['Google', 'Jarvis', 'Cloudflare', 'Delete your account', 'do not show ads']) assert.ok(p.includes(w), w);
  assert.match(p, /never asks for your bank password/); assert.match(t, /Not financial advice/);
  for (const page of [p, t]) assert.match(page, /href="\.\/"/);
});
test('sign-in and account failures use plain messages, not console instructions', () => {
  assert.match(html, /friendlyMessage\(e,'Sign-in did not work\.'\)/); assert.ok(!/showToast\(firebaseErrorDetails\(e,'Google sign-in'\)\)/.test(html));
});
