import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { dockScale, tiltFor, leanFor, dropRadius, columnAt, createFluid } from '../fx.mjs';
const read = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
test('dock icons grow under the pointer and rest when it is far', () => {
  assert.ok(dockScale(0) > 1.25 && dockScale(0) < 1.5); assert.equal(dockScale(400), 1); assert.ok(dockScale(40) > dockScale(90)); assert.equal(dockScale(-50), dockScale(50));
});
test('cards never tilt past 4 degrees and wide ones tilt less', () => {
  for (const w of [120, 300, 1250]) for (const [x, y] of [[0, 0], [1, 1], [-3, 9]]) { const t = tiltFor(x, y, w); assert.ok(Math.abs(t.x) <= 4 && Math.abs(t.y) <= 4); }
  assert.ok(Math.abs(tiltFor(1, 0.5, 1250).y) < Math.abs(tiltFor(1, 0.5, 300).y)); const mid = tiltFor(0.5, 0.5, 300); assert.ok(mid.x === 0 && mid.y === 0);
});
test('buttons lean only a few pixels', () => { const l = leanFor(900, -900, 100, 40); assert.deepEqual(l, { x: 7, y: -5 }); });
test('the ink drop always covers the whole screen', () => { assert.ok(dropRadius(0, 0, 300, 400) >= 500); assert.ok(dropRadius(150, 200, 300, 400) >= 250); });
test('chart columns are found and clamped', () => { assert.equal(columnAt(0, 0, 600, 6), 0); assert.equal(columnAt(599, 0, 600, 6), 5); assert.equal(columnAt(900, 0, 600, 6), 5); assert.equal(columnAt(-5, 0, 600, 6), 0); });
test('the ink stays finite, spreads, and dries up', () => {
  const f = createFluid(32, 18, 96, 54); f.pour(0.5, 0.5, 1, 6); f.burst(0.5, 0.5, 60); let top = 1; const inked = () => f._ink().filter(v => v > 0.02).length, start = inked(); let most = start;
  for (let i = 0; i < 260; i++) { top = f.step(0.03, i < 40 ? 0.99 : 0.95); most = Math.max(most, inked()); }
  assert.ok(f._ink().every(Number.isFinite)); assert.ok(most > start); assert.ok(top < 0.03, 'it must go to sleep');
});
test('effects switch off in light mode and reduced motion, and can be turned back on in Settings', () => {
  const fx = read('fx.mjs'), css = read('theme-1.css'), html = read('index.html');
  assert.match(fx, /const on = \(\) => !reduced\(\) && !root\.classList\.contains\('ns-lite'\)/);
  assert.match(css, /html\.ns-lite \.nsfx-ink/); assert.match(html, /id="fxOn"/); assert.match(html, /createFx\(\{doc:document,win:window\}\)/);
});
test('the endless progress-bar shimmer stays off: it cost most of the frame rate', () => { assert.match(read('theme-1.css'), /\.progress-fill::after\{content:none;animation:none\}/); });
