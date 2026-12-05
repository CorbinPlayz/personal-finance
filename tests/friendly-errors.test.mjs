import test from 'node:test';
import assert from 'node:assert/strict';
import { friendlyError, friendlyMessage } from '../friendly-errors.mjs';
test('common failures become plain sentences with no codes or console steps', () => {
  for (const code of ['auth/popup-closed-by-user', 'auth/popup-blocked', 'auth/network-request-failed', 'northstar/offline', 'unavailable', 'auth/unauthorized-domain', 'auth/too-many-requests', 'auth/requires-recent-login', 'permission-denied', 'northstar/conflict']) {
    const m = friendlyMessage({ code });
    assert.ok(m.length > 20 && m.length < 140, code + ': ' + m);
    assert.ok(!/Firebase Console|firestore\.rules|API key|index\.html/i.test(m), code + ': ' + m);
    assert.ok(!m.includes(code), 'no raw code');
  }
});
test('closing the sign-in window is not treated as a failure to retry loudly', () => {
  assert.equal(friendlyError({ code: 'auth/popup-closed-by-user' }).retry, true);
  assert.match(friendlyMessage({ code: 'auth/popup-closed-by-user' }), /closed/);
});
test('unknown errors get a calm fallback and the code is kept for diagnostics', () => {
  const e = friendlyError({ code: 'weird/thing' });
  assert.equal(e.code, 'weird/thing'); assert.match(e.message, /Something went wrong/); assert.match(e.message, /try again/);
  assert.match(friendlyMessage(new Error('x'), 'Could not load version history.'), /^Could not load version history\./);
  assert.match(friendlyMessage(null), /Something went wrong/);
});
