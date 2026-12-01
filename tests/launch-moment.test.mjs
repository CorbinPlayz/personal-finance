import test from 'node:test';
import assert from 'node:assert/strict';
import { LAUNCH_LINES, launchKey, lineDwell, launchSeen, createLaunch } from '../launch-moment.mjs';
const mem = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)) }; };
test('script is short, calm and ends by welcoming the person', () => {
  assert.ok(LAUNCH_LINES.length >= 4 && LAUNCH_LINES.length <= 7);
  assert.match(LAUNCH_LINES.at(-1), /Welcome to Northstar/);
  assert.ok(LAUNCH_LINES.join(' ').length < 400);
});
test('each line stays long enough to read', () => {
  for (const l of LAUNCH_LINES) assert.ok(lineDwell(l) >= 2600);
  assert.ok(lineDwell(LAUNCH_LINES[3]) > lineDwell(LAUNCH_LINES[0]));
});
test('seen is remembered per person', () => {
  const st = mem();
  assert.equal(launchSeen(st, 'a'), false);
  st.setItem(launchKey('a'), '1');
  assert.equal(launchSeen(st, 'a'), true);
  assert.equal(launchSeen(st, 'b'), false);
});
test('maybeStart does nothing without a user or after it was seen', () => {
  const st = mem(); st.setItem(launchKey('a'), '1');
  const c = createLaunch({ doc: null, win: {}, storage: st });
  assert.equal(c.maybeStart(''), false);
  assert.equal(c.maybeStart('a'), false);
  assert.equal(c.isRunning(), false);
});
