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

  /* Sky, shared with play(): phase 'wait' (calm sky) -> 'jump' (stars streak past) -> 'talk' (a
     constellation joins up, one star per line) -> 'open' (the north star opens like a door). */
  const sky = { phase: 'wait', since: 0, told: 0 };
  const setSky = phase => { sky.phase = phase; sky.since = win.performance.now(); };
  function glowSprite(size) {
    const c = doc.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); if (!g) return c;
    const r = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.12, 'rgba(255,255,255,.62)'); r.addColorStop(0.4, 'rgba(255,255,255,.13)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, size, size); return c;
  }
  function starPath(ctx, x, y, r, waist = 0.13) {
    ctx.beginPath();
    for (let i = 0; i < 4; i++) { const a = -Math.PI / 2 + i * Math.PI / 2, b = a + Math.PI / 4, n = a + Math.PI / 2; if (!i) ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); ctx.quadraticCurveTo(x + Math.cos(b) * r * waist, y + Math.sin(b) * r * waist, x + Math.cos(n) * r, y + Math.sin(n) * r); }
    ctx.closePath();
  }
  function drawStars(canvas) {
    const ctx = canvas.getContext && canvas.getContext('2d'); if (!ctx) return;
    const still = reduced(), glow = glowSprite(160), born = win.performance.now(); setSky('wait'); sky.told = 0;
    let w = 0, h = 0, last = 0, mx = 0, my = 0, ex = 0, ey = 0;
    const stars = Array.from({ length: 240 }, (_, i) => { const a = i * 2.39996, r = (i + 0.5) / 240; return { a, r, z: 0.25 + ((i * 7919) % 1000) / 1330, p: i }; });
    /* six points that join up to lead the eye to the north star */
    const trail = [[-0.42, 0.16], [-0.29, 0.07], [-0.33, -0.09], [-0.2, -0.17], [-0.13, -0.04], [0, 0]];
    const fit = () => { const d = Math.min(win.devicePixelRatio || 1, 1.25); w = canvas.clientWidth; h = canvas.clientHeight; canvas.width = w * d; canvas.height = h * d; ctx.setTransform(d, 0, 0, d, 0, 0); };
    fit(); win.addEventListener('resize', fit);
    const look = e => { mx = e.clientX / w - 0.5; my = e.clientY / h - 0.5; }; root.addEventListener('pointermove', look, { passive: true });
    const frame = now => {
      if (!canvas.isConnected) { win.removeEventListener('resize', fit); return; }
      if (now - last < 30 && !still) { raf = win.requestAnimationFrame(frame); return; }
      last = now; const t = (now - born) / 1000, q = Math.max(0, (now - sky.since) / 1000);
      ex += (mx - ex) * 0.06; ey += (my - ey) * 0.06;
      const cx = w / 2 - ex * 26, cy = h * 0.34 - ey * 18, far = Math.hypot(w, h) * 0.62;
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
      const jump = sky.phase === 'jump' ? Math.sin(Math.min(1, q / 1.9) * Math.PI) : 0;
      ctx.fillStyle = '#fff'; ctx.strokeStyle = '#fff';
      for (const s of stars) {
        let r = s.r + t * 0.004 * s.z; if (sky.phase === 'jump') s.r += jump * 0.05 * s.z; if (s.r > 1) s.r -= 1; r = Math.sqrt(r % 1);
        const a = s.a + t * 0.006, x = cx + Math.cos(a) * r * far - ex * 60 * s.z, y = cy + Math.sin(a) * r * far - ey * 40 * s.z;
        ctx.globalAlpha = Math.min(1, r * 6) * (0.3 + 0.55 * s.z) * (0.75 + 0.25 * Math.sin(t * 1.4 + s.p));
        if (jump > 0.04) { const l = jump * 150 * s.z * (0.3 + r); ctx.lineWidth = 0.5 + s.z; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke(); }
        else { const d = 0.7 + s.z * 1.5; ctx.fillRect(x, y, d, d); }
      }
      /* the constellation */
      const size = Math.min(w * 0.9, h * 0.8), at = i => [cx + trail[i][0] * size, cy + trail[i][1] * size];
      const talking = sky.phase === 'talk' || sky.phase === 'open';
      if (talking) {
        const upto = Math.min(trail.length - 1, sky.told); sky.shown = (sky.shown || 0) + (upto - (sky.shown || 0)) * 0.05;
        ctx.lineWidth = 1; ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.moveTo(...at(0));
        for (let i = 1; i < trail.length; i++) { const f = Math.min(1, Math.max(0, sky.shown - i + 1)); if (!f) break; const [ax, ay] = at(i - 1), [bx, by] = at(i); ctx.lineTo(ax + (bx - ax) * f, ay + (by - ay) * f); } ctx.stroke();
        for (let i = 0; i < trail.length - 1; i++) { const f = Math.min(1, Math.max(0, sky.shown - i + 1)); if (!f) break; const [x, y] = at(i), g = 34 * f; ctx.globalAlpha = f * 0.9; ctx.drawImage(glow, x - g / 2, y - g / 2, g, g); }
      }
      /* the north star: it grows brighter with every line */
      const grown = talking ? 0.35 + 0.65 * (sky.shown || 0) / (trail.length - 1) : 0.22 + 0.05 * Math.sin(t * 1.2), g = size * (0.16 + grown * 0.62);
      ctx.globalAlpha = Math.min(1, 0.25 + grown * 0.6); ctx.drawImage(glow, cx - g / 2, cy - g / 2, g, g);
      ctx.globalAlpha = Math.min(1, 0.45 + grown); starPath(ctx, cx, cy, size * (0.035 + grown * 0.11) * (1 + 0.03 * Math.sin(t * 2.1)), 0.09); ctx.fill();
      if (sky.phase === 'open') {
        const k = Math.min(1, q / 1.25), e = k * k * k, R = size * 0.15 + e * Math.hypot(w, h) * 4.2;
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'destination-out'; starPath(ctx, cx, cy, R, 0.16); ctx.fill();
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1 - k; ctx.lineWidth = 2; starPath(ctx, cx, cy, R, 0.16); ctx.stroke();
      }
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
    try { env.cancel && env.cancel(); } catch (e) { /* ignore */ }
    const el = root; root = null; running = false;
    if (!reduced()) setSky('open'); /* the north star opens and the app is behind it */
    el.classList.add('launch-leaving');
    setTimer(() => { if (raf) { try { win.cancelAnimationFrame(raf); } catch (e) { /* ignore */ } raf = 0; } try { el.remove(); } catch (e) { /* ignore */ } try { env.onDone && env.onDone(completed); } catch (e) { /* ignore */ } }, reduced() ? 200 : 1250);
  }

  async function play(uid) {
    cancelled = false;
    const line = root.querySelector('#launchLine'), begin = root.querySelector('#launchBegin');
    begin.classList.add('hidden'); root.classList.add('launch-playing');
    try { env.prefetch && env.prefetch(LAUNCH_LINES, voiceId); } catch (e) { /* ignore */ }
    if (!reduced()) { setSky('jump'); await wait(1900); }
    setSky('talk'); sky.shown = 0;
    for (let i = 0; i < LAUNCH_LINES.length && !cancelled; i++) {
      sky.told = i + 1;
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
