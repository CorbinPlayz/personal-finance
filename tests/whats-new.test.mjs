import test from 'node:test';
import assert from 'node:assert/strict';
import { RELEASES, pickNotes, latestRelease, BASELINE_N, FREQUENT_DAYS, renderNotes } from '../whats-new.mjs';
const DAY = 86400000, now = Date.UTC(2026, 11, 20);
const R = [{ n: 4, version: '1.1', major: false, title: 'D', summary: '', items: [] }, { n: 3, version: '1.0', major: true, title: 'C', summary: '', items: [] }, { n: 2, version: '0.95', major: false, title: 'B', summary: '', items: [] }, { n: 1, version: '0.9', major: false, title: 'A', summary: '', items: [] }];
test('releases are numbered newest first with notes', () => {
  assert.equal(RELEASES[0].n, latestRelease().n);
  for (let i = 1; i < RELEASES.length; i++) assert.ok(RELEASES[i - 1].n > RELEASES[i].n);
  assert.ok(RELEASES.every(r => r.title && r.summary && r.items.length));
  assert.equal(latestRelease().major, true);
});
test('a brand-new person gets nothing (the launch moment covers them) and is marked current', () => {
  const p = pickNotes({ releases: R, seen: null, now, isNewPerson: true });
  assert.equal(p.mode, 'none'); assert.equal(p.silent, true);
});
test('an existing person with no record is treated as caught up to the baseline, so 1.0 announces', () => {
  const p = pickNotes({ releases: RELEASES, seen: null, now });
  assert.equal(p.mode, 'major'); assert.equal(p.notes.length, 1); assert.equal(p.notes[0].n, latestRelease().n);
  assert.ok(BASELINE_N < latestRelease().n);
});
test('someone fully caught up sees nothing', () => {
  assert.equal(pickNotes({ releases: R, seen: { n: 4, at: now - 2 * DAY }, now }).mode, 'none');
});
test('a frequent visitor sees only the latest note', () => {
  const p = pickNotes({ releases: R, seen: { n: 1, at: now - (FREQUENT_DAYS - 1) * DAY }, now });
  assert.equal(p.notes.length, 1); assert.equal(p.notes[0].n, 4);
});
test('an infrequent visitor sees every note they missed, newest first', () => {
  const p = pickNotes({ releases: R, seen: { n: 1, at: now - (FREQUENT_DAYS + 5) * DAY }, now });
  assert.deepEqual(p.notes.map(r => r.n), [4, 3, 2]); assert.equal(p.mode, 'major');
});
test('a major release in the missed list makes the announcement major; otherwise latest or catch-up', () => {
  assert.equal(pickNotes({ releases: R, seen: { n: 3, at: now - DAY }, now }).mode, 'latest');
  const six = [{ ...R[0], n: 6 }, { ...R[0], n: 5 }, ...R.slice(1)];
  assert.equal(pickNotes({ releases: six, seen: { n: 4, at: now - 40 * DAY }, now }).mode, 'catchup');
});
test('bad saved data is ignored safely', () => {
  assert.equal(pickNotes({ releases: RELEASES, seen: { n: 'x' }, now }).mode, 'major');
});
test('notes render as escaped html with a catch-up lead', () => {
  const html = renderNotes([{ n: 1, version: '1', major: false, title: '<b>x</b>', summary: 's', items: [{ h: 'h', t: 't' }] }], 'catchup');
  assert.match(html, /you missed/); assert.ok(!html.includes('<b>x</b>'));
});
