/* The 1.0 launch countdown: three minutes, the same for everyone.
   One small file, launch.json, holds the launch time: { "launchAt": "2027-01-01T18:00:00Z" }.
   Before that time visitors see a full-screen countdown and nothing else. At zero every open page
   reloads into 1.0 and the launch moment plays. The clock comes from the web server, not the device,
   so a wrong device clock cannot get in early or late.
   It always fails open: no file, a broken file, no network or a silly time means the app just opens. */
export const LENGTH = 180;                 /* seconds shown on the clock */
export const FURTHEST = 30 * 60 * 1000;    /* a launch further away than this is a mistake: open the app */
export const PASSED_KEY = 'northstar-launch-passed-v1';
export const FRESH_KEY = 'northstar-launch-fresh-v1';

export function parseLaunch(value) {
  const t = Date.parse(value && typeof value === 'object' ? value.launchAt : NaN);
  return Number.isFinite(t) ? t : null;
}
/* 'open' = show the app, 'count' = show the countdown. */
export function phaseFor(now, launchAt, passed = null) {
  if (launchAt === null || passed === String(launchAt)) return 'open';
  const left = launchAt - now;
  return left > 0 && left <= FURTHEST ? 'count' : 'open';
}
/* Whole seconds to show: 180 waits until three minutes are really left, then ticks to 0. */
export const secondsLeft = (now, launchAt) => Math.max(0, Math.min(LENGTH, Math.ceil((launchAt - now) / 1000)));
export const clockText = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
/* Server time minus device time. The Date header is cut to whole seconds, so add half of one back. */
export function clockOffset(header, sent, received) {
  const t = Date.parse(header || ''); return Number.isFinite(t) ? t + 500 - (sent + received) / 2 : 0;
}

export function createCountdown({ doc, win, url = 'launch.json', preview = false, fetcher = null }) {
  const get = fetcher || ((u, o) => win.fetch(u, o));
  const root = doc.documentElement, store = win.localStorage;
  const read = k => { try { return store.getItem(k); } catch (e) { return null; } };
  const write = (k, v) => { try { v === null ? store.removeItem(k) : store.setItem(k, v); } catch (e) { /* private mode */ } };
  let el = null, launchAt = null, offset = 0, timer = 0, raf = 0, shown = -1, done = false;
  const now = () => win.Date.now() + offset;
  const release = () => root.classList.remove('ns-hold');
  const limit = (p, ms) => Promise.race([p, new Promise((_, no) => win.setTimeout(() => no(new Error('timeout')), ms))]);

  async function start() {
    try {
      const q = new win.URLSearchParams(win.location.search);
      if (preview && q.has('countdown')) { /* test page only: ?countdown or ?countdown=20 plays it for real */
        launchAt = win.Date.now() + Math.max(3, Math.min(LENGTH, Number(q.get('countdown')) || LENGTH)) * 1000 + 400; show(); return true;
      }
      const res = await limit(get(url + '?t=' + win.Date.now(), { cache: 'no-store' }), 2500);
      if (!res.ok) return false;
      launchAt = parseLaunch(await res.json());
      if (launchAt === null || phaseFor(win.Date.now(), launchAt, read(PASSED_KEY)) === 'open' && Math.abs(launchAt - win.Date.now()) > 864e5) return false;
      if (read(PASSED_KEY) === String(launchAt)) return false;
      /* An address nobody has asked for before cannot come from a cache, so its Date is the time right now. */
      try { const a = win.Date.now(), r = await limit(get('clock-' + a.toString(36) + Math.floor(Math.random() * 1e6).toString(36), { method: 'HEAD', cache: 'no-store' }), 2500); offset = clockOffset(r.headers.get('date'), a, win.Date.now()); } catch (e) { offset = 0; }
      if (phaseFor(now(), launchAt, null) !== 'count') return false;
      show(); return true;
    } catch (e) { return false; } finally { release(); }
  }

  function show() {
    el = doc.createElement('div'); el.className = 'nscount'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'nscountTitle');
    el.innerHTML = '<canvas aria-hidden="true"></canvas><div class="nscount-in"><h1 id="nscountTitle">Northstar 1.0 opens in</h1><div class="nscount-time" role="timer" aria-live="off"></div><p>Stay right here. It opens by itself.</p><span class="ns-sr-only" aria-live="polite"></span></div>';
    doc.body.appendChild(el); root.classList.add('ns-counting');
    for (const s of ['.app-shell', '#mobileDock', '#loginGate']) { const n = doc.querySelector(s); if (n) n.inert = true; }
    draw(el.querySelector('canvas')); tick(); timer = win.setInterval(tick, 200);
    doc.addEventListener('visibilitychange', tick);
  }
  function tick() {
    if (done || !el) return;
    const s = secondsLeft(now(), launchAt); if (s === shown) return; const was = shown; shown = s;
    const time = el.querySelector('.nscount-time'), text = clockText(s), old = time.children;
    /* only the digits that changed move */
    [...text].forEach((ch, i) => {
      let c = old[i]; if (!c) { c = doc.createElement('span'); time.appendChild(c); }
      if (c.textContent === ch) return; c.textContent = ch; if (ch === ':') { c.className = 'colon'; return; }
      if (was >= 0 && c.animate && !still()) c.animate([{ opacity: 0, transform: 'translateY(-.28em)' }, { opacity: 1, transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.16,1,.3,1)' });
    });
    el.classList.toggle('last', s <= 10);
    if (s <= 10 && s > 0 && !still()) time.animate([{ transform: 'scale(1.16)' }, { transform: 'scale(1)' }], { duration: 700, easing: 'cubic-bezier(.16,1,.3,1)' });
    if ([120, 60, 30, 10].includes(s)) el.querySelector('.ns-sr-only').textContent = s >= 60 ? s / 60 + (s === 60 ? ' minute' : ' minutes') + ' to go' : s + ' seconds to go';
    if (s === 0) finish();
  }
  function still() { try { return win.matchMedia('(prefers-reduced-motion: reduce)').matches || root.classList.contains('ns-lite'); } catch (e) { return false; } }
  function finish() {
    done = true; win.clearInterval(timer); el.classList.add('done');
    if (!preview) write(PASSED_KEY, String(launchAt)); /* never count the same launch twice on this device */
    write(FRESH_KEY, '1');                             /* the launch moment plays for everyone who waited */
    win.setTimeout(() => { if (raf) win.cancelAnimationFrame(raf); win.location.replace(win.location.pathname + '?launched=' + launchAt.toString(36)); }, still() ? 300 : 1500);
  }

  /* 180 stars wait on the grooves of a record. Each second one falls into the north star, which grows. */
  function draw(canvas) {
    const g = canvas.getContext && canvas.getContext('2d'); if (!g) return;
    let w = 0, h = 0, last = 0, end = 0;
    const fit = () => { const d = Math.min(1.25, win.devicePixelRatio || 1); w = canvas.clientWidth; h = canvas.clientHeight; canvas.width = w * d; canvas.height = h * d; g.setTransform(d, 0, 0, d, 0, 0); };
    fit(); win.addEventListener('resize', fit);
    const stars = Array.from({ length: LENGTH }, (_, i) => ({ a: i * 2.39996, ring: 5 + (i * 7) % 12, s: 0.8 + (i * 13 % 10) / 8, p: i }));
    const star = (x, y, r, k) => { g.beginPath(); for (let i = 0; i < 4; i++) { const a = -Math.PI / 2 + i * Math.PI / 2; if (!i) g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); g.quadraticCurveTo(x + Math.cos(a + Math.PI / 4) * r * k, y + Math.sin(a + Math.PI / 4) * r * k, x + Math.cos(a + Math.PI / 2) * r, y + Math.sin(a + Math.PI / 2) * r); } g.closePath(); };
    const frame = t => {
      if (!canvas.isConnected) return; raf = win.requestAnimationFrame(frame); if (t - last < (still() ? 900 : 30)) return; last = t;
      const left = Math.max(0, Math.min(LENGTH, (launchAt - now()) / 1000)), full = 1 - left / LENGTH, cx = w / 2, cy = h * 0.3, R = Math.max(w, h) * 0.72, spin = still() ? 0 : t / 26000;
      g.globalAlpha = 1; g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 1;
      for (let i = 5; i < 17; i++) { g.globalAlpha = 0.05 + 0.03 * Math.sin(i * 1.7 + spin * 6); g.beginPath(); g.arc(cx, cy, R * i / 17, 0, 6.2832); g.stroke(); }
      for (const s of stars) {
        const fall = Math.max(0, Math.min(1, (LENGTH - left - s.p) / 1.6)); if (fall >= 1) continue;
        const e = fall * fall * fall, r = R * s.ring / 17 * (1 - e), a = s.a + spin * (0.6 + 4 / s.ring) + e * 2.2, x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
        g.globalAlpha = fall ? 1 : 0.35 + 0.35 * Math.sin(t / 700 + s.p); const d = s.s * (1 + fall * 1.6); g.fillRect(x - d / 2, y - d / 2, d, d);
        if (fall > 0.05) { g.globalAlpha = 0.55 * fall; g.beginPath(); g.moveTo(x, y); const b = R * s.ring / 17 * (1 - Math.pow(Math.max(0, fall - 0.12), 3)); g.lineTo(cx + Math.cos(a - 0.22) * b, cy + Math.sin(a - 0.22) * b); g.stroke(); }
      }
      const beat = left > 0 && left <= 10 ? Math.pow(left % 1, 3) * 0.25 : 0, size = Math.min(w, h) * (0.045 + 0.1 * full) * (1 + beat + 0.03 * Math.sin(t / 600)), glow = size * 3.4, q = g.createRadialGradient(cx, cy, 0, cx, cy, glow);
      q.addColorStop(0, 'rgba(255,255,255,.5)'); q.addColorStop(0.3, 'rgba(255,255,255,.13)'); q.addColorStop(1, 'rgba(255,255,255,0)');
      g.globalAlpha = 0.35 + 0.65 * full; g.fillStyle = q; g.fillRect(cx - glow, cy - glow, glow * 2, glow * 2); g.globalAlpha = 1; g.fillStyle = '#fff'; star(cx, cy, size, 0.1); g.fill();
      if (done && !still()) { end = end || t; const k = Math.min(1, (t - end) / 1300), e = k * k * k; star(cx, cy, size + e * Math.hypot(w, h) * 3.6, 0.1 + e * 0.12); g.fill(); g.globalAlpha = Math.max(0, (k - 0.55) / 0.45); g.fillStyle = '#000'; g.fillRect(0, 0, w, h); }
    };
    raf = win.requestAnimationFrame(frame);
  }
  return { start, isOn: () => !!el, takeFresh() { const f = read(FRESH_KEY) === '1'; if (f) write(FRESH_KEY, null); return f; } };
}
