/* ─────────────────────────────────────────────────────────────
   Stick figures · character interactions
   One small cast, six ways to bring a character to life: physics you
   can throw, strings you pull, a walk that plants its feet, moods that
   react to you, a figure that pushes a progress bar and a crowd that
   does the wave. Shared: a skeleton (forward kinematics), a two-bone
   IK solver, a Verlet body and one drawing routine.
   ───────────────────────────────────────────────────────────── */
(function () {
  const { add, css, loop, clamp, lerp, rand } = IX;
  const INK = '#141414', CARD = '#FBFAF7', PAPER = '#F3F2EE', PAPER2 = '#E9E7E1', LINE = '#D9D6CE', MUTED = '#8a867d', ACCENT = '#E8462B', HL = '#F4D35E';
  const BLUE = '#3D6FD9', GREEN = '#2E9E6B';
  const SEC = 'sticks';
  const FONT = "'Karla', sans-serif";
  const TAU = Math.PI * 2;

  IX.sections[SEC] = {
    title: 'Stick figures',
    intro: 'A small cast of stick figures, each showing one way to bring a character to life: a body you can throw, strings you pull, a walk that plants its feet, moods that react to you, a figure that pushes the progress bar and a crowd that does the wave.',
    tags: ['Canvas 2D', 'Verlet physics', 'Inverse kinematics', 'Procedural animation'],
  };

  const E = {
    out3: (t) => 1 - Math.pow(1 - t, 3),
    io3: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    back: (t, s = 1.70158) => 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2),
    smooth: (t) => t * t * (3 - 2 * t),
  };
  const sat = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
  const font = (px, wt = 400) => `${wt} ${px}px ${FONT}`;
  const P2 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];

  function idler(s, ms = 3000) {
    let last = -1e9;
    const poke = () => (last = performance.now());
    ['pointerdown', 'pointermove', 'wheel', 'keydown', 'touchstart'].forEach((ev) => s.addEventListener(ev, poke, { passive: true }));
    return { poke, idle: (t = ms) => performance.now() - last > t };
  }
  /* pointer with a real velocity (px/s), relative to the canvas */
  function track(el) {
    const p = { x: 0, y: 0, vx: 0, vy: 0, in: false, down: false, t: 0 };
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, now = performance.now();
      if (p.in && p.t) { const dt = Math.max(8, now - p.t) / 1000; p.vx = lerp(p.vx, (x - p.x) / dt, 0.5); p.vy = lerp(p.vy, (y - p.y) / dt, 0.5); }
      p.x = x; p.y = y; p.t = now; p.in = true;
    });
    el.addEventListener('pointerleave', () => { p.in = false; p.down = false; p.t = 0; });
    el.addEventListener('pointerdown', (e) => { const r = el.getBoundingClientRect(); p.x = e.clientX - r.left; p.y = e.clientY - r.top; p.in = true; p.down = true; });
    window.addEventListener('pointerup', () => (p.down = false));
    return { p, decay(dt) { p.vx *= Math.exp(-dt * 6); p.vy *= Math.exp(-dt * 6); } };
  }

  /* bone lengths in units of L (torso = 1) */
  const B = { torso: 1, neck: 0.14, head: 0.2, ua: 0.5, fa: 0.46, th: 0.56, sh: 0.56 };
  const dirOf = (a) => [Math.sin(a), Math.cos(a)]; // angle from straight down, positive swings toward +x

  /* forward kinematics. Arm angles are relative to the torso, legs are absolute.
     p: { x, y (pelvis), t (torso lean), h (head tilt), a1, a2, b1, b2 (back/front arm), l1, l2, r1, r2 (back/front leg) } */
  function fk(p, L) {
    const pel = [p.x, p.y];
    const neck = [pel[0] + Math.sin(p.t) * L, pel[1] - Math.cos(p.t) * L];
    const hd = (B.neck + B.head) * L, ha = p.t + (p.h || 0);
    const head = [neck[0] + Math.sin(ha) * hd, neck[1] - Math.cos(ha) * hd];
    const sh = P2(neck, pel, 0.12);
    const limb = (root, a, b, l1, l2) => { const d1 = dirOf(a), e = [root[0] + d1[0] * l1 * L, root[1] + d1[1] * l1 * L], d2 = dirOf(a + b); return [e, [e[0] + d2[0] * l2 * L, e[1] + d2[1] * l2 * L]]; };
    const [eL, hL] = limb(sh, p.t + p.a1, p.a2, B.ua, B.fa), [eR, hR] = limb(sh, p.t + p.b1, p.b2, B.ua, B.fa);
    const [kL, fL] = limb(pel, p.l1, p.l2, B.th, B.sh), [kR, fR] = limb(pel, p.r1, p.r2, B.th, B.sh);
    return { head, neck, sh, pel, eL, hL, eR, hR, kL, fL, kR, fR };
  }
  /* two-bone IK: the middle joint for a root → target chain; bend = +1 puts it on the +x side when the chain points down */
  function ik2(root, target, l1, l2, bend) {
    const dx = target[0] - root[0], dy = target[1] - root[1];
    const d = clamp(Math.hypot(dx, dy), Math.abs(l1 - l2) + 1e-3, l1 + l2 - 1e-3);
    const a = Math.atan2(dy, dx), b = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
    const ang = a - bend * b;
    return [[root[0] + Math.cos(ang) * l1, root[1] + Math.sin(ang) * l1], [root[0] + Math.cos(a) * d, root[1] + Math.sin(a) * d]];
  }
  /* the one drawing routine: J = joints, face = +1/-1 (which way the eye looks) or 0 for front view */
  function drawFig(x, J, L, o = {}) {
    const lw = o.lw || Math.max(1.8, L * 0.075), col = o.col || INK;
    x.strokeStyle = col; x.lineWidth = lw; x.lineCap = 'round'; x.lineJoin = 'round';
    x.beginPath();
    x.moveTo(J.fL[0], J.fL[1]); x.lineTo(J.kL[0], J.kL[1]); x.lineTo(J.pel[0], J.pel[1]); x.lineTo(J.kR[0], J.kR[1]); x.lineTo(J.fR[0], J.fR[1]);
    x.moveTo(J.pel[0], J.pel[1]); x.lineTo(J.neck[0], J.neck[1]);
    x.moveTo(J.hL[0], J.hL[1]); x.lineTo(J.eL[0], J.eL[1]); x.lineTo(J.sh[0], J.sh[1]); x.lineTo(J.eR[0], J.eR[1]); x.lineTo(J.hR[0], J.hR[1]);
    x.stroke();
    const r = B.head * L;
    x.fillStyle = o.fill || CARD; x.beginPath(); x.arc(J.head[0], J.head[1], r, 0, TAU); x.fill(); x.stroke();
    // face: one eye dot (and a mouth when asked), turned with the head
    const ux = J.head[0] - J.neck[0], uy = J.head[1] - J.neck[1], ul = Math.hypot(ux, uy) || 1, up = [ux / ul, uy / ul], rt = [-up[1], up[0]];
    const f = o.face == null ? 1 : o.face, look = o.look || [0, 0];
    if (o.eyes !== false) {
      x.fillStyle = col;
      const ex = (off) => [J.head[0] + rt[0] * (f * r * 0.42 + off * r) + up[0] * r * 0.12 + look[0] * r * 0.18, J.head[1] + rt[1] * (f * r * 0.42 + off * r) + up[1] * r * 0.12 + look[1] * r * 0.18];
      const pts = f === 0 ? [ex(-0.3), ex(0.3)] : [ex(0)];
      pts.forEach((p) => { if (o.closed) { x.lineWidth = Math.max(1, lw * 0.55); x.beginPath(); x.moveTo(p[0] - r * 0.14, p[1]); x.lineTo(p[0] + r * 0.14, p[1]); x.stroke(); x.lineWidth = lw; } else { x.beginPath(); x.arc(p[0], p[1], Math.max(1.2, r * 0.13), 0, TAU); x.fill(); } });
      if (o.mouth) {
        const m = [J.head[0] + rt[0] * f * r * 0.3 - up[0] * r * 0.38, J.head[1] + rt[1] * f * r * 0.3 - up[1] * r * 0.38];
        x.lineWidth = Math.max(1, lw * 0.5); x.beginPath();
        if (o.mouth === 'o') x.arc(m[0], m[1], r * 0.14, 0, TAU);
        else { const k = o.mouth === 'smile' ? 1 : -1; x.moveTo(m[0] - r * 0.22, m[1] - k * r * 0.05); x.quadraticCurveTo(m[0], m[1] + k * r * 0.18, m[0] + r * 0.22, m[1] - k * r * 0.05); }
        x.stroke(); x.lineWidth = lw;
      }
    }
  }

  /* Verlet body: points carry their previous position; sticks keep lengths, 'min' keeps a minimum gap, 'rope' only pulls */
  const NAMES = ['head', 'neck', 'pel', 'eL', 'hL', 'eR', 'hR', 'kL', 'fL', 'kR', 'fR'];
  function body(J, L) {
    const pts = NAMES.map((n) => ({ n, x: J[n][0], y: J[n][1], px: J[n][0], py: J[n][1], pin: false }));
    const I = Object.fromEntries(NAMES.map((n, i) => [n, i]));
    const d = (a, b) => Math.hypot(pts[I[a]].x - pts[I[b]].x, pts[I[a]].y - pts[I[b]].y);
    const S = [['head', 'neck'], ['neck', 'pel'], ['neck', 'eL'], ['eL', 'hL'], ['neck', 'eR'], ['eR', 'hR'], ['pel', 'kL'], ['kL', 'fL'], ['pel', 'kR'], ['kR', 'fR'], ['head', 'pel']].map(([a, b]) => ({ a: I[a], b: I[b], len: d(a, b), k: 'stick' }));
    [['kL', 'kR', 0.22], ['hL', 'neck', 0.32], ['hR', 'neck', 0.32], ['fL', 'pel', 0.55], ['fR', 'pel', 0.55], ['head', 'kL', 0.9], ['head', 'kR', 0.9], ['eL', 'pel', 0.4], ['eR', 'pel', 0.4]].forEach(([a, b, m]) => S.push({ a: I[a], b: I[b], len: m * L, k: 'min' }));
    return { pts, I, S, L };
  }
  function bodyJ(bd) { const g = (n) => [bd.pts[bd.I[n]].x, bd.pts[bd.I[n]].y], J = {}; NAMES.forEach((n) => (J[n] = g(n))); J.sh = P2(J.neck, J.pel, 0.12); return J; }
  function relax(c, p, q) {
    const dx = q.x - p.x, dy = q.y - p.y, dd = Math.hypot(dx, dy) || 1e-6;
    if (c.k === 'min' && dd >= c.len) return;
    if (c.k === 'rope' && dd <= c.len) return;
    const diff = (dd - c.len) / dd, wp = p.pin ? 0 : 1, wq = q.pin ? 0 : 1, ws = wp + wq; if (!ws) return;
    p.x += dx * diff * (wp / ws); p.y += dy * diff * (wp / ws); q.x -= dx * diff * (wq / ws); q.y -= dy * diff * (wq / ws);
  }
  /* one Verlet step; W = { floor, left, right, top }, extra = more constraints (e.g. puppet strings) */
  function vstep(bd, dt, W, g = 1500, iters = 8, extra = []) {
    const damp = 0.995;
    for (const p of bd.pts) {
      if (p.pin) continue; // held points move only where they are put (their last move becomes the throw)
      const vx = (p.x - p.px) * damp, vy = (p.y - p.py) * damp;
      p.px = p.x; p.py = p.y; p.x += vx; p.y += vy + g * dt * dt;
    }
    for (let k = 0; k < iters; k++) {
      for (const c of bd.S) relax(c, bd.pts[c.a], bd.pts[c.b]);
      for (const c of extra) relax(c, c.p, bd.pts[c.b]);
      for (const p of bd.pts) {
        const r = p.n === 'head' ? B.head * bd.L : 2;
        if (p.y > W.floor - r) { p.y = W.floor - r; const vx = p.x - p.px; p.px = p.x - vx * 0.6; } // floor with friction
        if (p.x < W.left + r) p.x = W.left + r;
        if (p.x > W.right - r) p.x = W.right - r;
        if (W.top != null && p.y < W.top + r) p.y = W.top + r;
      }
    }
  }
  function floorLine(x, w, y) { x.strokeStyle = LINE; x.lineWidth = 1; x.beginPath(); x.moveTo(0, y + 0.5); x.lineTo(w, y + 0.5); x.stroke(); }
  function shadow(x, cx, y, rw, a = 0.12) { x.fillStyle = `rgba(20,20,20,${a})`; x.beginPath(); x.ellipse(cx, y, Math.max(1, rw), Math.max(1, rw * 0.16), 0, 0, TAU); x.fill(); }
  /* floating text and small particles */
  function FX() {
    const T = [], P = [];
    return {
      text(x, y, s, c = INK, px = 14, life = 1) { T.push({ x, y, s, c, px, t: 0, life }); },
      dot(x, y, vx, vy, c, r = 2, life = 0.8, g = 400) { P.push({ x, y, vx, vy, c, r, t: 0, life, g }); },
      step(dt) {
        for (let i = T.length - 1; i >= 0; i--) { T[i].t += dt; if (T[i].t > T[i].life) T.splice(i, 1); }
        for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; p.t += dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.t > p.life) P.splice(i, 1); }
      },
      draw(x) {
        for (const p of P) { x.globalAlpha = 1 - p.t / p.life; x.fillStyle = p.c; x.beginPath(); x.arc(p.x, p.y, p.r, 0, TAU); x.fill(); }
        x.textAlign = 'center'; x.textBaseline = 'middle';
        for (const t of T) { const q = t.t / t.life, sc = E.back(sat(q / 0.25), 2.2); x.globalAlpha = 1 - sat((q - 0.7) / 0.3); x.save(); x.translate(t.x, t.y - 18 * E.out3(q)); x.scale(sc, sc); x.fillStyle = t.c; x.font = font(t.px, 700); x.fillText(t.s, 0, 0); x.restore(); }
        x.globalAlpha = 1;
      },
      clear() { T.length = 0; P.length = 0; },
    };
  }
  const STAND = { t: 0, h: 0, a1: -0.12, a2: -0.12, b1: 0.12, b2: 0.12, l1: -0.1, l2: 0, r1: 0.1, r2: 0 };

  /* ───────── Ragdoll ───────── */
  add({
    section: SEC,
    name: 'Ragdoll',
    desc: 'Grab the figure by any joint and throw it, or swipe through it to knock it over. With muscles on it picks itself back up; with them off it stays a limp ragdoll.',
    stack: 'Canvas 2D · Verlet physics · active ragdoll',
    thought: [
      ['Idea', 'A character that obeys physics is endlessly playable: you can never quite predict how it will land, so every throw is new. Giving it muscles turns the toy into a character, because now it wants something (to stand up) and you can get in its way.'],
      ['How', 'The body is eleven points joined by sticks. Verlet integration stores velocity as the gap between where a point is and where it was, so dragging a joint and letting go throws it with exactly the speed of your hand. A few minimum-distance rules stop knees and elbows folding through the body.'],
      ['Detail', 'The muscles are only a pull on every joint toward a standing pose placed over the feet, and they wait until the body has come to rest before they start, so it lies there for a beat and then gets up. Lower the strength and it staggers and crumples; the cursor is a solid ball, so a quick swipe knocks it down.'],
    ],
    controls: [
      { type: 'range', key: 'str', label: 'Muscles', min: 0, max: 1, step: 0.05, value: 0.6 },
      { type: 'range', key: 'grav', label: 'Gravity', min: 400, max: 2600, step: 50, value: 1500 },
      { type: 'toggle', key: 'auto', label: 'Knock it over on its own', value: true },
      { type: 'button', key: 'drop', label: 'Drop from above' },
      { type: 'button', key: 'stand', label: 'Stand up' },
    ],
    build(s, P, api) {
      const cv = IX.canvas(s), x = cv.ctx, idle = idler(s, 3000), T = track(cv.c), fx = FX();
      cv.c.style.touchAction = 'none'; cv.c.style.cursor = 'grab';
      let w = 1, h = 1, L = 50, floor = 1, bd = null, grab = -1, said = '', autoT = 2.5, rest = 0, falls = 0, wasUp = true, lastHeadVy = 0, state = 'standing';
      const standJ = (cx) => fk({ ...STAND, x: cx, y: floor - (B.th + B.sh) * L * 0.985 }, L);
      function spawn(cx, lift = 0, spin = 0) {
        bd = body(standJ(cx), L);
        bd.pts.forEach((p) => { p.y -= lift; p.py = p.y; p.px = p.x; if (spin) { const dy = p.y - bd.pts[2].y; p.px = p.x + dy * spin; } });
        rest = 0;
      }
      cv.onresize = () => { const ow = w; w = cv.w; h = cv.h; L = clamp(h * 0.23, 36, 90); floor = h - 20; if (!bd || Math.abs(ow - w) > 2) spawn(w / 2); };
      cv.onresize();
      const W = () => ({ floor, left: 4, right: w - 4, top: -h });
      cv.c.addEventListener('pointerdown', (e) => {
        const r = cv.c.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
        let best = -1, bd2 = 40 * 40;
        bd.pts.forEach((p, i) => { const d = (p.x - px) ** 2 + (p.y - py) ** 2; if (d < bd2) { bd2 = d; best = i; } });
        if (best >= 0) { grab = best; bd.pts[grab].pin = true; cv.c.setPointerCapture(e.pointerId); cv.c.style.cursor = 'grabbing'; }
      });
      const up = () => { if (grab >= 0) { bd.pts[grab].pin = false; grab = -1; cv.c.style.cursor = 'grab'; } };
      cv.c.addEventListener('pointerup', up); cv.c.addEventListener('pointercancel', up);
      function shove(dir) { bd.pts.forEach((p, i) => { const up2 = (floor - p.y) / (L * 2.4); p.px = p.x - dir * (6 + 10 * up2) * (L / 50); p.py = p.y + 2; }); }

      const L1 = loop((dt, now) => {
        const sub = 2, st = dt / sub;
        if (P.auto && idle.idle() && grab < 0) { autoT -= dt; if (autoT <= 0 && state === 'standing') { Math.random() < 0.7 ? shove(Math.random() < 0.5 ? -1 : 1) : spawn(rand(w * 0.3, w * 0.7), h * 0.5, rand(-0.15, 0.15)); autoT = 4.2; } }
        for (let k = 0; k < sub; k++) {
          if (grab >= 0) { const p = bd.pts[grab]; p.px = p.x; p.py = p.y; p.x = lerp(p.x, clamp(T.p.x, 6, w - 6), 0.6); p.y = lerp(p.y, clamp(T.p.y, 6, floor - 2), 0.6); }
          vstep(bd, st, W(), P.grav, 8);
          // the cursor is a solid ball: swiping through the body shoves it
          if (T.p.in && grab < 0) {
            const R = 15;
            bd.pts.forEach((p) => { const dx = p.x - T.p.x, dy = p.y - T.p.y, d = Math.hypot(dx, dy); if (d < R && d > 0.01) { p.x = T.p.x + (dx / d) * R; p.y = T.p.y + (dy / d) * R; } });
          }
          // muscles: pull every joint toward a standing pose over the feet, once the body has settled
          const J = bodyJ(bd), feetX = (J.fL[0] + J.fR[0]) / 2, ground = Math.max(J.fL[1], J.fR[1]) > floor - L * 0.25;
          const ke = bd.pts.reduce((m, p) => m + Math.hypot(p.x - p.px, p.y - p.py), 0) / bd.pts.length / st;
          const lying = J.head[1] > floor - L * 1.6;
          rest = lying && ke < L * 2.2 ? rest + st : lying ? Math.max(0, rest - st) : rest;
          const ramp = lying ? sat((rest - 0.45) / 0.9) : 1;
          const k2 = P.str * 9 * st * ramp * (ground ? 1 : 0.15);
          if (k2 > 0 && grab < 0) {
            const S = standJ(clamp(feetX, L, w - L));
            bd.pts.forEach((p) => { const t = S[p.n], wj = p.n === 'fL' || p.n === 'fR' ? 0.25 : p.n === 'hL' || p.n === 'hR' ? 0.5 : 1; p.x += (t[0] - p.x) * k2 * wj; p.y += (t[1] - p.y) * k2 * wj; });
          }
          if (!lying) rest = 0;
        }
        T.decay(dt);
        // landings
        const J = bodyJ(bd), head = bd.pts[0], hv = (head.y - head.py) / st;
        if (head.y >= floor - B.head * L - 1 && lastHeadVy > L * 9) { falls++; fx.text(head.x, head.y - L * 0.5, ['oof', 'ow', 'bonk'][falls % 3], ACCENT, 13); for (let k = 0; k < 6; k++) fx.dot(head.x + rand(-8, 8), floor - 2, rand(-60, 60), -rand(40, 120), LINE, 2, 0.5, 500); }
        lastHeadVy = hv;
        const ke = bd.pts.reduce((m, p) => m + Math.hypot(p.x - p.px, p.y - p.py), 0) / bd.pts.length / st;
        const airborne = Math.max(J.fL[1], J.fR[1]) < floor - L * 0.3;
        state = grab >= 0 ? 'held' : airborne && ke > L * 3 ? 'flying' : J.head[1] > floor - L * 1.6 ? (rest > 0.45 && P.str > 0 ? 'getting up' : 'lying down') : J.head[1] < floor - L * 2.05 && ke < L * 2.5 ? 'standing' : 'wobbling';
        fx.step(dt);

        x.clearRect(0, 0, w, h);
        floorLine(x, w, floor);
        shadow(x, J.pel[0], floor + 1, L * 0.45 * clamp(1 - (floor - J.pel[1]) / (h * 1.2), 0.3, 1));
        if (T.p.in && grab < 0) { x.strokeStyle = 'rgba(20,20,20,.12)'; x.lineWidth = 1; x.beginPath(); x.arc(T.p.x, T.p.y, 15, 0, TAU); x.stroke(); }
        const face = J.head[0] >= J.neck[0] - 2 ? 1 : -1;
        drawFig(x, J, L, { face, mouth: state === 'flying' || state === 'held' ? 'o' : state === 'standing' ? 'smile' : 'flat', closed: state === 'lying down' && rest > 1.2 });
        if (grab >= 0) { const p = bd.pts[grab]; x.strokeStyle = ACCENT; x.lineWidth = 1.5; x.beginPath(); x.arc(p.x, p.y, 7, 0, TAU); x.stroke(); }
        fx.draw(x);
        const say = `${state}|${falls}|${P.str}`;
        if (say !== said) { said = say; api.read({ state, falls: String(falls), muscles: P.str === 0 ? 'off (limp)' : Math.round(P.str * 100) + '%' }); }
      });
      return {
        start() { idle.poke(); L1.start(); }, stop() { L1.stop(); },
        act(k) { if (k === 'drop') spawn(rand(w * 0.3, w * 0.7), h * 0.55, rand(-0.18, 0.18)); if (k === 'stand') { const J = bodyJ(bd); spawn(clamp((J.fL[0] + J.fR[0]) / 2, L, w - L)); } },
      };
    },
  });

  /* ───────── Marionette ───────── */
  add({
    section: SEC,
    name: 'Marionette',
    desc: 'Move the cursor to carry the control bar; the puppet hangs from five strings. Swing it side to side to make it dance, lift it off the floor, or click to take a step: each click lifts one knee.',
    stack: 'Canvas 2D · Verlet physics · rope constraints',
    thought: [
      ['Idea', 'Indirect control is its own kind of fun. You never touch the puppet, only the bar; the strings and gravity do the rest, so a small movement of your hand turns into a lively, slightly unpredictable dance.'],
      ['How', 'It is the same Verlet body as the ragdoll, with five strings that can only pull (rope constraints): head and hands to the bar, knees to two inner points. The bar follows the cursor on a spring and tilts with its sideways speed, which is why a quick flick makes the arms fly.'],
      ['Detail', 'A click shortens one knee string for a moment, alternating sides, so a run of clicks becomes a walk. Lower the bar and the strings go slack and the puppet slumps onto the floor; that slack is what makes it read as strings rather than rods, so the strings are drawn sagging when they are loose.'],
    ],
    controls: [
      { type: 'range', key: 'len', label: 'String length', min: 0.8, max: 1.3, step: 0.01, value: 1 },
      { type: 'toggle', key: 'auto', label: 'Dance on its own', value: true },
      { type: 'button', key: 'step', label: 'Take a step' },
      { type: 'button', key: 'bow', label: 'Bow' },
    ],
    build(s, P, api) {
      const cv = IX.canvas(s), x = cv.ctx, idle = idler(s, 2500), T = track(cv.c), fx = FX();
      cv.c.style.touchAction = 'none'; cv.c.style.cursor = 'move';
      let w = 1, h = 1, L = 40, floor = 1, bd = null, strings = [], bar = { x: 0, y: 0, vx: 0, vy: 0 }, tilt = 0, tiltV = 0, said = '', stepSide = 0, steps = 0, bowT = -1, home = null;
      const lift = [0, 0];
      const att = [{ x: 0, y: 0, pin: true }, { x: 0, y: 0, pin: true }, { x: 0, y: 0, pin: true }, { x: 0, y: 0, pin: true }, { x: 0, y: 0, pin: true }];
      const POSE = { t: 0, h: 0, a1: -0.38, a2: -0.25, b1: 0.38, b2: 0.25, l1: -0.12, l2: 0.02, r1: 0.12, r2: -0.02 };
      let off = [];
      function setup() {
        const J = fk({ ...POSE, x: w / 2, y: floor - (B.th + B.sh) * L * 0.99 }, L);
        bd = body(J, L);
        bar.x = w / 2; bar.y = J.head[1] - L * 1.5; home = { x: bar.x, y: bar.y };
        const bw = L * 0.95;
        off = [[0, 0], [-bw, 0], [bw, 0], [-bw * 0.32, -L * 0.12], [bw * 0.32, -L * 0.12]];
        const who = ['head', 'hL', 'hR', 'kL', 'kR'];
        strings = who.map((n, i) => { const p = bd.pts[bd.I[n]], ax = bar.x + off[i][0], ay = bar.y + off[i][1]; return { p: att[i], b: bd.I[n], base: Math.hypot(p.x - ax, p.y - ay), len: 0, k: 'rope' }; });
      }
      cv.onresize = () => { const ow = w; w = cv.w; h = cv.h; L = clamp(h * 0.2, 32, 80); floor = h - 16; if (!bd || Math.abs(ow - w) > 2) setup(); };
      cv.onresize();
      function step() { lift[stepSide] = 1; stepSide = 1 - stepSide; steps++; }
      cv.c.addEventListener('pointerdown', () => step());

      const L1 = loop((dt, now) => {
        let tx, ty;
        if (T.p.in) { tx = T.p.x; ty = clamp(T.p.y, 12, h * 0.55); }
        else if (P.auto && idle.idle()) {
          const t = now; tx = home.x + Math.sin(t * 1.4) * w * 0.2; ty = home.y + Math.sin(t * 2.8) * L * 0.18 - Math.abs(Math.sin(t * 1.4)) * L * 0.1;
          if (Math.floor(t / 0.42) !== Math.floor((t - dt) / 0.42)) step();
        } else { tx = home.x; ty = home.y; }
        // bar: a spring toward the target, tilting with its sideways speed
        const ax = (tx - bar.x) * 120 - bar.vx * 16, ay = (ty - bar.y) * 120 - bar.vy * 16;
        bar.vx += ax * dt; bar.vy += ay * dt; bar.x += bar.vx * dt; bar.y += bar.vy * dt;
        const tt = clamp(bar.vx * 0.0011, -0.55, 0.55);
        tiltV += ((tt - tilt) * 90 - tiltV * 9) * dt; tilt += tiltV * dt;
        const c = Math.cos(tilt), sn = Math.sin(tilt);
        att.forEach((a, i) => { a.x = bar.x + off[i][0] * c - off[i][1] * sn; a.y = bar.y + off[i][0] * sn + off[i][1] * c; });
        lift[0] = Math.max(0, lift[0] - dt * 2.6); lift[1] = Math.max(0, lift[1] - dt * 2.6);
        if (bowT >= 0) { bowT += dt; if (bowT > 1.6) bowT = -1; }
        const bow = bowT < 0 ? 0 : Math.sin(Math.PI * sat(bowT / 1.6));
        strings.forEach((st, i) => {
          let len = st.base * P.len;
          if (i === 3) len -= L * 0.55 * Math.sin(Math.PI * lift[0]);
          if (i === 4) len -= L * 0.55 * Math.sin(Math.PI * lift[1]);
          if (i === 0) len += L * 0.7 * bow;
          if (i === 1 || i === 2) len += L * 0.35 * bow;
          st.len = len;
        });
        const sub = 2;
        for (let k = 0; k < sub; k++) vstep(bd, dt / sub, { floor, left: 4, right: w - 4 }, 1300, 8, strings);
        T.decay(dt); fx.step(dt);

        // draw
        x.clearRect(0, 0, w, h);
        floorLine(x, w, floor);
        const J = bodyJ(bd);
        shadow(x, J.pel[0], floor + 1, L * 0.5 * clamp(1 - (floor - Math.max(J.fL[1], J.fR[1])) / (h * 0.8), 0.3, 1));
        let taut = 0;
        strings.forEach((st) => {
          const p = bd.pts[st.b], d = Math.hypot(p.x - st.p.x, p.y - st.p.y), slack = Math.max(0, st.len - d);
          if (slack < 1) taut++;
          x.strokeStyle = 'rgba(20,20,20,.45)'; x.lineWidth = 0.8; x.beginPath(); x.moveTo(st.p.x, st.p.y);
          const mx = (st.p.x + p.x) / 2, my = (st.p.y + p.y) / 2 + slack * 0.6;
          x.quadraticCurveTo(mx, my, p.x, p.y); x.stroke();
        });
        drawFig(x, J, L, { face: 0, mouth: lift[0] + lift[1] > 0.2 || Math.abs(tilt) > 0.3 ? 'o' : 'smile' });
        // control bar
        x.save(); x.translate(bar.x, bar.y); x.rotate(tilt);
        x.fillStyle = '#9A5B2E'; x.fillRect(-L * 1.02, -3, L * 2.04, 6); x.fillRect(-3, -L * 0.3, 6, L * 0.42);
        x.fillStyle = '#7E4823'; x.fillRect(-L * 0.4, -L * 0.15, L * 0.8, 4);
        x.restore();
        fx.draw(x);
        const feet = Math.max(J.fL[1], J.fR[1]) > floor - 3;
        const stt = bow > 0.05 ? 'bowing' : !feet ? 'lifted' : taut <= 2 ? 'slumped' : Math.abs(bar.vx) > 120 ? 'dancing' : 'standing';
        const say = `${stt}|${taut}|${steps}|${Math.round(tilt * 20)}`;
        if (say !== said) { said = say; api.read({ puppet: stt, 'taut strings': `${taut} of 5`, 'bar tilt': Math.round((tilt * 180) / Math.PI) + '°', steps: String(steps) }); }
      });
      return { start() { idle.poke(); L1.start(); }, stop() { L1.stop(); }, act(k) { if (k === 'step') step(); if (k === 'bow') bowT = 0; } };
    },
  });

  /* ───────── Walk to the cursor ───────── */
  const MOODS = {
    Normal: { vmax: 3.2, stride: 1, bounce: 0.05, lean: 0.05, lift: 0.22, A: 0.55, bend: 0.35, raise: 0, head: 0, crouch: 0 },
    Happy: { vmax: 3.6, stride: 0.9, bounce: 0.16, lean: -0.03, lift: 0.34, A: 0.95, bend: 1.0, raise: 0.35, head: -0.18, crouch: 0 },
    Sneaky: { vmax: 1.5, stride: 1.25, bounce: 0.03, lean: 0.38, lift: 0.3, A: 0.2, bend: 1.7, raise: 1.0, head: 0.12, crouch: 0.17 },
    Tired: { vmax: 1.1, stride: 0.6, bounce: 0.03, lean: 0.26, lift: 0.07, A: 0.12, bend: 0.08, raise: -0.05, head: 0.65, crouch: 0.05 },
  };
  /* one leg of a procedural walk. s = 0..1 through the cycle: first half planted (moving back under the body), second half swinging forward */
  function gaitFoot(X, dir, s, stride, floor, liftH) {
    if (s < 0.5) return [X + dir * stride * (0.5 - 2 * s), floor];
    const q = (s - 0.5) * 2;
    return [X + dir * stride * (-0.5 + E.smooth(q)), floor - Math.sin(q * Math.PI) * liftH];
  }
  add({
    section: SEC,
    name: 'Walk to the cursor',
    desc: 'The figure walks to wherever your cursor is: faster when it is far away, breaking into a run, turning round when you cross over it. Pick a mood to change how it walks, and click to make it jump.',
    stack: 'Canvas 2D · procedural gait · two-bone IK',
    thought: [
      ['Idea', 'A walk says who someone is. The same figure walking to the same spot can look cheerful, sneaky or exhausted, and all of that comes from a handful of numbers: stride, bounce, lean, lift and what the arms do.'],
      ['How', 'The walk is procedural. A phase advances with the distance travelled, so each foot stays planted for half the cycle and slides back exactly as fast as the body moves forward: the feet never skate. The knees come from two-bone inverse kinematics between the hip and the foot, and the arms swing against the legs.'],
      ['Detail', 'Speed blends a walk into a run (longer stride, more lean, more bounce), and when it stops the feet settle back under the body. A mood is only a set of numbers fed into the same system, and the numbers ease toward the new mood, so switching mid-stride blends instead of cutting. Footprints show the planting.'],
    ],
    controls: [
      { type: 'choice', key: 'mood', label: 'Mood', options: ['Normal', 'Happy', 'Sneaky', 'Tired'], value: 'Normal' },
      { type: 'toggle', key: 'trail', label: 'Show footprints', value: true },
      { type: 'toggle', key: 'auto', label: 'Wander on its own', value: true },
      { type: 'button', key: 'jump', label: 'Jump' },
    ],
    build(s, P, api) {
      const cv = IX.canvas(s), x = cv.ctx, idle = idler(s, 2500), T = track(cv.c);
      cv.c.style.cursor = 'crosshair';
      let w = 1, h = 1, L = 40, floor = 1, X = 0, vx = 0, dir = 1, ph = 0, jy = 0, jv = 0, squash = 0, wander = 0, wanderT = 0, steps = 0, said = '';
      const M = { ...MOODS.Normal }, prevS = [0, 0], prints = [];
      cv.onresize = () => { w = cv.w; h = cv.h; L = clamp(h * 0.2, 30, 80); floor = h - 26; if (!X) { X = w * 0.3; wander = w * 0.7; } X = clamp(X, L, w - L); };
      cv.onresize();
      const jump = () => { if (jy === 0) { jv = -L * 7.2; } };
      cv.c.addEventListener('pointerdown', jump);

      const L1 = loop((dt, now) => {
        const mk = MOODS[P.mood], kk = 1 - Math.exp(-dt * 4);
        for (const k in M) M[k] = lerp(M[k], mk[k], kk);
        let target = X;
        if (T.p.in) target = T.p.x;
        else if (P.auto && idle.idle()) { wanderT -= dt; if (wanderT <= 0) { wander = rand(w * 0.12, w * 0.88); wanderT = rand(2.2, 4.2); if (Math.random() < 0.25) jump(); } target = wander; }
        target = clamp(target, L * 0.6, w - L * 0.6);
        const dx = target - X, vmax = M.vmax * L, want = Math.abs(dx) < L * 0.12 ? 0 : clamp(dx * 2.6, -vmax, vmax);
        vx += (want - vx) * Math.min(1, dt * 3.5);
        if (Math.abs(vx) > L * 0.2) dir = Math.sign(vx);
        X += vx * dt;
        const speed = Math.abs(vx), runK = sat((speed / L - 2.3) / 1.1), stride = L * 0.62 * M.stride * (1 + 0.55 * runK);
        ph += (Math.PI * speed / stride) * dt;
        const wg = sat(speed / (L * 0.5));
        // jump
        if (jy < 0 || jv < 0) { jv += L * 26 * dt; jy += jv * dt; if (jy >= 0) { jy = 0; jv = 0; squash = 1; } }
        squash = Math.max(0, squash - dt * 5);
        const legLen = (B.th + B.sh) * L;
        const bob = M.bounce * L * (1 + runK) * (Math.sin(ph) ** 2 - 0.5) * wg;
        const pel = [X, floor - legLen * (0.975 - M.crouch) - bob + jy + squash * L * 0.12];
        const t = dir * (M.lean + 0.22 * runK * wg + 0.06 * wg);
        const neck = [pel[0] + Math.sin(t) * L, pel[1] - Math.cos(t) * L], sh = P2(neck, pel, 0.12);
        const ha = t + dir * M.head, hd = (B.neck + B.head) * L, head = [neck[0] + Math.sin(ha) * hd, neck[1] - Math.cos(ha) * hd];
        const J = { pel, neck, sh, head };
        // legs
        ['L', 'R'].forEach((side, k) => {
          const sNow = (((ph + k * Math.PI) % TAU) + TAU) % TAU / TAU;
          let foot = gaitFoot(X, dir, sNow, stride, floor, L * M.lift * (1 + 0.6 * runK));
          const stand = [X + dir * (k ? 0.1 : -0.08) * L, floor];
          foot = P2(stand, foot, wg);
          if (jy < -1) foot = [X + dir * (k ? 0.18 : -0.1) * L, pel[1] + legLen * 0.72];
          if (prevS[k] > 0.85 && sNow < 0.15 && wg > 0.6 && jy === 0) { steps++; prints.push({ x: foot[0], dir, t: now }); if (prints.length > 24) prints.shift(); }
          prevS[k] = sNow;
          const [knee, f] = ik2(pel, foot, B.th * L, B.sh * L, dir);
          J['k' + side] = knee; J['f' + side] = f;
        });
        // arms swing against the legs
        ['L', 'R'].forEach((side, k) => {
          const a = t + dir * (M.raise + M.A * (1 + 0.5 * runK) * Math.sin(ph + (k ? 0 : Math.PI)) * wg) + (jy < -1 ? dir * (k ? 2.6 : 2.2) : 0);
          const fore = dir * Math.min(1.5, M.bend + 0.45 * runK);
          const d1 = dirOf(a), e = [sh[0] + d1[0] * B.ua * L, sh[1] + d1[1] * B.ua * L], d2 = dirOf(a + fore);
          J['e' + side] = e; J['h' + side] = [e[0] + d2[0] * B.fa * L, e[1] + d2[1] * B.fa * L];
        });

        x.clearRect(0, 0, w, h);
        floorLine(x, w, floor);
        if (P.trail) prints.forEach((p) => { const a = 1 - sat((now - p.t) / 3); if (a <= 0) return; x.fillStyle = `rgba(20,20,20,${0.22 * a})`; x.beginPath(); x.ellipse(p.x + p.dir * 2, floor + 5, L * 0.09, L * 0.035, 0, 0, TAU); x.fill(); });
        if (T.p.in) { x.strokeStyle = ACCENT; x.lineWidth = 1; x.setLineDash([3, 3]); x.beginPath(); x.moveTo(target, floor - 6); x.lineTo(target, floor + 10); x.stroke(); x.setLineDash([]); }
        shadow(x, X, floor + 1, L * 0.36 * (1 + jy / (L * 6)));
        const blink = Math.sin(now * 1.7) > 0.985;
        drawFig(x, J, L, { face: dir, mouth: P.mood === 'Happy' || P.mood === 'Normal' ? 'smile' : P.mood === 'Tired' ? 'flat' : 'flat', closed: blink || (P.mood === 'Tired' && Math.sin(now * 0.9) > 0.6) });
        const gait = jy < -1 ? 'jumping' : wg < 0.2 ? 'standing' : runK > 0.4 ? 'running' : P.mood === 'Sneaky' ? 'sneaking' : P.mood === 'Tired' ? 'trudging' : 'walking';
        const say = `${gait}|${P.mood}|${Math.round(speed / 10)}|${steps}`;
        if (say !== said) { said = say; api.read({ mood: P.mood, gait, speed: Math.round(speed) + ' px/s', steps: String(steps) }); }
      });
      return { start() { idle.poke(); L1.start(); }, stop() { L1.stop(); }, act(k) { if (k === 'jump') jump(); } };
    },
  });

  /* ───────── Mascot moods ───────── */
  const LEG = B.th + B.sh;
  const POSES = {
    idle: { t: 0, h: 0, a1: -0.15, a2: -0.1, b1: 0.15, b2: 0.12, l1: -0.1, l2: 0, r1: 0.1, r2: 0, py: 0 },
    watch: { t: 0.06, h: 0, a1: -0.18, a2: -0.15, b1: 0.2, b2: 0.25, l1: -0.12, l2: 0, r1: 0.1, r2: 0, py: 0 },
    wave: { t: 0, h: -0.1, a1: -0.15, a2: -0.1, b1: 2.6, b2: 0.3, l1: -0.12, l2: 0, r1: 0.1, r2: 0, py: 0 },
    startled: { t: -0.24, h: -0.2, a1: 2.0, a2: 1.0, b1: 1.9, b2: 1.1, l1: -0.35, l2: 0.55, r1: 0.3, r2: -0.05, py: 0.14 },
    joy: { t: 0, h: -0.15, a1: -2.6, a2: -0.2, b1: 2.6, b2: 0.2, l1: -0.45, l2: 1.1, r1: 0.55, r2: -0.9, py: 0 },
    bored: { t: 0.12, h: 0.1, a1: 0.95, a2: 0.35, b1: 1.05, b2: 0.2, l1: 1.45, l2: -0.1, r1: 1.35, r2: -0.05, py: LEG * 0.975 - 0.08 },
    sleep: { t: 0.42, h: 0.75, a1: 0.25, a2: 0.1, b1: 0.45, b2: 0.1, l1: 1.5, l2: -0.1, r1: 1.42, r2: -0.05, py: LEG * 0.975 - 0.08 },
  };
  const MOOD_TXT = { idle: 'waiting', watch: 'watching you', wave: 'waving hello', startled: 'startled', joy: 'overjoyed', bored: 'bored', sleep: 'asleep' };
  add({
    section: SEC,
    name: 'Mascot moods',
    desc: 'A mascot that notices you. It turns to watch your cursor, waves when you come close and stay, jumps back if you rush at it, cheers when you click it, and if you leave it alone it sits down and falls asleep.',
    stack: 'Canvas 2D · state machine · pose springs',
    thought: [
      ['Idea', 'A character feels alive when it reacts to you, not when it animates. A few honest reactions (looking at you, greeting you, flinching when you lunge, getting bored when you leave) make a mascot read as someone instead of a decoration.'],
      ['How', 'A small state machine reads the cursor: where it is, how fast it moves and how long it has been still or gone. Each state is just a pose, a handful of joint angles, and every angle chases its target on a spring, so moving between any two moods is a smooth, slightly springy blend with no hand-made transitions.'],
      ['Detail', 'Speed matters as much as position: approach slowly and it waves; rush in and it jumps back. Leave it and boredom builds in stages (sit, then sleep), and the first movement afterwards wakes it with a start. The eye follows the cursor even mid-pose, which does most of the work of “it sees me”.'],
    ],
    controls: [
      { type: 'toggle', key: 'auto', label: 'Play it a scene on its own', value: true },
      { type: 'button', key: 'cheer', label: 'Cheer' },
      { type: 'button', key: 'sleep', label: 'Send to sleep' },
    ],
    build(s, P, api) {
      const cv = IX.canvas(s), x = cv.ctx, idle = idler(s, 3000), T = track(cv.c), fx = FX();
      let w = 1, h = 1, L = 40, floor = 1, X = 0, st = 'idle', stT = 0, nearT = 0, goneT = 0, face = 1, zT = 0, said = '', ghost = null;
      const S = {}; Object.keys(POSES.idle).forEach((k) => (S[k] = { x: POSES.idle[k], v: 0 }));
      cv.onresize = () => { w = cv.w; h = cv.h; L = clamp(h * 0.22, 32, 84); floor = h - 22; X = w / 2; };
      cv.onresize();
      const go = (n) => { if (st !== n) { st = n; stT = 0; } };
      function click(px, py) { if (Math.abs(px - X) < L * 0.8 && py > floor - L * 2.8) { go('joy'); fx.text(X, floor - L * 3, '♥', ACCENT, 18); fx.text(X - L * 0.5, floor - L * 2.7, '♥', ACCENT, 12); } }
      cv.c.addEventListener('pointerdown', (e) => { const r = cv.c.getBoundingClientRect(); click(e.clientX - r.left, e.clientY - r.top); });

      const L1 = loop((dt, now) => {
        // input: the real cursor, or a scripted ghost cursor when nobody is around
        let inp = null;
        if (T.p.in) { inp = { x: T.p.x, y: T.p.y, sp: Math.hypot(T.p.vx, T.p.vy) }; ghost = null; }
        else if (P.auto && idle.idle(4000)) {
          const c = (now % 16) / 16, hx = X, hy = floor - L * 2;
          let gx = null, gy = null, sp = 0;
          if (c < 0.12) { const q = c / 0.12; gx = lerp(w + 20, hx + L * 1.6, E.io3(q)); gy = lerp(h * 0.2, hy, q); sp = 150; }
          else if (c < 0.3) { gx = hx + L * 1.4; gy = hy + Math.sin(now * 2) * 4; sp = 20; }
          else if (c < 0.36) { const q = (c - 0.3) / 0.06; gx = lerp(hx + L * 1.4, -20, q); gy = hy - L * 0.3; sp = 1800; }
          else if (c < 0.5) { const q = (c - 0.36) / 0.14; gx = lerp(-20, hx, E.io3(q)); gy = lerp(hy - L, hy + L * 0.2, q); sp = 160; }
          else if (c < 0.52) { gx = hx; gy = hy + L * 0.2; sp = 0; if (!ghost || !ghost.clicked) { click(gx, gy); ghost = { clicked: true }; } }
          else if (c < 0.58) { const q = (c - 0.52) / 0.06; gx = lerp(hx, w + 30, q); gy = hy; sp = 500; }
          if (c >= 0.58) ghost = null;
          if (gx != null) { inp = { x: gx, y: gy, sp, ghost: true }; ghost = ghost || {}; ghost.x = gx; ghost.y = gy; }
        }
        stT += dt;
        const busy = (st === 'joy' && stT < 1.2) || (st === 'startled' && stT < 0.9);
        if (inp) {
          goneT = 0;
          const d = Math.hypot(inp.x - X, inp.y - (floor - L * 2));
          if (!busy) {
            if (st === 'sleep' || st === 'bored') { go('startled'); fx.text(X, floor - L * 3.1, st === 'sleep' ? 'huh?' : '!', INK, 14); }
            else if (inp.sp > 1100 && d < L * 3) { go('startled'); fx.text(X, floor - L * 3.1, '!', ACCENT, 20); }
            else if (d < L * 2.6 && inp.sp < 220) { nearT += dt; go(nearT > 0.45 ? 'wave' : 'watch'); }
            else { nearT = 0; go('watch'); }
          }
          if (Math.abs(inp.x - X) > 6 && st !== 'sleep') face = Math.sign(inp.x - X);
        } else {
          goneT += dt; nearT = 0;
          if (!busy) go(goneT > 7 ? 'sleep' : goneT > 3.5 ? 'bored' : 'idle');
        }
        if (st === 'sleep') { zT -= dt; if (zT <= 0) { fx.text(X + face * L * 0.7, floor - L * 1.4, 'z', MUTED, 12 + Math.random() * 6, 1.6); zT = 0.9; } }
        // every joint angle chases the pose on a spring
        const tgt = { ...POSES[st] };
        if (st === 'wave') tgt.b2 = 0.35 + 0.65 * Math.sin(now * 11);
        if (st === 'idle') tgt.t = 0.02 * Math.sin(now * 1.3);
        if (inp && (st === 'watch' || st === 'wave' || st === 'idle')) {
          const hy = floor - L * 2.4, ang = Math.atan2(inp.y - hy, Math.max(20, Math.abs(inp.x - X)));
          tgt.h = clamp(ang * 0.6, -0.45, 0.5);
        }
        for (const k in S) { const sp = S[k]; sp.v += ((tgt[k] - sp.x) * 150 - sp.v * 15) * dt; sp.x += sp.v * dt; }
        const jumpY = st === 'joy' && stT < 0.75 ? -Math.sin((Math.PI * stT) / 0.75) * L * 0.9 : 0;
        const p = { x: X, y: floor - LEG * L * 0.975 + S.py.x * L + jumpY };
        ['t', 'h', 'a1', 'a2', 'b1', 'b2', 'l1', 'l2', 'r1', 'r2'].forEach((k) => (p[k] = S[k].x * face));
        const J = fk(p, L);
        // keep the feet on the floor when standing (legs shorten into a slight crouch)
        if (jumpY === 0 && st !== 'bored' && st !== 'sleep') ['L', 'R'].forEach((sd) => { const f = J['f' + sd]; if (f[1] > floor) { const [k2, f2] = ik2(J.pel, [f[0], floor], B.th * L, B.sh * L, face); J['k' + sd] = k2; J['f' + sd] = f2; } });
        fx.step(dt);

        x.clearRect(0, 0, w, h);
        floorLine(x, w, floor);
        shadow(x, X, floor + 1, L * (st === 'bored' || st === 'sleep' ? 0.7 : 0.38) * (1 + jumpY / (L * 4)));
        const look = inp ? (() => { const dx = inp.x - J.head[0], dy = inp.y - J.head[1], d = Math.hypot(dx, dy) || 1; return [dx / d, dy / d]; })() : [0, 0];
        drawFig(x, J, L, { face, look, closed: st === 'sleep' || (st === 'bored' && Math.sin(now * 2) > 0.7), mouth: st === 'startled' ? 'o' : st === 'joy' || st === 'wave' || st === 'watch' ? 'smile' : 'flat' });
        if (ghost && ghost.x != null && !T.p.in) { x.fillStyle = INK; x.beginPath(); x.moveTo(ghost.x, ghost.y); x.lineTo(ghost.x, ghost.y + 13); x.lineTo(ghost.x + 3.5, ghost.y + 9.5); x.lineTo(ghost.x + 8.5, ghost.y + 9.5); x.closePath(); x.fill(); }
        fx.draw(x);
        x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.fillStyle = MUTED; x.font = font(11); x.fillText(MOOD_TXT[st], 12, 20);
        const say = st;
        if (say !== said) { said = say; api.read({ mood: MOOD_TXT[st], 'cursor': inp ? (inp.ghost ? 'scripted' : 'yours') : 'away', 'time alone': goneT > 0 ? `${goneT.toFixed(0)} s` : '—' }); }
      });
      return {
        start() { idle.poke(); L1.start(); }, stop() { L1.stop(); },
        act(k) { if (k === 'cheer') click(X, floor - L); if (k === 'sleep') { goneT = 8; go('sleep'); } },
      };
    },
  });

  /* ───────── Progress pusher ───────── */
  add({
    section: SEC,
    name: 'Progress pusher',
    desc: 'A loading bar that someone is actually pushing. The figure shoves the percentage along: it strides when the work is easy, digs in and slips when it stalls, and celebrates at 100%. Click to cheer it on.',
    stack: 'Canvas 2D · procedural gait · two-bone IK',
    thought: [
      ['Idea', 'A progress bar is a promise that something is working. Giving it a worker makes the uneven speed honest and even funny: a fast stretch looks like a good push, and a stall looks like effort, not like the page has frozen.'],
      ['How', 'Progress comes in lumps, as real work does: short bursts, steady stretches and stalls, chosen at random. The figure’s hands are placed on the block with inverse kinematics, and its lean, stride and foot slip all follow one number, strain, which rises as the block slows down while the figure is still pushing.'],
      ['Detail', 'Under strain the feet keep stepping but the body barely moves, so they slip backwards and kick up dust, with sweat flying off. “Stall at 99%” recreates the most familiar loading bar there is, until a last big shove gets it over the line. Clicking gives it a short burst of speed.'],
    ],
    controls: [
      { type: 'range', key: 'speed', label: 'Work speed', min: 0.5, max: 3, step: 0.1, value: 1 },
      { type: 'toggle', key: 'stall', label: 'Stall at 99%', value: true },
      { type: 'toggle', key: 'auto', label: 'Restart when done', value: true },
      { type: 'button', key: 'restart', label: 'Restart' },
    ],
    build(s, P, api) {
      const cv = IX.canvas(s), x = cv.ctx, fx = FX();
      cv.c.style.cursor = 'pointer';
      let w = 1, h = 1, L = 40, floor = 1, x0 = 0, x1 = 1, bs = 30;
      let p = 0, rate = 0.05, seg = 0, strain = 0, boost = 0, st = 'push', stT = 0, stuck = 0, ph = 0, X = 0, prevBX = 0, cheers = 0, runs = 0, said = '', sweatT = 0, dustT = 0;
      cv.onresize = () => { w = cv.w; h = cv.h; L = clamp(h * 0.2, 28, 72); floor = h * 0.72; bs = L * 0.95; x0 = Math.max(16, w * 0.06) + L * 1.4; x1 = w - Math.max(16, w * 0.06); };
      cv.onresize();
      const bx = () => x0 + p * (x1 - x0 - bs);
      X = bx() - L * 0.95; prevBX = bx();
      const restart = () => { st = 'rewind'; stT = 0; fx.clear(); };
      cv.c.addEventListener('pointerdown', () => { if (st === 'push') { boost = 1.2; cheers++; fx.text(X - L * 0.2, floor - L * 3.1, ['go!', 'push!', 'you got it', 'nearly!'][cheers % 4], ACCENT, 14); } });

      const L1 = loop((dt, now) => {
        stT += dt;
        if (st === 'push') {
          seg -= dt;
          if (seg <= 0) { const r = Math.random(); rate = r < 0.2 ? 0.16 : r < 0.62 ? 0.06 : r < 0.85 ? 0.025 : 0.003; seg = rand(0.5, 1.5); }
          let v = rate * P.speed * (boost > 0 ? 2.6 : 1);
          if (P.stall && p >= 0.99 && stuck < 2.6) { v = 0; stuck += dt * (boost > 0 ? 3 : 1); if (stuck >= 2.6) { fx.text(bx() + bs / 2, floor - bs - 22, 'hnngh!', INK, 13); boost = 0.6; } }
          if (stuck >= 2.6) v = Math.max(v, 0.3);
          p = Math.min(1, p + v * dt * 0.5);
          boost = Math.max(0, boost - dt);
          const sTarget = sat(1 - v / 0.06);
          strain += (sTarget - strain) * Math.min(1, dt * 3);
          if (p >= 1) { st = 'done'; stT = 0; runs++; for (let i = 0; i < 26; i++) fx.dot(bx() + bs / 2, floor - bs, rand(-160, 160), rand(-420, -180), [ACCENT, HL, BLUE, GREEN][i % 4], rand(2, 3.5), 1.4, 700); fx.text(bx() + bs / 2, floor - bs - 26, 'done!', GREEN, 16, 1.4); }
        } else if (st === 'done') {
          strain = Math.max(0, strain - dt * 3);
          if (stT > 2.6 && P.auto) restart();
        } else if (st === 'rewind') {
          p = Math.max(0, p - dt * 0.9); strain = 0;
          if (p <= 0) { st = 'push'; stT = 0; stuck = 0; seg = 0; }
        }
        // the figure follows the block's back face
        const B0 = bx(), bv = (B0 - prevBX) / Math.max(dt, 1e-3); prevBX = B0;
        const tgtX = st === 'done' ? B0 - L * 1.3 : B0 - L * (0.78 - 0.18 * strain);
        const vX = (tgtX - X) / Math.max(dt, 1e-3) * Math.min(1, dt * 12); X += vX * dt;
        const dir = st === 'rewind' ? -1 : 1, pushing = st === 'push';
        const stride = L * 0.55 * (1 - 0.35 * strain);
        const slip = pushing ? strain * L * 1.4 : 0;
        ph += (Math.PI * (Math.abs(vX) + slip) / stride) * dt;
        const wg = sat((Math.abs(vX) + slip) / (L * 0.3));
        const lean = pushing ? 0.55 + 0.3 * strain : st === 'done' ? -0.05 : 0.1;
        const legLen = (B.th + B.sh) * L;
        const bob = 0.05 * L * (Math.sin(ph) ** 2 - 0.5) * wg;
        const cheerJ = st === 'done' && stT < 1.6 ? Math.abs(Math.sin(stT * 7)) * L * 0.35 * (1 - stT / 1.6) : 0;
        const pel = [X, floor - legLen * (0.95 - 0.08 * strain * (pushing ? 1 : 0)) - bob - cheerJ];
        const t = dir * lean;
        const neck = [pel[0] + Math.sin(t) * L, pel[1] - Math.cos(t) * L], sh = P2(neck, pel, 0.12);
        const ha = t - dir * (pushing ? 0.35 + 0.25 * strain : -0.2), hd = (B.neck + B.head) * L;
        const J = { pel, neck, sh, head: [neck[0] + Math.sin(ha) * hd, neck[1] - Math.cos(ha) * hd] };
        ['L', 'R'].forEach((side, k) => {
          const sN = (((ph + k * Math.PI) % TAU) + TAU) % TAU / TAU;
          let foot = gaitFoot(X - dir * slip * 0.12, dir, sN, stride, floor, L * 0.18);
          foot = P2([X + (k ? 0.12 : -0.12) * L - (pushing ? L * 0.35 : 0), floor], foot, wg);
          if (cheerJ > 1) foot = [X + (k ? 0.15 : -0.15) * L, pel[1] + legLen * 0.97];
          const [kn, f] = ik2(pel, foot, B.th * L, B.sh * L, dir);
          J['k' + side] = kn; J['f' + side] = f;
          if (pushing && strain > 0.5 && sN < 0.08) { dustT -= dt; if (dustT <= 0) { for (let i = 0; i < 3; i++) fx.dot(f[0], floor - 2, rand(-90, -30), rand(-80, -20), 'rgba(20,20,20,.3)', rand(1.5, 2.5), 0.5, 300); dustT = 0.12; } }
        });
        // hands on the block face, or up in the air when it is done
        ['L', 'R'].forEach((side, k) => {
          let target;
          if (pushing) target = [B0 - 1, floor - bs * (k ? 0.66 : 0.4)];
          else if (st === 'done') target = [sh[0] + (k ? 0.45 : -0.45) * L, sh[1] - L * 0.85];
          else target = [sh[0] + (k ? 0.2 : -0.25) * L * dir, sh[1] + L * 0.8];
          const [e, hnd] = ik2(sh, target, B.ua * L, B.fa * L, pushing ? -1 : st === 'done' ? (k ? 1 : -1) : -dir);
          J['e' + side] = e; J['h' + side] = hnd;
        });
        if (pushing && strain > 0.6) { sweatT -= dt; if (sweatT <= 0) { fx.dot(J.head[0] - L * 0.1, J.head[1] - L * 0.12, rand(-120, -40), rand(-160, -80), BLUE, 2.2, 0.6, 700); sweatT = rand(0.25, 0.5); } }
        fx.step(dt);

        // draw: track, fill, block, figure
        x.clearRect(0, 0, w, h);
        floorLine(x, w, floor);
        const ty = floor + 10, th = 8;
        x.fillStyle = PAPER2; x.beginPath(); x.roundRect(x0, ty, x1 - x0, th, 4); x.fill();
        x.fillStyle = st === 'done' ? GREEN : ACCENT; x.beginPath(); x.roundRect(x0, ty, Math.max(th, B0 + bs - x0), th, 4); x.fill();
        shadow(x, X, floor + 1, L * 0.4);
        drawFig(x, J, L, { face: dir, mouth: st === 'done' ? 'smile' : strain > 0.55 ? 'o' : 'flat', closed: pushing && strain > 0.75 });
        // the block
        const wob = pushing ? Math.sin(now * 40) * strain * 0.6 : 0;
        x.save(); x.translate(B0 + bs / 2 + wob, floor - bs / 2);
        x.fillStyle = CARD; x.strokeStyle = INK; x.lineWidth = Math.max(1.6, L * 0.05);
        x.beginPath(); x.roundRect(-bs / 2, -bs / 2, bs, bs, 5); x.fill(); x.stroke();
        x.fillStyle = INK; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = font(Math.round(bs * 0.34), 800);
        x.fillText(Math.floor(p * 100) + '%', 0, 1);
        x.restore();
        shadow(x, B0 + bs / 2, floor + 1, bs * 0.55, 0.08);
        fx.draw(x);
        const state = st === 'done' ? 'done' : st === 'rewind' ? 'resetting' : P.stall && p >= 0.99 && stuck < 2.6 ? 'stuck at 99%' : strain > 0.6 ? 'straining' : strain < 0.2 ? 'striding' : 'pushing';
        x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.fillStyle = MUTED; x.font = font(11); x.fillText(state, x0 - L * 1.3, 20);
        const say = `${state}|${Math.floor(p * 100)}|${cheers}|${runs}`;
        if (say !== said) { said = say; api.read({ progress: Math.floor(p * 100) + '%', state, strain: Math.round(strain * 100) + '%', 'cheers given': String(cheers), finished: String(runs) }); }
      });
      return { start: () => L1.start(), stop: () => L1.stop(), act(k) { if (k === 'restart') restart(); } };
    },
  });

  /* ───────── Stadium wave ───────── */
  add({
    section: SEC,
    name: 'Stadium wave',
    desc: 'A stand full of stick-figure fans. Sweep your cursor across them quickly to start a wave, click to send two waves out from that spot, and watch who joins in late, half-heartedly or not at all.',
    stack: 'Canvas 2D · travelling waves · per-figure springs',
    thought: [
      ['Idea', 'A stadium wave is a crowd behaving like one thing while every person still does their own thing. That makes it a nice test of procedural animation: one simple travelling signal, and a lot of small differences that keep it from looking like a copy-paste.'],
      ['How', 'Each wave is a front moving along the stand. Every fan gets a bell-shaped push as a front passes, adds up all the fronts, and turns that into a “standing” level that it chases on its own spring. That level drives everything: the body rises off the seat, the arms go from the lap to straight up, the mouth opens.'],
      ['Detail', 'Every fan has a personality: their own stiffness (some are early, some late), enthusiasm (some only half stand), and a few never bother. Back rows trail slightly, so the wave runs diagonally like the real thing. Your sweep only counts if it is fast, because a slow drift is not a wave; and when two fronts meet, the fans in the overlap jump higher.'],
    ],
    controls: [
      { type: 'range', key: 'speed', label: 'Wave speed (px/s)', min: 100, max: 500, step: 10, value: 220 },
      { type: 'toggle', key: 'auto', label: 'Start waves on its own', value: true },
      { type: 'button', key: 'wave', label: 'Start a wave' },
    ],
    build(s, P, api) {
      const cv = IX.canvas(s), x = cv.ctx, idle = idler(s, 3000), T = track(cv.c);
      cv.c.style.cursor = 'ew-resize';
      let w = 1, h = 1, L = 20, rows = [], fans = [], fronts = [], waves = 0, autoT = 1.5, side = 1, said = '';
      const fronts2 = (cx) => { fronts.push({ x: cx, v: -1 }, { x: cx, v: 1 }); waves++; };
      cv.onresize = () => {
        w = cv.w; h = cv.h; L = clamp(h * 0.115, 14, 40);
        const rowH = L * 2.3, base = h - L * 0.6;
        rows = [0, 1, 2].map((r) => ({ seat: base - L * 0.35 - (2 - r) * rowH, r }));
        const gap = L * 0.95; fans = [];
        rows.forEach((row) => {
          const n = Math.max(3, Math.floor((w - L) / gap)), off = (w - (n - 1) * gap) / 2 + (row.r % 2 ? gap * 0.5 : 0);
          for (let i = 0; i < n; i++) {
            const fx0 = off + i * gap; if (fx0 > w - L * 0.4) continue;
            const lazy = Math.random() < 0.08;
            fans.push({ x: fx0 + rand(-2, 2), row: row.r, seat: row.seat, lv: 0, v: 0, k: rand(90, 260), en: lazy ? 0 : rand(0.6, 1.1), lazy, flag: Math.random() < 0.1, col: Math.random() < 0.12 ? [ACCENT, BLUE, GREEN][(Math.random() * 3) | 0] : INK, look: rand(-0.15, 0.15), ph: rand(0, TAU) });
          }
        });
      };
      cv.onresize();
      cv.c.addEventListener('pointerdown', (e) => { const r = cv.c.getBoundingClientRect(); fronts2(e.clientX - r.left); });

      const L1 = loop((dt, now) => {
        T.decay(dt);
        const sig = L * 2;
        fronts.forEach((f) => (f.x += f.v * P.speed * dt));
        fronts = fronts.filter((f) => f.x > -sig * 4 && f.x < w + sig * 4);
        if (P.auto && idle.idle() && !fronts.length) { autoT -= dt; if (autoT <= 0) { fronts.push({ x: side > 0 ? -sig * 3 : w + sig * 3, v: side }); side = -side; waves++; autoT = rand(1.5, 3); } }
        const sweep = T.p.in ? sat((Math.abs(T.p.vx) - 150) / 700) : 0;
        let up = 0;
        x.clearRect(0, 0, w, h);
        // stands, back to front: risers hide the legs
        rows.forEach((row) => {
          const top = row.seat + L * 0.02;
          fans.filter((f) => f.row === row.r).forEach((f) => {
            const lagX = f.x - (2 - f.row) * L * 0.5 * Math.sign(fronts.length ? fronts[fronts.length - 1].v : 1);
            let c = 0;
            fronts.forEach((fr) => { const d = (lagX - fr.x) / sig; c += Math.exp(-d * d); });
            if (sweep > 0) { const d = (f.x - T.p.x) / (sig * 1.2); c += sweep * Math.exp(-d * d) * 1.2; }
            const tgt = f.lazy ? Math.min(0.08, c * 0.1) : clamp(c * f.en, 0, 1.25);
            f.v += ((tgt - f.lv) * f.k - f.v * 2 * Math.sqrt(f.k) * 0.7) * dt; f.lv += f.v * dt;
            const lv = clamp(f.lv, 0, 1.3), lvA = sat(lv);
            if (lv > 0.6) up++;
            const pel = [f.x, row.seat - L * 0.15 - lv * L * 0.95];
            const neck = [pel[0] + Math.sin(f.look * 0.3) * L, pel[1] - L], sh = P2(neck, pel, 0.12);
            const hd = (B.neck + B.head) * L, ha = f.look - (lvA > 0.5 ? 0.1 : 0) + (f.lazy ? Math.sin(now * 0.7 + f.ph) * 0.15 : 0);
            const J = { pel, neck, sh, head: [neck[0] + Math.sin(ha) * hd, neck[1] - Math.cos(ha) * hd] };
            ['L', 'R'].forEach((sd, k) => {
              const sg = k ? 1 : -1;
              const a = sg * lerp(0.42, 2.85, E.io3(lvA)) + (lvA > 0.6 ? Math.sin(now * 9 + f.ph + k) * 0.12 : 0);
              const b = sg * lerp(-0.3, 0.15, lvA);
              const d1 = dirOf(a), e = [sh[0] + d1[0] * B.ua * L, sh[1] + d1[1] * B.ua * L], d2 = dirOf(a + b);
              J['e' + sd] = e; J['h' + sd] = [e[0] + d2[0] * B.fa * L, e[1] + d2[1] * B.fa * L];
              J['k' + sd] = [pel[0] + sg * L * 0.2, pel[1] + L * 0.45]; J['f' + sd] = [pel[0] + sg * L * 0.22, pel[1] + L * 1.1];
            });
            drawFig(x, J, L, { face: 0, col: f.col, lw: Math.max(1.5, L * 0.09), mouth: lvA > 0.55 ? 'o' : f.lazy ? 'flat' : 'smile', closed: f.lazy && Math.sin(now * 0.5 + f.ph) > 0.3 });
            if (f.flag) {
              const hR = J.hR, pole = [hR[0] + L * 0.05, hR[1] - L * 0.75], fl = Math.sin(now * 8 + f.ph) * (0.3 + lvA) * L * 0.12;
              x.strokeStyle = INK; x.lineWidth = 1.2; x.beginPath(); x.moveTo(hR[0], hR[1]); x.lineTo(pole[0], pole[1]); x.stroke();
              x.fillStyle = ACCENT; x.beginPath(); x.moveTo(pole[0], pole[1]); x.quadraticCurveTo(pole[0] + L * 0.25, pole[1] + fl, pole[0] + L * 0.5, pole[1] + L * 0.12 + fl); x.lineTo(pole[0], pole[1] + L * 0.3); x.closePath(); x.fill();
            }
          });
          // the riser in front of this row
          x.fillStyle = row.r === 2 ? PAPER2 : PAPER; x.fillRect(0, top, w, L * 2.3 - L * 0.02 + 2);
          x.strokeStyle = LINE; x.lineWidth = 1; x.beginPath(); x.moveTo(0, top + 0.5); x.lineTo(w, top + 0.5); x.stroke();
        });
        if (T.p.in && sweep > 0.05) { x.fillStyle = `rgba(232,70,43,${0.5 * sweep})`; x.beginPath(); x.arc(T.p.x, T.p.y, 4 + sweep * 6, 0, TAU); x.fill(); }
        const say = `${up}|${waves}|${fronts.length}`;
        if (say !== said) { said = say; api.read({ standing: `${up} of ${fans.length}`, 'waves started': String(waves), 'waves moving': String(fronts.length + (sweep > 0.05 ? 1 : 0)), 'sit-outs': String(fans.filter((f) => f.lazy).length) }); }
      });
      return {
        start() { idle.poke(); L1.start(); }, stop() { L1.stop(); },
        act(k) { if (k === 'wave') { const v = side; fronts.push({ x: v > 0 ? -L * 4 : w + L * 4, v }); side = -side; waves++; } },
      };
    },
  });

  /* ───────── Physics lab: a 3D stick figure in real physics ───────── */
  // vectors are plain [x, y, z] arrays, in metres
  const v3 = {
    sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
    mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    len: (a) => Math.hypot(a[0], a[1], a[2]),
    norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  };
  // name, rest position (m, facing +z), share of a 70 kg body (kg), collision radius (m)
  const PH_PTS = [
    ['head', [0, 1.66, 0.01], 6, 0.11], ['neck', [0, 1.48, 0], 4, 0.05], ['chest', [0, 1.3, 0.09], 10, 0.07],
    ['shL', [0.19, 1.44, 0], 4, 0.05], ['shR', [-0.19, 1.44, 0], 4, 0.05],
    ['elL', [0.22, 1.16, -0.02], 2, 0.045], ['elR', [-0.22, 1.16, -0.02], 2, 0.045],
    ['haL', [0.23, 0.89, 0.04], 1, 0.04], ['haR', [-0.23, 0.89, 0.04], 1, 0.04],
    ['pel', [0, 1.0, 0], 10, 0.07], ['hipL', [0.1, 0.95, 0], 5, 0.06], ['hipR', [-0.1, 0.95, 0], 5, 0.06],
    ['knL', [0.11, 0.52, 0.03], 5, 0.055], ['knR', [-0.11, 0.52, 0.03], 5, 0.055],
    ['ftL', [0.12, 0.06, 0.02], 3, 0.05], ['ftR', [-0.12, 0.06, 0.02], 3, 0.05],
  ];
  const PI_ = {}; PH_PTS.forEach((p, i) => (PI_[p[0]] = i));
  const TORSO = ['neck', 'chest', 'shL', 'shR', 'pel', 'hipL', 'hipR'];
  const LINKS = [ // [a, b, kind]: torso is a braced frame, bones are limbs, neck is the soft head joint
    ...[['neck', 'shL'], ['neck', 'shR'], ['shL', 'shR'], ['neck', 'chest'], ['shL', 'chest'], ['shR', 'chest'], ['chest', 'pel'], ['shL', 'pel'], ['shR', 'pel'], ['neck', 'pel'], ['pel', 'hipL'], ['pel', 'hipR'], ['hipL', 'hipR'], ['chest', 'hipL'], ['chest', 'hipR'], ['shL', 'hipL'], ['shR', 'hipR'], ['shL', 'hipR'], ['shR', 'hipL']].map((l) => [...l, 'torso']),
    ...[['head', 'neck'], ['shL', 'elL'], ['elL', 'haL'], ['shR', 'elR'], ['elR', 'haR'], ['hipL', 'knL'], ['knL', 'ftL'], ['hipR', 'knR'], ['knR', 'ftR']].map((l) => [...l, 'bone']),
    ...[['head', 'shL'], ['head', 'shR'], ['head', 'chest']].map((l) => [...l, 'neck']),
  ];
  const DRAWN = [['head', 'neck'], ['neck', 'pel'], ['shL', 'shR'], ['hipL', 'hipR'], ['shL', 'elL'], ['elL', 'haL'], ['shR', 'elR'], ['elR', 'haR'], ['hipL', 'knL'], ['knL', 'ftL'], ['hipR', 'knR'], ['knR', 'ftR']];
  // muscle targets, in the torso's own frame (x right, y up, z forward, from the pelvis); right side mirrors the left
  const mir = (o) => { const r = {}; for (const k in o) { r[k + 'L'] = o[k]; r[k + 'R'] = [-o[k][0], o[k][1], o[k][2]]; } return r; };
  const restLocal = (n) => v3.sub(PH_PTS[PI_[n]][1], PH_PTS[PI_.pel][1]);
  const STAND_T = { head: restLocal('head') }; ['elL', 'elR', 'haL', 'haR', 'knL', 'knR', 'ftL', 'ftR'].forEach((n) => (STAND_T[n] = restLocal(n)));
  const POSES3 = {
    Stand: STAND_T,
    Crouch: { ...STAND_T, ...mir({ el: [0.21, 0.35, 0.27], ha: [0.2, 0.33, 0.55], kn: [0.11, -0.25, 0.38], ft: [0.12, -0.62, 0.12] }) },
    'Arms up': { ...STAND_T, ...mir({ el: [0.22, 0.73, 0.02], ha: [0.24, 1.0, 0.03] }) },
  };
  const PRESETS3 = {
    Earth: { gravity: 9.8, drag: 0.1, stiff: 0.9, friction: 0.8, bounce: 0.1, muscle: 0.6, balance: 0.7, mass: 70 },
    Moon: { gravity: 1.6, drag: 0, stiff: 0.9, friction: 0.8, bounce: 0.2, muscle: 0.6, balance: 0.7, mass: 70 },
    Underwater: { gravity: 2.2, drag: 2.5, stiff: 0.9, friction: 0.5, bounce: 0, muscle: 0.5, balance: 0.6, mass: 70 },
    Jelly: { gravity: 9.8, drag: 0.1, stiff: 0.12, friction: 0.8, bounce: 0.5, muscle: 0.35, balance: 0.4, mass: 70 },
  };

  add({
    section: SEC,
    name: 'Physics lab (3D)',
    desc: 'A 3D stick figure in real physics, with a full physics settings panel like the inspector of a 3D engine: gravity, mass, stiffness, friction, bounce, joint limits, muscles and balance. Drag a joint to throw it, drag empty space to orbit, then change a setting and see what it does.',
    stack: 'Canvas 2D · 3D projection · XPBD physics · active ragdoll',
    thought: [
      ['Idea', 'Every 3D physics engine (Unity, Three.js with Rapier or Cannon, Blender) asks the same questions: how strong is gravity, how heavy is each part, how stiff are the joints, how far can they bend, how grippy and bouncy is the floor, and how hard do the muscles work. This card puts all of those on one panel, on one figure, so you can feel what each setting does before using it in a real 3D build.'],
      ['How', 'The body is 16 weighted points in 3D joined by constraints, solved with XPBD (extended position-based dynamics), the method used in many game engines. Each frame is split into substeps: move every point by its velocity and gravity, push the constraints back into shape (bones keep their length, knees and elbows only bend one way, limbs cannot pass through each other), resolve the floor with real Coulomb friction and bounce, then read the new velocities back from how far everything moved.'],
      ['Detail', 'Muscles are internal forces: they pull the limbs toward a pose and push the torso the opposite way, so the figure can only hold itself up by pushing on the floor, as a real body does. Balance assist is the one honest cheat, a torque that keeps the torso upright, which is how most game ragdolls stay standing. Turn it off and it topples like a real stick on two points. Debug views show the centre of mass over the feet, velocities, contacts and joint stress, and “Copy settings” gives you the whole set as JSON.'],
    ],
    controls: [
      { type: 'choice', key: 'preset', label: 'Preset', options: ['Earth', 'Moon', 'Underwater', 'Jelly'], value: 'Earth', hint: 'Sets several values below at once.' },
      { type: 'group', label: 'World', hint: 'the simulation itself' },
      { type: 'range', key: 'gravity', label: 'Gravity', min: 0, max: 20, step: 0.1, value: 9.8, unit: 'm/s²', hint: 'Earth 9.8 · Moon 1.6 · 0 floats.' },
      { type: 'range', key: 'tscale', label: 'Time scale', min: 0.1, max: 1, step: 0.05, value: 1, unit: '×', hint: 'Slow motion. Same physics, just slower.' },
      { type: 'range', key: 'substeps', label: 'Substeps per frame', min: 1, max: 20, step: 1, value: 8, hint: 'More substeps = stiffer, more accurate, more CPU.' },
      { type: 'range', key: 'iters', label: 'Solver iterations', min: 1, max: 8, step: 1, value: 2, hint: 'Passes over the constraints per substep.' },
      { type: 'range', key: 'drag', label: 'Air drag', min: 0, max: 3, step: 0.05, value: 0.1, hint: 'Linear damping. High = moving through water.' },
      { type: 'group', label: 'Body', hint: 'mass and joints' },
      { type: 'range', key: 'mass', label: 'Total mass', min: 20, max: 150, step: 1, value: 70, unit: 'kg', hint: 'Matters when it hits or gets hit by something.' },
      { type: 'toggle', key: 'split', label: 'Realistic mass split', value: true, hint: 'Off: every point weighs the same, so limbs fling about.' },
      { type: 'range', key: 'stiff', label: 'Limb stiffness', min: 0, max: 1, step: 0.01, value: 0.9, hint: 'XPBD compliance of arms, legs and neck. Low = rubbery.' },
      { type: 'toggle', key: 'limits', label: 'Joint limits', value: true, hint: 'Knees and elbows bend one way; the head cannot fold into the chest.' },
      { type: 'toggle', key: 'selfcol', label: 'Self-collision', value: true, hint: 'Limbs push off each other instead of passing through.' },
      { type: 'group', label: 'Material', hint: 'the floor contact' },
      { type: 'range', key: 'friction', label: 'Friction', min: 0, max: 1.5, step: 0.05, value: 0.8, hint: 'Coulomb friction. 0 is ice, 1+ is rubber.' },
      { type: 'range', key: 'bounce', label: 'Bounciness', min: 0, max: 0.95, step: 0.05, value: 0.1, hint: 'Restitution: share of speed kept after a hit.' },
      { type: 'group', label: 'Muscles', hint: 'the active ragdoll' },
      { type: 'choice', key: 'pose', label: 'Target pose', options: ['Stand', 'Crouch', 'Arms up', 'Limp'], value: 'Stand' },
      { type: 'range', key: 'muscle', label: 'Muscle strength', min: 0, max: 1, step: 0.01, value: 0.6, hint: 'How hard the limbs pull toward the pose.' },
      { type: 'range', key: 'balance', label: 'Balance assist', min: 0, max: 1, step: 0.01, value: 0.7, hint: 'Upright torque and getting up. 0 = pure physics.' },
      { type: 'group', label: 'Debug views' },
      { type: 'toggle', key: 'com', label: 'Centre of mass and support', value: true },
      { type: 'toggle', key: 'vel', label: 'Velocity arrows', value: false },
      { type: 'toggle', key: 'stress', label: 'Joint stress and limits', value: false },
      { type: 'toggle', key: 'contacts', label: 'Contacts', value: true },
      { type: 'toggle', key: 'auto', label: 'Run a demo when idle', value: true },
      { type: 'group', label: 'Actions' },
      { type: 'range', key: 'ballMass', label: 'Ball mass', min: 0.5, max: 40, step: 0.5, value: 6, unit: 'kg' },
      { type: 'button', key: 'ball', label: 'Throw ball' },
      { type: 'button', key: 'push', label: 'Push' },
      { type: 'button', key: 'drop', label: 'Drop from height' },
      { type: 'button', key: 'reset', label: 'Reset' },
      { type: 'button', key: 'copy', label: 'Copy settings (JSON)' },
    ],
    build(s, P, api) {
      const cv = IX.canvas(s), x = cv.ctx, idle = idler(s, 4000);
      cv.c.style.touchAction = 'none'; cv.c.style.cursor = 'grab';
      let w = 1, h = 1, F = 1;
      cv.onresize = () => { w = cv.w; h = cv.h; F = Math.min(h * 1.3, w * 1.5); };
      cv.onresize();
      const N = PH_PTS.length;
      const pts = PH_PTS.map(([n, pos, m, r]) => ({ n, x: pos.slice(), p: pos.slice(), v: [0, 0, 0], m, w: 1 / m, r, c: false, vy0: 0 }));
      const links = LINKS.map(([a, b, kind]) => ({ a: PI_[a], b: PI_[b], kind, rest: v3.len(v3.sub(PH_PTS[PI_[a]][1], PH_PTS[PI_[b]][1])), lam: 0, strain: 0 }));
      const linked = new Set(links.map((l) => l.a * 100 + l.b).concat(links.map((l) => l.b * 100 + l.a)));
      const selfPairs = [];
      for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) if (!linked.has(i * 100 + j)) selfPairs.push([i, j]);
      const ball = { on: false, x: [0, 0, 0], p: [0, 0, 0], v: [0, 0, 0], r: 0.13, w: 1, c: false, vy0: 0, t: 0 };
      const T = PI_;
      let held = -1, heldZ = 0, heldT = null, orbit = null, yaw = 0.7, pitch = 0.22, dist = 4.3, tgt = [0, 0.85, 0];
      let restT = 0, assist = 0, state = 'standing', limitHits = new Set(), demoT = 2.5, demoI = 0, readT = 0, note = '', noteT = 0, falls = 0, wasUp = true;
      let fr = { O: [0, 1, 0], r: [1, 0, 0], u: [0, 1, 0], f: [0, 0, 1] };

      function setMasses() {
        const tot = PH_PTS.reduce((a, p) => a + p[2], 0);
        pts.forEach((p, i) => { p.m = P.split ? (PH_PTS[i][2] / tot) * P.mass : P.mass / N; p.w = 1 / p.m; });
      }
      function place(lift, rot, spin, tilt = 0) {
        const c = Math.cos(rot), sn = Math.sin(rot), ct = Math.cos(tilt), st = Math.sin(tilt);
        pts.forEach((p, i) => {
          const r0 = PH_PTS[i][1], y0 = r0[1] - 1, ty = y0 * ct - r0[2] * st + 1, tz = y0 * st + r0[2] * ct; // tip over about the hips first
          const q = [r0[0] * c + tz * sn, ty + lift, -r0[0] * sn + tz * c];
          p.x = q.slice(); p.p = q.slice(); p.v = spin ? [-(r0[1] - 1) * spin, 0, (Math.random() - 0.5) * 0.5] : [0, 0, 0];
        });
        restT = 0; assist = 0;
      }
      const reset = () => { place(0, 0, 0); ball.on = false; };
      reset();

      function frame() {
        const pel = pts[T.pel].x, r = v3.norm(v3.sub(pts[T.shL].x, pts[T.shR].x)), u0 = v3.sub(pts[T.neck].x, pel);
        const u = v3.norm(v3.sub(u0, v3.mul(r, v3.dot(u0, r))));
        return { O: pel, r, u, f: v3.cross(r, u) };
      }
      const wOf = (i) => (i === held ? 0 : pts[i].w);
      // a distance constraint with XPBD compliance (alpha in m/N); equality, or a minimum when min is set
      function dist3(i, j, rest, alphaT, l, min) {
        const a = pts[i].x, b = pts[j].x, d = v3.sub(a, b), len = v3.len(d);
        if (len < 1e-9 || (min && len >= rest)) return 0;
        const C = len - rest, wi = wOf(i), wj = wOf(j), den = wi + wj + alphaT;
        if (den <= 0) return C;
        const lamPrev = l ? l.lam : 0, dl = (-C - alphaT * lamPrev) / den;
        if (l) l.lam += dl;
        const n = v3.mul(d, 1 / len);
        for (let k = 0; k < 3; k++) { a[k] += n[k] * dl * wi; b[k] -= n[k] * dl * wj; }
        return C;
      }
      // a one-sided limit: (x_k - mid(a,b)) · n must stay above minV (b may be -1 for a plain point pair)
      function limit(k, a, b, n, minV) {
        const pk = pts[k].x, pa = pts[a].x, pb = b >= 0 ? pts[b].x : null;
        const ref = pb ? [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2, (pa[2] + pb[2]) / 2] : pa;
        const C = v3.dot(v3.sub(pk, ref), n) - minV;
        if (C >= 0) return;
        const wk = wOf(k), wa = wOf(a), wb = pb ? wOf(b) : 0, sa = pb ? 0.5 : 1;
        const den = wk + wa * sa * sa + wb * 0.25; if (den <= 0) return;
        const lam = -C / den;
        for (let q = 0; q < 3; q++) { pk[q] += wk * lam * n[q]; pa[q] -= wa * lam * n[q] * sa; if (pb) pb[q] -= wb * lam * n[q] * 0.5; }
        limitHits.add(k);
      }
      // an internal force: point i moves by d, the torso moves the other way so momentum is kept
      // an internal force: point i moves by d and the joint it hangs from moves the other way, mass-weighted, so momentum is kept
      const ANCHOR = { head: 'neck', elL: 'shL', haL: 'shL', elR: 'shR', haR: 'shR', knL: 'hipL', ftL: 'hipL', knR: 'hipR', ftR: 'hipR' };
      function internal(i, d) {
        const j = T[ANCHOR[PH_PTS[i][0]]], wi = wOf(i), wj = wOf(j), sw = wi + wj;
        if (sw <= 0) return;
        for (let q = 0; q < 3; q++) { pts[i].x[q] += d[q] * (wi / sw); pts[j].x[q] -= d[q] * (wj / sw); }
      }
      // cap a positional correction so it can add at most vmax m/s of speed in one substep (keeps soft forces from exploding)
      const cap = (d, vmax, h) => { const l = v3.len(d), m = vmax * h; return l > m ? v3.mul(d, m / l) : d; };
      function ground(p, wgt, h) {
        if (p.x[1] >= p.r) return;
        const dpen = p.r - p.x[1]; p.x[1] = p.r; p.c = true;
        if (!wgt) return;
        const tx = p.x[0] - p.p[0], tz = p.x[2] - p.p[2], tl = Math.hypot(tx, tz), mu = P.friction;
        if (tl < mu * 1.15 * dpen + 1e-7) { p.x[0] = p.p[0]; p.x[2] = p.p[2]; }
        else { const k = (mu * dpen) / tl; p.x[0] -= tx * k; p.x[2] -= tz * k; }
      }

      function substep(h) {
        const g = P.gravity, damp = Math.max(0, 1 - P.drag * h);
        const alphaBone = Math.pow(10, -3 - 5.5 * P.stiff), aT = alphaBone / (h * h);
        // 1. predict
        pts.forEach((p, i) => {
          p.p = p.x.slice(); p.c = false; p.vy0 = p.v[1];
          if (i === held) {
            const d = v3.sub(heldT, p.x), dl = v3.len(d), mx = 18 * h;
            p.x = v3.add(p.x, dl > mx ? v3.mul(d, mx / dl) : d); return;
          }
          p.v[1] -= g * h; p.v = v3.mul(p.v, damp); p.x = v3.add(p.x, v3.mul(p.v, h));
        });
        if (ball.on) { ball.p = ball.x.slice(); ball.c = false; ball.vy0 = ball.v[1]; ball.v[1] -= g * h; ball.v = v3.mul(ball.v, damp); ball.x = v3.add(ball.x, v3.mul(ball.v, h)); }
        fr = frame();
        links.forEach((l) => (l.lam = 0));
        const pose = POSES3[P.pose], musc = P.pose === 'Limp' ? 0 : P.muscle, bal = P.pose === 'Limp' ? 0 : P.balance;
        const feetDown = pts[T.ftL].x[1] < pts[T.ftL].r + 0.03 || pts[T.ftR].x[1] < pts[T.ftR].r + 0.03;
        // 2. solve
        for (let it = 0; it < P.iters; it++) {
          links.forEach((l) => { l.strain = dist3(l.a, l.b, l.rest, l.kind === 'neck' ? aT * 40 : l.kind === 'torso' ? 1e-9 / (h * h) : aT, l) / l.rest; });
          if (P.limits) {
            const f = fr.f, r = fr.r, nf = v3.mul(f, -1), nr = v3.mul(r, -1);
            limit(T.knL, T.hipL, T.ftL, f, 0.005); limit(T.knR, T.hipR, T.ftR, f, 0.005);
            limit(T.elL, T.shL, T.haL, nf, 0.0); limit(T.elR, T.shR, T.haR, nf, 0.0);
            limit(T.knL, T.hipL, -1, f, -0.12); limit(T.knR, T.hipR, -1, f, -0.12);
            limit(T.knL, T.hipL, -1, r, -0.06); limit(T.knR, T.hipR, -1, nr, -0.06);
            [[T.hipL, T.ftL, 0.3], [T.hipR, T.ftR, 0.3], [T.shL, T.haL, 0.14], [T.shR, T.haR, 0.14], [T.knL, T.chest, 0.3], [T.knR, T.chest, 0.3], [T.head, T.chest, 0.26], [T.head, T.shL, 0.21], [T.head, T.shR, 0.21]]
              .forEach(([i, j, m]) => { if (dist3(i, j, m, 0, null, true) < 0) limitHits.add(i); });
          }
          if (P.selfcol) selfPairs.forEach(([i, j]) => dist3(i, j, pts[i].r + pts[j].r, 0, null, true));
          // muscles pull limbs toward the pose, measured in the torso's frame
          if (musc > 0) {
            // a muscle is a spring with compliance alpha = 1 / stiffness (N/m), solved the XPBD way
            const kN = 16000 * musc * musc, aM = 1 / kN / (h * h);
            for (const n in pose) {
              const i = T[n], l = pose[n], tg = v3.add(fr.O, v3.add(v3.mul(fr.r, l[0]), v3.add(v3.mul(fr.u, l[1]), v3.mul(fr.f, l[2]))));
              const wEff = wOf(i) + wOf(T[ANCHOR[n]]);
              internal(i, cap(v3.mul(v3.sub(tg, pts[i].x), wEff / (wEff + aM)), 150 * h, h)); // at most 150 m/s² from one muscle
            }
          }
          // balance assist: an upright torque (neck and pelvis move in opposite directions) and the hips over the feet
          // it only recovers a lean up to a limit (12° to 40° with the slider): lean further and it falls, as a person would
          if (bal > 0 && held < 0 && ((feetDown && fr.u[1] > Math.cos((12 + 28 * bal) * Math.PI / 180)) || assist > 0)) {
            const pel = pts[T.pel], nk = pts[T.neck], L = v3.len(v3.sub(nk.x, pel.x));
            // a spring between where the neck is and where it would be upright: stiffness kB (N/m), solved with XPBD compliance
            const want = [pel.x[0], pel.x[1] + L, pel.x[2]], kB = 900 * bal, wn = nk.w, wp = pel.w;
            const d = v3.mul(v3.sub(want, nk.x), 1 / (wn + wp + 1 / kB / (h * h)));
            for (let q = 0; q < 3; q++) { nk.x[q] += d[q] * wn; pel.x[q] -= d[q] * wp; }
          }
          // assisted get-up: the one external force, used only after it has been lying still
          if (assist > 0 && held < 0) {
            // it lifts at a steady speed (pelvis 0.7 m/s, neck 1.1 m/s) instead of a force, so it can never launch the body
            const standY = -pose.ftL[1] + 0.06;
            [[T.pel, standY, 0.7], [T.neck, standY + 0.48, 1.1]].forEach(([i, y, sp]) => {
              const p = pts[i]; if (p.x[1] >= y) return;
              p.x[1] = Math.max(p.x[1], Math.min(y, p.p[1] + sp * assist * h));
            });
          }
          // ball
          if (ball.on) {
            pts.forEach((p, i) => {
              const d = v3.sub(ball.x, p.x), l = v3.len(d), m = ball.r + p.r;
              if (l >= m || l < 1e-9) return;
              const wi = wOf(i), den = ball.w + wi, n = v3.mul(d, 1 / l), c = (m - l) / den;
              for (let q = 0; q < 3; q++) { ball.x[q] += n[q] * c * ball.w; p.x[q] -= n[q] * c * wi; }
            });
          }
          pts.forEach((p, i) => ground(p, i !== held, h));
          if (ball.on) ground(ball, true, h);
        }
        // 3. velocities from positions, then bounce
        const e = P.bounce;
        pts.forEach((p, i) => {
          p.v = v3.mul(v3.sub(p.x, p.p), 1 / h);
          if (p.c && e > 0 && p.vy0 < -0.4) p.v[1] = Math.max(p.v[1], -e * p.vy0);
        });
        if (ball.on) { ball.v = v3.mul(v3.sub(ball.x, ball.p), 1 / h); if (ball.c && ball.vy0 < -0.4) ball.v[1] = Math.max(ball.v[1], -Math.max(e, 0.55) * ball.vy0); }
        // muscle damping: limbs lose speed relative to the torso, so the springs settle instead of ringing
        if (musc > 0) {
          let vt = [0, 0, 0], Mt = 0; TORSO.forEach((n) => { const p = pts[T[n]]; vt = v3.add(vt, v3.mul(p.v, p.m)); Mt += p.m; }); vt = v3.mul(vt, 1 / Mt);
          const kd = Math.min(1, h * 70 * musc);
          for (const n in pose) { const p = pts[T[n]]; if (T[n] === held) continue; for (let q = 0; q < 3; q++) p.v[q] += (vt[q] - p.v[q]) * kd; }
        }
      }

      function stats() {
        let M = 0, com = [0, 0, 0], vc = [0, 0, 0], ke = 0, pe = 0, contacts = 0, maxS = 0;
        pts.forEach((p) => { M += p.m; com = v3.add(com, v3.mul(p.x, p.m)); vc = v3.add(vc, v3.mul(p.v, p.m)); ke += 0.5 * p.m * v3.dot(p.v, p.v); pe += p.m * P.gravity * p.x[1]; if (p.c) contacts++; });
        links.forEach((l) => (maxS = Math.max(maxS, Math.abs(l.strain))));
        return { M, com: v3.mul(com, 1 / M), vc: v3.mul(vc, 1 / M), ke, pe, contacts, maxS };
      }

      // camera
      let cam = null;
      function camera() {
        const eye = [tgt[0] + dist * Math.cos(pitch) * Math.sin(yaw), tgt[1] + dist * Math.sin(pitch), tgt[2] + dist * Math.cos(pitch) * Math.cos(yaw)];
        const fw = v3.norm(v3.sub(tgt, eye)), rt = v3.norm(v3.cross(fw, [0, 1, 0])), up = v3.cross(rt, fw);
        cam = { eye, fw, rt, up };
      }
      function proj(p) {
        const d = v3.sub(p, cam.eye), z = v3.dot(d, cam.fw);
        if (z < 0.15) return null;
        return { x: w / 2 + (v3.dot(d, cam.rt) / z) * F, y: h * 0.52 - (v3.dot(d, cam.up) / z) * F, s: F / z, z };
      }
      function unproj(sx, sy, z) {
        return v3.add(cam.eye, v3.add(v3.mul(cam.fw, z), v3.add(v3.mul(cam.rt, ((sx - w / 2) / F) * z), v3.mul(cam.up, (-(sy - h * 0.52) / F) * z))));
      }

      // input: grab a joint (or the ball), or orbit the camera
      const pos = (e) => { const r = cv.c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
      cv.c.addEventListener('pointerdown', (e) => {
        if (!cam) return;
        const [mx, my] = pos(e); let best = -1, bd = 30 * 30;
        pts.forEach((p, i) => { const q = proj(p.x); if (!q) return; const d = (q.x - mx) ** 2 + (q.y - my) ** 2; if (d < bd) { bd = d; best = i; } });
        cv.c.setPointerCapture(e.pointerId);
        if (best >= 0) { held = best; heldZ = proj(pts[best].x).z; heldT = pts[best].x.slice(); cv.c.style.cursor = 'grabbing'; }
        else orbit = { x: mx, y: my, yaw, pitch };
      });
      cv.c.addEventListener('pointermove', (e) => {
        const [mx, my] = pos(e);
        if (held >= 0) { heldT = unproj(mx, my, heldZ); heldT[1] = Math.max(heldT[1], pts[held].r); }
        else if (orbit) { yaw = orbit.yaw - (mx - orbit.x) * 0.008; pitch = clamp(orbit.pitch + (my - orbit.y) * 0.006, 0.04, 1.35); }
      });
      const release = () => {
        if (held >= 0) { const p = pts[held], sp = v3.len(p.v); if (sp > 14) p.v = v3.mul(p.v, 14 / sp); }
        held = -1; orbit = null; cv.c.style.cursor = 'grab';
      };
      cv.c.addEventListener('pointerup', release); cv.c.addEventListener('pointercancel', release);

      function act(k) {
        if (k === 'reset') { reset(); note = 'reset'; }
        if (k === 'drop') { place(2.2, Math.random() * TAU, rand(-3, 3), rand(0.8, 2.4) * (Math.random() < 0.5 ? -1 : 1)); note = 'dropped from 2.2 m'; }
        if (k === 'push') {
          if (!cam) camera();
          const dir = v3.norm([cam.fw[0], 0, cam.fw[2]]), J = 300, M = pts.reduce((a, p) => a + p.m, 0), dv = J / M;
          TORSO.concat(['head']).forEach((n) => { const p = pts[T[n]]; p.v = v3.add(p.v, v3.mul(dir, dv * (n === 'pel' || n.startsWith('hip') ? 0.6 : 1.3))); });
          note = `push: 300 N·s → Δv ${dv.toFixed(1)} m/s`;
        }
        if (k === 'ball') {
          if (!cam) camera();
          const st = stats(), aim = v3.add(st.com, [0, 0.35, 0]), from = v3.add(aim, v3.add(v3.mul(cam.rt, -2.2), [0, 0.5, 0]));
          ball.on = true; ball.t = 0; ball.w = 1 / P.ballMass; ball.r = clamp(0.08 + P.ballMass * 0.006, 0.09, 0.3);
          ball.x = from.slice(); ball.p = from.slice();
          const d = v3.sub(aim, from), tt = 0.32; ball.v = [d[0] / tt, d[1] / tt + 0.5 * P.gravity * tt, d[2] / tt];
          note = `ball: ${P.ballMass} kg at ${v3.len(ball.v).toFixed(1)} m/s`;
        }
        if (k === 'copy') {
          const out = { world: { gravity: P.gravity, timeScale: P.tscale, substeps: P.substeps, solverIterations: P.iters, linearDamping: P.drag },
            body: { totalMassKg: P.mass, realisticMassSplit: P.split, boneCompliance: +Math.pow(10, -3 - 5.5 * P.stiff).toExponential(2), jointLimits: P.limits, selfCollision: P.selfcol },
            material: { friction: P.friction, restitution: P.bounce }, muscles: { pose: P.pose, strength: P.muscle, balanceAssist: P.balance } };
          const txt = JSON.stringify(out, null, 2);
          try { navigator.clipboard.writeText(txt).then(() => { note = 'settings copied as JSON'; noteT = 2.5; }, () => { note = 'copy blocked: see console'; noteT = 2.5; console.log(txt); }); } catch (e2) { console.log(txt); }
          note = 'copying settings…';
        }
        noteT = 2.5;
      }

      const DEMO = ['push', 'ball', 'drop', 'ball', 'push'];
      const L1 = loop((dt, now) => {
        dt = Math.min(dt, 1 / 30);
        if (!(dt > 0)) return; // the first frame can report 0, and a zero timestep would divide by zero
        setMasses();
        if (P.auto && idle.idle() && held < 0) {
          yaw += dt * 0.12; demoT -= dt;
          if (demoT <= 0 && (state === 'standing' || state === 'lying')) { act(DEMO[demoI++ % DEMO.length]); demoT = 4.5; }
        }
        const n = Math.round(P.substeps), hh = (dt * P.tscale) / n;
        limitHits = new Set();
        for (let i = 0; i < n; i++) substep(hh);
        if (ball.on) { ball.t += dt; if (ball.t > 7) ball.on = false; }
        const st = stats();
        // what is it doing?
        const pel = pts[T.pel].x, nk = pts[T.neck].x, up = fr.u[1], sp = v3.len(st.vc);
        const feet = pts[T.ftL].c || pts[T.ftR].c, standY = -(POSES3[P.pose] || STAND_T).ftL[1] + 0.06;
        if (held >= 0) state = 'held';
        else if (!st.contacts) state = 'airborne';
        else if (feet && up > 0.8 && pel[1] > standY * 0.8) state = 'standing';
        else if (assist > 0) state = 'getting up';
        else if (nk[1] < 0.55 && sp < 0.35) state = 'lying';
        else state = 'falling';
        const upNow = state === 'standing'; if (wasUp && (state === 'lying' || (state === 'falling' && nk[1] < 0.6))) { if (wasUp) falls++; wasUp = false; } if (upNow) wasUp = true;
        restT = state === 'lying' ? restT + dt : 0;
        const canStand = P.pose !== 'Limp' && P.balance > 0.3 && P.muscle > 0.2 && held < 0;
        if (canStand && restT > 1.4 && assist === 0) assist = 0.01;
        if (assist > 0) { assist = Math.min(1, assist + dt * 0.8); if (state === 'standing' || !canStand || assist >= 1) { if (state === 'standing' || !canStand) assist = 0; } }
        if (assist >= 1 && state !== 'standing') { assist = state === 'lying' ? 0.01 : assist; }
        // camera follows the centre of mass
        tgt = [lerp(tgt[0], st.com[0], 1 - Math.exp(-dt * 2)), 0.85, lerp(tgt[2], st.com[2], 1 - Math.exp(-dt * 2))];
        camera();
        noteT = Math.max(0, noteT - dt);

        // ── draw ──
        x.clearRect(0, 0, w, h);
        const sky = x.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, CARD); sky.addColorStop(1, PAPER); x.fillStyle = sky; x.fillRect(0, 0, w, h);
        // floor grid, cut into short pieces so lines behind the camera drop out
        x.lineWidth = 1;
        const gx0 = Math.round(tgt[0]), gz0 = Math.round(tgt[2]);
        for (let a = -6; a <= 6; a++) for (const axis of [0, 1]) {
          x.strokeStyle = a === 0 ? MUTED : LINE; x.beginPath(); let pen = false;
          for (let b = -6; b <= 6; b += 0.5) {
            const wp = axis ? [gx0 + a, 0, gz0 + b] : [gx0 + b, 0, gz0 + a], q = proj(wp);
            if (!q) { pen = false; continue; }
            if (pen) x.lineTo(q.x, q.y); else { x.moveTo(q.x, q.y); pen = true; }
          }
          x.globalAlpha = 0.7; x.stroke(); x.globalAlpha = 1;
        }
        // shadows: every bone flattened onto the floor, fainter the higher it is
        x.lineCap = 'round';
        DRAWN.forEach(([a, b]) => {
          const A = pts[T[a]].x, Bp = pts[T[b]].x, qa = proj([A[0], 0, A[2]]), qb = proj([Bp[0], 0, Bp[2]]);
          if (!qa || !qb) return;
          const hgt = (A[1] + Bp[1]) / 2; x.strokeStyle = `rgba(20,20,20,${0.16 * sat(1 - hgt / 2.6)})`; x.lineWidth = Math.max(2, 0.07 * qa.s);
          x.beginPath(); x.moveTo(qa.x, qa.y); x.lineTo(qb.x, qb.y); x.stroke();
        });
        { const hp = pts[T.head].x, q = proj([hp[0], 0, hp[2]]); if (q) { x.fillStyle = `rgba(20,20,20,${0.14 * sat(1 - hp[1] / 2.6)})`; x.beginPath(); x.ellipse(q.x, q.y, 0.12 * q.s, 0.05 * q.s, 0, 0, TAU); x.fill(); } }
        if (ball.on) { const q = proj([ball.x[0], 0, ball.x[2]]); if (q) { x.fillStyle = `rgba(20,20,20,${0.16 * sat(1 - ball.x[1] / 3)})`; x.beginPath(); x.ellipse(q.x, q.y, ball.r * q.s, ball.r * 0.4 * q.s, 0, 0, TAU); x.fill(); } }
        // contacts
        if (P.contacts) pts.forEach((p) => { if (!p.c) return; const q = proj([p.x[0], 0, p.x[2]]); if (!q) return; x.fillStyle = ACCENT; x.globalAlpha = 0.75; x.beginPath(); x.ellipse(q.x, q.y, 0.05 * q.s, 0.02 * q.s, 0, 0, TAU); x.fill(); x.globalAlpha = 1; });
        // centre of mass over the support
        if (P.com) {
          const fl = pts[T.ftL].x, frr = pts[T.ftR].x, ql = proj([fl[0], 0, fl[2]]), qr = proj([frr[0], 0, frr[2]]);
          const sx = frr[0] - fl[0], sz = frr[2] - fl[2], sl = sx * sx + sz * sz || 1, tt = clamp(((st.com[0] - fl[0]) * sx + (st.com[2] - fl[2]) * sz) / sl, 0, 1);
          const dd = Math.hypot(fl[0] + sx * tt - st.com[0], fl[2] + sz * tt - st.com[2]), ok = dd < 0.12 && (pts[T.ftL].c || pts[T.ftR].c);
          if (ql && qr) { x.strokeStyle = ok ? GREEN : MUTED; x.lineWidth = 2; x.setLineDash([4, 3]); x.beginPath(); x.moveTo(ql.x, ql.y); x.lineTo(qr.x, qr.y); x.stroke(); x.setLineDash([]); }
          const qc = proj(st.com), qg = proj([st.com[0], 0, st.com[2]]);
          if (qc && qg) {
            x.strokeStyle = ok ? GREEN : ACCENT; x.lineWidth = 1; x.setLineDash([2, 3]); x.beginPath(); x.moveTo(qc.x, qc.y); x.lineTo(qg.x, qg.y); x.stroke(); x.setLineDash([]);
            x.lineWidth = 2; x.beginPath(); x.ellipse(qg.x, qg.y, 0.1 * qg.s, 0.04 * qg.s, 0, 0, TAU); x.stroke();
          }
        }
        // body: bones and head sorted far to near
        const items3 = DRAWN.map(([a, b]) => { const qa = proj(pts[T[a]].x), qb = proj(pts[T[b]].x); return qa && qb ? { t: 'l', a, b, qa, qb, z: (qa.z + qb.z) / 2 } : null; }).filter(Boolean);
        const qh = proj(pts[T.head].x); if (qh) items3.push({ t: 'h', q: qh, z: qh.z });
        items3.sort((p, q) => q.z - p.z);
        const strainOf = {}; links.forEach((l) => (strainOf[PH_PTS[l.a][0] + PH_PTS[l.b][0]] = l.strain));
        items3.forEach((it) => {
          if (it.t === 'l') {
            const sN = Math.abs(strainOf[it.a + it.b] || strainOf[it.b + it.a] || 0);
            x.strokeStyle = P.stress ? `rgb(${Math.round(lerp(20, 232, sat(sN / 0.06)))},${Math.round(lerp(20, 70, sat(sN / 0.06)))},${Math.round(lerp(20, 43, sat(sN / 0.06)))})` : INK;
            x.lineWidth = Math.max(1.5, 0.045 * (it.qa.s + it.qb.s) / 2);
            x.beginPath(); x.moveTo(it.qa.x, it.qa.y); x.lineTo(it.qb.x, it.qb.y); x.stroke();
          } else {
            const r = 0.11 * it.q.s; x.fillStyle = CARD; x.strokeStyle = INK; x.lineWidth = Math.max(1.5, 0.03 * it.q.s);
            x.beginPath(); x.arc(it.q.x, it.q.y, r, 0, TAU); x.fill(); x.stroke();
            // eyes face the torso's forward direction, and only show from the front
            const hp = pts[T.head].x, toCam = v3.norm(v3.sub(cam.eye, hp));
            if (v3.dot(fr.f, toCam) > 0.05) {
              x.fillStyle = INK;
              [-1, 1].forEach((sd) => { const e = v3.add(hp, v3.add(v3.mul(fr.f, 0.1), v3.add(v3.mul(fr.r, sd * 0.04), v3.mul(fr.u, 0.02)))), q = proj(e); if (q) { x.beginPath(); x.arc(q.x, q.y, Math.max(1.2, 0.014 * q.s), 0, TAU); x.fill(); } });
            }
          }
        });
        if (P.stress) limitHits.forEach((i) => { const q = proj(pts[i].x); if (!q) return; x.strokeStyle = ACCENT; x.lineWidth = 1.5; x.beginPath(); x.arc(q.x, q.y, Math.max(4, 0.06 * q.s), 0, TAU); x.stroke(); });
        if (P.vel) pts.forEach((p) => { const sp2 = v3.len(p.v); if (sp2 < 0.15) return; const qa = proj(p.x), qb = proj(v3.add(p.x, v3.mul(p.v, 0.12))); if (!qa || !qb) return; x.strokeStyle = BLUE; x.lineWidth = 1.5; x.beginPath(); x.moveTo(qa.x, qa.y); x.lineTo(qb.x, qb.y); x.stroke(); x.fillStyle = BLUE; x.beginPath(); x.arc(qb.x, qb.y, 2, 0, TAU); x.fill(); });
        if (P.com) { const qc = proj(st.com); if (qc) { x.fillStyle = CARD; x.strokeStyle = INK; x.lineWidth = 1.5; x.beginPath(); x.arc(qc.x, qc.y, 5, 0, TAU); x.fill(); x.stroke(); x.fillStyle = INK; x.beginPath(); x.moveTo(qc.x, qc.y); x.arc(qc.x, qc.y, 5, 0, Math.PI / 2); x.lineTo(qc.x, qc.y); x.arc(qc.x, qc.y, 5, Math.PI, Math.PI * 1.5); x.fill(); } }
        if (ball.on) { const q = proj(ball.x); if (q) { x.fillStyle = HL; x.strokeStyle = INK; x.lineWidth = 1.5; x.beginPath(); x.arc(q.x, q.y, ball.r * q.s, 0, TAU); x.fill(); x.stroke(); } }
        if (held >= 0) { const q = proj(pts[held].x); if (q) { x.strokeStyle = ACCENT; x.lineWidth = 2; x.beginPath(); x.arc(q.x, q.y, 9, 0, TAU); x.stroke(); } }
        // labels
        x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.font = font(11, 700); x.fillStyle = INK; x.fillText(state, 12, 20);
        x.font = font(11); x.fillStyle = MUTED; x.fillText(noteT > 0 ? note : 'drag a joint · drag empty space to orbit', 12, 36);
        readT -= dt;
        if (readT <= 0) {
          readT = 0.2;
          api.read({ state, 'centre of mass': `${st.com[1].toFixed(2)} m high`, speed: `${v3.len(st.vc).toFixed(2)} m/s`, 'kinetic energy': `${Math.round(st.ke)} J`, 'potential energy': `${Math.round(st.pe)} J`, contacts: String(st.contacts), 'max stretch': `${(st.maxS * 100).toFixed(1)}%`, 'limits active': String(limitHits.size), substep: `${(hh * 1000).toFixed(2)} ms`, falls: String(falls) });
        }
      });
      return {
        start() { idle.poke(); L1.start(); }, stop() { L1.stop(); release(); },
        update(k, v) { if (k === 'preset' && PRESETS3[v]) for (const [kk, vv] of Object.entries(PRESETS3[v])) { P[kk] = vv; api.set(kk, vv); } },
        act,
      };
    },
  });

  /* ═════════ Goo and spiders: movie-inspired powers, built as originals ═════════ */
  const SEC2 = 'creatures';
  IX.sections[SEC2] = {
    title: 'Goo and spiders',
    intro: 'Powers inspired by superhero films, built from scratch: a living black goo that reaches for you and bonds with a host, spiders that walk on eight legs and hunt, and a figure that swings between buildings on silk.',
    tags: ['Canvas 2D', 'Metaballs', 'Verlet ropes', 'Procedural gait', 'Pendulum physics'],
  };

  /* ───────── Living goo ───────── */
  add({
    section: SEC2,
    name: 'Living goo',
    desc: 'A glossy black goo that crawls after your cursor and reaches out with tendrils. Hold still near it and it grabs your cursor; pull away fast and the strand snaps. Click empty space to make it leap, and click the figure to make the goo bond with it.',
    stack: 'Canvas 2D · metaball field with lighting · Verlet tendrils',
    thought: [
      ['Idea', 'Living goo in films reads as alive because it is never still and always reaching: it tests the air, grabs, stretches and snaps back. The goal was a liquid that feels like it wants something, and that wraps a body like a second skin.'],
      ['How', 'The goo is a few dozen soft particles held in a blob by springs, plus tendrils made of short Verlet ropes. Every particle adds to a smooth field, and wherever the field passes a threshold there is goo, so separate drops merge and split like liquid. The field’s slope gives a surface normal at each pixel, which lights it with a sharp highlight and a rim, so it looks wet.'],
      ['Detail', 'A tendril only grabs your cursor if you hold still within reach; a fast pull stretches it until it snaps and sheds drops. Bonding sends every particle to a spot along the figure’s bones, with thicker goo on the head and torso, so the merged field turns a thin stick figure into a bulky black silhouette. Click it again and the goo splashes off and regroups.'],
    ],
    controls: [
      { type: 'range', key: 'reach', label: 'Tendril reach', min: 0.5, max: 1.6, step: 0.05, value: 1, unit: '×' },
      { type: 'range', key: 'count', label: 'Tendrils', min: 1, max: 8, step: 1, value: 4 },
      { type: 'range', key: 'wobble', label: 'Wobble', min: 0, max: 1, step: 0.05, value: 0.5, hint: 'How restless and jelly-like the goo is.' },
      { type: 'toggle', key: 'host', label: 'Host figure', value: true },
      { type: 'toggle', key: 'auto', label: 'Act on its own', value: true },
      { type: 'button', key: 'bond', label: 'Bond / let go' },
    ],
    build(s, P, api) {
      const cv = IX.canvas(s), x = cv.ctx, idle = idler(s, 3500), Tk = track(cv.c), fx = FX();
      cv.c.style.cursor = 'crosshair';
      const off = document.createElement('canvas'), ox = off.getContext('2d');
      let w = 1, h = 1, L = 40, floor = 1, S = 1.5, gw = 1, gh = 1, field = null, gxA = null, gyA = null, img = null;
      const NB = 30, body = [], tend = [];
      const C = { x: 0, y: 0, vx: 0, vy: 0, air: false };
      let state = 'free', stT = 0, bondK = 0, zip = null, hostX = 0, auto = 2, said = '', grabbed = 0, snaps = 0, flex = 0;
      cv.onresize = () => {
        w = cv.w; h = cv.h; L = clamp(h * 0.19, 26, 70); floor = h - 20; S = w * h > 260000 ? 2 : 1.5;
        gw = Math.ceil(w / S); gh = Math.ceil(h / S); off.width = gw; off.height = gh;
        field = new Float32Array(gw * gh); gxA = new Float32Array(gw * gh); gyA = new Float32Array(gw * gh); img = ox.createImageData(gw, gh);
        hostX = w * 0.74; if (!C.x) { C.x = w * 0.3; C.y = floor; }
        C.x = clamp(C.x, 20, w - 20);
      };
      cv.onresize();
      // blob particles: a dome of offsets around the centre, and a slot on the host's bones for bonding
      const BONES = [['neck', 'pel', 7, 0.2], ['head', 'head', 5, 0.24], ['sh', 'eL', 2, 0.15], ['eL', 'hL', 2, 0.13], ['sh', 'eR', 2, 0.15], ['eR', 'hR', 2, 0.13], ['pel', 'kL', 2, 0.15], ['kL', 'fL', 2, 0.13], ['pel', 'kR', 2, 0.15], ['kR', 'fR', 2, 0.13], ['neck', 'neck', 1, 0.2]];
      const slots = []; BONES.forEach(([a, b, n, r]) => { for (let i = 0; i < n; i++) slots.push({ a, b, t: n === 1 ? 0.5 : i / (n - 1), r }); });
      for (let i = 0; i < NB; i++) { const a = (i / NB) * Math.PI, rr = rand(0.25, 1); body.push({ ox: Math.cos(a) * rr, oy: -Math.sin(a) * rr * 0.75, x: 0, y: 0, vx: 0, vy: 0, ph: rand(0, TAU), slot: slots[i % slots.length], so: rand(-0.4, 0.4) }); }
      body.forEach((b) => { b.x = C.x + b.ox * L * 0.7; b.y = C.y + b.oy * L * 0.7; });
      function makeTendril(k) { const M = 11, pts = []; for (let i = 0; i < M; i++) pts.push({ x: C.x, y: C.y - L * 0.4, px: C.x, py: C.y - L * 0.4 }); return { pts, k, target: null, held: 0, ph: rand(0, TAU), grip: false }; }
      for (let k = 0; k < 8; k++) tend.push(makeTendril(k));

      // the host figure: standing, struggling while it bonds, flexing once bonded
      function hostJ(now) {
        const st = { ...STAND };
        const bk = bondK;
        if (state === 'bonding') { const s2 = Math.sin(now * 14); st.a1 = -0.5 + s2 * 0.6; st.b1 = 0.5 - s2 * 0.6; st.a2 = -0.8; st.b2 = 0.8; st.t = s2 * 0.08; st.h = -s2 * 0.2; }
        if (state === 'bonded') { const br = Math.sin(now * 2.2) * 0.05; st.t = 0.12 + br; st.h = 0.15; st.a1 = -1.3 - flex * 0.4; st.a2 = -1.6; st.b1 = 1.3 + flex * 0.4; st.b2 = 1.6; st.l1 = -0.32; st.l2 = 0.25; st.r1 = 0.32; st.r2 = -0.25; }
        const bulk = 1 + 0.06 * bk;
        const J = fk({ x: hostX, y: floor - (B.th + B.sh) * L * (state === 'bonded' ? 0.93 : 0.985), ...st, t: st.t * (Tk.p.in && Tk.p.x < hostX ? -1 : 1) }, L * bulk);
        return J;
      }
      const near = (px, py, J) => Math.abs(px - J.pel[0]) < L * 0.7 && py > J.head[1] - L * 0.4 && py < floor + 6;

      function bondToggle() {
        if (!P.host) return;
        if (state === 'bonded' || state === 'bonding') { state = 'shed'; stT = 0; body.forEach((b) => { b.vx = rand(-1, 1) * L * 9; b.vy = -rand(3, 9) * L; }); for (let i = 0; i < 14; i++) fx.dot(hostX + rand(-L * 0.4, L * 0.4), floor - L * rand(0.5, 2.4), rand(-260, 260), rand(-420, -120), INK, rand(2, 4), 0.9, 1100); C.x = hostX - L * 0.9; C.y = floor; C.vx = 0; C.vy = 0; }
        else { state = 'approach'; stT = 0; }
      }
      function leap(px, py) {
        const t = tend.find((q) => !q.grip) || tend[0];
        zip = { t, x: px, y: Math.min(py, floor - 4), time: 0 };
        t.target = { x: px, y: zip.y }; t.held = 0;
      }
      cv.c.addEventListener('pointerdown', (e) => {
        const r = cv.c.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top, J = hostJ(performance.now() / 1000);
        if (P.host && near(px, py, J)) bondToggle();
        else if (state === 'free') leap(px, py);
      });

      const L1 = loop((dt, now) => {
        dt = Math.min(dt, 1 / 30); stT += dt; Tk.decay(dt);
        if (!P.host && state !== 'free') { state = 'free'; bondK = 0; }
        const J = hostJ(now), wob = P.wobble, nT = Math.round(P.count), reachL = L * 2.4 * P.reach;
        const cur = Tk.p.in ? { x: Tk.p.x, y: Tk.p.y, sp: Math.hypot(Tk.p.vx, Tk.p.vy) } : null;
        // act on its own: leap about, and now and then bond with the host
        if (P.auto && idle.idle() && !cur) {
          auto -= dt;
          if (auto <= 0) {
            if (P.host && (state === 'bonded' || (state === 'free' && Math.random() < 0.4))) bondToggle();
            else if (state === 'free') leap(rand(w * 0.1, P.host ? w * 0.55 : w * 0.9), rand(h * 0.15, h * 0.6));
            auto = state === 'bonded' ? 3.5 : rand(2.2, 3.5);
          }
        }
        // the blob's centre: crawls toward the cursor, or the host, and can be flung by a leap
        if (state === 'free' || state === 'approach' || state === 'shed') {
          let tx = C.x;
          if (state === 'approach') tx = hostX - L * 0.2;
          else if (cur && !zip) tx = clamp(cur.x, 20, P.host ? hostX - L * 0.9 : w - 20);
          if (zip) {
            zip.time += dt;
            if (zip.t.grip) { const dx = zip.x - C.x, dy = zip.y - L * 0.3 - C.y; C.vx += dx * 14 * dt; C.vy += dy * 14 * dt; C.air = true; }
            if (zip.time > 0.75) { zip.t.target = null; zip.t.grip = false; zip = null; }
          }
          if (C.air) { C.vy += L * 30 * dt; C.x += C.vx * dt; C.y += C.vy * dt; C.vx *= Math.exp(-dt * 1.2); if (C.y >= floor) { C.y = floor; C.air = false; body.forEach((b) => (b.vy += C.vy * 0.4)); C.vy = 0; C.vx *= 0.3; } }
          else { const want = clamp((tx - C.x) * 3, -L * 2.2, L * 2.2); C.vx += (want - C.vx) * Math.min(1, dt * 3); C.x += C.vx * dt; }
          C.x = clamp(C.x, 16, w - 16);
          if (state === 'approach' && Math.abs(C.x - (hostX - L * 0.2)) < L * 0.5) { state = 'bonding'; stT = 0; }
          if (state === 'shed' && stT > 1.1) state = 'free';
        }
        if (state === 'bonding') { bondK = Math.min(1, bondK + dt / 1.4); if (bondK >= 1) { state = 'bonded'; stT = 0; } }
        else if (state !== 'bonded') bondK = Math.max(0, bondK - dt * 2);
        flex = state === 'bonded' ? Math.max(0, Math.sin(stT * 2.5)) : 0;
        // particles: springs to the blob shape, or to their slots on the host's bones
        const crawl = Math.sin(now * 9) * sat(Math.abs(C.vx) / L);
        body.forEach((b, i) => {
          let tx, ty;
          if (state === 'bonding' || state === 'bonded') {
            const sl = b.slot, A = J[sl.a], Bp = J[sl.b], p2 = P2(A, Bp, sl.t);
            const k = state === 'bonding' ? E.io3(sat(bondK * 1.6 - (i % 7) * 0.08)) : 1;
            const blobX = C.x + b.ox * L * 0.7, blobY = C.y + b.oy * L * 0.6;
            tx = lerp(blobX, p2[0] + b.so * L * 0.12, k); ty = lerp(blobY, p2[1] + Math.sin(now * 3 + b.ph) * L * 0.03, k);
          } else {
            const sq = C.air ? 0.85 : 1;
            tx = C.x + b.ox * L * (0.75 + crawl * 0.08) / sq + Math.sin(now * 2.3 + b.ph) * L * 0.08 * wob;
            ty = C.y - 4 + b.oy * L * 0.6 * sq + Math.cos(now * 1.9 + b.ph) * L * 0.06 * wob;
          }
          const ks = state === 'shed' ? 20 : 90 + 140 * (1 - wob), damp = 6 + 10 * (1 - wob);
          b.vx += ((tx - b.x) * ks - b.vx * damp) * dt; b.vy += ((ty - b.y) * ks - b.vy * damp) * dt;
          if (state === 'shed') b.vy += L * 18 * dt;
          b.x += b.vx * dt; b.y += b.vy * dt; if (b.y > floor - 3) { b.y = floor - 3; b.vy *= -0.2; }
        });
        // tendrils: Verlet ropes rooted on the blob (or on the host's back once bonded)
        grabbed = 0;
        tend.forEach((t, k) => {
          const on = k < nT && state !== 'shed' && state !== 'bonding';
          const M = t.pts.length, seg = (reachL / (M - 1)) * (on ? 1 : 0.05);
          const root = state === 'bonded' ? P2(J.neck, J.pel, 0.25 + (k % 3) * 0.15) : [C.x + (k - (nT - 1) / 2) * L * 0.18, C.y - L * 0.45];
          if (state === 'bonded') root[0] -= (J.neck[0] < J.pel[0] ? -1 : 1) * L * 0.05;
          // pick a target: your cursor if it is within reach and slow
          if (on && t !== (zip && zip.t)) {
            const d = cur ? Math.hypot(cur.x - root[0], cur.y - root[1]) : 1e9;
            const mine = cur && k === tend.slice(0, nT).map((q, j) => j).sort((a, b) => Math.hypot(cur.x - tend[a].pts[M - 1].x, cur.y - tend[a].pts[M - 1].y) - Math.hypot(cur.x - tend[b].pts[M - 1].x, cur.y - tend[b].pts[M - 1].y))[0];
            if (t.grip && cur && (cur.sp > 1500 || d > reachL * 1.15)) {
              t.grip = false; t.target = null; snaps++;
              const tip = t.pts[M - 1]; for (let i = 0; i < 7; i++) fx.dot(tip.x, tip.y, rand(-160, 160), rand(-200, 40), INK, rand(1.5, 3.2), 0.8, 900);
              fx.text(tip.x, tip.y - 14, 'snap', MUTED, 11, 0.7);
            } else if (cur && (mine || t.grip) && d < reachL * 0.95 && cur.sp < 500) {
              t.target = { x: cur.x, y: cur.y };
              const tip = t.pts[M - 1]; if (Math.hypot(tip.x - cur.x, tip.y - cur.y) < 8) { t.held += dt; if (t.held > 0.35) t.grip = true; } else t.held = 0;
            } else if (!t.grip) { t.target = null; t.held = 0; }
            if (!cur) { t.grip = false; t.target = null; }
          }
          if (t.grip) grabbed++;
          if (zip && zip.t === t) { const tip = t.pts[M - 1]; if (Math.hypot(tip.x - zip.x, tip.y - zip.y) < 10) t.grip = true; }
          // integrate
          t.pts.forEach((p, i) => {
            if (i === 0) { p.x = root[0]; p.y = root[1]; p.px = p.x; p.py = p.y; return; }
            const vx = (p.x - p.px) * 0.94, vy = (p.y - p.py) * 0.94; p.px = p.x; p.py = p.y; p.x += vx; p.y += vy + (t.target ? 0 : 0.05);
          });
          const tip = t.pts[M - 1];
          if (on) {
            if (t.target) { const kk = t.grip ? 1 : 0.32; tip.x += (t.target.x - tip.x) * kk; tip.y += (t.target.y - tip.y) * kk; }
            else {
              // idle: sway up and outward, tasting the air
              const side = nT === 1 ? 0 : (k / (nT - 1) - 0.5) * 2, a = -Math.PI / 2 + side * 0.9 + Math.sin(now * (1.2 + k * 0.17) + t.ph) * 0.6;
              const len = reachL * (0.45 + 0.2 * Math.sin(now * 0.9 + t.ph));
              tip.x += (root[0] + Math.cos(a) * len - tip.x) * 0.08; tip.y += (root[1] + Math.sin(a) * len - tip.y) * 0.08;
            }
          }
          for (let it = 0; it < 6; it++) {
            for (let i = 1; i < M; i++) {
              const a = t.pts[i - 1], b = t.pts[i], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1e-6;
              const stretch = t.grip ? 1.6 : 1; if (d < seg * stretch && t.target) continue;
              const diff = (d - seg) / d;
              if (i === 1) { b.x -= dx * diff; b.y -= dy * diff; }
              else if (i === M - 1 && t.grip) { a.x += dx * diff; a.y += dy * diff; }
              else { a.x += dx * diff * 0.5; a.y += dy * diff * 0.5; b.x -= dx * diff * 0.5; b.y -= dy * diff * 0.5; }
            }
            if (t.target && t.grip) { tip.x = t.target.x; tip.y = t.target.y; }
            t.pts[0].x = root[0]; t.pts[0].y = root[1];
          }
          t.pts.forEach((p) => { if (p.y > floor - 2) p.y = floor - 2; });
        });
        // a grabbed cursor drags the blob toward it
        if (grabbed && cur && state === 'free') C.vx += clamp(cur.x - C.x, -L * 3, L * 3) * dt * 2;
        fx.step(dt);

        // ── draw ──
        x.clearRect(0, 0, w, h);
        floorLine(x, w, floor);
        if (P.host) {
          shadow(x, hostX, floor + 1, L * 0.42);
          drawFig(x, J, L, { face: J.neck[0] < J.pel[0] ? -1 : 1, mouth: state === 'bonding' ? 'o' : 'flat', closed: state === 'bonded' });
        }
        if (state !== 'bonded' && state !== 'bonding') shadow(x, C.x, floor + 1, L * (C.air ? 0.5 : 0.85) * (C.air ? sat(1 - (floor - C.y) / h) + 0.3 : 1), 0.16);
        // the goo: a metaball field with analytic gradients, lit like a wet surface
        field.fill(0); gxA.fill(0); gyA.fill(0);
        const balls = [];
        body.forEach((b) => { const rb = state === 'bonding' || state === 'bonded' ? lerp(L * 0.3, L * b.slot.r * 1.5, bondK) : L * 0.36; balls.push([b.x, b.y, rb]); });
        tend.forEach((t, k) => { if (k >= nT && !t.pts.some((p, i) => i && Math.hypot(p.x - t.pts[0].x, p.y - t.pts[0].y) > 3)) return; const M = t.pts.length; t.pts.forEach((p, i) => { if (!i) return; const r0 = L * lerp(0.2, 0.1, i / (M - 1)), q = t.pts[i - 1]; balls.push([p.x, p.y, r0], [(p.x + q.x) / 2, (p.y + q.y) / 2, r0]); }); });
        for (const [bx, by, br] of balls) {
          const R = br * 1.6, R2 = R * R, x0 = Math.max(0, Math.floor((bx - R) / S)), x1 = Math.min(gw - 1, Math.ceil((bx + R) / S)), y0 = Math.max(0, Math.floor((by - R) / S)), y1 = Math.min(gh - 1, Math.ceil((by + R) / S));
          for (let gy = y0; gy <= y1; gy++) {
            const dy = gy * S - by, row = gy * gw;
            for (let gx = x0; gx <= x1; gx++) {
              const dx = gx * S - bx, q = (dx * dx + dy * dy) / R2; if (q >= 1) continue;
              const o = 1 - q, idx = row + gx; field[idx] += o * o; const gk = (-4 * o) / R2; gxA[idx] += gk * dx; gyA[idx] += gk * dy;
            }
          }
        }
        const data = img.data, TH = 0.3, lx = -0.45, ly = -0.65, lz = 0.62;
        for (let i = 0, n = gw * gh; i < n; i++) {
          const f = field[i], j = i * 4;
          if (f < TH * 0.6) { data[j + 3] = 0; continue; }
          const gx = gxA[i], gy = gyA[i], gm = Math.hypot(gx, gy) * S + 1e-6, a = sat(0.5 + (f - TH) / gm);
          if (a <= 0) { data[j + 3] = 0; continue; }
          const k2 = 14, nx = -gx * k2 * S, ny = -gy * k2 * S, nz = 1 / (1 + 8 * (f - TH)), nl = Math.hypot(nx, ny, nz), Nx = nx / nl, Ny = ny / nl, Nz = nz / nl;
          const diff = Math.max(0, Nx * lx + Ny * ly + Nz * lz), hx = lx, hy = ly, hz = lz + 1, hl = Math.hypot(hx, hy, hz);
          const spec = Math.pow(Math.max(0, (Nx * hx + Ny * hy + Nz * hz) / hl), 22), rim = Math.pow(1 - Nz, 2) * 0.7;
          const c = 10 + diff * 18 + rim * 40 + spec * 230;
          data[j] = Math.min(255, c * 0.95); data[j + 1] = Math.min(255, c * 0.97); data[j + 2] = Math.min(255, c * 1.08); data[j + 3] = a * 255;
        }
        ox.putImageData(img, 0, 0);
        x.imageSmoothingEnabled = true; x.drawImage(off, 0, 0, gw * S, gh * S);
        if (cur && grabbed) { x.strokeStyle = ACCENT; x.lineWidth = 2; x.beginPath(); x.arc(cur.x, cur.y, 9, 0, TAU); x.stroke(); }
        fx.draw(x);
        const label = { free: grabbed ? 'holding you' : 'hunting', approach: 'heading for the host', bonding: 'bonding', bonded: 'bonded', shed: 'letting go' }[state];
        x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.font = font(11); x.fillStyle = MUTED; x.fillText(label, 12, 20);
        const say = `${label}|${grabbed}|${snaps}|${Math.round(bondK * 10)}`;
        if (say !== said) { said = say; api.read({ state: label, 'tendrils holding': `${grabbed} of ${nT}`, snaps: String(snaps), bond: `${Math.round(bondK * 100)}%` }); }
      });
      return { start() { idle.poke(); L1.start(); }, stop() { L1.stop(); }, act(k) { if (k === 'bond') bondToggle(); } };
    },
  });

  /* ───────── Spider hunt ───────── */
  // leg anchors around the front body (angle from heading), and how far out each foot rests
  const LEGS = [[0.55, 1.05], [1.15, 1.0], [1.95, 0.95], [2.55, 1.05]];
  add({
    section: SEC2,
    name: 'Spider hunt',
    desc: 'Spiders walking on eight legs, seen from above. They follow your cursor at a careful distance and flinch if you lunge at them. Click to release a fly: they stalk it, pounce and wrap it in silk.',
    stack: 'Canvas 2D · procedural gait · two-bone IK',
    thought: [
      ['Idea', 'A spider is unsettling in films because of how it moves: eight legs that each seem to think for themselves, a body that glides while the legs scramble, and a sudden pounce. Getting that motion right matters more than the drawing.'],
      ['How', 'The body steers toward its target; the legs follow on their own. Each foot stays planted until the spot it would rest at has moved too far away, then it lifts and steps ahead of where the body is going. Legs step in two alternating groups of four, the way real spiders walk, so it always stands on four feet. Each leg bends outward with two-bone IK.'],
      ['Detail', 'Spiders keep a wary distance from your cursor and back off if it moves fast toward them. A fly buzzes on a random path; a spider stalks it slowly, then pounces when close, and the catch becomes a little silk bundle. Faint draglines show where each spider has been, and soft offset shadows lift the legs off the surface.'],
    ],
    controls: [
      { type: 'range', key: 'n', label: 'Spiders', min: 1, max: 5, step: 1, value: 2 },
      { type: 'range', key: 'size', label: 'Size', min: 0.6, max: 1.6, step: 0.05, value: 1, unit: '×' },
      { type: 'range', key: 'speed', label: 'Speed', min: 0.5, max: 2, step: 0.05, value: 1, unit: '×' },
      { type: 'toggle', key: 'silk', label: 'Draglines', value: true },
      { type: 'toggle', key: 'auto', label: 'Release flies on its own', value: true },
      { type: 'button', key: 'fly', label: 'Release a fly' },
      { type: 'button', key: 'clear', label: 'Clear the bundles' },
    ],
    build(s, P, api) {
      const cv = IX.canvas(s), x = cv.ctx, idle = idler(s, 3500), Tk = track(cv.c), fx = FX();
      cv.c.style.cursor = 'crosshair';
      let w = 1, h = 1, U = 10, spiders = [], flies = [], wraps = [], autoT = 1.5, caught = 0, steps = 0, said = '';
      cv.onresize = () => { w = cv.w; h = cv.h; U = clamp(Math.min(w, h) * 0.035, 6, 14); };
      cv.onresize();
      function makeSpider(i) {
        const sp = { x: rand(w * 0.2, w * 0.8), y: rand(h * 0.25, h * 0.75), a: rand(0, TAU), v: 0, prey: null, pounce: 0, trail: [], ph: rand(0, TAU), scared: 0, wander: [rand(w * 0.1, w * 0.9), rand(h * 0.1, h * 0.9)], wT: 0, k: rand(0.85, 1.15), feet: [], group: 0 };
        for (let s2 = 0; s2 < 2; s2++) LEGS.forEach(([ang, r], j) => sp.feet.push({ side: s2 ? 1 : -1, ang, r, j, x: 0, y: 0, fx: 0, fy: 0, tx: 0, ty: 0, t: 1, grp: (j + s2) % 2 }));
        sp.feet.forEach((f) => { const p = restOf(sp, f); f.x = f.fx = f.tx = p[0]; f.y = f.fy = f.ty = p[1]; });
        return sp;
      }
      const sizeOf = (sp) => U * P.size * sp.k;
      function restOf(sp, f) {
        const z = sizeOf(sp), a = sp.a + f.side * f.ang, ax = sp.x + Math.cos(sp.a) * z * 0.35, ay = sp.y + Math.sin(sp.a) * z * 0.35;
        return [ax + Math.cos(a) * z * 3.3 * f.r, ay + Math.sin(a) * z * 3.3 * f.r];
      }
      function addFly(px, py) { flies.push({ x: px != null ? px : rand(w * 0.1, w * 0.9), y: py != null ? py : rand(h * 0.1, h * 0.9), vx: rand(-60, 60), vy: rand(-60, 60), ph: rand(0, TAU), t: 0 }); if (flies.length > 6) flies.shift(); }
      cv.c.addEventListener('pointerdown', (e) => { const r = cv.c.getBoundingClientRect(); addFly(e.clientX - r.left, e.clientY - r.top); });

      const L1 = loop((dt, now) => {
        dt = Math.min(dt, 1 / 30); Tk.decay(dt);
        while (spiders.length < P.n) spiders.push(makeSpider(spiders.length));
        if (spiders.length > P.n) spiders.length = P.n;
        if (P.auto && idle.idle() && flies.length < 1) { autoT -= dt; if (autoT <= 0) { addFly(); autoT = rand(3, 5); } }
        const cur = Tk.p.in ? { x: Tk.p.x, y: Tk.p.y, vx: Tk.p.vx, vy: Tk.p.vy } : null;
        // flies buzz about on a jittery path
        flies.forEach((f) => {
          f.t += dt; f.vx += rand(-1, 1) * 900 * dt; f.vy += rand(-1, 1) * 900 * dt; const sp = Math.hypot(f.vx, f.vy), mx = 140; if (sp > mx) { f.vx *= mx / sp; f.vy *= mx / sp; }
          f.x += f.vx * dt; f.y += f.vy * dt; if (f.x < 10 || f.x > w - 10) f.vx *= -1; if (f.y < 10 || f.y > h - 10) f.vy *= -1; f.x = clamp(f.x, 10, w - 10); f.y = clamp(f.y, 10, h - 10);
        });
        spiders.forEach((sp, si) => {
          const z = sizeOf(sp), vmax = z * 9 * P.speed;
          // choose what to go after: the nearest fly, else your cursor (at a wary distance), else wander
          if (sp.prey && !flies.includes(sp.prey)) sp.prey = null;
          if (!sp.prey && flies.length) sp.prey = flies.reduce((b, f) => (Math.hypot(f.x - sp.x, f.y - sp.y) < Math.hypot(b.x - sp.x, b.y - sp.y) ? f : b));
          let tx, ty, stop = z * 1.2, speedK = 1;
          if (sp.prey) { tx = sp.prey.x; ty = sp.prey.y; const d = Math.hypot(tx - sp.x, ty - sp.y); speedK = d < z * 10 ? 0.45 : 1; stop = 0; if (d < z * 7 && sp.pounce <= 0) sp.pounce = 0.28; }
          else if (cur) {
            tx = cur.x; ty = cur.y; stop = z * 7;
            const toMe = [sp.x - cur.x, sp.y - cur.y], dd = Math.hypot(...toMe) || 1, closing = (cur.vx * toMe[0] + cur.vy * toMe[1]) / dd;
            if (closing > 500 && dd < z * 16) sp.scared = 0.7;
          } else { sp.wT -= dt; if (sp.wT <= 0 || Math.hypot(sp.wander[0] - sp.x, sp.wander[1] - sp.y) < z * 3) { sp.wander = [rand(w * 0.1, w * 0.9), rand(h * 0.1, h * 0.9)]; sp.wT = rand(3, 6); } tx = sp.wander[0]; ty = sp.wander[1]; speedK = 0.55; }
          // keep apart from the other spiders
          spiders.forEach((o) => { if (o === sp) return; const dx = sp.x - o.x, dy = sp.y - o.y, d = Math.hypot(dx, dy); if (d < z * 7 && d > 0) { tx += (dx / d) * z * 6; ty += (dy / d) * z * 6; } });
          let want = Math.atan2(ty - sp.y, tx - sp.x), dist = Math.hypot(tx - sp.x, ty - sp.y), vt = dist > stop ? vmax * speedK * sat((dist - stop) / (z * 4)) : 0;
          if (sp.scared > 0) { sp.scared -= dt; const away = Math.atan2(sp.y - cur.y, sp.x - cur.x); vt = vmax * 1.6; want = away; }
          if (sp.pounce > 0) { sp.pounce -= dt; vt = vmax * 4.5; }
          let da = ((want - sp.a + Math.PI * 3) % TAU) - Math.PI; if (sp.scared > 0) da = da; // turn faster when slow
          sp.a += clamp(da, -1, 1) * Math.min(1, dt * (sp.pounce > 0 ? 14 : 5));
          const along = Math.cos(da);
          sp.v += (vt * Math.max(0.15, along) - sp.v) * Math.min(1, dt * (sp.pounce > 0 ? 20 : 6));
          sp.x += Math.cos(sp.a) * sp.v * dt; sp.y += Math.sin(sp.a) * sp.v * dt;
          sp.x = clamp(sp.x, z * 2, w - z * 2); sp.y = clamp(sp.y, z * 2, h - z * 2);
          // catch
          if (sp.prey && Math.hypot(sp.prey.x - sp.x - Math.cos(sp.a) * z, sp.prey.y - sp.y - Math.sin(sp.a) * z) < z * 1.6) {
            flies.splice(flies.indexOf(sp.prey), 1); caught++;
            wraps.push({ x: sp.prey.x, y: sp.prey.y, a: rand(0, TAU), t: 0 }); if (wraps.length > 14) wraps.shift();
            fx.text(sp.prey.x, sp.prey.y - 14, 'caught', MUTED, 11, 0.8); sp.prey = null; sp.pounce = 0;
          }
          // legs: a foot steps when its resting spot has drifted too far, two groups taking turns
          const moving = Math.abs(sp.v) > 2 || Math.abs(da) > 0.2;
          const stepping = sp.feet.some((f) => f.t < 1 && f.grp === sp.group);
          if (!stepping) {
            const other = 1 - sp.group;
            const need = sp.feet.some((f) => f.grp === other && Math.hypot(restOf(sp, f)[0] - f.x, restOf(sp, f)[1] - f.y) > z * (moving ? 1.6 : 0.9));
            if (need) {
              sp.group = other;
              sp.feet.forEach((f) => { if (f.grp !== other) return; const r = restOf(sp, f), lead = 0.12 * (1 + sp.v / Math.max(1, vmax)); f.fx = f.x; f.fy = f.y; f.tx = r[0] + Math.cos(sp.a) * sp.v * lead; f.ty = r[1] + Math.sin(sp.a) * sp.v * lead; f.t = 0; steps++; });
            }
          }
          const dur = clamp(0.16 / P.speed / (1 + sp.v / Math.max(1, vmax)), 0.05, 0.2);
          sp.feet.forEach((f) => { if (f.t >= 1) return; f.t = Math.min(1, f.t + dt / dur); const e = E.io3(f.t); f.x = lerp(f.fx, f.tx, e); f.y = lerp(f.fy, f.ty, e); f.lift = Math.sin(f.t * Math.PI); });
          if (P.silk && Math.abs(sp.v) > 1) { const last = sp.trail[sp.trail.length - 1]; if (!last || Math.hypot(last[0] - sp.x, last[1] - sp.y) > 6) sp.trail.push([sp.x - Math.cos(sp.a) * z * 2.2, sp.y - Math.sin(sp.a) * z * 2.2, now]); }
          sp.trail = sp.trail.filter((p) => now - p[2] < 6);
        });
        wraps.forEach((q) => (q.t += dt));
        fx.step(dt);

        // ── draw ──
        x.clearRect(0, 0, w, h);
        x.fillStyle = CARD; x.fillRect(0, 0, w, h);
        // silk
        if (P.silk) spiders.forEach((sp) => { if (sp.trail.length < 2) return; x.lineWidth = 1; for (let i = 1; i < sp.trail.length; i++) { const a = sp.trail[i - 1], b = sp.trail[i]; x.strokeStyle = `rgba(20,20,20,${0.16 * (1 - (now - b[2]) / 6)})`; x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.stroke(); } });
        // silk bundles
        wraps.forEach((q) => { const sc = E.back(sat(q.t / 0.4), 2); x.save(); x.translate(q.x, q.y); x.rotate(q.a); x.scale(sc, sc); x.fillStyle = '#fff'; x.strokeStyle = MUTED; x.lineWidth = 1; x.beginPath(); x.ellipse(0, 0, U * 0.9, U * 0.55, 0, 0, TAU); x.fill(); x.stroke(); for (let i = -2; i <= 2; i++) { x.beginPath(); x.moveTo(i * U * 0.3 - U * 0.2, -U * 0.5); x.lineTo(i * U * 0.3 + U * 0.2, U * 0.5); x.stroke(); } x.restore(); });
        // flies
        flies.forEach((f) => { x.fillStyle = INK; x.beginPath(); x.ellipse(f.x, f.y, U * 0.38, U * 0.26, Math.atan2(f.vy, f.vx), 0, TAU); x.fill(); const flap = Math.abs(Math.sin(now * 60 + f.ph)); x.fillStyle = `rgba(61,111,217,${0.25 + 0.3 * flap})`; [-1, 1].forEach((sd) => { x.beginPath(); x.ellipse(f.x + sd * U * 0.3, f.y - U * 0.2, U * 0.36, U * 0.2 * (0.4 + flap), sd * 0.6, 0, TAU); x.fill(); }); });
        // spiders: shadows first, then legs, then bodies
        const legPath = (sp, f, ox2, oy2) => {
          const z = sizeOf(sp), a = sp.a + f.side * f.ang * 0.55, hip = [sp.x + Math.cos(sp.a) * z * 0.35 + Math.cos(a) * z * 0.5 + ox2, sp.y + Math.sin(sp.a) * z * 0.35 + Math.sin(a) * z * 0.5 + oy2];
          const foot = [f.x + ox2, f.y + oy2], l1 = z * 2.0 * f.r, l2 = z * 2.2 * f.r;
          // knee bends outward (away from the body), whichever side the leg is on
          const cross = Math.cos(sp.a) * (foot[1] - hip[1]) - Math.sin(sp.a) * (foot[0] - hip[0]);
          const [kn, ft] = ik2(hip, foot, l1, l2, cross > 0 ? 1 : -1);
          return [hip, kn, ft];
        };
        spiders.forEach((sp) => {
          const z = sizeOf(sp), sh = z * 0.55;
          x.strokeStyle = 'rgba(20,20,20,0.12)'; x.lineCap = 'round'; x.lineJoin = 'round';
          sp.feet.forEach((f) => { const [hp, kn, ft] = legPath(sp, f, sh * 1.4, sh * 1.8); x.lineWidth = Math.max(1, z * 0.28); x.beginPath(); x.moveTo(hp[0], hp[1]); x.lineTo(kn[0], kn[1]); x.lineTo(ft[0], ft[1]); x.stroke(); });
          x.fillStyle = 'rgba(20,20,20,0.12)'; x.beginPath(); x.ellipse(sp.x - Math.cos(sp.a) * z * 1.3 + sh * 1.6, sp.y - Math.sin(sp.a) * z * 1.3 + sh * 2, z * 1.5, z * 1.15, sp.a, 0, TAU); x.fill();
        });
        spiders.forEach((sp) => {
          const z = sizeOf(sp);
          sp.feet.forEach((f) => {
            const lift = (f.t < 1 ? f.lift : 0) * z * 0.5, [hp, kn, ft] = legPath(sp, f, 0, -lift);
            const knUp = [kn[0], kn[1] - z * 0.35];
            x.strokeStyle = INK; x.lineWidth = Math.max(1.2, z * 0.3); x.beginPath(); x.moveTo(hp[0], hp[1]); x.lineTo(knUp[0], knUp[1]); x.stroke();
            x.lineWidth = Math.max(1, z * 0.2); x.beginPath(); x.moveTo(knUp[0], knUp[1]); x.lineTo(ft[0], ft[1]); x.stroke();
          });
          x.save(); x.translate(sp.x, sp.y); x.rotate(sp.a);
          // abdomen, with a red marking, then the front body, fangs and eyes
          const breathe = 1 + Math.sin(now * 3 + sp.ph) * 0.03;
          x.fillStyle = INK; x.beginPath(); x.ellipse(-z * 1.35, 0, z * 1.55 * breathe, z * 1.2 * breathe, 0, 0, TAU); x.fill();
          x.fillStyle = ACCENT; x.beginPath(); x.moveTo(-z * 1.0, 0); x.lineTo(-z * 1.35, -z * 0.28); x.lineTo(-z * 1.7, 0); x.lineTo(-z * 1.35, z * 0.28); x.closePath(); x.fill();
          x.fillStyle = 'rgba(255,255,255,0.18)'; x.beginPath(); x.ellipse(-z * 1.6, -z * 0.45, z * 0.5, z * 0.22, -0.3, 0, TAU); x.fill();
          x.fillStyle = INK; x.beginPath(); x.ellipse(z * 0.35, 0, z * 0.85, z * 0.7, 0, 0, TAU); x.fill();
          x.strokeStyle = INK; x.lineWidth = Math.max(1, z * 0.18); [-1, 1].forEach((sd) => { x.beginPath(); x.moveTo(z * 1.0, sd * z * 0.25); x.quadraticCurveTo(z * 1.5, sd * z * 0.45, z * 1.55 + Math.sin(now * 8 + sd) * z * 0.1, sd * z * 0.15); x.stroke(); });
          x.fillStyle = '#fff'; [[0.95, -0.18], [0.95, 0.18], [0.78, -0.34], [0.78, 0.34]].forEach(([ex, ey]) => { x.beginPath(); x.arc(ex * z, ey * z, Math.max(0.8, z * 0.09), 0, TAU); x.fill(); });
          x.restore();
        });
        if (cur) { x.strokeStyle = 'rgba(20,20,20,.25)'; x.lineWidth = 1; x.beginPath(); x.arc(cur.x, cur.y, 6, 0, TAU); x.stroke(); }
        fx.draw(x);
        const hunting = spiders.filter((sp) => sp.prey).length, label = hunting ? 'hunting' : cur ? 'watching you' : 'wandering';
        const say = `${label}|${flies.length}|${caught}|${Math.floor(steps / 20)}`;
        if (say !== said) { said = say; api.read({ spiders: `${spiders.length} · ${label}`, flies: String(flies.length), caught: String(caught), 'leg steps': String(steps) }); }
      });
      return { start() { idle.poke(); L1.start(); }, stop() { L1.stop(); }, act(k) { if (k === 'fly') addFly(); if (k === 'clear') wraps = []; } };
    },
  });

  /* ───────── Web swing ───────── */
  add({
    section: SEC2,
    name: 'Web swing',
    desc: 'A stick figure swinging through the city on silk. Press and hold to shoot a line toward your pointer; it sticks to the first building edge it meets. Let go to fly. Swing low and release on the way up to carry your speed.',
    stack: 'Canvas 2D · pendulum and rope physics · ray marching',
    thought: [
      ['Idea', 'Swinging scenes in films feel thrilling because the physics is almost real: you fall, the line catches you, the arc swings you up, and letting go at the right moment flings you forward. Doing that with true pendulum physics makes the timing a skill, not an animation.'],
      ['How', 'The figure is a point mass under gravity. A line is a rope that can only pull: while it is slack you fall freely, and once it is taut the outward part of your velocity is removed, which turns a fall into an arc. Where the line sticks is found by marching along a ray from the hand toward your pointer until it reaches the edge of a building, so it catches rooftops and corners, not empty sky.'],
      ['Detail', 'Releasing as you rise past the bottom of the arc carries the most speed forward, and a fast release throws in a somersault. The body lines up with the rope, the free arm and legs trail behind the motion, and on the street it lands and runs. Left alone, an autopilot picks anchors ahead and times its releases, so the city keeps scrolling by.'],
    ],
    controls: [
      { type: 'range', key: 'grav', label: 'Gravity', min: 0.5, max: 1.6, step: 0.05, value: 1, unit: '×' },
      { type: 'range', key: 'range', label: 'Line range', min: 0.5, max: 1.4, step: 0.05, value: 1, unit: '×' },
      { type: 'toggle', key: 'aim', label: 'Show the aim line', value: true },
      { type: 'toggle', key: 'auto', label: 'Autopilot when idle', value: true },
      { type: 'button', key: 'reset', label: 'Reset' },
    ],
    build(s, P, api) {
      const cv = IX.canvas(s), x = cv.ctx, idle = idler(s, 3000);
      cv.c.style.cursor = 'crosshair'; cv.c.style.touchAction = 'none';
      let w = 1, h = 1, L = 20, street = 1, camX = 0, near = [], far = [], said = '', readT = 0;
      const F = { x: 0, y: 0, vx: 0, vy: 0, rot: 0, spin: 0, face: 1, run: 0, ground: true, prevT: 0, legLag: 0 };
      let web = null, aimPt = null, holding = false, swings = 0, dist0 = 0, best = 0, flightX = null, missT = 0, autoAimA = 0.95;
      cv.onresize = () => { w = cv.w; h = cv.h; L = clamp(h * 0.085, 14, 34); street = h - 16; };
      cv.onresize();
      const mPerPx = () => 1.8 / (2.3 * L);
      function gen(list, x0, x1, minTop, maxTop, wMin, wMax, gapMax) {
        if (!list.length) list.push({ x: x0 - wMax, w: rand(wMin, wMax), top: rand(minTop, maxTop) });
        while (list[list.length - 1].x + list[list.length - 1].w < x1) { const l = list[list.length - 1]; list.push({ x: l.x + l.w + rand(0, gapMax), w: rand(wMin, wMax), top: rand(minTop, maxTop), win: Math.random() < 0.8 }); }
        while (list[0].x > x0) { const f = list[0]; const nw = rand(wMin, wMax); list.unshift({ x: f.x - nw - rand(0, gapMax), w: nw, top: rand(minTop, maxTop), win: true }); }
        while (list.length > 2 && list[1].x + list[1].w < x0) list.shift();
        while (list.length > 2 && list[list.length - 2].x > x1) list.pop();
      }
      function reset() { F.x = 0; F.y = street - (B.th + B.sh) * L; F.vx = 0; F.vy = 0; F.ground = true; F.rot = 0; F.spin = 0; web = null; camX = -w * 0.35; dist0 = 0; near = []; far = []; best = 0; swings = 0; }
      reset();
      const inside = (px, py) => { if (py >= street) return true; for (const b of near) if (px >= b.x && px <= b.x + b.w && py >= b.top) return true; return false; };
      const handOf = () => [F.x + F.face * L * 0.1, F.y - L * 1.15];
      // march a ray from the hand: the line sticks at the edge where a building meets the sky
      function cast(dx, dy) {
        const H = handOf(), l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, range = h * 1.05 * P.range;
        let last = null, was = inside(H[0], H[1]);
        for (let d = 8; d <= range; d += 4) {
          const px = H[0] + ux * d, py = H[1] + uy * d, inn = inside(px, py);
          if (py >= street) return last; // never anchor in the street
          if (was && !inn && last) return last;
          if (!was && inn) return [px, py];
          if (inn) last = [px, py];
          was = inn;
        }
        return null;
      }
      function shoot(dx, dy) {
        const a = cast(dx, dy), H = handOf();
        web = { tip: H.slice(), target: a || [H[0] + (dx / Math.hypot(dx, dy)) * h * P.range, H[1] + (dy / Math.hypot(dx, dy)) * h * P.range], hit: !!a, stuck: false, len: 0, t: 0 };
      }
      function release() {
        if (web && web.stuck) {
          const sp = Math.hypot(F.vx, F.vy); if (sp > h * 1.6 && F.vy < 0) F.spin = 0.75;
          flightX = F.x;
        }
        web = null;
      }
      const toWorld = (e) => { const r = cv.c.getBoundingClientRect(); return [e.clientX - r.left + camX, e.clientY - r.top]; };
      cv.c.addEventListener('pointerdown', (e) => { cv.c.setPointerCapture(e.pointerId); holding = true; const p = toWorld(e), H = handOf(); aimPt = p; shoot(p[0] - H[0], p[1] - H[1]); });
      cv.c.addEventListener('pointermove', (e) => { aimPt = toWorld(e); });
      cv.c.addEventListener('pointerleave', () => { if (!holding) aimPt = null; });
      const up = () => { holding = false; release(); };
      cv.c.addEventListener('pointerup', up); cv.c.addEventListener('pointercancel', up);

      const L1 = loop((dt, now) => {
        dt = Math.min(dt, 1 / 30);
        const g = h * 3.4 * P.grav;
        gen(near, camX - w * 0.6, camX + w * 1.8, h * 0.08, h * 0.5, L * 2.2, L * 5, L * 0.9);
        gen(far, camX * 0.45 - w * 0.6, camX * 0.45 + w * 1.8, h * 0.05, h * 0.42, L * 1.6, L * 3.5, L * 0.3);
        // autopilot: shoot ahead and up near the top of a fall, release on the rise past the anchor
        const pilot = P.auto && idle.idle() && !holding;
        if (pilot) {
          if (!web) {
            missT -= dt;
            if ((F.ground || F.vy > -h * 0.15) && missT <= 0) { const a = autoAimA + rand(-0.15, 0.15); shoot(Math.cos(a) * 1, -Math.sin(a)); missT = 0.15; }
          } else if (web.stuck) {
            const ax = web.target[0] - F.x, ay = web.target[1] - F.y, ang = Math.atan2(-ax, -ay); // angle of the body past the anchor
            if ((F.x > web.target[0] + L * 0.5 && F.vy < 0 && Math.abs(ang) > 0.55) || F.x > web.target[0] + h * 0.6) release();
          } else if (!web.hit && web.t > 0.25) { web = null; autoAimA = rand(0.75, 1.15); }
        }
        // the line flies out, then sticks
        if (web) {
          web.t += dt;
          if (!web.stuck) {
            const H = handOf(), dx = web.target[0] - web.tip[0], dy = web.target[1] - web.tip[1], d = Math.hypot(dx, dy), step = h * 9 * dt;
            if (d <= step) { web.tip = web.target.slice(); if (web.hit) { web.stuck = true; web.len = Math.hypot(web.target[0] - F.x, web.target[1] - F.y) * 0.97; swings++; if (F.ground) { const dx = web.target[0] - F.x, dy = web.target[1] - F.y, d = Math.hypot(dx, dy); F.vx += (dx / d) * h * 1.1; F.vy += (dy / d) * h * 1.1; F.ground = false; } } else if (!holding && !pilot) web = null; }
            else { web.tip[0] += (dx / d) * step; web.tip[1] += (dy / d) * step; }
            if (web && !web.hit && web.t > 0.45) web = null;
            void H;
          }
        }
        // physics
        F.vy += g * dt;
        F.vx *= Math.exp(-dt * 0.08); F.vy *= Math.exp(-dt * 0.08);
        if (web && web.stuck) {
          const A = web.target, dx = F.x - A[0], dy = F.y - A[1], d = Math.hypot(dx, dy) || 1e-6, ux = dx / d, uy = dy / d;
          // a little pump through the bottom of the arc keeps a good swing going
          const tx = -uy, ty = ux, vt = F.vx * tx + F.vy * ty;
          if (dy > 0) { F.vx += tx * Math.sign(vt) * g * 0.25 * dt; F.vy += ty * Math.sign(vt) * g * 0.25 * dt; }
        }
        { const sp = Math.hypot(F.vx, F.vy), mx = h * 3.2; if (sp > mx) { F.vx *= mx / sp; F.vy *= mx / sp; } }
        F.x += F.vx * dt; F.y += F.vy * dt;
        if (web && web.stuck) {
          const A = web.target, dx = F.x - A[0], dy = F.y - A[1], d = Math.hypot(dx, dy) || 1e-6, ux = dx / d, uy = dy / d;
          if (d > web.len) { F.x = A[0] + ux * web.len; F.y = A[1] + uy * web.len; const vr = F.vx * ux + F.vy * uy; if (vr > 0) { F.vx -= vr * ux; F.vy -= vr * uy; } }
          web.len = Math.max(h * 0.22, web.len - h * 0.3 * dt); // reeling in a little adds energy each swing, as a real swinger pulls on the line
        }
        const stand = street - (B.th + B.sh) * L * 0.97;
        if (F.y >= stand) {
          if (!F.ground && flightX != null) { best = Math.max(best, Math.abs(F.x - flightX) * mPerPx()); flightX = null; }
          F.y = stand; if (F.vy > 0) F.vy = 0; F.ground = true; F.spin = 0; F.vx *= Math.exp(-dt * 1.6);
        } else F.ground = false;
        if (F.y < L) { F.y = L; F.vy = Math.max(0, F.vy); }
        if (!F.ground && web === null && flightX == null) flightX = F.x;
        if (Math.abs(F.vx) > 20) F.face = Math.sign(F.vx);
        if (F.spin > 0) { F.spin -= dt; F.rot += (TAU / 0.75) * dt * F.face; if (F.spin <= 0) F.rot = 0; } else F.rot = 0;
        dist0 = Math.max(dist0, F.x * mPerPx());
        camX += (F.x + F.vx * 0.25 - w * 0.42 - camX) * Math.min(1, dt * 3.5);

        // pose
        let t = 0, a1 = -0.3, a2 = -0.3, b1 = 0.3, b2 = 0.3, l1 = -0.15, l2 = 0.1, r1 = 0.15, r2 = 0.1;
        const fc = F.face;
        if (web && web.stuck) {
          const dx = web.target[0] - F.x, dy = web.target[1] - F.y; t = Math.atan2(dx, -dy);
          const om = (t - F.prevT) / Math.max(dt, 1e-3); F.legLag += (clamp(-om * 0.25, -0.9, 0.9) - F.legLag) * Math.min(1, dt * 6);
          l1 = t + F.legLag - 0.25 * fc; l2 = 0.9 * fc; r1 = t + F.legLag + 0.15 * fc; r2 = 0.4 * fc; a1 = -0.6 * fc; a2 = -0.5 * fc; b1 = 2.6 * fc; b2 = 0;
        } else if (F.ground) {
          F.run += Math.abs(F.vx) * dt / (L * 0.5);
          const k = sat(Math.abs(F.vx) / (L * 4)), ph = F.run;
          t = 0.25 * k * fc; l1 = Math.sin(ph) * 0.8 * k; l2 = (0.3 + 0.6 * Math.max(0, -Math.cos(ph))) * k * -fc + 0.05 * fc; r1 = -Math.sin(ph) * 0.8 * k; r2 = (0.3 + 0.6 * Math.max(0, Math.cos(ph))) * k * -fc + 0.05 * fc;
          a1 = -Math.sin(ph) * 0.9 * k - 0.1; a2 = -0.9 * k * fc; b1 = Math.sin(ph) * 0.9 * k + 0.1; b2 = -0.9 * k * fc;
          if (fc < 0) { l2 = -l2; r2 = -r2; }
        } else {
          // flying: lean into the motion, one arm forward, legs trailing
          const va = Math.atan2(F.vx, -F.vy); t = clamp(va * 0.35, -0.9, 0.9); a1 = 1.9 * fc; a2 = 0.2 * fc; b1 = -0.9 * fc; b2 = -0.5 * fc; l1 = t - 0.55 * fc; l2 = 1.1 * fc; r1 = t - 0.2 * fc; r2 = 0.5 * fc;
          F.legLag *= 0.9;
        }
        F.prevT = t;
        const rot = F.rot;
        const J = fk({ x: F.x - camX, y: F.y, t: t + rot, h: 0, a1, a2, b1, b2, l1: l1 + rot, l2, r1: r1 + rot, r2 }, L);
        if (web && web.stuck) { const sh = J.sh, A = [web.target[0] - camX, web.target[1]], [e, hnd] = ik2(sh, [sh[0] + (A[0] - sh[0]) * 0.5, sh[1] + (A[1] - sh[1]) * 0.5], B.ua * L, B.fa * L, -fc); J.eR = e; J.hR = hnd; }

        // ── draw ──
        const sky = x.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#F7EEDC'); sky.addColorStop(1, CARD); x.fillStyle = sky; x.fillRect(0, 0, w, h);
        x.fillStyle = 'rgba(232,70,43,0.18)'; x.beginPath(); x.arc(w * 0.8, h * 0.28, h * 0.12, 0, TAU); x.fill();
        far.forEach((b) => { const bx = b.x - camX * 0.45; if (bx > w || bx + b.w < 0) return; x.fillStyle = '#E4DFD4'; x.fillRect(bx, b.top, b.w, h); });
        near.forEach((b) => {
          const bx = b.x - camX; if (bx > w || bx + b.w < 0) return;
          x.fillStyle = PAPER2; x.fillRect(bx, b.top, b.w, street - b.top); x.strokeStyle = LINE; x.lineWidth = 1; x.strokeRect(bx + 0.5, b.top + 0.5, b.w - 1, street - b.top);
          x.fillStyle = '#D5D1C8'; x.fillRect(bx - 2, b.top - 3, b.w + 4, 4);
          if (b.win) { const ww = L * 0.28, gap = L * 0.5; x.fillStyle = 'rgba(138,134,125,0.28)'; for (let yy = b.top + gap; yy < street - gap; yy += gap) for (let xx = bx + gap * 0.6; xx < bx + b.w - ww - gap * 0.3; xx += gap) x.fillRect(xx, yy, ww, ww * 1.3); }
        });
        x.fillStyle = '#DAD6CD'; x.fillRect(0, street, w, h - street); x.strokeStyle = MUTED; x.beginPath(); x.moveTo(0, street + 0.5); x.lineTo(w, street + 0.5); x.stroke();
        // aim line
        if (P.aim && aimPt && !(web && web.stuck)) {
          const H = handOf(), a = cast(aimPt[0] - H[0], aimPt[1] - H[1]), d = Math.hypot(aimPt[0] - H[0], aimPt[1] - H[1]) || 1, rr = h * 1.05 * P.range;
          const end = a || [H[0] + ((aimPt[0] - H[0]) / d) * rr, H[1] + ((aimPt[1] - H[1]) / d) * rr];
          x.strokeStyle = a ? ACCENT : MUTED; x.globalAlpha = 0.6; x.setLineDash([4, 5]); x.lineWidth = 1; x.beginPath(); x.moveTo(H[0] - camX, H[1]); x.lineTo(end[0] - camX, end[1]); x.stroke(); x.setLineDash([]); x.globalAlpha = 1;
          if (a) { x.strokeStyle = ACCENT; x.beginPath(); x.arc(a[0] - camX, a[1], 5, 0, TAU); x.stroke(); }
        }
        // the line
        if (web) {
          const hand = web.stuck ? J.hR : [handOf()[0] - camX, handOf()[1]], tip = [web.tip[0] - camX, web.tip[1]];
          x.strokeStyle = INK; x.lineWidth = 1.4; x.beginPath(); x.moveTo(hand[0], hand[1]);
          if (web.stuck) x.lineTo(tip[0], tip[1]); else x.quadraticCurveTo((hand[0] + tip[0]) / 2, (hand[1] + tip[1]) / 2 + 6, tip[0], tip[1]);
          x.stroke();
          if (web.stuck) { x.lineWidth = 1; for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; x.beginPath(); x.moveTo(tip[0], tip[1]); x.lineTo(tip[0] + Math.cos(a) * 5, tip[1] + Math.sin(a) * 5); x.stroke(); } }
        }
        shadow(x, F.x - camX, street + 2, L * 0.4 * sat(1 - (street - F.y) / h + 0.2));
        drawFig(x, J, L, { face: fc, mouth: web && web.stuck ? 'smile' : F.spin > 0 ? 'o' : 'smile' });
        const state = F.spin > 0 ? 'flipping' : web && web.stuck ? 'swinging' : F.ground ? (Math.abs(F.vx) > L ? 'running' : 'standing') : 'flying';
        x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.font = font(11, 700); x.fillStyle = INK; x.fillText(`${Math.round(Math.hypot(F.vx, F.vy) * mPerPx() * 3.6)} km/h`, 12, 20);
        x.font = font(11); x.fillStyle = MUTED; x.fillText(`${state} · ${Math.round(dist0)} m`, 12, 35);
        readT -= dt;
        if (readT <= 0) { readT = 0.2; api.read({ state, speed: `${Math.round(Math.hypot(F.vx, F.vy) * mPerPx() * 3.6)} km/h`, height: `${Math.max(0, (stand - F.y) * mPerPx()).toFixed(1)} m`, distance: `${Math.round(dist0)} m`, swings: String(swings), 'longest flight': `${best.toFixed(1)} m` }); }
        void said;
      });
      return { start() { idle.poke(); L1.start(); }, stop() { L1.stop(); }, act(k) { if (k === 'reset') reset(); } };
    },
  });
})();
