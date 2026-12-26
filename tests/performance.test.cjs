const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'), css = fs.readFileSync(path.join(__dirname, '..', 'theme-1.css'), 'utf8');
/* Desktop Chrome froze on 2 computers: a hidden full-screen canvas repainted every frame, plus blurred cards over a moving
   background, plus a blurred page behind every dialog. In software rendering this was 244 ms per frame (4 fps); now about 19 ms. */
test('the old full-screen ink canvas is off unless explicitly enabled', () => {
  assert.match(html, /if \(!window\.NORTHSTAR_LEGACY_INK\) return;\s*\n\s*\/\* ink in water \*\//);
});
test('no live backdrop blur anywhere in the 1.0 theme', () => {
  assert.match(css, /html body \*,html body \*::before,html body \*::after\{-webkit-backdrop-filter:none!important;backdrop-filter:none!important\}/);
});
test('the moving ink layers do not use blend modes and pause behind dialogs', () => {
  const ink = css.slice(css.indexOf('/* ---------- background: ink in black vinyl'), css.indexOf('.nsx-ink{display:none'));
  assert.ok(!/mix-blend-mode/.test(ink), 'blend modes force full-screen recompositing every frame');
  assert.match(css, /html:has\(\.modal-backdrop[^)]*\.launch-moment[^)]*\) body::before[\s\S]*animation-play-state:paused/);
});
