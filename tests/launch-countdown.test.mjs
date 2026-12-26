import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLaunch, phaseFor, secondsLeft, clockText, clockOffset, createCountdown, LENGTH, FURTHEST } from '../launch-countdown.mjs';
const T = Date.parse('2027-01-01T18:00:00Z');
test('a missing or broken launch time opens the app', () => { for (const v of [null, {}, { launchAt: null }, { launchAt: 'soon' }, 'x', undefined]) { assert.equal(parseLaunch(v), null); assert.equal(phaseFor(T, parseLaunch(v)), 'open'); } });
test('it counts only before launch, and a far-away time is treated as a mistake', () => {
  assert.equal(phaseFor(T - 60000, T), 'count'); assert.equal(phaseFor(T, T), 'open'); assert.equal(phaseFor(T + 1, T), 'open'); assert.equal(phaseFor(T - FURTHEST - 1, T), 'open'); assert.equal(phaseFor(T - 60000, T, String(T)), 'open');
});
test('the clock holds at 3:00, then ticks down to 0:00', () => {
  assert.equal(LENGTH, 180); assert.equal(clockText(secondsLeft(T - 260000, T)), '3:00'); assert.equal(clockText(secondsLeft(T - 179000, T)), '2:59'); assert.equal(clockText(secondsLeft(T - 1, T)), '0:01'); assert.equal(clockText(secondsLeft(T + 9, T)), '0:00');
});
test('a wrong device clock is corrected from the server time', () => {
  const device = T + 3600000; assert.ok(Math.abs(clockOffset(new Date(T).toUTCString(), device - 50, device + 50) + 3600000 - 500) < 1); assert.equal(clockOffset(null, 1, 2), 0); assert.equal(clockOffset('nope', 1, 2), 0);
});
test('no file, a server error and no network all open the app and release the page', async () => {
  for (const fetcher of [async () => ({ ok: false }), async () => { throw new Error('offline'); }, async () => ({ ok: true, json: async () => { throw new Error('bad'); } }), async () => ({ ok: true, json: async () => ({ launchAt: null }) })]) {
    let released = 0; const doc = { documentElement: { classList: { remove: () => released++, add() {}, contains: () => false } } };
    const win = { localStorage: { getItem: () => null }, Date, URLSearchParams, location: { search: '?countdown=5' }, setTimeout };
    assert.equal(await createCountdown({ doc, win, fetcher }).start(), false); assert.equal(released, 1);
  }
});
