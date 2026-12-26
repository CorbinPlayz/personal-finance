/* Northstar's motion layer. Everything here is decoration: nothing reads or changes money data.
   - live ink: a small liquid simulation behind the page that swirls off the cursor and swallows clicks
   - mouse: soft light, leaning buttons, tilting cards, a magnifying dock, a ring cursor, chart read-outs
   - moments: ink-drop page change, rolling balance digits, settling headlines, the goal constellation
   One frame loop drives all of it and sleeps as soon as nothing is moving. It is off in light mode
   (html.ns-lite), with reduced motion, and while a dialog, tour or launch moment is on screen. */

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* How much a dock icon grows when the pointer is `d` pixels from its centre. */
export function dockScale(d, reach = 130, max = 0.34) {
  const x = Math.abs(d) / reach;
  return x >= 1 ? 1 : 1 + max * Math.pow(Math.cos(x * Math.PI / 2), 2);
}
/* Card tilt in degrees for a pointer at px,py (0 to 1 across the card). Wide cards turn less; never past 4. */
export function tiltFor(px, py, width) {
  const max = clamp(1500 / Math.max(1, width), 0.8, 4);
  return { x: (0.5 - clamp(py, 0, 1)) * 2 * max, y: (clamp(px, 0, 1) - 0.5) * 2 * max };
}
/* How far a button leans toward the pointer. */
export const leanFor = (dx, dy, w, h) => ({ x: clamp(dx / Math.max(1, w / 2), -1, 1) * 7, y: clamp(dy / Math.max(1, h / 2), -1, 1) * 5 });
/* The furthest corner from a point: the size an ink drop must reach to cover the screen. */
export const dropRadius = (x, y, w, h) => Math.ceil(Math.hypot(Math.max(x, w - x), Math.max(y, h - y)));
/* Which bar column the pointer is over. */
export const columnAt = (x, left, width, count) => clamp(Math.floor((x - left) / Math.max(1, width) * count), 0, count - 1);

/* ---------- the ink itself: a tiny stable-fluids solver ---------- */
export function createFluid(gw, gh, dw, dh) {
  const n = (gw + 2) * (gh + 2), W = gw + 2;
  let u = new Float32Array(n), v = new Float32Array(n), u0 = new Float32Array(n), v0 = new Float32Array(n);
  const p = new Float32Array(n), div = new Float32Array(n), curl = new Float32Array(n);
  let ink = new Float32Array(dw * dh), ink0 = new Float32Array(dw * dh);
  const sx = gw / dw, sy = gh / dh;

  function edges(a, flip) {
    for (let y = 1; y <= gh; y++) { a[y * W] = flip === 1 ? -a[y * W + 1] : a[y * W + 1]; a[y * W + gw + 1] = flip === 1 ? -a[y * W + gw] : a[y * W + gw]; }
    for (let x = 0; x < W; x++) { a[x] = flip === 2 ? -a[W + x] : a[W + x]; a[(gh + 1) * W + x] = flip === 2 ? -a[gh * W + x] : a[gh * W + x]; }
  }
  function carry(out, src, dt, keep) {
    for (let y = 1; y <= gh; y++) for (let x = 1; x <= gw; x++) {
      const i = y * W + x;
      let bx = x - u[i] * dt, by = y - v[i] * dt;
      if (bx < 0.5) bx = 0.5; else if (bx > gw + 0.5) bx = gw + 0.5;
      if (by < 0.5) by = 0.5; else if (by > gh + 0.5) by = gh + 0.5;
      const ix = bx | 0, iy = by | 0, fx = bx - ix, fy = by - iy, k = iy * W + ix;
      out[i] = keep * ((src[k] * (1 - fx) + src[k + 1] * fx) * (1 - fy) + (src[k + W] * (1 - fx) + src[k + W + 1] * fx) * fy);
    }
  }
  /* x, y are 0 to 1 across the screen; dx, dy are a push in grid cells per second. */
  function push(x, y, dx, dy, r) {
    const cx = x * gw + 1, cy = y * gh + 1, r2 = r * r, R = Math.ceil(r * 2.4);
    for (let j = Math.max(1, (cy | 0) - R); j <= Math.min(gh, (cy | 0) + R); j++) for (let i = Math.max(1, (cx | 0) - R); i <= Math.min(gw, (cx | 0) + R); i++) {
      const f = Math.exp(-((i - cx) * (i - cx) + (j - cy) * (j - cy)) / r2);
      u[j * W + i] += dx * f; v[j * W + i] += dy * f;
    }
  }
  /* A burst outward with uneven fingers, so a drop never lands as a perfect circle. */
  function burst(x, y, force, seed = 0) {
    const arms = 7;
    for (let a = 0; a < arms; a++) {
      const t = a / arms * 6.2832 + seed, f = force * (0.6 + 0.6 * Math.abs(Math.sin(seed * 9 + a * 2.3)));
      push(x + Math.cos(t) * 2.2 / gw, y + Math.sin(t) * 2.2 / gh, Math.cos(t) * f, Math.sin(t) * f, 1.7);
    }
  }
  function pour(x, y, amount, r) {
    const cx = x * dw, cy = y * dh, r2 = r * r, R = Math.ceil(r * 2.4);
    for (let j = Math.max(1, (cy | 0) - R); j <= Math.min(dh - 2, (cy | 0) + R); j++) for (let i = Math.max(1, (cx | 0) - R); i <= Math.min(dw - 2, (cx | 0) + R); i++) {
      const k = j * dw + i, f = amount * Math.exp(-((i - cx) * (i - cx) + (j - cy) * (j - cy)) / r2);
      ink[k] = Math.min(1.5, ink[k] + f);
    }
  }
  function step(dt, inkKeep) {
    /* swirl: put back the small curls the coarse grid smooths away */
    for (let y = 1; y <= gh; y++) for (let x = 1; x <= gw; x++) { const i = y * W + x; curl[i] = 0.5 * (v[i + 1] - v[i - 1] - u[i + W] + u[i - W]); }
    for (let y = 2; y < gh; y++) for (let x = 2; x < gw; x++) {
      const i = y * W + x, gx = Math.abs(curl[i + 1]) - Math.abs(curl[i - 1]), gy = Math.abs(curl[i + W]) - Math.abs(curl[i - W]), l = Math.sqrt(gx * gx + gy * gy) + 1e-4, c = curl[i] * 9 * dt;
      u[i] += gy / l * c; v[i] -= gx / l * c;
    }
    let t = u0; u0 = u; u = t; t = v0; v0 = v; v = t;
    /* carry() reads u and v as the flow, so hand it the previous field */
    const nu = u, nv = v; u = u0; v = v0;
    carry(nu, u0, dt, 0.985); carry(nv, v0, dt, 0.985);
    u = nu; v = nv; edges(u, 1); edges(v, 2);
    for (let y = 1; y <= gh; y++) for (let x = 1; x <= gw; x++) { const i = y * W + x; div[i] = -0.5 * (u[i + 1] - u[i - 1] + v[i + W] - v[i - W]); p[i] *= 0.8; }
    for (let k = 0; k < 9; k++) { for (let y = 1; y <= gh; y++) for (let x = 1; x <= gw; x++) { const i = y * W + x; p[i] = (div[i] + p[i - 1] + p[i + 1] + p[i - W] + p[i + W]) * 0.25; } edges(p, 0); }
    for (let y = 1; y <= gh; y++) for (let x = 1; x <= gw; x++) { const i = y * W + x; u[i] -= 0.5 * (p[i + 1] - p[i - 1]); v[i] -= 0.5 * (p[i + W] - p[i - W]); }
    edges(u, 1); edges(v, 2);
    /* move the ink through the flow */
    const kx = dt / sx, ky = dt / sy; let top = 0;
    t = ink0; ink0 = ink; ink = t;
    for (let y = 1; y < dh - 1; y++) {
      const gy = y * sy + 0.5, j = gy | 0, fy = gy - j, row = j * W;
      for (let x = 1; x < dw - 1; x++) {
        const gx = x * sx + 0.5, i = gx | 0, fx = gx - i, q = row + i;
        const uu = (u[q] * (1 - fx) + u[q + 1] * fx) * (1 - fy) + (u[q + W] * (1 - fx) + u[q + W + 1] * fx) * fy;
        const vv = (v[q] * (1 - fx) + v[q + 1] * fx) * (1 - fy) + (v[q + W] * (1 - fx) + v[q + W + 1] * fx) * fy;
        let bx = x - uu * kx, by = y - vv * ky;
        if (bx < 0) bx = 0; else if (bx > dw - 1.01) bx = dw - 1.01;
        if (by < 0) by = 0; else if (by > dh - 1.01) by = dh - 1.01;
        const ix = bx | 0, iy = by | 0, ax = bx - ix, ay = by - iy, k = iy * dw + ix;
        const d = inkKeep * ((ink0[k] * (1 - ax) + ink0[k + 1] * ax) * (1 - ay) + (ink0[k + dw] * (1 - ax) + ink0[k + dw + 1] * ax) * ay);
        ink[y * dw + x] = d < 0.004 ? 0 : d; if (d > top) top = d;
      }
    }
    return top;
  }
  /* Light the ink like black gloss: dark body, one bright side, a thin rim. */
  function shade(px) {
    for (let y = 1; y < dh - 1; y++) for (let x = 1; x < dw - 1; x++) {
      const k = y * dw + x, o = k * 4, d = ink[k];
      if (d < 0.012 && ink[k + 1] < 0.012 && ink[k + dw] < 0.012) { px[o + 3] = 0; continue; }
      const e = k > dw * 2 && k < dw * (dh - 2) ? dw : 0, gx = (ink[k + 1] - ink[k - 1] + ink[k + 2] - ink[k - 2]) * 0.42, gy = (ink[k + dw] - ink[k - dw] + ink[k + dw + e] - ink[k - dw - e]) * 0.42;
      let s = (gx * 0.62 + gy * 0.78) * 2.9; s = s < 0 ? -s * 0.28 : s; if (s > 1) s = 1;
      const g = s * s * (3 - 2 * s) * 205, body = d > 0.55 ? 0.9 : d * 1.64, a = body > s ? body : s;
      px[o] = px[o + 1] = px[o + 2] = g / (a > 0.05 ? a : 0.05) > 255 ? 255 : g / (a > 0.05 ? a : 0.05); px[o + 3] = a * 255;
    }
  }
  const clear = () => { u.fill(0); v.fill(0); ink.fill(0); p.fill(0); };
  return { push, burst, pour, step, shade, clear, _ink: () => ink };
}

/* ---------- wiring ---------- */
export function createFx({ doc, win }) {
  const root = doc.documentElement, body = doc.body;
  const mq = q => { try { return win.matchMedia(q).matches; } catch (e) { return false; } };
  const reduced = () => mq('(prefers-reduced-motion: reduce)');
  const on = () => !reduced() && !root.classList.contains('ns-lite');
  const fine = () => mq('(hover:hover) and (pointer:fine)');
  const covered = () => !!doc.querySelector('.modal-backdrop,.confirm-backdrop,.launch-moment,.nscount,.wn-backdrop,.nstour,.nsx-scrim.open');
  const gated = () => root.classList.contains('northstar-gated');
  const make = (cls, tag = 'div') => { const el = doc.createElement(tag); el.className = cls; el.setAttribute('aria-hidden', 'true'); return el; };

  /* one loop for everything; each job returns true while it still has something to do */
  const jobs = new Map(); let raf = 0, last = 0;
  /* Slow computer? Extras leave one at a time: 1 the light and half the ink rate, 2 ink and edge light, 3 tilt and ring.
     Judged on real frame times while something moves, and remembered for this visit. */
  const pace = { ms: 16, n: 0, tier: 0 };
  function setTier(t) { pace.tier = t; pace.n = 0; pace.ms = 20; root.classList.toggle('nsfx-t1', t > 0); root.classList.toggle('nsfx-t2', t > 1); root.classList.toggle('nsfx-t3', t > 2); if (t > 0) ink.level = 1; if (t > 1) { ink.off = true; jobs.delete('ink'); inkWipe(); } try { win.sessionStorage.setItem('northstar-fx-tier', String(t)); } catch (e) { /* private mode */ } }
  function judge(ms) { if (ms > 250) return; pace.ms = pace.ms * 0.94 + ms * 0.09; if (++pace.n > (pace.ms > 52 ? 14 : 40) && pace.ms > 34 && pace.tier < 3) setTier(Math.min(3, pace.tier + (pace.ms > 70 ? 2 : 1))); }
  let chained = false;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016); if (chained) judge(now - last); last = now; raf = 0;
    for (const [k, job] of jobs) { let more = false; try { more = job(dt, now); } catch (e) { more = false; } if (!more) jobs.delete(k); }
    chained = jobs.size > 0; if (chained && !doc.hidden) raf = win.requestAnimationFrame(frame);
  }
  function run(name, job) { jobs.set(name, job); if (!raf && !doc.hidden) { last = win.performance.now(); chained = false; raf = win.requestAnimationFrame(frame); } }
  const ease = (a, b, dt, speed) => a + (b - a) * (1 - Math.exp(-dt * speed));

  /* ---- live ink ---- */
  const ink = { canvas: null, ctx: null, sim: null, img: null, carry: 0, cost: 0, frames: 0, level: 0, quiet: 0, off: false };
  function inkSetup() {
    if (ink.off) return false;
    const w = win.innerWidth, h = win.innerHeight, key = w + 'x' + h + ':' + ink.level;
    if (!ink.canvas) { ink.canvas = make('nsfx-ink', 'canvas'); }
    const host = gated() ? doc.getElementById('loginGate') || body : body;
    if (ink.canvas.parentNode !== host) host.insertBefore(ink.canvas, host.firstChild);
    if (ink.key === key) return true;
    const dw = Math.round(clamp(w / (ink.level ? 8 : 4.2), 90, 460)), dh = Math.max(50, Math.round(dw * h / w)), gw = Math.round(clamp(w / 15, 30, 132)), gh = Math.max(20, Math.round(gw * h / w));
    ink.ctx = ink.canvas.getContext('2d'); if (!ink.ctx) { ink.off = true; return false; }
    ink.canvas.width = dw; ink.canvas.height = dh; ink.sim = createFluid(gw, gh, dw, dh); ink.img = ink.ctx.createImageData(dw, dh); ink.gw = gw; ink.dw = dw; ink.key = key;
    return true;
  }
  function inkJob(dt, now) {
    if (!on() || covered()) { inkWipe(); return false; }
    ink.carry += dt; if (ink.carry < (ink.level ? 0.058 : 0.03)) return true; /* about 30 steps a second is plenty for ink */
    const step = Math.min(0.06, ink.carry); ink.carry = 0;
    const t0 = win.performance.now(), idle = now - ink.quiet > 1400;
    const top = ink.sim.step(step, idle ? 0.965 : 0.988);
    ink.sim.shade(ink.img.data); ink.ctx.putImageData(ink.img, 0, 0);
    ink.cost = ink.cost * 0.9 + (win.performance.now() - t0) * 0.1; ink.frames++;
    /* a slow computer gets coarser ink first, then none */
    if (ink.frames > 30 && ink.cost > 15) { ink.frames = 0; ink.cost = 0; if (ink.level) { ink.off = true; inkWipe(); return false; } ink.level = 1; inkSetup(); }
    if (top < 0.03) { inkWipe(); return false; }
    return true;
  }
  function inkWipe() { if (ink.sim) ink.sim.clear(); if (ink.ctx) ink.ctx.clearRect(0, 0, ink.canvas.width, ink.canvas.height); }
  function stir(x, y, dx, dy) {
    if (!inkSetup()) return;
    const w = win.innerWidth, h = win.innerHeight, dist = Math.hypot(dx, dy); if (dist < 1) return;
    const steps = Math.min(6, Math.ceil(dist / 14)), k = ink.gw / w * 22, cap = 60, r = ink.dw / 58;
    for (let i = 0; i < steps; i++) {
      const f = i / steps, px = (x - dx * f) / w, py = (y - dy * f) / h;
      ink.sim.push(px, py, clamp(dx * k, -cap, cap) / steps, clamp(dy * k, -cap, cap) / steps, 2);
      ink.sim.pour(px, py, Math.min(0.5, 0.1 + dist / 90), r * (0.7 + Math.min(0.9, dist / 70)));
    }
    ink.quiet = win.performance.now(); run('ink', inkJob);
  }
  function drop(x, y, size = 1) {
    if (!on() || covered() || !inkSetup()) return;
    const px = x / win.innerWidth, py = y / win.innerHeight;
    ink.sim.pour(px, py, 1.2, ink.dw / 46 * size); ink.sim.burst(px, py, 34 * size, (x * 13 + y * 7) % 6);
    ink.quiet = win.performance.now(); run('ink', inkJob);
  }
  function ripple(x, y) {
    if (!on() || covered()) return;
    const r = make('nsfx-ripple'); r.style.left = x + 'px'; r.style.top = y + 'px'; (gated() ? doc.getElementById('loginGate') || body : body).appendChild(r);
    const a = r.animate([{ transform: 'translate(-50%,-50%) scale(.06)', opacity: .8 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 0 }], { duration: 900, easing: 'cubic-bezier(.16,1,.3,1)' });
    a.onfinish = a.oncancel = () => r.remove();
  }

  /* ---- mouse ---- */
  const m = { x: -999, y: -999, lx: -999, ly: -999, rx: -999, ry: -999, rs: 1, seen: false };
  let light = null, ring = null, edge = null;
  let button = null, card = null, dockNear = false;
  const leaving = new Set();
  const CARD = '.account-card,.goal-card,.purchase-tile,.purchase-card,.ns-lead,.purchase-summary>div,.account-balance-tile,.ns-goal-orbit,.panel,.ns-graph,.budget-row,.stock-list-panel';
  const TILT = '.account-card,.goal-card,.purchase-tile,.purchase-card,.ns-lead,.purchase-summary>div,.account-balance-tile,.ns-goal-orbit';
  const HOT = 'a,button,summary,select,label[for],[role="button"],[data-action],.stock-row';
  const TYPE = 'input,textarea,select,[contenteditable="true"]';

  try { const t = Number(win.sessionStorage.getItem('northstar-fx-tier')); if (t > 0 && t < 4) setTier(t); } catch (e) { /* private mode */ }
  function parts() {
    if (light) return;
    light = make('nsfx-light'); ring = make('nsfx-ring'); edge = make('nsfx-edge'); edge.innerHTML = '<i></i><b></b>';
    body.append(light, ring, edge);
  }
  function lightJob(dt) {
    if (m.lx < -900) { m.lx = m.x; m.ly = m.y; m.rx = m.x; m.ry = m.y; }
    m.lx = ease(m.lx, m.x, dt, 7); m.ly = ease(m.ly, m.y, dt, 7); m.rx = ease(m.rx, m.x, dt, 24); m.ry = ease(m.ry, m.y, dt, 24); m.rs = ease(m.rs, m.hot ? 1.75 : m.down ? .7 : 1, dt, 16);
    light.style.transform = `translate3d(${m.lx.toFixed(1)}px,${m.ly.toFixed(1)}px,0)`;
    ring.style.transform = `translate3d(${m.rx.toFixed(1)}px,${m.ry.toFixed(1)}px,0) scale(${m.rs.toFixed(3)})`;
    return Math.abs(m.lx - m.x) + Math.abs(m.ly - m.y) > 0.6 || Math.abs(m.rs - (m.hot ? 1.75 : m.down ? .7 : 1)) > 0.01;
  }
  /* springs for buttons and cards: {el, x, y, vx, vy, tx, ty, paint} */
  function springJob(s) {
    return dt => {
      if (!s.el.isConnected) { leaving.delete(s); return false; }
      const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n;
      for (let i = 0; i < n; i++) { s.vx += (-s.k * (s.x - s.tx) - s.c * s.vx) * h; s.vy += (-s.k * (s.y - s.ty) - s.c * s.vy) * h; s.x += s.vx * h; s.y += s.vy * h; }
      const still = Math.abs(s.x - s.tx) + Math.abs(s.y - s.ty) < 0.02 && Math.abs(s.vx) + Math.abs(s.vy) < 0.05;
      if (still && !s.tx && !s.ty) { s.reset(); return false; }
      s.paint(); return !still;
    };
  }
  let ids = 0;
  const spring = (el, k, c, paint, reset) => { const s = { el, id: 'spring' + (++ids), k, c, x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0 }; s.paint = () => paint(s); s.reset = () => reset(s); s.go = (x, y) => { s.tx = x; s.ty = y; run(s.id, springJob(s)); }; return s; };
  function overButton(el, e) {
    if (button && button.el !== el) { button.go(0, 0); button = null; }
    if (!el) return;
    if (!button) button = spring(el, 230, 15, s => { el.style.translate = `${s.x.toFixed(2)}px ${s.y.toFixed(2)}px`; }, () => { el.style.translate = ''; });
    const r = el.getBoundingClientRect(), l = leanFor(e.clientX - (r.left + r.width / 2 - button.x), e.clientY - (r.top + r.height / 2 - button.y), r.width, r.height);
    button.go(l.x, l.y);
  }
  function measure(el) { const t = el.style.transform; el.style.transform = 'none'; const r = el.getBoundingClientRect(); el.style.transform = t; return r; }
  function overCard(el, e) {
    if (card && card.el !== el) { card.sp && card.sp.go(0, 0); card = null; edge.classList.remove('show'); }
    if (!el) return;
    if (!card) {
      const tilts = pace.tier < 3 && el.matches(TILT); card = { el, r: measure(el), sp: null };
      if (tilts) card.sp = spring(el, 150, 17, s => { const t = `perspective(1100px) rotateX(${s.x.toFixed(3)}deg) rotateY(${s.y.toFixed(3)}deg)`; el.style.transform = t; if (card && card.el === el) edge.style.transform = t; }, () => { el.style.transform = ''; });
      const r = card.r; edge.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;border-radius:${win.getComputedStyle(el).borderRadius}`; edge.classList.add('show');
    }
    const r = card.r, px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
    edge.style.setProperty('--mx', (px * 100).toFixed(1) + '%'); edge.style.setProperty('--my', (py * 100).toFixed(1) + '%');
    if (card.sp) { const t = tiltFor(px, py, r.width); card.sp.go(t.x, t.y); }
  }
  const dockState = new Map();
  function dockJob(dt) {
    let busy = false;
    for (const [icon, s] of dockState) {
      if (!icon.isConnected) { dockState.delete(icon); continue; }
      const want = dockNear ? dockScale(m.x - s.cx) : 1; s.v = ease(s.v, want, dt, 18);
      if (Math.abs(s.v - want) > 0.003) busy = true; else s.v = want;
      if (s.v === 1) icon.style.cssText = ''; else icon.style.cssText = `scale:${s.v.toFixed(3)};translate:0 ${(-(s.v - 1) * 8).toFixed(2)}px`;
    }
    return busy;
  }
  function overDock(inside) {
    if (inside && !dockNear) { dockState.clear(); doc.querySelectorAll('#mobileDock .dock-item .dock-icon').forEach(i => { const r = i.parentElement.getBoundingClientRect(); if (r.width) dockState.set(i, { cx: r.left + r.width / 2, v: 1 }); }); }
    if (inside || dockNear) { dockNear = inside; run('dock', dockJob); }
  }
  function release() { if (button) { button.go(0, 0); button = null; } if (card) { card.sp && card.sp.go(0, 0); card = null; } if (edge) edge.classList.remove('show'); overDock(false); }

  /* ---- chart read-out: hover (or touch) a bar chart to see that month ---- */
  let tip = null, tipPlot = null;
  function hideTip() { if (!tipPlot) return; tipPlot.classList.remove('nsfx-scrub'); tipPlot.querySelectorAll('.nsfx-on').forEach(c => c.classList.remove('nsfx-on')); tipPlot = null; tip.classList.remove('show'); }
  function scrub(e) {
    const plot = e.target.closest && e.target.closest('.ns-flow-plot'); if (!plot) return hideTip();
    const cols = plot.querySelectorAll('.ns-flow-column'), box = plot.closest('.ns-graph,.ns-mini-chart'), table = box && box.querySelector('table'); if (!cols.length || !table) return hideTip();
    const rows = table.querySelectorAll('tbody tr'), r = plot.getBoundingClientRect(), i = columnAt(e.clientX, r.left, r.width, cols.length); if (!rows[i]) return hideTip();
    if (!tip) { tip = make('nsfx-tip'); body.appendChild(tip); }
    if (tipPlot && tipPlot !== plot) hideTip();
    if (tipPlot !== plot || tip._i !== i) {
      tipPlot = plot; tip._i = i; plot.classList.add('nsfx-scrub'); cols.forEach((c, k) => c.classList.toggle('nsfx-on', k === i));
      const heads = [...table.querySelectorAll('thead th')].slice(1).map(h => h.textContent.trim()), cells = [...rows[i].querySelectorAll('td')].map(c => c.textContent.trim());
      tip.replaceChildren(); const t = doc.createElement('strong'); t.textContent = rows[i].querySelector('th').textContent.trim(); tip.appendChild(t);
      cells.forEach((c, k) => { const line = doc.createElement('span'), a = doc.createElement('em'), b = doc.createElement('b'); a.textContent = heads[k] || ''; b.textContent = c; line.append(a, b); tip.appendChild(line); });
    }
    const c = cols[i].getBoundingClientRect(), tw = tip.offsetWidth, x = clamp(c.left + c.width / 2 - tw / 2, 10, win.innerWidth - tw - 10);
    tip.style.transform = `translate3d(${x.toFixed(0)}px,${Math.max(8, r.top - tip.offsetHeight - 10).toFixed(0)}px,0)`; tip.classList.add('show');
  }

  /* ---- events ---- */
  let lastPress = { x: 0, y: 0, t: -1e9 }, pending = null;
  function onMove(e) {
    if (e.pointerType === 'touch') return;
    const dx = m.seen ? e.clientX - m.x : 0, dy = m.seen ? e.clientY - m.y : 0; m.x = e.clientX; m.y = e.clientY; m.seen = true;
    if (pending) { pending.dx += dx; pending.dy += dy; pending.e = e; return; }
    pending = { dx, dy, e };
    win.requestAnimationFrame(() => { const p = pending; pending = null; if (p) try { moved(p); } catch (err) { /* decoration never breaks the page */ } });
  }
  function moved({ dx, dy, e }) {
    const t = e.target && e.target.closest ? e.target : null;
    scrub(e);
    if (!on() || !fine()) { root.classList.remove('nsfx-mouse'); return; }
    parts(); root.classList.add('nsfx-mouse');
    const typing = !!(t && t.closest(TYPE)); m.hot = !!(t && !typing && t.closest(HOT)); ring.classList.toggle('hide', typing);
    run('light', lightJob);
    if (covered()) { overButton(t && t.closest('.primary-btn'), e); overCard(null); return; }
    stir(e.clientX, e.clientY, dx, dy);
    overButton(t && t.closest('.primary-btn,.login-google,#gateSignIn'), e);
    overDock(!!(t && t.closest('#mobileDock')));
    if (!gated()) overCard(t && t.closest(CARD), e);
  }
  function onDown(e) {
    lastPress = { x: e.clientX, y: e.clientY, t: win.performance.now() }; m.down = true; if (ring && m.seen) run('light', lightJob);
    if (e.pointerType === 'touch') scrub(e);
    if (e.button) return;
    const typing = e.target.closest && e.target.closest(TYPE); if (typing) return;
    ripple(e.clientX, e.clientY); if (fine()) drop(e.clientX, e.clientY, 1);
  }
  doc.addEventListener('pointermove', onMove, { passive: true });
  doc.addEventListener('pointerdown', onDown, { passive: true, capture: true });
  for (const ev of ['pointerup', 'pointercancel']) doc.addEventListener(ev, e => { m.down = false; if (ring && m.seen) run('light', lightJob); if (e.pointerType === 'touch') win.setTimeout(hideTip, 1600); }, { passive: true });
  root.addEventListener('pointerleave', () => { root.classList.remove('nsfx-mouse'); m.seen = false; m.lx = -999; release(); hideTip(); });
  win.addEventListener('scroll', () => { hideTip(); if (card) { card.sp && card.sp.go(0, 0); card = null; edge.classList.remove('show'); } }, { passive: true });
  win.addEventListener('resize', () => { release(); hideTip(); });
  doc.addEventListener('visibilitychange', () => { if (!doc.hidden && jobs.size && !raf) { last = win.performance.now(); raf = win.requestAnimationFrame(frame); } });

  /* ---- ink-drop page change ---- */
  /* Returns true when it took over the change. `change` swaps the page. */
  function dropPage(change) {
    const press = win.performance.now() - lastPress.t < 900 ? lastPress : null;
    if (!on() || !press || !doc.startViewTransition || !doc.getElementById('content')) return false;
    const { x, y } = press, R = dropRadius(x, y, win.innerWidth, win.innerHeight) + 60; let front = null;
    release(); hideTip(); root.classList.add('ns-drop');
    try {
      const was = doc.getElementById('content').getBoundingClientRect(); let ox = 0, oy = 0;
      const t = doc.startViewTransition(() => {
        change(); win.scrollTo(0, 0);
        const r = doc.getElementById('content').getBoundingClientRect(); ox = x - was.left; oy = y - was.top;
        root.style.setProperty('--old-y', (was.top - r.top).toFixed(0) + 'px');
        root.style.setProperty('--drop-x', (x - r.left).toFixed(0) + 'px'); root.style.setProperty('--drop-y', (y - r.top).toFixed(0) + 'px'); root.style.setProperty('--drop-r', R + 'px');
        front = make('nsfx-front'); front.style.left = x + 'px'; front.style.top = y + 'px'; root.style.setProperty('--drop-s', (R / 300).toFixed(3)); body.appendChild(front);
      });
      const done = () => { if (front) front.remove(); if (dropPage.last === t) root.classList.remove('ns-drop'); };
      dropPage.last = t; t.finished.then(done, done); 
      /* the old page is eaten away from the same point: the same circle, turned inside out */
      t.ready.then(() => {
        const hole = q => `path(evenodd, "M -9999 -9999 H 99999 V 99999 H -9999 Z M ${(ox - q).toFixed(1)} ${oy.toFixed(1)} a ${q} ${q} 0 1 0 ${q * 2} 0 a ${q} ${q} 0 1 0 ${-q * 2} 0 Z")`;
        root.animate({ clipPath: [hole(1), hole(R)] }, { duration: 620, easing: 'cubic-bezier(.45,.05,.2,1)', fill: 'both', pseudoElement: '::view-transition-old(nspage)' });
      }).catch(() => {}); t.updateCallbackDone.catch(() => {});
      return true;
    } catch (e) { root.classList.remove('ns-drop'); return false; }
  }

  /* ---- rolling digits: each number spins like a reel, then becomes plain text again ---- */
  function rollNumber(el) {
    if (!el || !on() || !el.animate) return false;
    const text = el.textContent, digits = text.replace(/\D/g, '').length; if (!digits || el._rolling) return false;
    el._rolling = true; el.setAttribute('aria-label', text); el.textContent = '';
    const holder = doc.createElement('span'); holder.className = 'nsfx-roll'; holder.setAttribute('aria-hidden', 'true'); let i = 0, end = 0;
    for (const ch of text) {
      const s = doc.createElement('span');
      if (/\d/.test(ch)) {
        const turns = 1 + (i % 2), n = turns * 10 + Number(ch), col = doc.createElement('span'); s.className = 'nsfx-reel'; col.className = 'nsfx-strip';
        for (let k = 0; k <= n; k++) { const d = doc.createElement('i'); d.textContent = k % 10; col.appendChild(d); }
        const size = doc.createElement('u'); size.textContent = ch; s.append(size, col);
        const dur = 850 + i * 95; end = Math.max(end, dur);
        col.animate([{ transform: 'translateY(0)' }, { transform: `translateY(${-n / (n + 1) * 100}%)` }], { duration: dur, easing: 'cubic-bezier(.12,.86,.2,1)', fill: 'both' }); i++;
      } else { s.textContent = ch; s.className = 'nsfx-mark'; }
      holder.appendChild(s);
    }
    el.appendChild(holder);
    win.setTimeout(() => { el._rolling = false; if (el.contains(holder)) { el.textContent = text; el.removeAttribute('aria-label'); } }, end + 60);
    return true;
  }

  /* ---- headline letters drift in and settle ---- */
  function settleTitle(h) {
    if (!h || !on() || !h.animate || h.children.length) return;
    const text = h.textContent; if (!text || text.length > 26) return;
    h.setAttribute('aria-label', text); h.textContent = '';
    [...text].forEach((ch, i) => { const s = doc.createElement('span'); s.className = 'nsfx-ch'; s.setAttribute('aria-hidden', 'true'); s.textContent = ch; h.appendChild(s);
      s.animate([{ opacity: 0, transform: `translateY(${0.55 + (i % 3) * 0.12}em) rotate(${(i % 2 ? 1 : -1) * 7}deg)` }, { opacity: 1, transform: 'none' }], { duration: 620, delay: 60 + i * 24, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' }); });
    win.setTimeout(() => { if (h.isConnected && h.textContent === text) { h.textContent = text; h.removeAttribute('aria-label'); } }, 760 + text.length * 24);
  }
  /* rings and the donut draw themselves around */
  function drawRings(scope) {
    if (!on()) return;
    scope.querySelectorAll('.ns-goal-ring circle:last-of-type,.ns-donut g circle').forEach((c, i) => { if (!c.animate) return; const d = c.getAttribute('stroke-dasharray'); c.animate([{ strokeDasharray: '0 100' }, { strokeDasharray: d }], { duration: 1100, delay: 120 + (i % 8) * 70, easing: 'cubic-bezier(.3,.8,.2,1)', fill: 'backwards' }); });
  }

  /* ---- goal reached: stars fly out, find each other, and become the north star ---- */
  function constellation(host) {
    if (!on()) return false;
    const c = make('nsfx-stars', 'canvas'), g = c.getContext('2d'); if (!g) return false;
    const w = win.innerWidth, h = win.innerHeight, d = Math.min(1.25, win.devicePixelRatio || 1), cx = w / 2, cy = h * 0.36, S = Math.min(w * 0.38, h * 0.29);
    c.width = w * d; c.height = h * d; g.setTransform(d, 0, 0, d, 0, 0); host.insertBefore(c, host.firstChild);
    const shape = Array.from({ length: 8 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 4, r = i % 2 ? S * 0.2 : S * (i === 0 ? 1.08 : i === 4 ? 0.9 : 0.72); return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
    const dust = Array.from({ length: 90 }, (_, i) => { const a = i * 2.39996, r = Math.sqrt(i / 90) * Math.hypot(w, h) * 0.56; return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, s: 0.6 + (i * 7 % 10) / 7, p: i }; });
    const t0 = win.performance.now(), out = t => 1 - Math.pow(1 - clamp(t, 0, 1), 4);
    let lastDraw = 0;
    run('stars', (dt, now) => {
      if (!c.isConnected) return false; if (now - lastDraw < 28) return true; lastDraw = now;
      const t = (now - t0) / 1000, fade = 1 - clamp((t - 3) / 0.8, 0, 1); g.clearRect(0, 0, w, h); g.fillStyle = '#fff'; g.strokeStyle = '#fff';
      for (const s of dust) { const e = out(t / 1.5 - s.p / 400), k = 1 + t * 0.02; g.globalAlpha = fade * e * (0.35 + 0.4 * Math.sin(t * 3 + s.p)); if (g.globalAlpha <= 0) continue; const x = cx + (s.x - cx) * e * k, y = cy + (s.y - cy) * e * k; g.fillRect(x, y, s.s, s.s); }
      const e = out(t / 0.9); const pts = shape.map((q, i) => { const spin = (1 - e) * 2.4 + i * 0, a = Math.cos(spin), b = Math.sin(spin), x = (q[0] - cx) * e, y = (q[1] - cy) * e; return [cx + x * a - y * b, cy + x * b + y * a]; });
      const trace = clamp((t - 0.75) / 0.8, 0, 1) * 8; g.lineWidth = 1.2; g.globalAlpha = fade * 0.8; g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
      for (let i = 0; i < Math.floor(trace); i++) g.lineTo(pts[(i + 1) % 8][0], pts[(i + 1) % 8][1]);
      if (trace < 8) { const i = Math.floor(trace), f = trace - i; g.lineTo(pts[i][0] + (pts[(i + 1) % 8][0] - pts[i][0]) * f, pts[i][1] + (pts[(i + 1) % 8][1] - pts[i][1]) * f); } g.stroke();
      const lit = out((t - 1.5) / 0.7);
      if (lit > 0) { g.globalAlpha = fade * lit * 0.12; g.fill(); g.globalAlpha = fade * lit * 0.35; g.beginPath(); for (let i = 1; i < 8; i += 2) { g.moveTo(cx, cy); g.lineTo(pts[i][0], pts[i][1]); } for (let i = 0; i < 8; i += 2) { g.moveTo(cx, cy); g.lineTo(pts[i][0], pts[i][1]); } g.stroke();
        const pulse = clamp((t - 1.5) / 1.1, 0, 1); if (pulse < 1) { g.globalAlpha = fade * (1 - pulse) * 0.7; g.beginPath(); g.arc(cx, cy, S * (0.2 + pulse * 2.2), 0, 6.2832); g.stroke(); } }
      pts.forEach((q, i) => { const r = (i % 2 ? 1.8 : 3.2) * (1 + (lit > 0 ? 0.6 * Math.sin(lit * Math.PI) : 0)); g.globalAlpha = fade; g.beginPath(); g.arc(q[0], q[1], r, 0, 6.2832); g.fill(); g.globalAlpha = fade * 0.16; g.beginPath(); g.arc(q[0], q[1], r * 3.6, 0, 6.2832); g.fill(); });
      return t < 3.9;
    });
    return true;
  }

  /* When a page opens: letters, rings, and (on Overview) the rolling balance. */
  function pageOpened(content) {
    try { settleTitle(content.querySelector('h1')); drawRings(content); if (content.dataset.page === 'Overview') return rollNumber(content.querySelector('.ns-lead-value')); } catch (e) { /* decoration only */ }
    return false;
  }
  return { on, _pace: pace, dropPage, pageOpened, rollNumber, constellation, drop, _jobs: jobs, _ink: ink, _mouse: m };
}
