/* What's New: every release has a short note. The first time a person signs in after a release
   they see what changed. A major release gets a bigger one-time announcement. Someone who
   visits often only sees the latest note; someone who has been away sees every note they missed.
   What a person has seen is saved with their workspace (settings.whatsNew = { n, at }), so it
   follows them between devices. */
export const FREQUENT_DAYS = 14;
const DAY = 86400000;

/* Newest first. n counts up by one per release. Add a new entry on top for each update. */
export const RELEASES = [
  {
    n: 3, version: '1.0', major: true, date: '',
    title: 'Northstar 1.0',
    summary: 'A new look, a voice for Jarvis and a calmer way to see where your money is headed.',
    items: [
      { h: 'A new black-and-white look', t: 'Glossy ink, a clean hero card and tables that are easy to read on every screen.' },
      { h: 'Ink that follows you', t: 'Move the mouse and liquid ink swirls behind it. Click to drop some in. Cards tilt, the dock swells, and charts show exact numbers as you point at them.' },
      { h: 'Moments worth a pause', t: 'Pages wash in like a drop of ink, your balance rolls into place, and a finished goal draws its own star. Turn motion off any time in Settings.' },
      { h: 'Jarvis speaks', t: 'One natural voice walks you through each part of the app. Jarvis also lives in a squishy orb that comments on your progress and pops up when you hit a goal. Switch it to quiet mode any time.' },
      { h: 'A short guided tour for every section', t: 'About 30 seconds each, once. Replay them from Settings.' },
      { h: 'Your launch moment', t: 'A calm intro about finding your Northstar plays the first time you sign in.' },
      { h: 'Safer and tidier', t: 'Sign-in is required, everything is saved to your account, version history lets you go back a day, and you can delete your account from Settings.' },
      { h: 'Money split inside Add transaction', t: 'Choose whether new income is split across your accounts right in the form.' },
    ],
  },
  {
    n: 2, version: '0.95', major: false, date: '2026-11-27',
    title: 'Stock charts and required sign-in',
    summary: 'See your portfolio over five years and sign in to keep your data safe.',
    items: [
      { h: 'Portfolio chart', t: 'Your total value over time, stepping up on the day you add shares.' },
      { h: 'Zoomable 5-year chart per stock', t: 'Tap a stock to open it. Pinch, scroll, drag or double-tap to zoom on computer and iPhone.' },
      { h: 'A sign-in screen', t: 'Your data is only shown after you sign in.' },
    ],
  },
  {
    n: 1, version: '0.9', major: false, date: '2026-11-24',
    title: 'Jarvis AI, watchlist and everyday tools',
    summary: 'A real AI assistant plus the tools you use every day.',
    items: [
      { h: 'Jarvis reads your data', t: 'Ask about your accounts, goals and stocks from any page. Jarvis drafts, you confirm.' },
      { h: 'Stocks tab', t: 'Search and add tickers, track holdings, gains and losses.' },
      { h: 'Recurring bills, money split and CSV export', t: 'Plus undo after delete and goal end dates.' },
    ],
  },
];

export const latestRelease = (releases = RELEASES) => releases.reduce((a, b) => (b.n > a.n ? b : a), releases[0]);
/* People who used Northstar before this feature existed were last "caught up" at this release. */
export const BASELINE_N = 2;

export function validSeen(s) {
  return s && typeof s === 'object' && Number.isFinite(s.n) && Number.isFinite(s.at) ? { n: s.n, at: s.at } : null;
}

/* Decide what to show. seen = saved { n, at } or null. isNewPerson = signed up after this feature
   with no data yet: they get the launch moment instead, so nothing here. */
export function pickNotes({ releases = RELEASES, seen, now = Date.now(), isNewPerson = false, frequentDays = FREQUENT_DAYS } = {}) {
  const latest = latestRelease(releases);
  let s = validSeen(seen);
  if (!s) { if (isNewPerson) return { mode: 'none', notes: [], silent: true }; s = { n: BASELINE_N, at: now }; }
  if (s.n >= latest.n) return { mode: 'none', notes: [] };
  const missed = releases.filter(r => r.n > s.n).sort((a, b) => b.n - a.n);
  const frequent = now - s.at <= frequentDays * DAY;
  const notes = frequent ? [missed[0]] : missed;
  const mode = notes.some(r => r.major) ? 'major' : notes.length > 1 ? 'catchup' : 'latest';
  return { mode, notes };
}

const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export function renderNotes(notes, mode) {
  const card = (r, big) => '<article class="wn-card' + (big ? ' wn-major' : '') + '">'
    + '<div class="wn-meta">' + (r.major ? 'MAJOR UPDATE' : 'UPDATE') + ' · v' + esc(r.version) + (r.date ? ' · ' + esc(r.date) : '') + '</div>'
    + '<h2 class="wn-title">' + esc(r.title) + '</h2><p class="wn-summary">' + esc(r.summary) + '</p>'
    + '<ul class="wn-list">' + r.items.map(i => '<li><strong>' + esc(i.h) + '</strong><span>' + esc(i.t) + '</span></li>').join('') + '</ul></article>';
  const head = (mode === 'catchup' || (notes.length > 1 && mode !== 'all')) ? '<p class="wn-lead">You have been away for a bit. Here is everything you missed.</p>' : '';
  return head + notes.map((r, i) => card(r, r.major && i === 0)).join('');
}

export function createWhatsNew(env) {
  const { doc, now = () => Date.now() } = env;
  let root = null, shown = false;

  function open(notes, mode, onClose) {
    if (root || !doc || !doc.body) return false;
    root = doc.createElement('div');
    root.className = 'wn-backdrop'; root.id = 'whatsNew'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'What’s new in Northstar');
    root.innerHTML = '<div class="wn-panel"><div class="wn-scroll">' + renderNotes(notes, mode) + '</div><div class="wn-foot"><button class="wn-ok" id="wnOk" type="button">Got it</button></div></div>';
    doc.body.appendChild(root);
    const close = () => { if (!root) return; const el = root; root = null; el.classList.add('wn-leaving'); env.win.setTimeout(() => { try { el.remove(); } catch (e) { /* ignore */ } }, 300); try { onClose && onClose(); } catch (e) { /* ignore */ } try { env.onDone && env.onDone(); } catch (e) { /* ignore */ } };
    root.querySelector('#wnOk').addEventListener('click', close);
    root.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
    root.addEventListener('click', e => { if (e.target === root) close(); });
    try { root.querySelector('#wnOk').focus(); } catch (e) { /* ignore */ }
    return true;
  }

  return {
    isOpen: () => !!root,
    /* Called when nothing else is on screen. getSeen/setSeen read and save settings.whatsNew.
       Returns true while a note is open or just opened. */
    check({ getSeen, setSeen, isNewPerson }) {
      if (root) return true;
      const t = now(), seen = validSeen(getSeen());
      const pick = pickNotes({ seen, now: t, isNewPerson });
      if (pick.mode === 'none') {
        /* Nothing new: remember this visit, so "frequent" means how recently they came by. */
        if (pick.silent || !seen || t - seen.at > 6 * 3600000) setSeen({ n: pick.silent ? latestRelease().n : (seen ? Math.max(seen.n, latestRelease().n) : latestRelease().n), at: t });
        return false;
      }
      shown = open(pick.notes, pick.mode, () => setSeen({ n: latestRelease().n, at: now() }));
      return shown;
    },
    /* Settings: show every note, newest first. Does not change what has been seen. */
    showAll() { return open(RELEASES.slice().sort((a, b) => b.n - a.n), 'all', null); },
  };
}
