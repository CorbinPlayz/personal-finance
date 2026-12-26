/* The first-time launch moment: a calm, space-themed introduction that plays once after a
   person's first sign-in. A soft female voice (athena) says a few lines about finding your
   Northstar while the stars drift. Begin (a tap) unlocks audio on phones; Skip is always there.
   Replayable from Settings. Nothing here touches money data. */
export const LAUNCH_VERSION = 1;
export const LAUNCH_LINES = [
  'Every journey needs one fixed point to steer by.',
  'Sailors had the stars. Travelers had the north star.',
  'Your money deserves the same.',
  'Not a spreadsheet. Not a lecture. A calm place to see where you stand, and where you are headed.',
  'Welcome to Northstar. Let’s find yours.',
];
export const launchKey = uid => 'northstar-launch-v' + LAUNCH_VERSION + ':' + (uid || 'guest');
/* How long a line stays on screen when the voice is silent or slow: about reading pace. */
export const lineDwell = text => Math.max(2600, 1700 + String(text || '').length * 62);
export const launchSeen = (storage, uid) => { try { return storage.getItem(launchKey(uid)) === '1'; } catch (e) { return false; } };

export function createLaunch(env) {
  const { doc, win, storage } = env;
  const voiceId = env.voice || 'athena';
  let root = null, running = false, cancelled = false, raf = 0, wake = null;

  const setTimer = (fn, ms) => win.setTimeout(fn, ms);
  const wait = ms => new Promise(res => { const t = setTimer(res, ms); wake = () => { win.clearTimeout(t); res(); }; });
  const mark = uid => { try { storage.setItem(launchKey(uid), '1'); } catch (e) { /* private mode: it may show again */ } };
  const reduced = () => { try { return !!win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };

  function drawStars(canvas) {
    const ctx = canvas.getContext && canvas.getContext('2d'); if (!ctx) return;
    const still = reduced();
    let w = 0, h = 0, t0 = 0;
    const stars = Array.from({ length: 150 }, (_, i) => ({ x: ((i * 7919) % 1000) / 1000, y: ((i * 104729) % 1000) / 1000, r: 0.4 + ((i * 31) % 10) / 9, s: 0.00002 + ((i * 17) % 10) / 400000, p: i }));
    const fit = () => { const d = Math.min(win.devicePixelRatio || 1, 1.25); w = canvas.clientWidth; h = canvas.clientHeight; canvas.width = w * d; canvas.height = h * d; ctx.setTransform(d, 0, 0, d, 0, 0); };
    fit();
    let last = 0;
    const frame = now => {
      if (!root) return;
      if (now - last < 32) { if (!still) raf = win.requestAnimationFrame(frame); return; }
      last = now;
      if (!t0) t0 = now;
      const t = now - t0, rise = Math.min(1, Math.max(0, (t - 1500) / 9000));
      ctx.clearRect(0, 0, w, h);
      for (const s of stars) {
        const x = ((s.x + t * s.s) % 1) * w, y = s.y * h, a = 0.35 + 0.35 * Math.sin(t / 900 + s.p);
        ctx.fillStyle = 'rgba(255,255,255,' + a.toFixed(3) + ')'; ctx.beginPath(); ctx.arc(x, y, s.r, 0, 6.2832); ctx.fill();
      }
      /* The north star: one steady point that slowly rises and brightens. */
      const cx = w / 2, cy = h * (0.62 - 0.32 * rise), glow = 18 + 70 * rise;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, glow);
      g.addColorStop(0, 'rgba(255,255,255,' + (0.35 + 0.65 * rise).toFixed(3) + ')'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, glow, 0, 6.2832); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.25 + 0.5 * rise).toFixed(3) + ')'; ctx.lineWidth = 1;
      const L = 8 + 26 * rise; ctx.beginPath(); ctx.moveTo(cx - L, cy); ctx.lineTo(cx + L, cy); ctx.moveTo(cx, cy - L); ctx.lineTo(cx, cy + L); ctx.stroke();
      if (!still) raf = win.requestAnimationFrame(frame);
    };
    raf = win.requestAnimationFrame(frame);
  }

  function build() {
    const el = doc.createElement('div');
    el.className = 'launch-moment'; el.id = 'launchMoment'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Welcome to Northstar');
    el.innerHTML = '<canvas class="launch-stars" aria-hidden="true"></canvas>'
      + '<div class="launch-center"><p class="launch-line" id="launchLine" aria-live="polite"></p>'
      + '<button class="launch-begin" id="launchBegin" type="button">Begin</button></div>'
      + '<button class="launch-skip" id="launchSkip" type="button">Skip</button>';
    doc.body.appendChild(el);
    return el;
  }

  function finish(uid, completed) {
    if (!root) return;
    if (raf) { try { win.cancelAnimationFrame(raf); } catch (e) { /* ignore */ } raf = 0; }
    try { env.cancel && env.cancel(); } catch (e) { /* ignore */ }
    const el = root; root = null; running = false;
    el.classList.add('launch-leaving');
    setTimer(() => { try { el.remove(); } catch (e) { /* ignore */ } try { env.onDone && env.onDone(completed); } catch (e) { /* ignore */ } }, 900);
  }

  async function play(uid) {
    cancelled = false;
    const line = root.querySelector('#launchLine'), begin = root.querySelector('#launchBegin');
    begin.classList.add('hidden'); root.classList.add('launch-playing');
    try { env.prefetch && env.prefetch(LAUNCH_LINES, voiceId); } catch (e) { /* ignore */ }
    for (let i = 0; i < LAUNCH_LINES.length && !cancelled; i++) {
      const text = LAUNCH_LINES[i];
      line.textContent = text; line.classList.remove('launch-out'); line.classList.add('launch-in');
      const spoken = Promise.resolve().then(() => env.speak ? env.speak(text, voiceId) : null).catch(() => null);
      /* A line ends when the voice is done AND it has stayed long enough to read; skip cuts both. */
      await Promise.all([spoken.then(() => null), wait(lineDwell(text))]).catch(() => null);
      if (cancelled) break;
      line.classList.remove('launch-in'); line.classList.add('launch-out');
      await wait(900);
    }
    if (!cancelled) { try { const s = env.sound && env.sound(); s && s.launch && s.launch(); } catch (e) { /* ignore */ } await wait(1600); }
    finish(uid, !cancelled);
  }

  function start(uid) {
    if (running || !doc || !doc.body) return false;
    running = true; cancelled = false; root = build();
    mark(uid); /* counted as seen the moment it opens, so a reload never replays it */
    drawStars(root.querySelector('canvas'));
    root.querySelector('#launchSkip').addEventListener('click', () => { cancelled = true; if (wake) wake(); try { env.cancel && env.cancel(); } catch (e) { /* ignore */ } finish(uid, false); });
    root.querySelector('#launchBegin').addEventListener('click', () => { try { env.prime && env.prime(); } catch (e) { /* ignore */ } play(uid); });
    try { root.querySelector('#launchBegin').focus(); } catch (e) { /* ignore */ }
    return true;
  }

  return {
    isRunning: () => running,
    /* Called when nothing else is on screen. Returns true if it started (or is playing). */
    maybeStart(uid) { if (running) return true; if (!uid || launchSeen(storage, uid)) return false; return start(uid); },
    replay(uid) { return start(uid); },
  };
}
