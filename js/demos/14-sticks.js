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
    title: 'Creatures',
    intro: 'Living things built from scratch: a black goo that reaches for you and bonds with a host, a hunting spider, a figure that swings on silk, and a field guide of real bugs, from an ant colony to a water strider, each with a body, legs and a mind of its own.',
    tags: ['WebGL', 'Canvas 2D', '3D perspective', 'Leg IK', 'Procedural gait', 'Emergent behaviour'],
  };

  /* ───────── Living goo: a GPU-shaded liquid ───────── */
  const GOO_NB = 80, GOO_NC = 96;
  // every pixel sums a smooth field from balls and tapered capsules; where it passes a threshold there is liquid.
  // the field's slope becomes a height map, and the surface reflects a studio: a big softbox, a strip light and a pale floor
  const GOO_FS = `precision highp float;
#define NB ${GOO_NB}
#define NC ${GOO_NC}
uniform vec2 uRes; uniform vec4 uB[NB]; uniform vec4 uC0[NC]; uniform vec4 uC1[NC];
uniform int uNB; uniform int uNC; uniform float uFloor; uniform float uTime; uniform float uSheen; uniform float uVein; uniform float uK; uniform float uDpr; uniform vec4 uBox;
varying vec2 vUv;
const float TH = 0.42;
void field(vec2 p, inout float f, inout vec2 g) {
  for (int i = 0; i < NB; i++) { if (i >= uNB) break;
    vec4 b = uB[i]; vec2 d = p - b.xy; float R2 = 4.0 * b.z * b.z; float q = dot(d, d) / R2;
    if (q < 1.0) { float o = 1.0 - q; f += o * o * o; g -= 6.0 * o * o * d / R2; } }
  for (int i = 0; i < NC; i++) { if (i >= uNC) break;
    vec4 a = uC0[i]; vec4 c = uC1[i]; vec2 ab = c.xy - a.xy; float tu = dot(p - a.xy, ab) / max(dot(ab, ab), 1e-4); float t = clamp(tu, 0.0, 1.0);
    vec2 d = p - (a.xy + ab * t); float r = mix(a.z, c.z, t); float R2 = 4.0 * r * r; float q = dot(d, d) / R2;
    if (q < 1.0) { float m = mix(0.5, 1.0, smoothstep(0.0, 0.3, tu)) * mix(0.5, 1.0, 1.0 - smoothstep(0.7, 1.0, tu)); float o = 1.0 - q; f += m * o * o * o; g -= m * 6.0 * o * o * d / R2; } }
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y); }
float sinew(vec2 p) {
  // slow swells with faint fibres running through them
  vec2 q = p * 0.045 + vec2(uTime * 0.08, -uTime * 0.05);
  float n = vnoise(q) + 0.5 * vnoise(q * 2.1 + 3.7);
  float r = 1.0 - abs(vnoise(q * 3.3 + 7.1) * 2.0 - 1.0);
  return n + 0.3 * r * r;
}
float rect(vec3 r, vec3 dir, vec3 ux, vec3 uy, vec2 size, float soft) {
  float k = dot(r, dir); if (k <= 0.0) return 0.0;
  vec2 q = abs(vec2(dot(r, ux), dot(r, uy)) / k);
  vec2 e = 1.0 - smoothstep(size - soft, size, q);
  return e.x * e.y;
}
vec3 env(vec3 r) {
  // the studio: dark behind the camera, the pale paper backdrop behind the goo, the pale floor below,
  // a large softbox up and to the left, and a tall strip light on the right
  vec3 c = vec3(0.02, 0.02, 0.025);
  c = mix(c, vec3(0.8, 0.79, 0.76), smoothstep(0.05, -0.5, r.z));
  c = mix(c, vec3(0.72, 0.7, 0.66), smoothstep(0.2, 0.75, r.y));
  vec3 d1 = normalize(vec3(-0.4, -0.78, 0.5)); vec3 u1 = normalize(cross(d1, vec3(0.0, 0.0, 1.0))); vec3 v1 = cross(d1, u1);
  c += vec3(13.0) * rect(r, d1, u1, v1, vec2(0.85, 0.5), 0.25);
  vec3 d2 = normalize(vec3(0.92, -0.2, 0.33)); vec3 u2 = normalize(cross(d2, vec3(0.0, 1.0, 0.0))); vec3 v2 = cross(d2, u2);
  c += vec3(8.0, 8.6, 10.0) * rect(r, d2, u2, v2, vec2(0.14, 0.9), 0.08);
  return c;
}
vec3 shade(vec3 n, vec2 p) {
  float ndv = max(n.z, 0.0);
  vec3 r = vec3(2.0 * ndv * n.xy, 2.0 * ndv * n.z - 1.0);
  float F = 0.04 + 0.96 * pow(1.0 - ndv, 5.0);
  vec3 refl = env(r);
  float film = 1.6 * (1.0 - ndv) + 0.35 * sin(p.x * 0.025 + p.y * 0.018 + uTime * 0.5);
  vec3 tint = 0.62 + 0.38 * cos(6.2831 * (vec3(0.0, 0.33, 0.67) + film));
  refl *= mix(vec3(1.0), tint * 1.2, uSheen * 0.6);
  float dif = max(dot(n, normalize(vec3(-0.5, -0.7, 0.6))), 0.0);
  vec3 col = vec3(0.011, 0.011, 0.014) * (0.35 + dif) + F * refl;
  return 1.0 - exp(-col * 1.35);
}
vec3 surf(vec2 p, float f, vec2 g, float bump) {
  // the distance in from the edge, estimated from the field, shapes a rounded profile uK px wide
  float gl = length(g) + 1e-5;
  float s = clamp(1.0 - (f - TH) / gl / uK, 0.0, 1.0);
  vec2 nxy = -(g / gl) * s;
  if (bump > 0.0) { float e = 1.5; float h0 = sinew(p); nxy -= vec2(sinew(p + vec2(e, 0.0)) - h0, sinew(p + vec2(0.0, e)) - h0) / e * bump; }
  float l2 = dot(nxy, nxy); if (l2 > 0.97) nxy *= 0.985 / sqrt(l2);
  return shade(vec3(nxy, sqrt(1.0 - dot(nxy, nxy))), p);
}
void main() {
  vec2 p = vUv * uRes;
  if (p.x < uBox.x || p.x > uBox.z || p.y < uBox.y || p.y > uBox.w) { gl_FragColor = vec4(0.0); return; }
  vec4 o = vec4(0.0);
  if (p.y > uFloor) {
    vec2 pr = vec2(p.x, 2.0 * uFloor - p.y); float f = 0.0; vec2 g = vec2(0.0); field(pr, f, g);
    if (f > TH * 0.55) {
      float a = smoothstep(TH * 0.65, TH * 1.5, f) * 0.42 * exp(-(p.y - uFloor) / (uRes.y * 0.06));
      o = vec4(surf(pr, f, vec2(g.x, -g.y), 0.0) * a, a);
    }
  }
  float f = 0.0; vec2 g = vec2(0.0); field(p, f, g);
  if (f > TH * 0.5) {
    float a = clamp(0.5 + (f - TH) / (length(g) + 1e-5) * uDpr, 0.0, 1.0);
    if (a > 0.0) { vec3 col = surf(p, f, g, uVein * 0.45 * smoothstep(TH, TH + 0.6, f)); o = vec4(col * a, a) + o * (1.0 - a); }
  }
  gl_FragColor = o;
}`;
  function gooGL(stage) {
    const c = document.createElement('canvas'); c.className = 'ix-cv'; c.style.pointerEvents = 'none';
    let gl = null; try { gl = c.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false }); } catch (e) { gl = null; }
    if (!gl) return null;
    const mk = (t, src) => { const o = gl.createShader(t); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(o)); return null; } return o; };
    const vs = mk(gl.VERTEX_SHADER, 'attribute vec2 p;varying vec2 vUv;void main(){vUv=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}'), fs = mk(gl.FRAGMENT_SHADER, GOO_FS);
    if (!vs || !fs) return null;
    const pr = gl.createProgram(); gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
    gl.useProgram(pr);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const U = {}; ['uRes', 'uB', 'uC0', 'uC1', 'uNB', 'uNC', 'uFloor', 'uTime', 'uSheen', 'uVein', 'uK', 'uDpr', 'uBox'].forEach((n) => (U[n] = gl.getUniformLocation(pr, n)));
    stage.appendChild(c);
    const B4 = new Float32Array(GOO_NB * 4), C0 = new Float32Array(GOO_NC * 4), C1 = new Float32Array(GOO_NC * 4);
    return {
      resize(w, h) { const d = Math.min(1.5, window.devicePixelRatio || 1); c.width = Math.round(w * d); c.height = Math.round(h * d); gl.uniform2f(U.uRes, w, h); gl.uniform1f(U.uDpr, d); },
      draw(balls, caps, o) {
        B4.fill(0); C0.fill(0); C1.fill(0);
        const nb = Math.min(balls.length, GOO_NB), nc = Math.min(caps.length, GOO_NC);
        for (let i = 0; i < nb; i++) { const b = balls[i]; B4[i * 4] = b[0]; B4[i * 4 + 1] = b[1]; B4[i * 4 + 2] = b[2]; }
        for (let i = 0; i < nc; i++) { const q = caps[i]; C0[i * 4] = q[0]; C0[i * 4 + 1] = q[1]; C0[i * 4 + 2] = q[2]; C1[i * 4] = q[3]; C1[i * 4 + 1] = q[4]; C1[i * 4 + 2] = q[5]; }
        gl.uniform4fv(U.uB, B4); gl.uniform4fv(U.uC0, C0); gl.uniform4fv(U.uC1, C1); gl.uniform1i(U.uNB, nb); gl.uniform1i(U.uNC, nc);
        gl.uniform1f(U.uFloor, o.floor); gl.uniform1f(U.uTime, o.time); gl.uniform1f(U.uSheen, o.sheen); gl.uniform1f(U.uVein, o.vein); gl.uniform1f(U.uK, o.k);
        gl.uniform4f(U.uBox, o.box[0], o.box[1], o.box[2], o.box[3]);
        gl.viewport(0, 0, c.width, c.height); gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
    };
  }
  // a CPU version of the same idea, for browsers without WebGL
  function gooCPU() {
    const off = document.createElement('canvas'), ox = off.getContext('2d');
    let gw = 1, gh = 1, S = 2, field, gxA, gyA, img;
    return {
      resize(w, h) { S = 2; gw = Math.ceil(w / S); gh = Math.ceil(h / S); off.width = gw; off.height = gh; field = new Float32Array(gw * gh); gxA = new Float32Array(gw * gh); gyA = new Float32Array(gw * gh); img = ox.createImageData(gw, gh); },
      draw(x, balls, caps) {
        const all = balls.slice();
        caps.forEach((q) => { const l = Math.hypot(q[3] - q[0], q[4] - q[1]), n = Math.max(1, Math.ceil(l / Math.max(1.5, Math.min(q[2], q[5]) * 1.6))); for (let i = 0; i <= n; i++) { const t = i / n; all.push([lerp(q[0], q[3], t), lerp(q[1], q[4], t), lerp(q[2], q[5], t)]); } });
        field.fill(0); gxA.fill(0); gyA.fill(0);
        for (const [bx, by, br] of all) {
          const R = br * 2, R2 = R * R, x0 = Math.max(0, Math.floor((bx - R) / S)), x1 = Math.min(gw - 1, Math.ceil((bx + R) / S)), y0 = Math.max(0, Math.floor((by - R) / S)), y1 = Math.min(gh - 1, Math.ceil((by + R) / S));
          for (let gy = y0; gy <= y1; gy++) for (let gx = x0; gx <= x1; gx++) { const dx = gx * S - bx, dy = gy * S - by, q = (dx * dx + dy * dy) / R2; if (q >= 1) continue; const o = 1 - q, i = gy * gw + gx; field[i] += o * o * o; gxA[i] -= (6 * o * o * dx) / R2; gyA[i] -= (6 * o * o * dy) / R2; }
        }
        const d = img.data;
        for (let i = 0, n = gw * gh; i < n; i++) {
          const f = field[i], j = i * 4; if (f < 0.3) { d[j + 3] = 0; continue; }
          const gx = gxA[i], gy = gyA[i], a = sat(0.5 + (f - 0.42) / ((Math.hypot(gx, gy) + 1e-6) * S)); if (!a) { d[j + 3] = 0; continue; }
          const s = Math.sqrt(Math.max(f - 0.42, 1e-4)), k = 18 / (2 * s), nx = -gx * k, ny = -gy * k, nl = Math.hypot(nx, ny, 1), nz = 1 / nl;
          const spec = Math.pow(Math.max(0, (-nx * 0.4 - ny * 0.7 + 1.5) / nl / 1.8), 30), rim = Math.pow(1 - nz, 3);
          const c = 6 + spec * 240 + rim * 70; d[j] = c; d[j + 1] = c; d[j + 2] = c * 1.05; d[j + 3] = a * 255;
        }
        ox.putImageData(img, 0, 0); x.drawImage(off, 0, 0, gw * S, gh * S);
      },
    };
  }
  // the host: a jointed artist's mannequin, shaded like matte wood
  const MANQ = { lit: '#EADFCD', mid: '#CDBDA3', dark: '#9C8A70', rim: '#BBAA8F' };
  function capsule(x, a, b, ra, rb) {
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1e-3, nx = -dy / l, ny = dx / l;
    const lit = nx * -0.6 + ny * -0.8 > 0 ? 1 : -1, r = Math.max(ra, rb);
    const g = x.createLinearGradient(a[0] + nx * r * lit, a[1] + ny * r * lit, a[0] - nx * r * lit, a[1] - ny * r * lit);
    g.addColorStop(0, MANQ.lit); g.addColorStop(0.45, MANQ.mid); g.addColorStop(0.85, MANQ.dark); g.addColorStop(1, MANQ.rim);
    x.fillStyle = g; x.beginPath();
    const aa = Math.atan2(dy, dx);
    x.arc(a[0], a[1], ra, aa + Math.PI / 2, aa - Math.PI / 2); x.arc(b[0], b[1], rb, aa - Math.PI / 2, aa + Math.PI / 2); x.closePath(); x.fill();
  }
  function joint(x, p, r) { const g = x.createRadialGradient(p[0] - r * 0.4, p[1] - r * 0.4, r * 0.1, p[0], p[1], r); g.addColorStop(0, MANQ.lit); g.addColorStop(0.7, MANQ.mid); g.addColorStop(1, MANQ.dark); x.fillStyle = g; x.beginPath(); x.arc(p[0], p[1], r, 0, TAU); x.fill(); }
  function drawMannequin(x, J, L, face) {
    const far = face >= 0 ? 'L' : 'R', nr = face >= 0 ? 'R' : 'L';
    const leg = (s) => { capsule(x, J.pel, J['k' + s], L * 0.085, L * 0.062); joint(x, J['k' + s], L * 0.06); capsule(x, J['k' + s], J['f' + s], L * 0.058, L * 0.042); capsule(x, J['f' + s], [J['f' + s][0] + face * L * 0.16, J['f' + s][1] + L * 0.02], L * 0.042, L * 0.035); };
    const arm = (s) => { capsule(x, J.sh, J['e' + s], L * 0.06, L * 0.048); joint(x, J['e' + s], L * 0.045); capsule(x, J['e' + s], J['h' + s], L * 0.046, L * 0.036); joint(x, J['h' + s], L * 0.05); };
    leg(far); arm(far);
    const chest = P2(J.neck, J.pel, 0.22), waist = P2(J.neck, J.pel, 0.62);
    capsule(x, chest, waist, L * 0.15, L * 0.105); capsule(x, waist, J.pel, L * 0.1, L * 0.125); joint(x, J.pel, L * 0.11);
    capsule(x, J.neck, P2(J.neck, J.head, 0.4), L * 0.045, L * 0.04); joint(x, J.sh, L * 0.075);
    const hd = J.head, hr = B.head * L; const g = x.createRadialGradient(hd[0] - hr * 0.35, hd[1] - hr * 0.4, hr * 0.1, hd[0], hd[1], hr * 1.15);
    g.addColorStop(0, MANQ.lit); g.addColorStop(0.65, MANQ.mid); g.addColorStop(1, MANQ.dark); x.fillStyle = g;
    x.beginPath(); x.ellipse(hd[0] + face * hr * 0.06, hd[1], hr * 0.82, hr * 1.02, Math.atan2(J.head[0] - J.neck[0], J.neck[1] - J.head[1]), 0, TAU); x.fill();
    leg(nr); arm(nr);
  }
  // where each particle of the goo settles on the host's body: [from, to, along, out (toward the face), radius], all in L
  const GSLOTS = [
    ['head', 'head', 0, 0, 0.19], ['head', 'head', 0, 0.06, 0.15], ['head', 'neck', 0.4, 0, 0.13], ['neck', 'pel', 0.04, 0, 0.14],
    ['neck', 'pel', 0.2, 0.07, 0.18], ['neck', 'pel', 0.2, -0.06, 0.17], ['neck', 'pel', 0.38, 0.06, 0.18], ['neck', 'pel', 0.38, -0.06, 0.17],
    ['neck', 'pel', 0.55, 0.03, 0.16], ['neck', 'pel', 0.7, 0.02, 0.15], ['neck', 'pel', 0.86, 0, 0.16], ['neck', 'pel', 1, 0, 0.16], ['sh', 'sh', 0, 0, 0.14],
    ['sh', 'eL', 0.2, 0, 0.1], ['sh', 'eL', 0.55, 0.02, 0.115], ['sh', 'eL', 0.9, 0, 0.09], ['eL', 'hL', 0.15, 0, 0.09], ['eL', 'hL', 0.5, 0, 0.08], ['eL', 'hL', 0.85, 0, 0.068], ['hL', 'hL', 0, 0, 0.075],
    ['sh', 'eR', 0.2, 0, 0.1], ['sh', 'eR', 0.55, 0.02, 0.115], ['sh', 'eR', 0.9, 0, 0.09], ['eR', 'hR', 0.15, 0, 0.09], ['eR', 'hR', 0.5, 0, 0.08], ['eR', 'hR', 0.85, 0, 0.068], ['hR', 'hR', 0, 0, 0.075],
    ['pel', 'kL', 0.15, 0, 0.135], ['pel', 'kL', 0.5, 0.01, 0.125], ['pel', 'kL', 0.88, 0, 0.1], ['kL', 'fL', 0.2, -0.02, 0.1], ['kL', 'fL', 0.5, 0, 0.085], ['kL', 'fL', 0.85, 0, 0.07], ['fL', 'fL', 0, 0.07, 0.07],
    ['pel', 'kR', 0.15, 0, 0.135], ['pel', 'kR', 0.5, 0.01, 0.125], ['pel', 'kR', 0.88, 0, 0.1], ['kR', 'fR', 0.2, -0.02, 0.1], ['kR', 'fR', 0.5, 0, 0.085], ['kR', 'fR', 0.85, 0, 0.07], ['fR', 'fR', 0, 0.07, 0.07],
    ['neck', 'pel', 0.3, -0.1, 0.13], ['neck', 'pel', 0.6, -0.08, 0.13], ['head', 'neck', 0.15, -0.05, 0.14], ['sh', 'eL', 0.4, -0.03, 0.1], ['sh', 'eR', 0.4, -0.03, 0.1],
  ];

  add({
    section: SEC2,
    name: 'Living goo',
    desc: 'A glossy black liquid that crawls after your cursor and reaches out with tendrils. Hold still near it and it grabs your cursor; pull away fast and the strand thins and snaps. Click empty space to make it leap, and click the mannequin to watch the goo climb up and bond with it.',
    stack: 'WebGL fragment shader · metaball field · image-based lighting · Verlet tendrils',
    thought: [
      ['Idea', 'What sells a living liquid on screen is the light on it: black goo is almost invisible except for its reflections. So the goal was a real glossy material, sharp softbox highlights, a bright rim where it curves away, a reflection in the floor, and a surface that never stops moving underneath.'],
      ['How', 'The liquid is a few dozen soft particles and tapered rope tendrils. A fragment shader adds up a smooth field from all of them at every pixel; where it passes a threshold there is liquid, so drops merge and split. The field becomes a height map, its slope gives a normal, and the normal reflects a small studio (a large softbox, a strip light and a pale floor) with Fresnel, so edges reflect far more than faces, as real liquids do.'],
      ['Detail', 'Tendrils keep their volume: stretch one and it thins in the middle before it snaps into drops. A moving fibre texture under the surface bends the highlights so it looks alive, and an optional oil sheen adds faint thin-film colour. Bonding sends each particle to a spot on the mannequin, starting at the feet and climbing, with thicker goo on the chest, shoulders and arms, so a wooden figure becomes a glossy black muscular shape.'],
    ],
    controls: [
      { type: 'range', key: 'reach', label: 'Tendril reach', min: 0.5, max: 1.6, step: 0.05, value: 1, unit: '×' },
      { type: 'range', key: 'count', label: 'Tendrils', min: 1, max: 6, step: 1, value: 3 },
      { type: 'range', key: 'wobble', label: 'Restlessness', min: 0, max: 1, step: 0.05, value: 0.5 },
      { type: 'range', key: 'sheen', label: 'Oil sheen', min: 0, max: 1, step: 0.05, value: 0.3, hint: 'Faint rainbow tint in the reflections, like oil on water.' },
      { type: 'toggle', key: 'vein', label: 'Living surface', value: true, hint: 'Slow-moving fibres under the surface.' },
      { type: 'toggle', key: 'host', label: 'Mannequin host', value: true },
      { type: 'toggle', key: 'auto', label: 'Act on its own', value: true },
      { type: 'button', key: 'bond', label: 'Bond / let go' },
    ],
    build(s, P, api) {
      const cv = IX.canvas(s), x = cv.ctx, idle = idler(s, 3500), Tk = track(cv.c);
      cv.c.style.cursor = 'crosshair';
      const glr = gooGL(s), cpu = glr ? null : gooCPU();
      const bg = document.createElement('canvas'), bx = bg.getContext('2d');
      let w = 1, h = 1, L = 40, floor = 1, hostX = 0, state = 'free', stT = 0, bondK = 0, zip = null, auto = 2, said = '', grabbed = 0, snaps = 0, flex = 0;
      const NB = 46, body = [], tend = [], drops = [];
      const C = { x: 0, y: 0, vx: 0, vy: 0, air: false };
      function paintBg() {
        const d = Math.min(2, window.devicePixelRatio || 1); bg.width = Math.round(w * d); bg.height = Math.round(h * d); bx.setTransform(d, 0, 0, d, 0, 0);
        const g = bx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#E7E4DE'); g.addColorStop(Math.max(0, floor / h - 0.05), '#D9D5CD'); g.addColorStop(floor / h, '#D1CCC3'); g.addColorStop(1, '#ECE8E2');
        bx.fillStyle = g; bx.fillRect(0, 0, w, h);
        const s1 = bx.createRadialGradient(w * 0.28, h * 0.1, 0, w * 0.28, h * 0.1, Math.max(w, h) * 0.75); s1.addColorStop(0, 'rgba(255,255,255,0.55)'); s1.addColorStop(1, 'rgba(255,255,255,0)'); bx.fillStyle = s1; bx.fillRect(0, 0, w, h);
        const v = bx.createRadialGradient(w / 2, h * 0.55, Math.min(w, h) * 0.3, w / 2, h * 0.55, Math.max(w, h) * 0.85); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(40,32,24,0.22)'); bx.fillStyle = v; bx.fillRect(0, 0, w, h);
        const id = bx.getImageData(0, 0, bg.width, bg.height), dd = id.data; for (let i = 0; i < dd.length; i += 4) { const n = (Math.random() - 0.5) * 7; dd[i] += n; dd[i + 1] += n; dd[i + 2] += n; } bx.putImageData(id, 0, 0);
      }
      cv.onresize = () => {
        w = cv.w; h = cv.h; L = clamp(h * 0.19, 26, 72); floor = Math.round(h * 0.8); hostX = w * 0.72;
        if (!C.x) { C.x = w * 0.3; C.y = floor; } C.x = clamp(C.x, 20, w - 20); C.y = Math.min(C.y, floor);
        paintBg(); if (glr) glr.resize(w, h); else cpu.resize(w, h);
      };
      cv.onresize();
      for (let i = 0; i < NB; i++) { const a = rand(0, Math.PI), rr = Math.sqrt(rand(0.05, 1)); body.push({ ox: Math.cos(a) * rr, oy: -Math.sin(a) * rr * 0.7, x: C.x, y: C.y, vx: 0, vy: 0, r: L * 0.3, ph: rand(0, TAU), slot: GSLOTS[i % GSLOTS.length] }); }
      body.forEach((b) => { b.x = C.x + b.ox * L * 0.8; b.y = C.y - L * 0.25 + b.oy * L * 0.6; });
      for (let k = 0; k < 6; k++) { const pts = []; for (let i = 0; i < 9; i++) pts.push({ x: C.x, y: C.y - L * 0.4, px: C.x, py: C.y - L * 0.4 }); tend.push({ pts, k, target: null, held: 0, ph: rand(0, TAU), grip: false, drip: rand(1, 4) }); }
      const drop = (px, py, vx, vy, r) => { drops.push({ x: px, y: py, vx, vy, r, life: 1, ground: false }); if (drops.length > 28) drops.shift(); };

      function hostJ(now) {
        const st = { ...STAND };
        if (state === 'bonding') { const s2 = Math.sin(now * 13); st.a1 = -0.6 + s2 * 0.5; st.b1 = 0.6 - s2 * 0.5; st.a2 = -0.9; st.b2 = 0.9; st.t = s2 * 0.07; st.h = -s2 * 0.2; }
        if (state === 'bonded') { const br = Math.sin(now * 2.1) * 0.05; st.t = 0.14 + br; st.h = 0.12; st.a1 = -1.2 - flex * 0.5; st.a2 = -1.7; st.b1 = 1.2 + flex * 0.5; st.b2 = 1.7; st.l1 = -0.32; st.l2 = 0.25; st.r1 = 0.32; st.r2 = -0.25; }
        const face = Tk.p.in ? (Tk.p.x < hostX ? -1 : 1) : -1;
        const J = fk({ x: hostX, y: floor - (B.th + B.sh) * L * (state === 'bonded' ? 0.93 : 0.985), ...st, t: st.t * face, h: (st.h || 0) * face }, L);
        J.face = face; return J;
      }
      const nearHost = (px, py, J) => Math.abs(px - J.pel[0]) < L * 0.7 && py > J.head[1] - L * 0.4 && py < floor + 6;
      function slotPos(J, sl) {
        const A = J[sl[0]], Bp = J[sl[1]], p = P2(A, Bp, sl[2]);
        if (sl[0] === sl[1]) return [p[0] + J.face * sl[3] * L, p[1]];
        const dx = Bp[0] - A[0], dy = Bp[1] - A[1], l = Math.hypot(dx, dy) || 1; let nx = -dy / l, ny = dx / l; if (nx * J.face < 0) { nx = -nx; ny = -ny; }
        return [p[0] + nx * sl[3] * L, p[1] + ny * sl[3] * L];
      }
      function bondToggle() {
        if (!P.host) return;
        if (state === 'bonded' || state === 'bonding') {
          state = 'shed'; stT = 0;
          body.forEach((b) => { b.vx = rand(-1, 1) * L * 8; b.vy = -rand(2, 8) * L; });
          for (let i = 0; i < 12; i++) drop(hostX + rand(-L * 0.4, L * 0.4), floor - L * rand(0.5, 2.3), rand(-300, 300), rand(-480, -120), L * rand(0.04, 0.09));
          C.x = hostX - L * 0.9; C.y = floor; C.vx = 0; C.vy = 0;
        } else { state = 'approach'; stT = 0; }
      }
      function leap(px, py) { const t = tend.find((q, k) => k < P.count && !q.grip) || tend[0]; zip = { t, x: px, y: Math.min(py, floor - 4), time: 0 }; t.target = { x: px, y: zip.y }; t.held = 0; }
      cv.c.addEventListener('pointerdown', (e) => {
        const r = cv.c.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top, J = hostJ(performance.now() / 1000);
        if (P.host && nearHost(px, py, J)) bondToggle(); else if (state === 'free') leap(px, py);
      });

      const L1 = loop((dt, now) => {
        dt = Math.min(dt, 1 / 30); if (!(dt > 0)) return; stT += dt; Tk.decay(dt);
        if (!P.host && state !== 'free') { state = 'free'; bondK = 0; }
        const J = hostJ(now), wob = P.wobble, nT = Math.round(P.count), reachL = L * 2.5 * P.reach;
        const cur = Tk.p.in ? { x: Tk.p.x, y: Tk.p.y, sp: Math.hypot(Tk.p.vx, Tk.p.vy) } : null;
        if (P.auto && idle.idle() && !cur) {
          auto -= dt;
          if (auto <= 0) {
            if (P.host && (state === 'bonded' || (state === 'free' && Math.random() < 0.4))) bondToggle();
            else if (state === 'free') leap(rand(w * 0.08, P.host ? w * 0.52 : w * 0.92), rand(h * 0.12, h * 0.55));
            auto = state === 'bonded' ? 3.5 : rand(2.2, 3.5);
          }
        }
        // the blob crawls like an amoeba: the leading edge reaches out in waves and the rest follows
        if (state === 'free' || state === 'approach' || state === 'shed') {
          let tx = C.x;
          if (state === 'approach') tx = hostX - L * 0.25;
          else if (cur && !zip) tx = clamp(cur.x, 24, P.host ? hostX - L * 0.95 : w - 24);
          if (zip) {
            zip.time += dt;
            if (zip.t.grip) { C.vx += (zip.x - C.x) * 13 * dt; C.vy += (zip.y - L * 0.3 - C.y) * 13 * dt; C.air = true; }
            if (zip.time > 0.75) { zip.t.target = null; zip.t.grip = false; zip = null; }
          }
          if (C.air) {
            C.vy += L * 30 * dt; C.x += C.vx * dt; C.y += C.vy * dt; C.vx *= Math.exp(-dt * 1.2);
            if (C.y >= floor) { if (C.vy > L * 6) for (let i = 0; i < 6; i++) drop(C.x + rand(-L * 0.6, L * 0.6), floor - L * 0.1, rand(-260, 260), rand(-300, -100), L * rand(0.03, 0.07)); C.y = floor; C.air = false; body.forEach((b) => (b.vy += C.vy * 0.35)); C.vy = 0; C.vx *= 0.3; }
          } else { const want = clamp((tx - C.x) * 2.4, -L * 1.8, L * 1.8); C.vx += (want - C.vx) * Math.min(1, dt * 2.5); C.x += C.vx * dt; }
          C.x = clamp(C.x, 18, w - 18);
          if (state === 'approach' && Math.abs(C.x - (hostX - L * 0.25)) < L * 0.5) { state = 'bonding'; stT = 0; }
          if (state === 'shed' && stT > 1.2) state = 'free';
        }
        if (state === 'bonding') { bondK = Math.min(1, bondK + dt / 1.8); if (bondK >= 1) { state = 'bonded'; stT = 0; auto = Math.max(auto, 4.5); } }
        else if (state !== 'bonded') bondK = Math.max(0, bondK - dt * 2);
        flex = state === 'bonded' ? Math.max(0, Math.sin(stT * 2.4)) : 0;
        const dirX = Math.sign(C.vx) || 1, mv = sat(Math.abs(C.vx) / L);
        const bodyH = (B.th + B.sh + 1 + B.neck + B.head * 2) * L;
        body.forEach((b) => {
          let tx, ty;
          if (state === 'bonding' || state === 'bonded') {
            const sp = slotPos(J, b.slot), up = sat((floor - sp[1]) / bodyH);
            const k = state === 'bonding' ? E.io3(sat(bondK * 1.7 - up * 0.75)) : 1; // climbs from the feet up
            const blobX = C.x + b.ox * L * 0.75, blobY = C.y - L * 0.25 + b.oy * L * 0.55;
            tx = lerp(blobX, sp[0], k); ty = lerp(blobY, sp[1] + Math.sin(now * 3 + b.ph) * L * 0.02, k);
          } else {
            const sq = C.air ? 0.85 : 1, lead = b.ox * dirX > 0.2 ? Math.max(0, Math.sin(now * 4 - b.ox * 3 + b.ph * 0.3)) * mv * L * 0.35 : 0;
            tx = C.x + (b.ox * L * 0.8) / sq + dirX * lead + Math.sin(now * 1.7 + b.ph) * L * 0.07 * wob;
            ty = C.y - L * 0.22 + b.oy * L * 0.55 * sq * (1 - 0.15 * wob) + Math.cos(now * 1.4 + b.ph) * L * 0.05 * wob;
          }
          const ks = state === 'shed' ? 18 : 60 + 120 * (1 - wob), damp = 7 + 9 * (1 - wob);
          b.vx += ((tx - b.x) * ks - b.vx * damp) * dt; b.vy += ((ty - b.y) * ks - b.vy * damp) * dt;
          if (state === 'shed') b.vy += L * 18 * dt;
          b.x += b.vx * dt; b.y += b.vy * dt;
          const rb = state === 'bonding' || state === 'bonded' ? lerp(L * 0.3, L * b.slot[4] * 1.15, bondK) : L * 0.3;
          if (b.y > floor - rb) { b.y = floor - rb; b.vy *= -0.15; }
          b.r = rb;
        });
        // tendrils: Verlet ropes that keep their volume, so a stretched one thins before it snaps
        grabbed = 0;
        tend.forEach((t, k) => {
          const on = k < nT && state !== 'shed' && state !== 'bonding', M = t.pts.length, seg = (reachL / (M - 1)) * (on ? 1 : 0.04);
          const root = state === 'bonded' ? slotPos(J, ['neck', 'pel', 0.2 + (k % 3) * 0.17, -0.08, 0]) : [C.x + (k - (nT - 1) / 2) * L * 0.2, C.y - L * 0.5];
          if (on && t !== (zip && zip.t)) {
            const d = cur ? Math.hypot(cur.x - root[0], cur.y - root[1]) : 1e9;
            let mine = false;
            if (cur) { let bi = -1, bd = 1e9; for (let j = 0; j < nT; j++) { const tp = tend[j].pts[M - 1], dd = Math.hypot(cur.x - tp.x, cur.y - tp.y); if (dd < bd) { bd = dd; bi = j; } } mine = bi === k; }
            const tip = t.pts[M - 1];
            if (t.grip && cur && (cur.sp > 1500 || d > reachL * 1.2)) {
              t.grip = false; t.target = null; snaps++;
              for (let i = 0; i < 6; i++) drop(tip.x, tip.y, rand(-170, 170), rand(-240, 30), L * rand(0.025, 0.06));
            } else if (cur && (mine || t.grip) && d < reachL * 0.95 && cur.sp < 500) {
              t.target = { x: cur.x, y: cur.y };
              if (Math.hypot(tip.x - cur.x, tip.y - cur.y) < 8) { t.held += dt; if (t.held > 0.35) t.grip = true; } else t.held = 0;
            } else if (!t.grip) { t.target = null; t.held = 0; }
            if (!cur) { t.grip = false; t.target = null; }
          }
          if (t.grip) grabbed++;
          if (zip && zip.t === t) { const tip = t.pts[M - 1]; if (Math.hypot(tip.x - zip.x, tip.y - zip.y) < 10) t.grip = true; }
          t.pts.forEach((p, i) => { if (i === 0) { p.x = root[0]; p.y = root[1]; p.px = p.x; p.py = p.y; return; } const vx = (p.x - p.px) * 0.93, vy = (p.y - p.py) * 0.93; p.px = p.x; p.py = p.y; p.x += vx; p.y += vy + (t.target ? 0 : 0.08); });
          const tip = t.pts[M - 1];
          if (on) {
            if (t.target) { const kk = t.grip ? 1 : 0.28; tip.x += (t.target.x - tip.x) * kk; tip.y += (t.target.y - tip.y) * kk; }
            else {
              const side = nT === 1 ? 0 : (k / (nT - 1) - 0.5) * 2, a = -Math.PI / 2 + side * 0.9 + Math.sin(now * (1.1 + k * 0.17) + t.ph) * 0.55;
              const len = reachL * (0.45 + 0.2 * Math.sin(now * 0.8 + t.ph));
              tip.x += (root[0] + Math.cos(a) * len - tip.x) * 0.07; tip.y += (root[1] + Math.sin(a) * len - tip.y) * 0.07;
            }
            t.drip -= dt; if (t.drip <= 0) { t.drip = rand(2, 5); if (!t.grip) drop(tip.x, tip.y + 2, (tip.x - tip.px) * 20, 20, L * rand(0.025, 0.045)); }
          }
          for (let it = 0; it < 6; it++) {
            for (let i = 1; i < M; i++) {
              const a = t.pts[i - 1], b = t.pts[i], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1e-6;
              if (t.target && d < seg * (t.grip ? 1.7 : 1)) continue;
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
        if (grabbed && cur && state === 'free') C.vx += clamp(cur.x - C.x, -L * 3, L * 3) * dt * 2;
        // drops fall, splat and soak back in
        for (let i = drops.length - 1; i >= 0; i--) {
          const d = drops[i];
          if (!d.ground) { d.vy += L * 26 * dt; d.x += d.vx * dt; d.y += d.vy * dt; if (d.y > floor - d.r) { d.y = floor - d.r * 0.6; d.ground = true; } }
          else { d.life -= dt * 0.5; d.r *= 1 - dt * 0.4; if (state === 'free' && Math.abs(d.x - C.x) < L * 0.9) d.x += (C.x - d.x) * dt * 3; }
          if (d.life <= 0 || d.r < 0.6) drops.splice(i, 1);
        }

        // ── draw: studio, mannequin with its reflection and shadows, then the liquid on the GPU layer ──
        x.clearRect(0, 0, w, h);
        x.drawImage(bg, 0, 0, w, h);
        if (state !== 'bonded') { const bw = L * 1.0, sg = x.createRadialGradient(C.x, floor, 0, C.x, floor, bw * 1.3); sg.addColorStop(0, 'rgba(15,12,10,0.45)'); sg.addColorStop(1, 'rgba(15,12,10,0)'); x.fillStyle = sg; x.beginPath(); x.ellipse(C.x, floor + 2, bw * 1.3, L * 0.14, 0, 0, TAU); x.fill(); }
        if (P.host) {
          x.save(); x.translate(0, floor * 2); x.scale(1, -1); x.globalAlpha = 0.13; drawMannequin(x, J, L, J.face); x.restore();
          const fade = x.createLinearGradient(0, floor, 0, h); fade.addColorStop(0, 'rgba(225,221,214,0)'); fade.addColorStop(0.7, 'rgba(230,226,219,0.85)'); fade.addColorStop(1, 'rgba(236,232,226,1)'); x.fillStyle = fade; x.fillRect(0, floor, w, h - floor);
          const ms = x.createRadialGradient(hostX, floor, 0, hostX, floor, L * 0.7); ms.addColorStop(0, 'rgba(15,12,10,0.4)'); ms.addColorStop(1, 'rgba(15,12,10,0)'); x.fillStyle = ms; x.beginPath(); x.ellipse(hostX, floor + 1, L * 0.7, L * 0.1, 0, 0, TAU); x.fill();
          drawMannequin(x, J, L, J.face);
        }
        drops.forEach((d) => { if (!d.ground) return; x.fillStyle = 'rgba(15,12,10,0.18)'; x.beginPath(); x.ellipse(d.x, floor + 1, d.r * 2.2, d.r * 0.5, 0, 0, TAU); x.fill(); });
        if (cur && grabbed) { x.strokeStyle = 'rgba(232,70,43,0.8)'; x.lineWidth = 1.5; x.beginPath(); x.arc(cur.x, cur.y, 10, 0, TAU); x.stroke(); }
        const label = { free: grabbed ? 'holding you' : 'hunting', approach: 'heading for the host', bonding: 'climbing on', bonded: 'bonded', shed: 'letting go' }[state];
        x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.font = font(11); x.fillStyle = MUTED; x.fillText(label, 12, 20);
        // the liquid
        const balls = body.map((b) => [b.x, b.y, b.r]);
        drops.forEach((d) => balls.push([d.x, d.y, d.r]));
        const caps = [];
        tend.forEach((t, k) => {
          const M = t.pts.length; if (k >= nT && !t.pts.some((p, i) => i && Math.hypot(p.x - t.pts[0].x, p.y - t.pts[0].y) > 3)) return;
          // round off the rope's corners (Chaikin), then taper each piece and thin it where it is stretched
          const seg = reachL / (M - 1), Q = t.pts, sm = [[Q[0].x, Q[0].y, 0, 1]];
          for (let i = 0; i < M - 1; i++) {
            const a = Q[i], b = Q[i + 1], th = 1 / Math.sqrt(Math.max(1, Math.hypot(b.x - a.x, b.y - a.y) / seg));
            if (i > 0) sm.push([a.x * 0.75 + b.x * 0.25, a.y * 0.75 + b.y * 0.25, (i + 0.25) / (M - 1), th]);
            if (i < M - 2) sm.push([a.x * 0.25 + b.x * 0.75, a.y * 0.25 + b.y * 0.75, (i + 0.75) / (M - 1), th]); else sm.push([b.x, b.y, 1, th]);
          }
          const rad = (q) => Math.max(L * lerp(0.11, 0.035, q[2]) * q[3], L * 0.016);
          for (let i = 1; i < sm.length; i++) caps.push([sm[i - 1][0], sm[i - 1][1], rad(sm[i - 1]), sm[i][0], sm[i][1], rad(sm[i])]);
        });
        if (glr) {
          let x0 = 1e9, y0 = 1e9, x1 = -1e9;
          balls.forEach((b) => { x0 = Math.min(x0, b[0] - b[2] * 2.2); x1 = Math.max(x1, b[0] + b[2] * 2.2); y0 = Math.min(y0, b[1] - b[2] * 2.2); });
          caps.forEach((q) => { x0 = Math.min(x0, q[0] - q[2] * 2.2, q[3] - q[5] * 2.2); x1 = Math.max(x1, q[0] + q[2] * 2.2, q[3] + q[5] * 2.2); y0 = Math.min(y0, q[1] - q[2] * 2.2, q[4] - q[5] * 2.2); });
          glr.draw(balls, caps, { floor, time: now, sheen: P.sheen, vein: P.vein ? 1 : 0, k: L * 0.6, box: [x0 - 2, y0 - 2, x1 + 2, h] });
        } else cpu.draw(x, balls, caps);
        const say = `${label}|${grabbed}|${snaps}|${Math.round(bondK * 10)}`;
        if (say !== said) { said = say; api.read({ state: label, 'tendrils holding': `${grabbed} of ${nT}`, snaps: String(snaps), bond: `${Math.round(bondK * 100)}%`, renderer: glr ? 'WebGL shader' : 'canvas fallback' }); }
      });
      return { start() { idle.poke(); L1.start(); }, stop() { L1.stop(); }, act(k) { if (k === 'bond') bondToggle(); } };
    },
  });

  /* ───────── Spider hunt: a lifelike wolf spider, in perspective ───────── */
  // legs, in units of S: segment lengths (femur, patella, tibia, metatarsus, tarsus), the size of each pair,
  // where each leg leaves the body, where its foot rests (angle from the heading, distance) and each segment's radius
  const SP_SEG = [0.95, 0.35, 0.8, 0.85, 0.4], SP_PAIR = [1.0, 0.92, 0.84, 1.1];
  const SP_HIP = [0.42, 0.95, 1.6, 2.3], SP_RA = [0.5, 1.12, 1.95, 2.6], SP_RR = [2.85, 2.5, 2.3, 2.95];
  const SP_R = [[0.11, 0.1], [0.1, 0.086], [0.088, 0.078], [0.076, 0.06], [0.056, 0.04], [0.038, 0.026]];
  const SP_BEND = [0.42, 0.04, -0.26]; // patella, tibia and metatarsus around their common chord: the leg's gentle arc
  const SP_LIGHT = [-0.45 / 1.0068, 0.35 / 1.0068, 0.82 / 1.0068];
  const SP_LEG = ['#B89A70', '#7A5D3C', '#443120', '#2B1E13'], SP_BAND = ['#4A3622', '#2A1D12', '#1A110A', '#1A110A'];
  const spHash = (i, j) => { let n = (Math.imul(i, 374761393) + Math.imul(j, 668265263)) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); n ^= n >>> 16; return (n >>> 0) / 4294967296; };
  const spNoise = (px, py) => { const i = Math.floor(px), j = Math.floor(py), fx = px - i, fy = py - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), a = spHash(i, j), b = spHash(i + 1, j), c = spHash(i, j + 1), d = spHash(i + 1, j + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
  const spRand = (seed) => { let s = (Math.floor(Math.abs(seed)) % 2147483646) + 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
  const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  // a pinhole camera looking down at the floor: world X right, Y away from you, Z up; one unit is one pixel at the centre
  function spCam() {
    const c = { w2: 0, h2: 0, D: 1000, F: 1000, sp: 0.8, cp: 0.6 };
    c.set = (w, h, deg) => { c.w2 = w / 2; c.h2 = h / 2; c.D = c.F = 2.6 * Math.max(h, 300); const a = (deg * Math.PI) / 180; c.sp = Math.sin(a); c.cp = Math.cos(a); };
    c.pr = (X, Y, Z) => { const zc = c.D + Y * c.cp - Z * c.sp, k = c.F / zc; return [c.w2 + X * k, c.h2 - (Y * c.sp + Z * c.cp) * k, zc, k]; };
    c.un = (sx, sy, z = 0) => { const k = -(sy - c.h2) / c.F, Y = (k * (c.D - z * c.sp) - z * c.cp) / (c.sp - k * c.cp); return [((sx - c.w2) * (c.D + Y * c.cp - z * c.sp)) / c.F, Y]; };
    return c;
  }
  // the screen ellipse of an ellipsoid (centre C, half-axis vectors A) under any mapping to the screen
  function spEll(map, C, A) {
    const c = map(C[0], C[1], C[2]); let a = 0, b = 0, d = 0;
    for (const v of A) { const p = map(C[0] + v[0], C[1] + v[1], C[2] + v[2]), q = map(C[0] - v[0], C[1] - v[1], C[2] - v[2]), ux = (p[0] - q[0]) / 2, uy = (p[1] - q[1]) / 2; a += ux * ux; b += ux * uy; d += uy * uy; }
    const m = (a + d) / 2, r = Math.sqrt(((a - d) / 2) ** 2 + b * b);
    return { x: c[0], y: c[1], rx: Math.max(0.3, Math.sqrt(m + r)), ry: Math.max(0.3, Math.sqrt(Math.max(0, m - r))), rot: 0.5 * Math.atan2(2 * b, a - d), k: c[3] };
  }
  // one leg, solved in the vertical plane through its root and foot: the femur rises to the knee,
  // the next three segments arc down together, and the tarsus meets the floor at a shallow angle
  function spIK(R, F, Ls, lift) {
    const l = SP_SEG.map((v) => v * Ls), dx = F[0] - R[0], dy = F[1] - R[1], rh = Math.hypot(dx, dy) || 1e-6, ux = dx / rh, uy = dy / rh;
    const beta = 0.42 + lift * 0.7, tx = rh - l[4] * Math.cos(beta), tz = F[2] + l[4] * Math.sin(beta) - R[2];
    let ex = 0, ey = 0; for (let i = 0; i < 3; i++) { ex += l[i + 1] * Math.cos(SP_BEND[i]); ey += l[i + 1] * Math.sin(SP_BEND[i]); }
    const l1 = l[0], l2 = Math.hypot(ex, ey), phi = Math.atan2(ey, ex), d = clamp(Math.hypot(tx, tz), Math.abs(l1 - l2) + 1e-3, l1 + l2 - 1e-3);
    const base = Math.atan2(tz, tx), a1 = base + Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
    const kx = Math.cos(a1) * l1, kz = Math.sin(a1) * l1, ch = Math.atan2(Math.sin(base) * d - kz, Math.cos(base) * d - kx);
    const out = [[0, 0], [kx, kz]]; let px = kx, pz = kz;
    for (let i = 0; i < 3; i++) { const an = ch + SP_BEND[i] - phi; px += Math.cos(an) * l[i + 1]; pz += Math.sin(an) * l[i + 1]; out.push([px, pz]); }
    out.push([px + Math.cos(beta) * l[4], pz - Math.sin(beta) * l[4]]);
    return out.map(([r, z]) => [R[0] + ux * r, R[1] + uy * r, R[2] + z]);
  }
  function spIK2(R, F, l1, l2) {
    const dx = F[0] - R[0], dy = F[1] - R[1], rh = Math.hypot(dx, dy) || 1e-6, tz = F[2] - R[2], d = clamp(Math.hypot(rh, tz), Math.abs(l1 - l2) + 1e-3, l1 + l2 - 1e-3);
    const base = Math.atan2(tz, rh), a1 = base + Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1)), kx = Math.cos(a1) * l1, kz = Math.sin(a1) * l1, ex = Math.cos(base) * d, ez = Math.sin(base) * d;
    return [R, [R[0] + (dx / rh) * kx, R[1] + (dy / rh) * kx, R[2] + kz], [R[0] + (dx / rh) * ex, R[1] + (dy / rh) * ex, R[2] + ez]];
  }
  // a tapered segment, lit from the upper left
  function spLimb(x, a, b, ra, rb, C) {
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), r = Math.max(ra, rb, 0.3);
    if (l < 0.3) { x.fillStyle = C[2]; x.beginPath(); x.arc(a[0], a[1], r, 0, TAU); x.fill(); return; }
    const nx = -dy / l, ny = dx / l, sg = nx * -0.6 + ny * -0.8 > 0 ? 1 : -1, an = Math.atan2(dy, dx);
    const g = x.createLinearGradient(a[0] + nx * r * sg, a[1] + ny * r * sg, a[0] - nx * r * sg, a[1] - ny * r * sg);
    g.addColorStop(0, C[0]); g.addColorStop(0.3, C[1]); g.addColorStop(0.75, C[2]); g.addColorStop(1, C[3]);
    x.fillStyle = g; x.beginPath(); x.arc(a[0], a[1], Math.max(ra, 0.3), an + Math.PI / 2, an - Math.PI / 2); x.arc(b[0], b[1], Math.max(rb, 0.3), an - Math.PI / 2, an + Math.PI / 2); x.closePath(); x.fill();
  }

  add({
    section: SEC2,
    name: 'Spider hunt',
    desc: 'A lifelike wolf spider on a stone floor, seen at an angle so its legs arch above the body. It darts and freezes, turns to watch your cursor, rears up if you come close and runs if you lunge. Click to release a fly: once it lands, the spider stalks it, pounces and wraps it in silk.',
    stack: 'Canvas 2D · 3D perspective camera · leg IK · procedural gait · soft shadows',
    thought: [
      ['Idea', 'A spider looks real when it is built like one and moves like one. So this is a wolf spider modelled in 3D and seen at an angle, like a macro photo: a low body slung between eight jointed, spiny legs whose knees arch up above it, and motion that is never smooth: a quick dart, a dead stop, a turn to look at you.'],
      ['How', 'Everything lives in 3D and goes through a small perspective camera. Each leg is a chain of femur, patella, tibia, metatarsus and tarsus, solved with inverse kinematics in its own vertical plane, so the knee rises and the tip meets the floor at a shallow angle. Feet stay planted until they drift too far, then step in two alternating groups of four with a slight ripple from front to back. The body is two ellipsoids lit from one side, with the stripes, heart mark and chevrons mapped onto their curved surfaces, fur along the edges and glossy eyes.'],
      ['Detail', 'Shadows are drawn small and blurred, so a pouncing spider visibly leaves the floor. The stone floor is computed in floor coordinates, so its grains shrink with distance and the far edge drifts out of focus. Flies fly, land, groom and take off. A landed fly is stalked in short creeping bursts, then the spider crouches, pounces, turns round and wraps it in silk from its spinnerets; about one pounce in five misses. Move slowly near it and it rears up its front legs; lunge and it bolts.'],
    ],
    controls: [
      { type: 'range', key: 'n', label: 'Spiders', min: 1, max: 4, step: 1, value: 1 },
      { type: 'range', key: 'size', label: 'Size', min: 0.6, max: 1.5, step: 0.05, value: 1, unit: '×' },
      { type: 'range', key: 'speed', label: 'Speed', min: 0.5, max: 1.6, step: 0.05, value: 1, unit: '×' },
      { type: 'range', key: 'tilt', label: 'Camera tilt', min: 30, max: 90, step: 1, value: 52, unit: '°', hint: 'Lower to see the legs arch; 90° looks straight down.' },
      { type: 'toggle', key: 'silk', label: 'Draglines', value: true },
      { type: 'toggle', key: 'auto', label: 'Release flies on its own', value: true },
      { type: 'button', key: 'fly', label: 'Release a fly' },
      { type: 'button', key: 'clear', label: 'Clear the bundles' },
    ],
    build(s, P, api) {
      const cv = IX.canvas(s), x = cv.ctx, idle = idler(s, 3500), Tk = track(cv.c), cam = spCam();
      cv.c.style.cursor = 'crosshair';
      const bg = document.createElement('canvas'), bgx = bg.getContext('2d'), shc = document.createElement('canvas'), shx = shc.getContext('2d'), sh2 = document.createElement('canvas'), sh2x = sh2.getContext('2d');
      const SHS = 3, OX = 0.55, OY = -0.45; // shadow canvas scale, and how far a shadow moves per unit of height
      const prS = (X, Y, Z) => cam.pr(X + Z * OX, Y + Z * OY, 0);
      const dep = (p) => cam.D + p[1] * cam.cp - p[2] * cam.sp;
      let w = 1, h = 1, S = 20, tilt = 0, size = 0, bounds = { yMin: 0, yMax: 0, xAt: () => 0 }, spiders = [], flies = [], bundles = [], autoT = 1.2, caught = 0, missed = 0, steps = 0, said = '';

      function measure() {
        size = P.size; S = clamp(Math.min(w, h) * 0.074, 14, 36) * size;
        const y1 = cam.un(w / 2, 2.6 * S)[1], y0 = cam.un(w / 2, h - 3.3 * S)[1], mS = 3.6 * S;
        bounds = { yMin: Math.min(y0, y1), yMax: Math.max(y0, y1), xAt: (Y) => Math.max(S, ((w / 2 - mS) * (cam.D + Y * cam.cp)) / cam.F) };
      }
      function paintFloor() {
        const d = Math.min(2, window.devicePixelRatio || 1), W = Math.max(1, Math.round(w * d)), H = Math.max(1, Math.round(h * d));
        bg.width = W; bg.height = H; bgx.setTransform(1, 0, 0, 1, 0, 0);
        // the stone, computed in floor coordinates so its texture recedes with distance
        const q = 3, gw = Math.ceil(w / q), gh = Math.ceil(h / q), lo = document.createElement('canvas'); lo.width = gw; lo.height = gh;
        const lx = lo.getContext('2d'), id = lx.createImageData(gw, gh), dd = id.data;
        for (let j = 0; j < gh; j++) {
          const sy = j * q + q / 2, kk = -(sy - cam.h2) / cam.F, Y = (kk * cam.D) / (cam.sp - kk * cam.cp), sc = (cam.D + Y * cam.cp) / cam.F;
          for (let i = 0; i < gw; i++) {
            const X = (i * q + q / 2 - cam.w2) * sc, n = 0.5 * spNoise(X * 0.007, Y * 0.007) + 0.3 * spNoise(X * 0.025 + 31, Y * 0.025) + 0.2 * spNoise(X * 0.09, Y * 0.09 + 17), o = (j * gw + i) * 4;
            dd[o] = 168 + n * 58; dd[o + 1] = 156 + n * 58; dd[o + 2] = 138 + n * 56; dd[o + 3] = 255;
          }
        }
        lx.putImageData(id, 0, 0); bgx.imageSmoothingEnabled = true; bgx.drawImage(lo, 0, 0, W, H);
        bgx.setTransform(d, 0, 0, d, 0, 0);
        // grains and pebbles, scattered per square of floor so they stay put when the camera tilts
        const C = 60, y0 = cam.un(0, h + 20)[1], y1 = cam.un(0, -20)[1], xm = ((w / 2) * (cam.D + y1 * cam.cp)) / cam.F + C;
        for (let cj = Math.floor(y0 / C) - 1; cj <= Math.ceil(y1 / C); cj++) {
          for (let ci = Math.floor(-xm / C); ci <= Math.ceil(xm / C); ci++) {
            const r = spRand(spHash(ci, cj) * 2e9), n = 16 + Math.floor(r() * 10);
            for (let m = 0; m < n; m++) {
              const X = (ci + r()) * C, Y = (cj + r()) * C, big = r(), rad = big > 0.99 ? 2.4 + r() * 2.2 : big > 0.88 ? 1 + r() * 1.3 : 0.35 + r() * 0.7, tone = r(), warm = r(), sq = 0.7 + r() * 0.6;
              const p = cam.pr(X, Y, 0); if (p[0] < -10 || p[0] > w + 10 || p[1] < -10 || p[1] > h + 10) continue;
              const rx = rad * p[3] * sq, ry = rad * p[3] * (0.2 + 0.8 * cam.sp), cR = tone < 0.5 ? 78 + tone * 120 : 150 + tone * 56, col = `${(cR + warm * 12) | 0},${(cR - 4) | 0},${(cR - 14 - warm * 8) | 0}`;
              if (rx < 0.8) { bgx.fillStyle = `rgba(${col},0.55)`; bgx.fillRect(p[0], p[1], 0.9, 0.9); continue; }
              bgx.fillStyle = 'rgba(40,28,16,0.24)'; bgx.beginPath(); bgx.ellipse(p[0] + rx * 0.35, p[1] + ry * 0.5, rx, ry, 0, 0, TAU); bgx.fill();
              bgx.fillStyle = `rgb(${col})`; bgx.beginPath(); bgx.ellipse(p[0], p[1], rx, ry, 0, 0, TAU); bgx.fill();
              bgx.fillStyle = 'rgba(255,250,240,0.35)'; bgx.beginPath(); bgx.ellipse(p[0] - rx * 0.3, p[1] - ry * 0.35, rx * 0.45, ry * 0.4, 0, 0, TAU); bgx.fill();
            }
          }
        }
        const g1 = bgx.createRadialGradient(w * 0.3, h * 0.05, 0, w * 0.3, h * 0.05, Math.max(w, h) * 0.9); g1.addColorStop(0, 'rgba(255,248,235,0.3)'); g1.addColorStop(1, 'rgba(255,248,235,0)'); bgx.fillStyle = g1; bgx.fillRect(0, 0, w, h);
        const g2 = bgx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.8); g2.addColorStop(0, 'rgba(30,20,10,0)'); g2.addColorStop(1, 'rgba(30,20,10,0.32)'); bgx.fillStyle = g2; bgx.fillRect(0, 0, w, h);
        // a shallow depth of field: the far edge of the floor drifts out of focus, like a macro photo
        const fa = Math.min(1, cam.cp * 1.7);
        if (fa > 0.05) {
          const bl = document.createElement('canvas'); bl.width = Math.ceil(w / 6); bl.height = Math.ceil(h / 6); bl.getContext('2d').drawImage(bg, 0, 0, bl.width, bl.height);
          const fo = document.createElement('canvas'); fo.width = W; fo.height = H; const fox = fo.getContext('2d'); fox.drawImage(bl, 0, 0, W, H);
          fox.globalCompositeOperation = 'destination-in'; const gm = fox.createLinearGradient(0, 0, 0, H);
          gm.addColorStop(0, `rgba(0,0,0,${fa})`); gm.addColorStop(0.3, 'rgba(0,0,0,0)'); gm.addColorStop(0.88, 'rgba(0,0,0,0)'); gm.addColorStop(1, `rgba(0,0,0,${fa * 0.55})`); fox.fillStyle = gm; fox.fillRect(0, 0, W, H);
          bgx.setTransform(1, 0, 0, 1, 0, 0); bgx.drawImage(fo, 0, 0);
        }
        bgx.setTransform(1, 0, 0, 1, 0, 0);
        const gi = bgx.getImageData(0, 0, W, H), gd = gi.data; for (let i = 0; i < gd.length; i += 4) { const n = (Math.random() - 0.5) * 9; gd[i] += n; gd[i + 1] += n; gd[i + 2] += n; } bgx.putImageData(gi, 0, 0);
      }
      function layout() {
        tilt = P.tilt; cam.set(w, h, tilt); measure();
        shc.width = sh2.width = Math.ceil(w / SHS) + 2; shc.height = sh2.height = Math.ceil(h / SHS) + 2;
        paintFloor(); spiders.forEach(clampSp);
      }
      const clampSp = (sp) => { sp.y = clamp(sp.y, bounds.yMin, bounds.yMax); const xl = bounds.xAt(sp.y); sp.x = clamp(sp.x, -xl, xl); };
      const inView = (X, Y) => Y >= bounds.yMin && Y <= bounds.yMax && Math.abs(X) <= bounds.xAt(Y);
      cv.onresize = () => { w = cv.w; h = cv.h; layout(); };
      cv.onresize();

      // ── the spider ──
      function rest(sp, f, lead, turn) {
        const Ss = S * sp.k, j = f.j, a = sp.a + (turn || 0), ca = Math.cos(a), sa = Math.sin(a), u = (0.1 + Math.cos(SP_RA[j]) * SP_RR[j]) * Ss + lead, v = f.s * Math.sin(SP_RA[j]) * SP_RR[j] * Ss;
        return [sp.x + ca * u - sa * v, sp.y + sa * u + ca * v];
      }
      function makeSpider(i) {
        const r = spRand(7919 * (i + 1)), Y = lerp(bounds.yMin, bounds.yMax, 0.25 + 0.5 * r()), X = (r() - 0.5) * bounds.xAt(Y) * 1.2;
        const sp = { x: X, y: Y, a: r() * TAU, v: 0, w: 0, wantA: 0, wantV: 0, zb: 0, lag: 0, mode: 'pause', t: 0.4 + r(), sub: 0, subT: 0, prey: null, jump: null, bundle: null, wt: 0, threatT: 0, raise: 0, watch: false, lastG: 0, trail: [], k: 0.94 + r() * 0.12, feet: [], hair: [], mott: [], rim: [], wpt: [0, 0], fleeA: 0, palp: [0, 0], palpT: [0, 0] };
        sp.wantA = sp.a;
        [1, -1].forEach((side) => { for (let j = 0; j < 4; j++) sp.feet.push({ s: side, j, g: (j + (side > 0 ? 0 : 1)) % 2, p: [0, 0], z: 0, from: [0, 0], t: 1, lift: 0, air: 0, airT: [0, 0, 0] }); });
        sp.feet.forEach((f) => (f.p = rest(sp, f, 0)));
        for (let k = 0; k < 90; k++) sp.hair.push([r() * 2 - 1, r() * 2 - 1, 0.5 + r() * 0.5, r()]);
        for (let k = 0; k < 28; k++) sp.mott.push([r() * 1.8 - 0.9, r() * 1.6 - 0.8, 0.04 + r() * 0.1, r()]);
        for (let k = 0; k < 64; k++) sp.rim.push([r() * TAU, r(), r()]);
        return sp;
      }
      function waypoint(sp, avoid) {
        let best = null, bd = -1;
        for (let i = 0; i < 6; i++) {
          const Y = lerp(bounds.yMin, bounds.yMax, Math.random()), X = (Math.random() * 2 - 1) * bounds.xAt(Y) * 0.9, d = Math.hypot(X - sp.x, Y - sp.y), away = avoid ? Math.hypot(X - avoid.x, Y - avoid.y) : 0;
          const score = (d > 3 * S && d < 14 * S ? 1 : 0) + away / (20 * S) + Math.random() * 0.3;
          if (score > bd) { bd = score; best = [X, Y]; }
        }
        return best;
      }
      const nearFly = (sp, st, maxd) => { let best = null, bd = maxd; flies.forEach((f) => { const d = Math.hypot(f.x - sp.x, f.y - sp.y); if (f.st === st && d < bd) { bd = d; best = f; } }); return best; };
      const pickPrey = (sp) => { let best = null, bd = 20 * S; flies.forEach((f) => { if (f.st !== 'ground' || spiders.some((o) => o !== sp && o.prey === f)) return; const d = Math.hypot(f.x - sp.x, f.y - sp.y); if (d < bd) { bd = d; best = f; } }); return best; };
      function think(sp, dt, cur) {
        const Ss = S * sp.k, spd = P.speed;
        sp.t -= dt;
        const busy = sp.mode === 'crouch' || sp.mode === 'jump';
        let cd = 1e9, toCur = 0, closing = 0, zT = 0;
        if (cur) { const dx = sp.x - cur.X, dy = sp.y - cur.Y; cd = Math.hypot(dx, dy) / Ss; toCur = Math.atan2(-dy, -dx); closing = (cur.vX * dx + cur.vY * dy) / Math.max(1, cd * Ss) / Ss; }
        // a fast lunge, or getting too close, sends it running (and it drops whatever it was wrapping)
        if (!busy && sp.mode !== 'flee' && cur && ((closing > 6 && cd < 10) || cd < 1.5)) {
          if (sp.bundle) { sp.bundle.sp = null; sp.bundle = null; }
          sp.mode = 'flee'; sp.t = rand(0.45, 0.8); sp.prey = null; sp.fleeA = toCur + Math.PI + rand(-0.5, 0.5);
        }
        sp.watch = !busy && sp.mode !== 'flee' && sp.mode !== 'wrap' && !!cur && cd < 7.5;
        sp.threatT = sp.watch && cd < 4.4 ? sp.threatT + dt : Math.max(0, sp.threatT - dt * 2);
        if (sp.watch) {
          // it turns to face you and freezes; come close and hold still, and it rears up
          sp.wantA = toCur; sp.wantV = 0; sp.mode = 'pause'; sp.t = Math.max(sp.t, 0.6); zT = 0.05;
        } else if (sp.mode === 'flee') {
          const nx = sp.x + Math.cos(sp.fleeA) * Ss * 2, ny = sp.y + Math.sin(sp.fleeA) * Ss * 2;
          if (!inView(nx, ny)) sp.fleeA = Math.atan2((bounds.yMin + bounds.yMax) / 2 - sp.y, -sp.x) + rand(-0.4, 0.4);
          sp.wantA = sp.fleeA; sp.wantV = 12 * Ss * spd;
          if (sp.t <= 0) { sp.mode = 'pause'; sp.t = rand(0.7, 1.6); }
        } else if (sp.mode === 'pause') {
          sp.wantV = 0;
          const fl = nearFly(sp, 'air', 12 * S); if (fl) sp.wantA = Math.atan2(fl.y - sp.y, fl.x - sp.x); // eyes on anything buzzing nearby
          if (sp.t <= 0) {
            const pr = pickPrey(sp);
            if (pr) { sp.prey = pr; sp.mode = 'stalk'; sp.sub = 0; sp.subT = 0; } else { sp.mode = 'dart'; sp.t = rand(0.5, 1.3); sp.wpt = waypoint(sp); }
          }
        } else if (sp.mode === 'dart') {
          const dx = sp.wpt[0] - sp.x, dy = sp.wpt[1] - sp.y, d = Math.hypot(dx, dy);
          sp.wantA = Math.atan2(dy, dx); sp.wantV = Math.min(9 * Ss * spd, d * 4);
          if (sp.t <= 0 || d < Ss * 0.6) { sp.mode = 'pause'; sp.t = rand(0.5, 2.2); }
        } else if (sp.mode === 'stalk') {
          const f = sp.prey;
          if (!f || f.st !== 'ground') { sp.prey = null; sp.mode = 'pause'; sp.t = rand(0.4, 0.9); }
          else {
            const fx = sp.x + Math.cos(sp.a) * 1.15 * Ss, fy = sp.y + Math.sin(sp.a) * 1.15 * Ss, d = Math.hypot(f.x - fx, f.y - fy) / Ss, want = Math.atan2(f.y - sp.y, f.x - sp.x);
            sp.wantA = want; zT = -0.08;
            sp.subT -= dt; if (sp.subT <= 0) { sp.sub = 1 - sp.sub; sp.subT = sp.sub ? rand(0.25, 0.55) : rand(0.15, 0.5); }
            sp.wantV = sp.sub ? (d > 8 ? 6 : 2.4) * Ss * spd : 0;
            if (d < 2.4 && Math.abs(wrapA(want - sp.a)) < 0.22) { sp.mode = 'crouch'; sp.t = 0.22; sp.wantV = 0; }
          }
        } else if (sp.mode === 'crouch') {
          sp.wantV = 0; zT = -0.22; const f = sp.prey;
          if (f && f.st === 'ground') sp.wantA = Math.atan2(f.y - sp.y, f.x - sp.x);
          if (sp.t <= 0) {
            if (!f || f.st !== 'ground') { sp.mode = 'pause'; sp.t = 0.5; }
            else {
              if (Math.random() < 0.2) takeoff(f); // the fly spots it at the last moment
              const ca = Math.cos(sp.a), sa = Math.sin(sp.a);
              sp.jump = { t: 0, dur: 0.27, from: [sp.x, sp.y], to: [f.x - ca * 1.12 * Ss, f.y - sa * 1.12 * Ss] }; sp.mode = 'jump';
            }
          }
        } else if (sp.mode === 'jump') {
          const J = sp.jump; J.t += dt; const u = Math.min(1, J.t / J.dur);
          sp.x = lerp(J.from[0], J.to[0], u); sp.y = lerp(J.from[1], J.to[1], u); sp.zb = Math.sin(Math.PI * u) * 1.05 - 0.1 * (1 - u); sp.v = 0;
          if (u >= 1) land(sp);
          return;
        } else if (sp.mode === 'wrap') {
          const B = sp.bundle; sp.wt += dt; sp.wantV = 0;
          if (!B) { sp.mode = 'pause'; sp.t = 0.5; }
          else {
            // turn round so the spinnerets face the catch, then wrap it while the back legs pull silk
            const away = Math.atan2(sp.y - B.y, sp.x - B.x), tx = B.x + Math.cos(away) * 2.35 * Ss, ty = B.y + Math.sin(away) * 2.35 * Ss;
            sp.wantA = away; sp.x += (tx - sp.x) * Math.min(1, dt * 3); sp.y += (ty - sp.y) * Math.min(1, dt * 3);
            if (sp.wt > 0.6) { B.wrap = Math.min(1, B.wrap + dt / 2.3); B.a += dt * 0.5 * Math.sin(sp.wt * 3); }
            if (B.wrap >= 1) { B.sp = null; sp.bundle = null; sp.mode = 'dart'; sp.t = rand(0.6, 1.1); sp.wpt = waypoint(sp, B); }
          }
        }
        sp.zb += (zT - sp.zb) * Math.min(1, dt * 10);
        sp.raise += ((sp.watch && sp.threatT > 0.45 ? 1 : 0) - sp.raise) * Math.min(1, dt * 6);
      }
      function land(sp) {
        const Ss = S * sp.k, f = sp.prey;
        sp.mode = 'pause'; sp.t = 0.8; sp.zb = 0;
        sp.feet.forEach((ft) => { ft.p = [lerp(ft.p[0], ft.airT[0], ft.air), lerp(ft.p[1], ft.airT[1], ft.air)]; ft.z = 0; ft.air = 0; ft.t = 1; });
        const fx = sp.x + Math.cos(sp.a) * 1.12 * Ss, fy = sp.y + Math.sin(sp.a) * 1.12 * Ss;
        if (f && f.st === 'ground' && Math.hypot(f.x - fx, f.y - fy) < 1.3 * Ss) {
          caught++; f.st = 'held'; flies.splice(flies.indexOf(f), 1);
          const bd = { x: f.x, y: f.y, a: f.a, wrap: 0, fly: f, seed: Math.floor(Math.random() * 1e6), sp };
          bundles.push(bd);
          if (bundles.length > 8) { const i = bundles.findIndex((q) => !q.sp); if (i >= 0) bundles.splice(i, 1); }
          sp.bundle = bd; sp.mode = 'wrap'; sp.wt = 0;
        } else missed++;
        sp.prey = null; clampSp(sp);
      }
      function move(sp, dt) {
        if (sp.mode === 'jump') { sp.w = 0; return; }
        const Ss = S * sp.k, da = wrapA(sp.wantA - sp.a), rate = (sp.v > 2 * Ss ? 6 : 9) * Math.min(1.5, P.speed), turn = clamp(da, -rate * dt, rate * dt);
        sp.a = wrapA(sp.a + turn); sp.w = turn / dt;
        sp.lag += (clamp(-sp.w * 0.05, -0.3, 0.3) - sp.lag) * Math.min(1, dt * 6);
        const wv = Math.abs(da) > 0.8 ? 0 : sp.wantV * Math.max(0, Math.cos(da));
        sp.v += (wv - sp.v) * Math.min(1, dt * (wv > sp.v ? 14 : 22));
        sp.x += Math.cos(sp.a) * sp.v * dt; sp.y += Math.sin(sp.a) * sp.v * dt;
        spiders.forEach((o) => { if (o === sp) return; const dx = sp.x - o.x, dy = sp.y - o.y, d = Math.hypot(dx, dy), m = 3.6 * S; if (d < m && d > 0.01) { sp.x += (dx / d) * (m - d) * dt * 3; sp.y += (dy / d) * (m - d) * dt * 3; } });
        clampSp(sp);
      }
      // legs held in the air: front legs raised in a threat display, all legs reaching during a leap, back legs pulling silk
      function airPose(sp, dt, now) {
        const Ss = S * sp.k, ca = Math.cos(sp.a), sa = Math.sin(sp.a), zb = sp.zb, jumping = sp.mode === 'jump';
        const W = (u, v, z) => [sp.x + (ca * u - sa * v) * Ss, sp.y + (sa * u + ca * v) * Ss, Math.max(0, z) * Ss];
        sp.feet.forEach((f) => {
          let want = 0;
          if (jumping) { const q = [[2.5, 1.0, 0.1], [1.1, 2.0, 0.45], [-0.8, 2.0, 0.45], [-2.1, 1.4, 0.35]][f.j]; want = 1; f.airT = W(q[0], f.s * q[1], 0.6 + zb - q[2]); }
          else if (f.j === 0 && sp.raise > 0.02) { want = sp.raise; f.airT = W(1.6, f.s * 0.62, 1.55 + Math.sin(now * 4 + f.s) * 0.12); }
          else if (f.j === 3 && sp.mode === 'wrap' && sp.wt > 0.6 && sp.bundle) { want = Math.max(0, Math.sin(now * 8 + (f.s > 0 ? 0 : Math.PI))) * 0.85; f.airT = W(-2.3, f.s * 0.3, 0.35); }
          f.air += (want - f.air) * Math.min(1, dt * (jumping ? 18 : 8));
          if (f.air < 0.002) f.air = 0;
        });
        // the pedipalps twitch and tap
        for (let i = 0; i < 2; i++) { sp.palpT[i] -= dt; if (sp.palpT[i] <= 0) { sp.palpT[i] = rand(0.15, 0.7); sp.palp[i] = sp.v > Ss ? (Math.random() < 0.5 ? 0.8 : -0.4) : rand(-0.6, 0.9); } }
      }
      // a foot stays planted until its resting spot has drifted too far, then its whole group of four steps, front to back
      function gait(sp, dt) {
        if (sp.mode === 'jump') return;
        const Ss = S * sp.k, moving = sp.v > 0.4 * Ss || Math.abs(sp.w) > 1.5;
        const dur = clamp(0.17 - (sp.v / Ss) * 0.008 - Math.abs(sp.w) * 0.012, 0.05, 0.17) / Math.sqrt(P.speed), lead = Math.min(0.7 * Ss, sp.v * dur * 1.3), turn = clamp(sp.w * dur * 0.8, -0.5, 0.5);
        if (!sp.feet.some((f) => f.t < 1 && f.air < 0.5)) {
          const err = [0, 0];
          sp.feet.forEach((f) => { if (f.air > 0.5) return; const r = rest(sp, f, 0); err[f.g] = Math.max(err[f.g], Math.hypot(r[0] - f.p[0], r[1] - f.p[1])); });
          const thr = (moving ? 0.7 : 0.32) * Ss, o = 1 - sp.lastG, g = err[o] > thr ? o : err[sp.lastG] > thr * 1.4 ? sp.lastG : -1;
          if (g >= 0) { sp.lastG = g; sp.feet.forEach((f) => { if (f.g !== g || f.air > 0.5) return; f.from = f.p.slice(); f.t = -f.j * 0.12 - (f.s > 0 ? 0 : 0.05); steps++; }); }
        }
        sp.feet.forEach((f) => {
          if (f.t >= 1) { f.z = 0; f.lift = 0; return; }
          f.t += dt / dur; if (f.t <= 0) return;
          const e = E.smooth(Math.min(1, f.t)), r = rest(sp, f, lead, turn), up = Math.sin(Math.PI * Math.min(1, f.t));
          f.p = [lerp(f.from[0], r[0], e), lerp(f.from[1], r[1], e)]; f.z = up * Ss * (moving ? 0.38 : 0.25); f.lift = up;
          if (f.t >= 1) { f.t = 1; f.z = 0; f.lift = 0; }
        });
      }
      // every part of the spider in 3D for this frame
      function pose(sp, now) {
        const Ss = S * sp.k, ca = Math.cos(sp.a), sa = Math.sin(sp.a), zb = sp.zb;
        const W = (u, v, z) => [sp.x + (ca * u - sa * v) * Ss, sp.y + (sa * u + ca * v) * Ss, z * Ss];
        const V = (u, v, z, m) => { m *= Ss / (Math.hypot(u, v, z) || 1); return [(ca * u - sa * v) * m, (sa * u + ca * v) * m, z * m]; };
        const thorax = { C: W(0.06, 0, 0.6 + zb), A: [V(1, 0, 0, 0.56), V(0, 1, 0, 0.5), V(0, 0, 1, 0.23)] };
        const head = { C: W(0.6, 0, 0.68 + zb), A: [V(1, 0, -0.12, 0.38), V(0, 1, 0, 0.34), V(0.12, 0, 1, 0.26)] };
        const pro = { C: W(0.24, 0, 0.62 + zb), A: [V(1, 0, 0, 0.8), V(0, 1, 0, 0.5), V(0, 0, 1, 0.3)] }; // one frame over both, for the markings
        // the abdomen hangs from the pedicel, breathes, and swings a little behind turns
        const fa = [Math.cos(sp.a + sp.lag), Math.sin(sp.a + sp.lag)], br = Ss * (1 + Math.sin(now * 2.6 + sp.k * 20) * 0.015), ct = Math.cos(0.16), st = Math.sin(0.16), ped = W(-0.46, 0, 0.6 + zb);
        const ab = { C: [ped[0] - fa[0] * 0.84 * Ss, ped[1] - fa[1] * 0.84 * Ss, ped[2] + 0.05 * Ss], A: [[fa[0] * ct * 0.88 * br, fa[1] * ct * 0.88 * br, st * 0.88 * br], [-fa[1] * 0.63 * br, fa[0] * 0.63 * br, 0], [-fa[0] * st * 0.54 * br, -fa[1] * st * 0.54 * br, ct * 0.54 * br]] };
        const spin = [ab.C[0] - ab.A[0][0] * 0.97, ab.C[1] - ab.A[0][1] * 0.97, ab.C[2] - ab.A[0][2] * 0.97 - 0.05 * Ss];
        const legs = sp.feet.map((f) => {
          const ha = SP_HIP[f.j], c = Math.cos(ha), s2 = f.s * Math.sin(ha), b = [f.p[0], f.p[1], f.z];
          const foot = f.air ? [lerp(b[0], f.airT[0], f.air), lerp(b[1], f.airT[1], f.air), lerp(b[2], f.airT[2], f.air)] : b;
          return { f, pts: [W(0.08 + c * 0.3, s2 * 0.34, 0.5 + zb), ...spIK(W(0.08 + c * 0.5, s2 * 0.54, 0.55 + zb), foot, SP_PAIR[f.j] * Ss, Math.max(f.lift, f.air))] };
        });
        const palps = [1, -1].map((side, i) => { const tw = sp.palp[i]; return spIK2(W(0.9, side * 0.13, 0.5 + zb), W(1.42 + tw * 0.2, side * (0.3 + tw * 0.05), Math.max(0, tw) * 0.25 + sp.raise * 0.4), 0.4 * Ss, 0.44 * Ss); });
        const chel = [1, -1].map((side) => ({ C: W(0.97, side * 0.1, 0.44 + zb), A: [V(0.45, 0, -0.9, 0.15), V(0, 1, 0, 0.09), V(0.9, 0, 0.45, 0.12)] }));
        return { Ss, W, V, thorax, head, pro, ab, ped, spin, legs, palps, chel, face: dep(head.C) < dep(thorax.C) };
      }

      // ── flies and silk bundles ──
      function addFly(px, py) {
        let X, Y;
        if (px != null) [X, Y] = cam.un(px, py, 2 * S); else { Y = lerp(bounds.yMin, bounds.yMax, Math.random()); X = (Math.random() * 2 - 1) * bounds.xAt(Y); }
        flies.push({ x: X, y: Y, z: 2 * S, a: rand(0, TAU), ta: 0, v: 7 * S, st: 'air', tt: rand(1.2, 2.6), turnT: 0, tz: 2 * S, land: null, ph: rand(0, 10), groom: 0, gT: 0, hop: 0 });
        if (flies.length > 5) { const i = flies.findIndex((q) => q.st === 'air'); flies.splice(i >= 0 ? i : 0, 1); }
      }
      function takeoff(f) { f.st = 'air'; f.tt = rand(1.2, 3); f.land = null; f.tz = rand(1.5, 3) * S; f.turnT = 0; f.v = 8 * S; f.z = Math.max(f.z, 0.05 * S); }
      function flyStep(f, dt, cur) {
        if (f.st === 'air') {
          f.tt -= dt; f.turnT -= dt;
          if (f.land) {
            const dx = f.land[0] - f.x, dy = f.land[1] - f.y, d = Math.hypot(dx, dy);
            f.a += clamp(wrapA(Math.atan2(dy, dx) - f.a), -10 * dt, 10 * dt); f.v = Math.min(7 * S, d * 3 + 0.5 * S);
            f.z = Math.max(0, f.z + (Math.min(f.z, d * 0.6) - f.z) * Math.min(1, dt * 6) - dt * 0.3 * S);
            if (d < 0.2 * S && f.z < 0.15 * S) { f.st = 'ground'; f.z = 0; f.tt = rand(4, 9); f.v = 0; f.gT = rand(0.5, 1.5); }
          } else {
            if (f.turnT <= 0) { f.turnT = rand(0.12, 0.5); f.ta = f.a + rand(-1.8, 1.8); f.tz = rand(1.2, 3.2) * S; }
            if (!inView(f.x, f.y)) f.ta = Math.atan2((bounds.yMin + bounds.yMax) / 2 - f.y, -f.x);
            f.a += clamp(wrapA(f.ta - f.a), -14 * dt, 14 * dt); f.v = 8 * S; f.z += (f.tz - f.z) * Math.min(1, dt * 4);
            if (f.tt <= 0) for (let i = 0; i < 6; i++) { const Y = lerp(bounds.yMin, bounds.yMax, Math.random()), X = (Math.random() * 2 - 1) * bounds.xAt(Y) * 0.9; f.land = [X, Y]; if (spiders.every((sp) => Math.hypot(sp.x - X, sp.y - Y) > 5 * S)) break; }
          }
          if (f.st === 'air') { f.x += Math.cos(f.a) * f.v * dt; f.y += Math.sin(f.a) * f.v * dt; }
        } else if (f.st === 'ground') {
          // it grooms, turns, takes a few steps, and leaves if something rushes at it
          f.tt -= dt; f.gT -= dt;
          if (f.gT <= 0) { f.gT = rand(0.6, 1.8); f.groom = Math.random() < 0.5 ? 1 : 0; if (Math.random() < 0.35) f.a += rand(-0.8, 0.8); if (Math.random() < 0.2) f.hop = 0.3; }
          if (f.hop > 0) { f.hop -= dt; f.x += Math.cos(f.a) * S * 1.2 * dt; f.y += Math.sin(f.a) * S * 1.2 * dt; }
          let scare = f.tt <= 0;
          spiders.forEach((sp) => { if (Math.hypot(sp.x - f.x, sp.y - f.y) < 5 * S * sp.k && sp.v > 4.5 * S * sp.k && Math.random() < dt * 4) scare = true; });
          if (cur && Math.hypot(cur.X - f.x, cur.Y - f.y) < 2.5 * S && cur.sp > 250) scare = true;
          if (scare) takeoff(f);
        }
      }
      const bundleE = (bd) => { const ca = Math.cos(bd.a), sa = Math.sin(bd.a); return { C: [bd.x, bd.y, 0.19 * S], A: [[ca * 0.44 * S, sa * 0.44 * S, 0], [-sa * 0.27 * S, ca * 0.27 * S, 0], [0, 0, 0.19 * S]] }; };

      // ── drawing helpers ──
      const onS = (Eo, s2, t) => { const q = Math.sqrt(Math.max(0, 1 - s2 * s2 - t * t)), C = Eo.C, A = Eo.A; return cam.pr(C[0] + A[0][0] * s2 + A[1][0] * t + A[2][0] * q, C[1] + A[0][1] * s2 + A[1][1] * t + A[2][1] * q, C[2] + A[0][2] * s2 + A[1][2] * t + A[2][2] * q); };
      const sPoly = (Eo, pts) => { x.beginPath(); pts.forEach(([s2, t], i) => { const p = onS(Eo, s2, t); if (i) x.lineTo(p[0], p[1]); else x.moveTo(p[0], p[1]); }); };
      const ellPath = (e) => { x.moveTo(e.x + e.rx * Math.cos(e.rot), e.y + e.rx * Math.sin(e.rot)); x.ellipse(e.x, e.y, e.rx, e.ry, e.rot, 0, TAU); };
      const focus = (Eo, m) => { let p = Eo.C.slice(); Eo.A.forEach((a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1, d = ((a[0] * SP_LIGHT[0] + a[1] * SP_LIGHT[1] + a[2] * SP_LIGHT[2]) / l) * m; p = [p[0] + a[0] * d, p[1] + a[1] * d, p[2] + a[2] * d]; }); return cam.pr(p[0], p[1], p[2]); };
      // fill the current path with a radial gradient laid out in the frame of ellipse e, brightest at f
      function shadeIn(e, f, stops) {
        x.save(); x.translate(e.x, e.y); x.rotate(e.rot); x.scale(e.rx, e.ry);
        const dx = f[0] - e.x, dy = f[1] - e.y, c = Math.cos(e.rot), sn = Math.sin(e.rot); let fx = (dx * c + dy * sn) / e.rx, fy = (-dx * sn + dy * c) / e.ry; const fl = Math.hypot(fx, fy); if (fl > 0.8) { fx *= 0.8 / fl; fy *= 0.8 / fl; }
        const g = x.createRadialGradient(fx, fy, 0, 0, 0, 1); stops.forEach(([o, col]) => g.addColorStop(o, col)); x.fillStyle = g; x.fill(); x.restore();
      }
      // fur standing out along a silhouette: pale where the light catches it, dark elsewhere
      function rimHair(e, list, n, len) {
        const c = Math.cos(e.rot), sn = Math.sin(e.rot);
        x.lineWidth = Math.max(0.5, len * 0.1); x.lineCap = 'round';
        for (let pass = 0; pass < 2; pass++) {
          x.strokeStyle = pass ? 'rgba(212,190,152,0.6)' : 'rgba(46,32,20,0.6)'; x.beginPath();
          for (let i = 0; i < n; i++) {
            const [th, a, b] = list[i % list.length], ct = Math.cos(th), st = Math.sin(th), ex = e.rx * ct, ey = e.ry * st, px = e.x + ex * c - ey * sn, py = e.y + ex * sn + ey * c;
            let nx = ct / e.rx, ny = st / e.ry; const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
            const wx = nx * c - ny * sn, wy = nx * sn + ny * c, lit = wx * -0.6 + wy * -0.8 > 0.1; if (lit !== !!pass) continue;
            const L = len * (0.5 + a * 0.8), tw = (b - 0.5) * 0.9; x.moveTo(px - wx * L * 0.5, py - wy * L * 0.5); x.lineTo(px + (wx + wy * tw) * L, py + (wy - wx * tw) * L);
          }
          x.stroke();
        }
      }
      function hairs(Eo, list, Ss, dir) {
        x.lineWidth = Math.max(0.5, Ss * 0.022); x.lineCap = 'round';
        for (let pass = 0; pass < 2; pass++) {
          x.strokeStyle = pass ? 'rgba(214,190,150,0.42)' : 'rgba(22,14,8,0.42)'; x.beginPath();
          list.forEach(([s2, t, l, tn]) => { if (tn > 0.55 !== !!pass || s2 * s2 + t * t > 0.88) return; const a = onS(Eo, s2, t), b = onS(Eo, s2 + dir * 0.14 * l, t * (1 + 0.1 * l)); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); });
          x.stroke();
        }
      }
      function drawLeg(pts, Ss, j, seed) {
        const Pp = pts.map((p) => cam.pr(p[0], p[1], p[2])), rk = Ss * Math.sqrt(SP_PAIR[j]);
        // a halo of fine hair, then shaded segments darkening toward each joint, then stiff spines
        x.lineCap = 'round'; x.strokeStyle = 'rgba(150,122,88,0.3)';
        for (let i = 1; i < 6; i++) { x.lineWidth = (SP_R[i][0] + SP_R[i][1]) * rk * Pp[i][3] + Math.max(1.2, rk * 0.07); x.beginPath(); x.moveTo(Pp[i][0], Pp[i][1]); x.lineTo(Pp[i + 1][0], Pp[i + 1][1]); x.stroke(); }
        for (let i = 0; i < 6; i++) {
          const a = Pp[i], b = Pp[i + 1], ra = SP_R[i][0] * rk * a[3], rb = SP_R[i][1] * rk * b[3];
          spLimb(x, a, b, ra, rb, SP_LEG);
          if (i >= 1 && i <= 4) { x.globalAlpha = 0.55; spLimb(x, P2(a, b, 0.68), b, lerp(ra, rb, 0.68), rb, SP_BAND); x.globalAlpha = 1; }
        }
        x.strokeStyle = 'rgba(22,14,8,0.85)'; x.lineWidth = Math.max(0.55, rk * 0.022); x.beginPath();
        [[1, 3], [3, 4], [4, 4]].forEach(([i, n]) => {
          const a = Pp[i], b = Pp[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l;
          for (let q = 0; q < n; q++) {
            const t = (q + 0.5 + ((seed + q) % 3) * 0.12) / n, sd = (q + seed) % 2 ? 1 : -1, r = lerp(SP_R[i][0], SP_R[i][1], t) * rk * a[3], bx = lerp(a[0], b[0], t) - uy * sd * r * 0.8, by = lerp(a[1], b[1], t) + ux * sd * r * 0.8, len = rk * 0.17 * a[3];
            x.moveTo(bx, by); x.lineTo(bx + (-uy * sd * 0.55 + ux * 0.83) * len, by + (ux * sd * 0.55 + uy * 0.83) * len);
          }
        });
        x.stroke();
        const ft = Pp[6]; x.fillStyle = '#1a120b'; x.beginPath(); x.arc(ft[0], ft[1], Math.max(0.6, rk * 0.032 * ft[3]), 0, TAU); x.fill();
      }
      function drawPalp(pts, Ss) {
        const Pp = pts.map((p) => cam.pr(p[0], p[1], p[2])), r = Ss * 0.05;
        spLimb(x, Pp[0], Pp[1], r * Pp[0][3], r * 0.9 * Pp[1][3], SP_LEG); spLimb(x, Pp[1], Pp[2], r * 0.9 * Pp[1][3], r * 1.15 * Pp[2][3], SP_LEG);
        x.globalAlpha = 0.6; spLimb(x, P2(Pp[1], Pp[2], 0.5), Pp[2], r * Pp[1][3], r * 1.15 * Pp[2][3], SP_BAND); x.globalAlpha = 1;
      }
      function drawChel(c) {
        const e = spEll(cam.pr, c.C, c.A), hl = focus(c, 0.75);
        x.beginPath(); ellPath(e); shadeIn(e, focus(c, 0.6), [[0, '#7A5232'], [0.4, '#4A2E18'], [1, '#1A0F07']]);
        x.fillStyle = 'rgba(255,235,210,0.35)'; x.beginPath(); x.arc(hl[0], hl[1], Math.max(0.5, e.rx * 0.25), 0, TAU); x.fill();
      }
      function drawAbdomen(sp, G) {
        const Eo = G.ab, e = spEll(cam.pr, Eo.C, Eo.A), Ss = G.Ss;
        rimHair(e, sp.rim, 60, Ss * 0.15);
        x.beginPath(); ellPath(e); shadeIn(e, focus(Eo, 0.65), [[0, '#9A7F5E'], [0.32, '#6A5034'], [0.72, '#3C2C1C'], [1, '#21160D']]);
        x.save(); x.beginPath(); ellPath(e); x.clip();
        // the pale dorsal field, speckles, the dark heart mark and chevrons, all mapped onto the curved surface
        sPoly(Eo, [[0.92, 0], [0.62, 0.27], [0.1, 0.32], [-0.5, 0.24], [-0.92, 0], [-0.5, -0.24], [0.1, -0.32], [0.62, -0.27]]); x.closePath(); x.fillStyle = 'rgba(176,146,106,0.32)'; x.fill();
        sp.mott.forEach(([s2, t, r, tn]) => { if (s2 * s2 + t * t > 0.8) return; const p = onS(Eo, s2, t); x.fillStyle = tn > 0.5 ? 'rgba(200,172,130,0.3)' : 'rgba(22,14,8,0.3)'; x.beginPath(); x.arc(p[0], p[1], r * Ss * p[3] * 0.8, 0, TAU); x.fill(); });
        sPoly(Eo, [[0.86, 0], [0.7, 0.08], [0.45, 0.12], [0.22, 0.1], [0.02, 0], [0.22, -0.1], [0.45, -0.12], [0.7, -0.08]]); x.closePath(); x.fillStyle = 'rgba(24,15,8,0.6)'; x.fill();
        x.strokeStyle = 'rgba(196,168,126,0.4)'; x.lineWidth = Math.max(0.6, Ss * 0.035); x.stroke();
        x.lineCap = 'round';
        for (let i = 0; i < 4; i++) {
          const s0 = -0.12 - i * 0.2, hw = 0.32 - i * 0.06;
          x.lineWidth = Math.max(0.7, Ss * 0.045); x.strokeStyle = 'rgba(26,17,9,0.5)'; sPoly(Eo, [[s0 - 0.07, -hw], [s0, 0], [s0 - 0.07, hw]]); x.stroke();
          x.lineWidth = Math.max(0.5, Ss * 0.025); x.strokeStyle = 'rgba(200,172,130,0.3)'; sPoly(Eo, [[s0 - 0.12, -hw * 0.9], [s0 - 0.05, 0], [s0 - 0.12, hw * 0.9]]); x.stroke();
        }
        hairs(Eo, sp.hair, Ss, -1);
        const hl = focus(Eo, 0.8), g = x.createRadialGradient(hl[0], hl[1], 0, hl[0], hl[1], e.rx * 0.5); g.addColorStop(0, 'rgba(255,240,215,0.22)'); g.addColorStop(1, 'rgba(255,240,215,0)'); x.fillStyle = g; x.fillRect(e.x - e.rx * 1.3, e.y - e.rx * 1.3, e.rx * 2.6, e.rx * 2.6);
        x.restore();
        if (dep(G.spin) < dep(Eo.C)) { const p = cam.pr(G.spin[0], G.spin[1], G.spin[2]); x.fillStyle = '#2a1c10'; x.beginPath(); x.arc(p[0], p[1], Math.max(0.8, Ss * 0.06 * p[3]), 0, TAU); x.fill(); }
      }
      function drawProsoma(sp, G) {
        const Ss = G.Ss, Eo = G.pro, et = spEll(cam.pr, G.thorax.C, G.thorax.A), eh = spEll(cam.pr, G.head.C, G.head.A), ep = spEll(cam.pr, Eo.C, Eo.A);
        if (!G.face) G.chel.forEach(drawChel);
        rimHair(et, sp.rim, 44, Ss * 0.11); rimHair(eh, sp.rim.slice(20), 30, Ss * 0.09);
        x.beginPath(); ellPath(et); ellPath(eh); shadeIn(ep, focus(Eo, 0.6), [[0, '#8C7152'], [0.35, '#5A4129'], [0.75, '#33241A'], [1, '#1E140C']]);
        x.save(); x.beginPath(); ellPath(et); ellPath(eh); x.clip();
        // a pale band down the middle, pale bands along the sides, grooves radiating from the central pit
        const mb = [[-0.95, 0.08], [-0.6, 0.15], [-0.2, 0.2], [0.2, 0.2], [0.5, 0.15], [0.75, 0.09], [0.92, 0.04]];
        sPoly(Eo, mb.concat(mb.slice().reverse().map(([s2, t]) => [s2, -t]))); x.closePath(); x.fillStyle = 'rgba(200,174,132,0.55)'; x.fill();
        [1, -1].forEach((sd) => { sPoly(Eo, [[-0.75, sd * 0.6], [-0.3, sd * 0.7], [0.3, sd * 0.66], [0.5, sd * 0.56], [0.3, sd * 0.54], [-0.3, sd * 0.56], [-0.75, sd * 0.48]]); x.closePath(); x.fillStyle = 'rgba(190,164,124,0.38)'; x.fill(); });
        x.strokeStyle = 'rgba(24,15,8,0.35)'; x.lineWidth = Math.max(0.6, Ss * 0.03); x.lineCap = 'round';
        for (let i = 0; i < 10; i++) { const an = 0.7 + (i / 9) * (TAU - 1.4), c = Math.cos(an), sn = Math.sin(an); sPoly(Eo, [[-0.18 + c * 0.22, sn * 0.22], [-0.18 + c * 0.66, sn * 0.62]]); x.stroke(); }
        x.lineWidth = Math.max(0.8, Ss * 0.05); x.strokeStyle = 'rgba(20,12,6,0.6)'; sPoly(Eo, [[-0.34, 0], [-0.08, 0]]); x.stroke();
        hairs(Eo, sp.hair.slice(0, 50), Ss, 1);
        const ey = onS(Eo, 0.74, 0), g = x.createRadialGradient(ey[0], ey[1], 0, ey[0], ey[1], Ss * 0.32 * ey[3]); g.addColorStop(0, 'rgba(14,9,5,0.65)'); g.addColorStop(1, 'rgba(14,9,5,0)'); x.fillStyle = g; x.fillRect(ey[0] - Ss, ey[1] - Ss, Ss * 2, Ss * 2);
        x.restore();
        // eight eyes: a row of four small ones, two big glossy ones above, two more behind
        const eye = (s2, t, r, big) => {
          const p = onS(Eo, s2, t), R = Math.max(0.6, r * Ss * p[3]);
          x.fillStyle = 'rgba(10,6,3,0.75)'; x.beginPath(); x.arc(p[0], p[1], R * 1.3, 0, TAU); x.fill();
          const g2 = x.createRadialGradient(p[0] - R * 0.3, p[1] - R * 0.35, R * 0.1, p[0], p[1], R); g2.addColorStop(0, big ? '#4a3a2a' : '#2a221b'); g2.addColorStop(1, '#050302'); x.fillStyle = g2; x.beginPath(); x.arc(p[0], p[1], R, 0, TAU); x.fill();
          x.fillStyle = 'rgba(255,255,255,0.9)'; x.beginPath(); x.arc(p[0] - R * 0.35, p[1] - R * 0.38, Math.max(0.45, R * 0.28), 0, TAU); x.fill();
          if (big) { x.fillStyle = 'rgba(255,255,255,0.35)'; x.beginPath(); x.arc(p[0] + R * 0.3, p[1] + R * 0.3, R * 0.14, 0, TAU); x.fill(); }
        };
        [[0.9, 0.075, 0.032], [0.9, -0.075, 0.032], [0.88, 0.2, 0.03], [0.88, -0.2, 0.03], [0.74, 0.15, 0.08, 1], [0.74, -0.15, 0.08, 1], [0.5, 0.29, 0.06, 1], [0.5, -0.29, 0.06, 1]].forEach((q) => eye(...q));
        if (G.face) G.chel.forEach(drawChel);
      }
      function drawSpider(sp, G) {
        const dC = dep(G.ped), Ss = G.Ss, far = [], near = [];
        G.legs.forEach((L, i) => { const d = dep(L.pts[1]); (d > dC ? far : near).push({ d, f: () => drawLeg(L.pts, Ss, L.f.j, i) }); });
        G.palps.forEach((pp) => { const d = dep(pp[0]); (d > dC ? far : near).push({ d, f: () => drawPalp(pp, Ss) }); });
        far.sort((a, b) => b.d - a.d).forEach((q) => q.f());
        [{ d: dep(G.ab.C), f: () => drawAbdomen(sp, G) }, { d: dep(G.thorax.C), f: () => drawProsoma(sp, G) }].sort((a, b) => b.d - a.d).forEach((q) => q.f());
        near.sort((a, b) => b.d - a.d).forEach((q) => q.f());
        if (sp.mode === 'wrap' && sp.bundle && sp.wt > 0.6) {
          const p = cam.pr(G.spin[0], G.spin[1], G.spin[2]), BE = bundleE(sp.bundle);
          x.strokeStyle = 'rgba(255,255,255,0.7)'; x.lineWidth = 0.7; x.beginPath();
          for (let i = 0; i < 3; i++) { const q = onS(BE, rand(-0.8, 0.8), rand(-0.8, 0.8)); x.moveTo(p[0], p[1]); x.lineTo(q[0], q[1]); }
          x.stroke();
        }
      }
      function shadowSpider(G) {
        const Ss = G.Ss;
        [G.thorax, G.head, G.ab].forEach((Eo) => { const e = spEll(prS, Eo.C, Eo.A); shx.beginPath(); shx.ellipse(e.x, e.y, e.rx, e.ry, e.rot, 0, TAU); shx.fill(); });
        G.legs.forEach((L) => { const Q = L.pts.map((p) => prS(p[0], p[1], p[2])), rk = Ss * Math.sqrt(SP_PAIR[L.f.j]); for (let i = 1; i < 6; i++) { shx.lineWidth = (SP_R[i][0] + SP_R[i][1]) * rk * Q[i][3]; shx.beginPath(); shx.moveTo(Q[i][0], Q[i][1]); shx.lineTo(Q[i + 1][0], Q[i + 1][1]); shx.stroke(); } });
        G.palps.forEach((pp) => { const Q = pp.map((p) => prS(p[0], p[1], p[2])); shx.lineWidth = Ss * 0.1 * Q[0][3]; shx.beginPath(); shx.moveTo(Q[0][0], Q[0][1]); shx.lineTo(Q[1][0], Q[1][1]); shx.lineTo(Q[2][0], Q[2][1]); shx.stroke(); });
      }
      // contact shadow under the body and where each foot touches down
      function drawAO(sp, G) {
        const Ss = G.Ss, e = spEll(cam.pr, G.W(-0.3, 0, 0), [G.V(1, 0, 0, 1.55), G.V(0, 1, 0, 0.95), [0, 0, 0]]), a = 0.34 / (1 + Math.max(0, sp.zb) * 4);
        x.beginPath(); ellPath(e); shadeIn(e, [e.x, e.y], [[0, `rgba(25,16,8,${a})`], [1, 'rgba(25,16,8,0)']]);
        x.fillStyle = 'rgba(25,16,8,0.3)';
        G.legs.forEach((L) => { const F = L.pts[6]; if (F[2] > 0.05 * Ss) return; const p = cam.pr(F[0], F[1], 0); x.beginPath(); x.ellipse(p[0], p[1], Ss * 0.08 * p[3], Ss * 0.08 * p[3] * Math.max(0.3, cam.sp), 0, 0, TAU); x.fill(); });
      }
      function drawSilk(sp, G, now) {
        if (!P.silk || !sp.trail.length) return;
        x.lineWidth = 0.8; x.lineCap = 'round';
        for (let pass = 0; pass < 2; pass++) {
          for (let i = 1; i < sp.trail.length; i++) {
            const a = sp.trail[i - 1], b = sp.trail[i], al = 1 - (now - b[2]) / 6; if (al <= 0) continue;
            const pa = cam.pr(a[0], a[1], 0), pb = cam.pr(b[0], b[1], 0), o = pass ? 0 : 0.9;
            x.strokeStyle = pass ? `rgba(255,255,255,${0.65 * al})` : `rgba(60,42,24,${0.16 * al})`; x.beginPath(); x.moveTo(pa[0] + o, pa[1] + o); x.lineTo(pb[0] + o, pb[1] + o); x.stroke();
            if (pass && (i * 7 + Math.floor(now * 3)) % 19 === 0) { x.fillStyle = `rgba(255,255,255,${al})`; x.beginPath(); x.arc(pb[0], pb[1], 1.2, 0, TAU); x.fill(); }
          }
        }
        const last = sp.trail[sp.trail.length - 1], pa = cam.pr(last[0], last[1], 0), pb = cam.pr(G.spin[0], G.spin[1], G.spin[2]);
        x.strokeStyle = 'rgba(255,255,255,0.5)'; x.beginPath(); x.moveTo(pa[0], pa[1]); x.lineTo(pb[0], pb[1]); x.stroke();
      }
      function drawFly(f, now) {
        const air = f.st === 'air', z = air ? f.z : 0.12 * S, FL = S * 0.8, ca = Math.cos(f.a), sa = Math.sin(f.a);
        const o = cam.pr(f.x, f.y, z), u = cam.pr(f.x + ca * FL, f.y + sa * FL, z), v = cam.pr(f.x - sa * FL, f.y + ca * FL, z);
        x.save(); x.transform(u[0] - o[0], u[1] - o[1], v[0] - o[0], v[1] - o[1], o[0], o[1]); x.lineCap = 'round';
        if (f.st === 'ground') {
          x.strokeStyle = '#1b1714'; x.lineWidth = 0.045; const gr = f.groom ? Math.sin(now * 22) * 0.06 : 0;
          [[0.14, 0.42, 0.2, gr], [0.04, 0.06, 0.42, 0], [-0.06, -0.3, 0.36, 0]].forEach(([u0, u1, v1, gg]) => [1, -1].forEach((sd) => { x.beginPath(); x.moveTo(u0, sd * 0.06); x.quadraticCurveTo((u0 + u1) / 2 + 0.02, sd * v1 * 0.85, u1 + gg, sd * v1); x.stroke(); }));
        }
        let g = x.createRadialGradient(-0.26, -0.06, 0.02, -0.22, 0, 0.27); g.addColorStop(0, '#9b9184'); g.addColorStop(0.6, '#5d564c'); g.addColorStop(1, '#2c2823');
        x.fillStyle = g; x.beginPath(); x.ellipse(-0.22, 0, 0.27, 0.2, 0, 0, TAU); x.fill();
        x.fillStyle = 'rgba(30,26,22,0.45)'; [-0.12, -0.26, -0.38].forEach((uu) => { x.beginPath(); x.ellipse(uu, 0, 0.03, 0.17 - Math.abs(uu + 0.22) * 0.3, 0, 0, TAU); x.fill(); });
        g = x.createRadialGradient(0.06, -0.05, 0.02, 0.1, 0, 0.18); g.addColorStop(0, '#77736c'); g.addColorStop(1, '#2b2926'); x.fillStyle = g; x.beginPath(); x.ellipse(0.1, 0, 0.17, 0.15, 0, 0, TAU); x.fill();
        x.strokeStyle = 'rgba(20,18,16,0.7)'; x.lineWidth = 0.025; [-0.05, 0.05].forEach((vv) => { x.beginPath(); x.moveTo(0.0, vv); x.lineTo(0.22, vv * 0.8); x.stroke(); });
        x.fillStyle = '#2a2724'; x.beginPath(); x.ellipse(0.3, 0, 0.08, 0.13, 0, 0, TAU); x.fill();
        [1, -1].forEach((sd) => { g = x.createRadialGradient(0.31, sd * 0.09, 0.005, 0.31, sd * 0.1, 0.08); g.addColorStop(0, '#c4553a'); g.addColorStop(1, '#5b1a10'); x.fillStyle = g; x.beginPath(); x.ellipse(0.31, sd * 0.1, 0.075, 0.07, 0, 0, TAU); x.fill(); x.fillStyle = 'rgba(255,255,255,0.5)'; x.beginPath(); x.arc(0.29, sd * 0.1 - 0.02, 0.018, 0, TAU); x.fill(); });
        if (air) { const fl = 0.5 + 0.5 * Math.sin(now * 90 + f.ph * 10); [1, -1].forEach((sd) => { x.fillStyle = `rgba(225,230,236,${0.16 + fl * 0.14})`; x.beginPath(); x.ellipse(0.02, sd * 0.3, 0.2, 0.36, sd * 0.2, 0, TAU); x.fill(); }); }
        else [1, -1].forEach((sd) => { x.save(); x.translate(0.02, sd * 0.05); x.rotate(Math.PI - sd * 0.32); x.fillStyle = 'rgba(214,220,228,0.4)'; x.strokeStyle = 'rgba(60,56,52,0.45)'; x.lineWidth = 0.018; x.beginPath(); x.ellipse(0.3, 0, 0.32, 0.1, 0, 0, TAU); x.fill(); x.stroke(); x.beginPath(); x.moveTo(0.05, 0); x.lineTo(0.58, 0.02); x.moveTo(0.12, 0.03); x.lineTo(0.5, 0.07); x.stroke(); x.restore(); });
        x.restore();
      }
      function drawBundle(bd, now) {
        const Eo = bundleE(bd), e = spEll(cam.pr, Eo.C, Eo.A);
        if (bd.wrap < 1 && bd.fly) { bd.fly.x = bd.x; bd.fly.y = bd.y; bd.fly.a = bd.a; drawFly(bd.fly, now); }
        x.globalAlpha = Math.min(1, bd.wrap * 1.15); x.beginPath(); ellPath(e); shadeIn(e, focus(Eo, 0.6), [[0, '#FFFFFF'], [0.5, '#ECE6DA'], [1, '#B6AD9C']]);
        x.globalAlpha = Math.min(1, bd.wrap * 2) * 0.85; x.lineWidth = 0.6;
        for (let i = 0; i < 12; i++) { const r = spRand(bd.seed + i * 13), s0 = r() * 2 - 1, t0 = (r() * 2 - 1) * 0.9, s1 = r() * 2 - 1, t1 = (r() * 2 - 1) * 0.9; x.strokeStyle = i % 3 ? 'rgba(255,255,255,0.9)' : 'rgba(140,130,115,0.5)'; sPoly(Eo, [[s0 * 0.9, t0], [(s0 + s1) * 0.4, (t0 + t1) * 0.5], [s1 * 0.9, t1]]); x.stroke(); }
        x.globalAlpha = 1;
      }

      cv.c.addEventListener('pointerdown', (e) => { const r = cv.c.getBoundingClientRect(); addFly(e.clientX - r.left, e.clientY - r.top); });
      const LABEL = { pause: 'still', dart: 'on the move', stalk: 'stalking a fly', crouch: 'about to pounce', jump: 'pouncing', wrap: 'wrapping its catch', flee: 'running away' };

      const L1 = loop((dt, now) => {
        dt = Math.min(dt, 1 / 30); if (!(dt > 0)) return; Tk.decay(dt);
        if (P.tilt !== tilt) layout(); else if (P.size !== size) { measure(); spiders.forEach(clampSp); }
        while (spiders.length < P.n) spiders.push(makeSpider(spiders.length));
        if (spiders.length > P.n) { spiders.slice(P.n).forEach((sp) => { if (sp.bundle) sp.bundle.sp = null; }); spiders.length = P.n; }
        let cur = null;
        if (Tk.p.in) { const [X, Y] = cam.un(Tk.p.x, Tk.p.y), sc = (cam.D + Y * cam.cp) / cam.F; cur = { X, Y, vX: Tk.p.vx * sc, vY: (-Tk.p.vy * sc) / Math.max(0.3, cam.sp), sp: Math.hypot(Tk.p.vx, Tk.p.vy) }; }
        if (P.auto && idle.idle() && !flies.length) { autoT -= dt; if (autoT <= 0) { addFly(); autoT = rand(2.5, 4.5); } }
        flies.forEach((f) => flyStep(f, dt, cur));
        spiders.forEach((sp) => { think(sp, dt, cur); move(sp, dt); airPose(sp, dt, now); gait(sp, dt); });
        const G = spiders.map((sp) => pose(sp, now));
        spiders.forEach((sp, i) => {
          if (P.silk && sp.v > 0.3 * S) { const last = sp.trail[sp.trail.length - 1], q = G[i].spin; if (!last || Math.hypot(last[0] - q[0], last[1] - q[1]) > 0.5 * S) sp.trail.push([q[0], q[1], now]); }
          while (sp.trail.length && now - sp.trail[0][2] > 6) sp.trail.shift();
          if (!P.silk) sp.trail.length = 0;
        });

        // ── draw: the floor, silk, soft shadows, then everything far to near, and flies in the air on top ──
        x.clearRect(0, 0, w, h);
        x.drawImage(bg, 0, 0, w, h);
        spiders.forEach((sp, i) => drawSilk(sp, G[i], now));
        shx.setTransform(1, 0, 0, 1, 0, 0); shx.clearRect(0, 0, shc.width, shc.height); shx.setTransform(1 / SHS, 0, 0, 1 / SHS, 0, 0);
        shx.fillStyle = shx.strokeStyle = '#1C1208'; shx.lineCap = 'round'; shx.globalAlpha = 1;
        spiders.forEach((sp, i) => shadowSpider(G[i]));
        bundles.forEach((bd) => { const Eo = bundleE(bd), e = spEll(prS, Eo.C, Eo.A); shx.beginPath(); shx.ellipse(e.x, e.y, e.rx, e.ry, e.rot, 0, TAU); shx.fill(); });
        flies.forEach((f) => { const z = f.st === 'air' ? f.z : 0.12 * S, p = prS(f.x, f.y, z); shx.globalAlpha = clamp(1 - z / (6 * S), 0.15, 1); shx.beginPath(); shx.ellipse(p[0], p[1], S * 0.28 * p[3], S * 0.2 * p[3], 0, 0, TAU); shx.fill(); });
        shx.globalAlpha = 1;
        sh2x.clearRect(0, 0, sh2.width, sh2.height); sh2x.globalCompositeOperation = 'lighter'; sh2x.globalAlpha = 0.25;
        [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]].forEach(([a, b]) => sh2x.drawImage(shc, a, b));
        sh2x.globalCompositeOperation = 'source-over'; sh2x.globalAlpha = 1;
        x.globalAlpha = 0.42; x.drawImage(sh2, 0, 0, sh2.width * SHS, sh2.height * SHS); x.globalAlpha = 1;
        spiders.forEach((sp, i) => drawAO(sp, G[i]));
        const acts = [];
        bundles.forEach((bd) => acts.push({ d: dep([bd.x, bd.y, 0]), f: () => drawBundle(bd, now) }));
        flies.forEach((f) => { if (f.st === 'ground') acts.push({ d: dep([f.x, f.y, 0]), f: () => drawFly(f, now) }); });
        spiders.forEach((sp, i) => acts.push({ d: dep([sp.x, sp.y, 0]), f: () => drawSpider(sp, G[i]) }));
        acts.sort((a, b) => b.d - a.d).forEach((q) => q.f());
        flies.forEach((f) => { if (f.st === 'air') drawFly(f, now); });
        if (cur) { const p = cam.pr(cur.X, cur.Y, 0); x.strokeStyle = 'rgba(20,14,8,0.3)'; x.lineWidth = 1; x.beginPath(); x.ellipse(p[0], p[1], 9 * p[3], 9 * p[3] * Math.max(0.3, cam.sp), 0, 0, TAU); x.stroke(); }
        const s0 = spiders[0], label = !s0 ? '' : s0.mode === 'flee' ? 'running away' : s0.raise > 0.5 ? 'rearing up' : s0.watch ? 'watching you' : LABEL[s0.mode];
        x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.font = font(11); x.fillStyle = 'rgba(50,38,26,0.75)'; x.fillText(label, 12, 20);
        const inAir = flies.filter((f) => f.st === 'air').length, say = `${label}|${inAir}|${flies.length}|${caught}|${missed}|${Math.floor(steps / 16)}`;
        if (say !== said) { said = say; api.read({ spider: label, flies: `${inAir} flying · ${flies.length - inAir} landed`, caught: String(caught), missed: String(missed), 'leg steps': String(steps) }); }
      });
      return { start() { L1.start(); }, stop() { L1.stop(); }, act(k) { if (k === 'fly') addFly(); if (k === 'clear') bundles = bundles.filter((q) => q.sp); } };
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

  /* ═════════ Creatures kit: what the bugs share ═════════
     A scene is a perspective camera over a painted floor, a soft-shadow pass and the drawing
     helpers for shaded ellipsoids and tapered limbs. Each creature brings its own body, legs and mind. */
  const BK_LIGHT = SP_LIGHT;
  // three-segment insect leg: femur up to the knee, tibia down, tarsus lying along the floor at angle beta
  function bkLeg(R, F, l1, l2, l3, beta) {
    const dx = F[0] - R[0], dy = F[1] - R[1], rh = Math.hypot(dx, dy) || 1e-6, ux = dx / rh, uy = dy / rh, cb = Math.cos(beta) * l3;
    const T = [F[0] - ux * cb, F[1] - uy * cb, F[2] + Math.sin(beta) * l3], k = spIK2(R, T, l1, l2);
    return [R, k[1], k[2], [k[2][0] + (F[0] - T[0]), k[2][1] + (F[1] - T[1]), k[2][2] + (F[2] - T[2])]];
  }
  // feet stay planted until their resting spot drifts away; then one whole group steps, with small per-foot delays
  function bkGait(b, feet, dt, o) {
    const S = o.S, av = Math.abs(b.v), moving = av > 0.4 * S || Math.abs(b.w) > 1.5;
    const dur = clamp(o.dur - (av / S) * o.durK - Math.abs(b.w) * 0.01, o.dur * 0.35, o.dur), lead = clamp(b.v * dur * 1.3, -o.lead * S, o.lead * S), turn = clamp(b.w * dur * 0.8, -0.5, 0.5);
    const G = o.groups || 2;
    if (!feet.some((f) => f.t < 1 && !f.off)) {
      const err = new Array(G).fill(0);
      feet.forEach((f) => { if (f.off) return; const r = o.rest(f, 0, 0); err[f.g] = Math.max(err[f.g], Math.hypot(r[0] - f.p[0], r[1] - f.p[1])); });
      const thr = (moving ? o.thr[0] : o.thr[1]) * S, nx = (b.lastG + 1) % G, g = err[nx] > thr ? nx : err[b.lastG] > thr * 1.4 ? b.lastG : -1;
      if (g >= 0) { b.lastG = g; feet.forEach((f) => { if (f.g !== g || f.off) return; f.from = f.p.slice(); f.t = -(f.d || 0); b.steps = (b.steps || 0) + 1; }); }
    }
    feet.forEach((f) => {
      if (f.t >= 1) { f.z = 0; f.lift = 0; return; }
      f.t += dt / dur; if (f.t <= 0) return;
      const e = E.smooth(Math.min(1, f.t)), r = o.rest(f, lead, turn), up = Math.sin(Math.PI * Math.min(1, f.t));
      f.p = [lerp(f.from[0], r[0], e), lerp(f.from[1], r[1], e)]; f.z = up * S * (moving ? o.lift : o.lift * 0.6); f.lift = up;
      if (f.t >= 1) { f.t = 1; f.z = 0; f.lift = 0; }
    });
  }
  // a body frame: heading a, position, height; W maps body units to world, V gives a half-axis vector
  function bkFrame(b, U, roll = 0, pitch = 0) {
    const ca = Math.cos(b.a), sa = Math.sin(b.a), cr = Math.cos(roll), sr = Math.sin(roll), cpi = Math.cos(pitch), spi = Math.sin(pitch), zc = b.zc || 0;
    const rot = (u, v, z) => { const v1 = v * cr - z * sr, z1 = v * sr + z * cr, u2 = u * cpi - z1 * spi, z2 = u * spi + z1 * cpi; return [ca * u2 - sa * v1, sa * u2 + ca * v1, z2]; };
    const W = (u, v, z) => { const r = rot(u, v, z - zc); return [b.x + r[0] * U, b.y + r[1] * U, (r[2] + zc + (b.z || 0)) * U]; };
    const V = (u, v, z, m) => { m *= U / (Math.hypot(u, v, z) || 1); const r = rot(u, v, z); return [r[0] * m, r[1] * m, r[2] * m]; };
    return { W, V, rot };
  }
  const V3 = { add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len: (a) => Math.hypot(a[0], a[1], a[2]), nrm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t] };
  // two-bone IK in 3D: the elbow bends toward the pole direction
  function bkIK(Sh, H, l1, l2, pole) {
    const d = V3.sub(H, Sh), dist = clamp(V3.len(d), Math.abs(l1 - l2) + 1e-3, l1 + l2 - 1e-3), dir = V3.nrm(d), a = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist), hh = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    const pp = V3.nrm(V3.sub(pole, V3.mul(dir, V3.dot(pole, dir)))), el = V3.add(V3.add(Sh, V3.mul(dir, a)), V3.mul(pp, hh));
    return [Sh, el, V3.add(Sh, V3.mul(dir, dist))];
  }
  // rotate vector d toward s (both unit, roughly perpendicular) by angle t
  const bkTurn = (d, s, t) => { const sp = V3.nrm(V3.sub(s, V3.mul(d, V3.dot(s, d)))); return V3.add(V3.mul(d, Math.cos(t)), V3.mul(sp, Math.sin(t))); };
  const bkMix = (a, b, t) => { const A = bkRgb(a), B = bkRgb(b); return `rgb(${(A[0] + (B[0] - A[0]) * t) | 0},${(A[1] + (B[1] - A[1]) * t) | 0},${(A[2] + (B[2] - A[2]) * t) | 0})`; };
  const bkRgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

  function bugScene(s, P, opt) {
    const cv = IX.canvas(s), x = cv.ctx, cam = spCam(), Tk = track(cv.c), idle = idler(s, opt.idle || 3500);
    cv.c.style.cursor = opt.cursor || 'crosshair';
    const bg = document.createElement('canvas'), bgx = bg.getContext('2d'), shc = document.createElement('canvas'), shx = shc.getContext('2d'), sh2 = document.createElement('canvas'), sh2x = sh2.getContext('2d');
    const SHS = 3, OX = 0.55, OY = -0.45;
    const K = { cv, x, cam, Tk, idle, w: 1, h: 1, S: 20, tilt: -1, size: -1, bg, shx, bounds: { yMin: 0, yMax: 0, xAt: () => 0 } };
    K.prS = (X, Y, Z) => cam.pr(X + Z * OX, Y + Z * OY, 0);
    K.dep = (p) => cam.D + p[1] * cam.cp - p[2] * cam.sp;
    K.measure = () => {
      K.size = P.size || 1; const w = K.w, h = K.h;
      K.S = clamp(Math.min(w, h) * opt.unit[0], opt.unit[1], opt.unit[2]) * K.size;
      const mT = (opt.margin ? opt.margin[0] : 2.5) * K.S, mB = (opt.margin ? opt.margin[1] : 3) * K.S, mS = (opt.margin ? opt.margin[2] : 3.4) * K.S;
      const y1 = cam.un(w / 2, Math.min(h * 0.4, mT))[1], y0 = cam.un(w / 2, Math.max(h * 0.6, h - mB))[1];
      K.bounds = { yMin: Math.min(y0, y1), yMax: Math.max(y0, y1), xAt: (Y) => Math.max(K.S, ((w / 2 - Math.min(w * 0.4, mS)) * (cam.D + Y * cam.cp)) / cam.F) };
    };
    K.layout = () => {
      K.tilt = P.tilt != null ? P.tilt : opt.tilt; cam.set(K.w, K.h, K.tilt); K.measure();
      shc.width = sh2.width = Math.ceil(K.w / SHS) + 2; shc.height = sh2.height = Math.ceil(K.h / SHS) + 2;
      paintFloor(); if (opt.onLayout) opt.onLayout();
    };
    K.clampB = (o, m = 0) => { const B = K.bounds; o.y = clamp(o.y, B.yMin + m, B.yMax - m); const xl = Math.max(0, B.xAt(o.y) - m); o.x = clamp(o.x, -xl, xl); };
    K.inView = (X, Y, m = 0) => Y >= K.bounds.yMin + m && Y <= K.bounds.yMax - m && Math.abs(X) <= K.bounds.xAt(Y) - m;
    K.randPt = (f = 0.9) => { const Y = lerp(K.bounds.yMin, K.bounds.yMax, 0.05 + 0.9 * Math.random()), X = (Math.random() * 2 - 1) * K.bounds.xAt(Y) * f; return [X, Y]; };
    K.world = (sx, sy, z = 0) => cam.un(sx, sy, z);
    // the pointer in floor coordinates, with its velocity
    K.cursor = () => {
      if (!Tk.p.in) return null;
      const [X, Y] = cam.un(Tk.p.x, Tk.p.y), sc = (cam.D + Y * cam.cp) / cam.F;
      return { X, Y, vX: Tk.p.vx * sc, vY: (-Tk.p.vy * sc) / Math.max(0.3, cam.sp), sp: Math.hypot(Tk.p.vx, Tk.p.vy), down: Tk.p.down };
    };
    K.sync = () => { if ((P.tilt != null && P.tilt !== K.tilt) || K.w !== cv.w || K.h !== cv.h) { K.w = cv.w; K.h = cv.h; K.layout(); return true; } if ((P.size || 1) !== K.size) { K.measure(); return true; } return false; };
    K.repaint = () => paintFloor();

    function paintFloor() {
      const w = K.w, h = K.h, d = Math.min(2, window.devicePixelRatio || 1), W = Math.max(1, Math.round(w * d)), H = Math.max(1, Math.round(h * d)), F = opt.floor;
      bg.width = W; bg.height = H; bgx.setTransform(1, 0, 0, 1, 0, 0);
      const q = 3, gw = Math.ceil(w / q), gh = Math.ceil(h / q), lo = document.createElement('canvas'); lo.width = gw; lo.height = gh;
      const lx = lo.getContext('2d'), id = lx.createImageData(gw, gh), dd = id.data, c = [0, 0, 0];
      for (let j = 0; j < gh; j++) {
        const sy = j * q + q / 2, kk = -(sy - cam.h2) / cam.F, Y = (kk * cam.D) / (cam.sp - kk * cam.cp), sc = (cam.D + Y * cam.cp) / cam.F;
        for (let i = 0; i < gw; i++) { const X = (i * q + q / 2 - cam.w2) * sc, o = (j * gw + i) * 4; F.base(X, Y, c, sc); dd[o] = c[0]; dd[o + 1] = c[1]; dd[o + 2] = c[2]; dd[o + 3] = 255; }
      }
      lx.putImageData(id, 0, 0); bgx.imageSmoothingEnabled = true; bgx.drawImage(lo, 0, 0, W, H);
      bgx.setTransform(d, 0, 0, d, 0, 0);
      if (F.scatter) {
        const C = F.cell || 60, y0 = cam.un(0, h + 20)[1], y1 = cam.un(0, -20)[1], xm = ((w / 2) * (cam.D + y1 * cam.cp)) / cam.F + C;
        for (let cj = Math.floor(y0 / C) - 1; cj <= Math.ceil(y1 / C); cj++) for (let ci = Math.floor(-xm / C); ci <= Math.ceil(xm / C); ci++) F.scatter(bgx, spRand(spHash(ci, cj) * 2e9), ci * C, cj * C, C, cam, w, h);
      }
      if (F.over) F.over(bgx, cam, w, h);
      const g1 = bgx.createRadialGradient(w * 0.3, h * 0.05, 0, w * 0.3, h * 0.05, Math.max(w, h) * 0.9); g1.addColorStop(0, `rgba(255,248,235,${F.glow != null ? F.glow : 0.25})`); g1.addColorStop(1, 'rgba(255,248,235,0)'); bgx.fillStyle = g1; bgx.fillRect(0, 0, w, h);
      const g2 = bgx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.8); g2.addColorStop(0, 'rgba(20,14,8,0)'); g2.addColorStop(1, `rgba(20,14,8,${F.vig != null ? F.vig : 0.32})`); bgx.fillStyle = g2; bgx.fillRect(0, 0, w, h);
      const fa = Math.min(1, cam.cp * 1.7);
      if (fa > 0.05) {
        const bl = document.createElement('canvas'); bl.width = Math.ceil(w / 6); bl.height = Math.ceil(h / 6); bl.getContext('2d').drawImage(bg, 0, 0, bl.width, bl.height);
        const fo = document.createElement('canvas'); fo.width = W; fo.height = H; const fox = fo.getContext('2d'); fox.drawImage(bl, 0, 0, W, H);
        fox.globalCompositeOperation = 'destination-in'; const gm = fox.createLinearGradient(0, 0, 0, H);
        gm.addColorStop(0, `rgba(0,0,0,${fa})`); gm.addColorStop(0.3, 'rgba(0,0,0,0)'); gm.addColorStop(0.88, 'rgba(0,0,0,0)'); gm.addColorStop(1, `rgba(0,0,0,${fa * 0.55})`); fox.fillStyle = gm; fox.fillRect(0, 0, W, H);
        bgx.setTransform(1, 0, 0, 1, 0, 0); bgx.drawImage(fo, 0, 0);
      }
      bgx.setTransform(1, 0, 0, 1, 0, 0);
      const gi = bgx.getImageData(0, 0, W, H), gd = gi.data; for (let i = 0; i < gd.length; i += 4) { const n = (Math.random() - 0.5) * 8; gd[i] += n; gd[i + 1] += n; gd[i + 2] += n; } bgx.putImageData(gi, 0, 0);
    }
    K.drawFloor = () => { x.clearRect(0, 0, K.w, K.h); x.drawImage(bg, 0, 0, K.w, K.h); };
    // soft shadows: drawn small in one colour, blurred by four offset copies, then laid over the floor
    K.shadowBegin = () => { shx.setTransform(1, 0, 0, 1, 0, 0); shx.clearRect(0, 0, shc.width, shc.height); shx.setTransform(1 / SHS, 0, 0, 1 / SHS, 0, 0); shx.fillStyle = shx.strokeStyle = opt.shadow || '#1C1208'; shx.lineCap = 'round'; shx.lineJoin = 'round'; shx.globalAlpha = 1; return shx; };
    K.shadowEnd = (alpha = 0.42, spread = 0.8) => {
      shx.globalAlpha = 1; sh2x.clearRect(0, 0, sh2.width, sh2.height); sh2x.globalCompositeOperation = 'lighter'; sh2x.globalAlpha = 0.25;
      [[-spread, -spread], [spread, -spread], [-spread, spread], [spread, spread]].forEach(([a, b]) => sh2x.drawImage(shc, a, b));
      sh2x.globalCompositeOperation = 'source-over'; sh2x.globalAlpha = 1;
      x.globalAlpha = alpha; x.drawImage(sh2, 0, 0, sh2.width * SHS, sh2.height * SHS); x.globalAlpha = 1;
    };
    K.shEll = (Eo) => { const e = spEll(K.prS, Eo.C, Eo.A); shx.beginPath(); shx.ellipse(e.x, e.y, e.rx, e.ry, e.rot, 0, TAU); shx.fill(); };
    K.shLine = (pts, wd) => { const Q = pts.map((p) => K.prS(p[0], p[1], p[2])); shx.lineWidth = wd * Q[0][3]; shx.beginPath(); Q.forEach((q, i) => (i ? shx.lineTo(q[0], q[1]) : shx.moveTo(q[0], q[1]))); shx.stroke(); };

    // ── drawing helpers ──
    K.pr = (p) => cam.pr(p[0], p[1], p[2]);
    K.ell = (Eo) => spEll(cam.pr, Eo.C, Eo.A);
    K.onS = (Eo, s2, t, out = 1) => { const q = Math.sqrt(Math.max(0, 1 - s2 * s2 - t * t)) * out, C = Eo.C, A = Eo.A; return cam.pr(C[0] + A[0][0] * s2 + A[1][0] * t + A[2][0] * q, C[1] + A[0][1] * s2 + A[1][1] * t + A[2][1] * q, C[2] + A[0][2] * s2 + A[1][2] * t + A[2][2] * q); };
    K.sPoly = (Eo, pts, out) => { x.beginPath(); pts.forEach(([s2, t], i) => { const p = K.onS(Eo, s2, t, out); if (i) x.lineTo(p[0], p[1]); else x.moveTo(p[0], p[1]); }); };
    K.ellPath = (e) => { x.moveTo(e.x + e.rx * Math.cos(e.rot), e.y + e.rx * Math.sin(e.rot)); x.ellipse(e.x, e.y, e.rx, e.ry, e.rot, 0, TAU); };
    K.focus = (Eo, m) => { let p = Eo.C.slice(); Eo.A.forEach((a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1, d = ((a[0] * BK_LIGHT[0] + a[1] * BK_LIGHT[1] + a[2] * BK_LIGHT[2]) / l) * m; p = [p[0] + a[0] * d, p[1] + a[1] * d, p[2] + a[2] * d]; }); return cam.pr(p[0], p[1], p[2]); };
    // the point on an ellipsoid that mirrors the camera into the light: where a glossy highlight sits
    K.glint = (Eo, m = 0.85) => {
      const vc = [0, -cam.cp, cam.sp], hv = [BK_LIGHT[0] + vc[0], BK_LIGHT[1] + vc[1], BK_LIGHT[2] + vc[2]], hl = Math.hypot(hv[0], hv[1], hv[2]);
      let p = Eo.C.slice(); Eo.A.forEach((a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1, d = ((a[0] * hv[0] + a[1] * hv[1] + a[2] * hv[2]) / (l * hl)) * m; p = [p[0] + a[0] * d, p[1] + a[1] * d, p[2] + a[2] * d]; });
      return cam.pr(p[0], p[1], p[2]);
    };
    K.shadeIn = (e, f, stops) => {
      x.save(); x.translate(e.x, e.y); x.rotate(e.rot); x.scale(e.rx, e.ry);
      const dx = f[0] - e.x, dy = f[1] - e.y, c = Math.cos(e.rot), sn = Math.sin(e.rot); let fx = (dx * c + dy * sn) / e.rx, fy = (-dx * sn + dy * c) / e.ry; const fl = Math.hypot(fx, fy); if (fl > 0.8) { fx *= 0.8 / fl; fy *= 0.8 / fl; }
      const g = x.createRadialGradient(fx, fy, 0, 0, 0, 1); stops.forEach(([o, col]) => g.addColorStop(o, col)); x.fillStyle = g; x.fill(); x.restore();
    };
    // one shaded ellipsoid; gloss adds a sharp highlight where light bounces to the camera
    K.blob = (Eo, stops, gloss = 0, gr = 0.22) => {
      const e = K.ell(Eo); x.beginPath(); K.ellPath(e); K.shadeIn(e, K.focus(Eo, 0.6), stops);
      if (gloss > 0) { const p = K.glint(Eo), r = Math.max(0.6, Math.min(e.rx, e.ry) * gr), g = x.createRadialGradient(p[0], p[1], 0, p[0], p[1], r * 2.2); g.addColorStop(0, `rgba(255,252,245,${gloss})`); g.addColorStop(0.35, `rgba(255,252,245,${gloss * 0.35})`); g.addColorStop(1, 'rgba(255,252,245,0)'); x.save(); x.beginPath(); K.ellPath(e); x.clip(); x.fillStyle = g; x.fillRect(p[0] - r * 2.2, p[1] - r * 2.2, r * 4.4, r * 4.4); x.restore(); }
      return e;
    };
    K.limb = (a, b, ra, rb, pal) => spLimb(x, a, b, ra, rb, pal);
    // a chain of 3D points drawn as tapered, shaded segments; radii in world units
    K.chain = (pts, radii, pal, band) => {
      const Q = pts.map((p) => cam.pr(p[0], p[1], p[2]));
      for (let i = 0; i < Q.length - 1; i++) {
        const ra = radii[i] * Q[i][3], rb = radii[i + 1] * Q[i + 1][3];
        spLimb(x, Q[i], Q[i + 1], ra, rb, pal);
        if (band) { x.globalAlpha = band[1]; spLimb(x, P2(Q[i], Q[i + 1], 0.72), Q[i + 1], lerp(ra, rb, 0.72), rb, band[0]); x.globalAlpha = 1; }
      }
      return Q;
    };
    K.line = (pts, wd, col) => { const Q = pts.map((p) => cam.pr(p[0], p[1], p[2])); x.strokeStyle = col; x.lineWidth = Math.max(0.5, wd * Q[0][3]); x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath(); Q.forEach((q, i) => (i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1]))); x.stroke(); return Q; };
    K.contact = (p, r, a = 0.3) => { const q = cam.pr(p[0], p[1], 0); x.fillStyle = `rgba(25,16,8,${a})`; x.beginPath(); x.ellipse(q[0], q[1], r * q[3], r * q[3] * Math.max(0.3, cam.sp), 0, 0, TAU); x.fill(); };
    K.ao = (C, ru, rv, a, ang) => { const ca = Math.cos(ang), sa = Math.sin(ang), e = spEll(cam.pr, [C[0], C[1], 0], [[ca * ru, sa * ru, 0], [-sa * rv, ca * rv, 0], [0, 0, 0]]); x.beginPath(); K.ellPath(e); K.shadeIn(e, [e.x, e.y], [[0, `rgba(25,16,8,${a})`], [1, 'rgba(25,16,8,0)']]); };
    K.label = (t, col = 'rgba(50,38,26,0.75)') => { x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.font = font(11); x.fillStyle = col; x.fillText(t, 12, 20); };
    K.ring = (cur) => { if (!cur) return; const p = cam.pr(cur.X, cur.Y, 0); x.strokeStyle = 'rgba(20,14,8,0.3)'; x.lineWidth = 1; x.beginPath(); x.ellipse(p[0], p[1], 9 * p[3], 9 * p[3] * Math.max(0.3, cam.sp), 0, 0, TAU); x.stroke(); };
    let said = '';
    K.read = (api, obj) => { const k = JSON.stringify(obj); if (k !== said) { said = k; api.read(obj); } };
    cv.onresize = () => { K.w = cv.w; K.h = cv.h; K.layout(); };
    return K;
  }

  // ── a housefly that flies about, lands, grooms and takes off: prey for the mantis ──
  function bkFlies(K, opt) {
    const list = [];
    const S = () => K.S * (opt.scale || 1);
    function add(px, py) {
      let X, Y; const s = S();
      if (px != null) [X, Y] = K.world(px, py, 2 * s); else [X, Y] = K.randPt();
      list.push({ x: X, y: Y, z: 2 * s, a: rand(0, TAU), ta: 0, v: 7 * s, st: 'air', tt: rand(1.2, 2.6), turnT: 0, tz: 2 * s, land: null, ph: rand(0, 10), groom: 0, gT: 0, hop: 0 });
      if (list.length > (opt.max || 4)) { const i = list.findIndex((q) => q.st === 'air'); list.splice(i >= 0 ? i : 0, 1); }
    }
    function takeoff(f) { const s = S(); f.st = 'air'; f.tt = rand(1.2, 3); f.land = null; f.tz = rand(1.5, 3) * s; f.turnT = 0; f.v = 8 * s; f.z = Math.max(f.z, 0.05 * s); }
    function step(f, dt, cur) {
      const s = S(), B = K.bounds;
      if (f.st === 'air') {
        f.tt -= dt; f.turnT -= dt;
        if (f.land) {
          const dx = f.land[0] - f.x, dy = f.land[1] - f.y, d = Math.hypot(dx, dy);
          f.a += clamp(wrapA(Math.atan2(dy, dx) - f.a), -10 * dt, 10 * dt); f.v = Math.min(7 * s, d * 3 + 0.5 * s);
          f.z = Math.max(0, f.z + (Math.min(f.z, d * 0.6) - f.z) * Math.min(1, dt * 6) - dt * 0.3 * s);
          if (d < 0.2 * s && f.z < 0.15 * s) { f.st = 'ground'; f.z = 0; f.tt = rand(5, 10); f.v = 0; f.gT = rand(0.5, 1.5); }
        } else {
          if (f.turnT <= 0) { f.turnT = rand(0.12, 0.5); f.ta = f.a + rand(-1.8, 1.8); f.tz = rand(1.2, 3.2) * s; }
          if (!K.inView(f.x, f.y)) f.ta = Math.atan2((B.yMin + B.yMax) / 2 - f.y, -f.x);
          f.a += clamp(wrapA(f.ta - f.a), -14 * dt, 14 * dt); f.v = 8 * s; f.z += (f.tz - f.z) * Math.min(1, dt * 4);
          if (f.tt <= 0) for (let i = 0; i < 8; i++) { const q = opt.landAt ? opt.landAt() : K.randPt(); f.land = q; if (!opt.avoid || opt.avoid(q[0], q[1])) break; }
        }
        if (f.st === 'air') { f.x += Math.cos(f.a) * f.v * dt; f.y += Math.sin(f.a) * f.v * dt; }
      } else if (f.st === 'ground') {
        f.tt -= dt; f.gT -= dt;
        if (f.gT <= 0) { f.gT = rand(0.6, 1.8); f.groom = Math.random() < 0.5 ? 1 : 0; if (Math.random() < 0.35) f.a += rand(-0.8, 0.8); if (Math.random() < 0.2) f.hop = 0.3; }
        if (f.hop > 0) { f.hop -= dt; f.x += Math.cos(f.a) * s * 1.2 * dt; f.y += Math.sin(f.a) * s * 1.2 * dt; K.clampB(f, s); }
        let scare = f.tt <= 0;
        if (opt.scare && opt.scare(f, dt)) scare = true;
        if (cur && Math.hypot(cur.X - f.x, cur.Y - f.y) < 2.5 * s && cur.sp > 250) scare = true;
        if (scare) takeoff(f);
      }
    }
    function draw(f, now) {
      const x = K.x, s = S(), air = f.st === 'air', z = f.st === 'held' ? f.z : air ? f.z : 0.12 * s, FL = s * 0.8, ca = Math.cos(f.a), sa = Math.sin(f.a), cam = K.cam;
      const o = cam.pr(f.x, f.y, z), u = cam.pr(f.x + ca * FL, f.y + sa * FL, z), v = cam.pr(f.x - sa * FL, f.y + ca * FL, z);
      x.save(); x.transform(u[0] - o[0], u[1] - o[1], v[0] - o[0], v[1] - o[1], o[0], o[1]); x.lineCap = 'round';
      if (f.st !== 'air') {
        x.strokeStyle = '#1b1714'; x.lineWidth = 0.045; const gr = f.groom ? Math.sin(now * 22) * 0.06 : f.st === 'held' ? Math.sin(now * 30) * 0.08 : 0;
        [[0.14, 0.42, 0.2, gr], [0.04, 0.06, 0.42, 0], [-0.06, -0.3, 0.36, 0]].forEach(([u0, u1, v1, gg]) => [1, -1].forEach((sd) => { x.beginPath(); x.moveTo(u0, sd * 0.06); x.quadraticCurveTo((u0 + u1) / 2 + 0.02, sd * v1 * 0.85, u1 + gg, sd * v1); x.stroke(); }));
      }
      let g = x.createRadialGradient(-0.26, -0.06, 0.02, -0.22, 0, 0.27); g.addColorStop(0, '#9b9184'); g.addColorStop(0.6, '#5d564c'); g.addColorStop(1, '#2c2823');
      x.fillStyle = g; x.beginPath(); x.ellipse(-0.22, 0, 0.27, 0.2, 0, 0, TAU); x.fill();
      x.fillStyle = 'rgba(30,26,22,0.45)'; [-0.12, -0.26, -0.38].forEach((uu) => { x.beginPath(); x.ellipse(uu, 0, 0.03, 0.17 - Math.abs(uu + 0.22) * 0.3, 0, 0, TAU); x.fill(); });
      g = x.createRadialGradient(0.06, -0.05, 0.02, 0.1, 0, 0.18); g.addColorStop(0, '#77736c'); g.addColorStop(1, '#2b2926'); x.fillStyle = g; x.beginPath(); x.ellipse(0.1, 0, 0.17, 0.15, 0, 0, TAU); x.fill();
      x.strokeStyle = 'rgba(20,18,16,0.7)'; x.lineWidth = 0.025; [-0.05, 0.05].forEach((vv) => { x.beginPath(); x.moveTo(0.0, vv); x.lineTo(0.22, vv * 0.8); x.stroke(); });
      x.fillStyle = '#2a2724'; x.beginPath(); x.ellipse(0.3, 0, 0.08, 0.13, 0, 0, TAU); x.fill();
      [1, -1].forEach((sd) => { g = x.createRadialGradient(0.31, sd * 0.09, 0.005, 0.31, sd * 0.1, 0.08); g.addColorStop(0, '#c4553a'); g.addColorStop(1, '#5b1a10'); x.fillStyle = g; x.beginPath(); x.ellipse(0.31, sd * 0.1, 0.075, 0.07, 0, 0, TAU); x.fill(); x.fillStyle = 'rgba(255,255,255,0.5)'; x.beginPath(); x.arc(0.29, sd * 0.1 - 0.02, 0.018, 0, TAU); x.fill(); });
      if (air || f.st === 'held') { const fl = 0.5 + 0.5 * Math.sin(now * 90 + f.ph * 10); [1, -1].forEach((sd) => { x.fillStyle = `rgba(225,230,236,${0.16 + fl * 0.14})`; x.beginPath(); x.ellipse(0.02, sd * 0.3, 0.2, 0.36, sd * 0.2, 0, TAU); x.fill(); }); }
      else [1, -1].forEach((sd) => { x.save(); x.translate(0.02, sd * 0.05); x.rotate(Math.PI - sd * 0.32); x.fillStyle = 'rgba(214,220,228,0.4)'; x.strokeStyle = 'rgba(60,56,52,0.45)'; x.lineWidth = 0.018; x.beginPath(); x.ellipse(0.3, 0, 0.32, 0.1, 0, 0, TAU); x.fill(); x.stroke(); x.beginPath(); x.moveTo(0.05, 0); x.lineTo(0.58, 0.02); x.moveTo(0.12, 0.03); x.lineTo(0.5, 0.07); x.stroke(); x.restore(); });
      x.restore();
    }
    function shadow(f) { const s = S(), z = f.st === 'air' ? f.z : f.st === 'held' ? f.z : 0.12 * s, p = K.prS(f.x, f.y, z); K.shx.globalAlpha = clamp(1 - z / (6 * s), 0.15, 1); K.shx.beginPath(); K.shx.ellipse(p[0], p[1], s * 0.28 * p[3], s * 0.2 * p[3], 0, 0, TAU); K.shx.fill(); K.shx.globalAlpha = 1; }
    return { list, add, takeoff, step, draw, shadow };
  }

  /* ───────── Ant colony: trails that nobody plans ───────── */
  const ANT_LEG = [[0.58, 1.15, 0.75, 0.6, 0.62, 0.45], [0.42, 0.35, 1.0, 0.62, 0.66, 0.48], [0.28, -0.55, 0.95, 0.7, 0.78, 0.55]]; // hip u, rest u, rest v, femur, tibia, tarsus
  const ANT_PAL = {
    'Wood ant': { dark: [[0, '#7a5a46'], [0.35, '#3c2619'], [0.8, '#1d120b'], [1, '#120a06']], mid: [[0, '#d68250'], [0.35, '#9e4826'], [0.8, '#5a2512'], [1, '#3a160a']], leg: '#4a2a1a', leg2: '#2a170d' },
    'Black ant': { dark: [[0, '#6a5a50'], [0.35, '#2c221c'], [0.8, '#15100c'], [1, '#0c0806']], mid: [[0, '#5e4e44'], [0.35, '#2a1f19'], [0.8, '#16100c'], [1, '#0c0806']], leg: '#2e231c', leg2: '#1a130e' },
  };
  const FLOOR_EARTH = {
    cell: 40,
    base(X, Y, c) { const n = 0.5 * spNoise(X * 0.01, Y * 0.01) + 0.3 * spNoise(X * 0.04 + 9, Y * 0.04) + 0.2 * spNoise(X * 0.16, Y * 0.16 + 3); c[0] = 122 + n * 62; c[1] = 102 + n * 54; c[2] = 78 + n * 44; },
    scatter(g, r, X0, Y0, C, cam, w, h) {
      const n = 22 + Math.floor(r() * 12);
      for (let m = 0; m < n; m++) {
        const X = X0 + r() * C, Y = Y0 + r() * C, big = r(), rad = big > 0.985 ? 2 + r() * 2.4 : big > 0.85 ? 0.8 + r() * 1 : 0.3 + r() * 0.5, tone = r(), p = cam.pr(X, Y, 0);
        if (p[0] < -10 || p[0] > w + 10 || p[1] < -10 || p[1] > h + 10) continue;
        if (big > 0.975 && big < 0.985) { // a dry stalk of grass
          const a = r() * TAU, L = (6 + r() * 14), q = cam.pr(X + Math.cos(a) * L, Y + Math.sin(a) * L, 0);
          g.strokeStyle = 'rgba(40,28,14,0.25)'; g.lineWidth = 1.6 * p[3]; g.beginPath(); g.moveTo(p[0] + 1, p[1] + 1); g.lineTo(q[0] + 1, q[1] + 1); g.stroke();
          g.strokeStyle = `rgb(${190 + tone * 30},${168 + tone * 26},${110 + tone * 20})`; g.lineWidth = 1.1 * p[3]; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke(); continue;
        }
        const rx = rad * p[3], ry = rx * (0.25 + 0.75 * cam.sp), cR = tone < 0.5 ? 70 + tone * 110 : 140 + tone * 60, col = `${cR | 0},${(cR - 12) | 0},${(cR - 28) | 0}`;
        if (rx < 0.7) { g.fillStyle = `rgba(${col},0.6)`; g.fillRect(p[0], p[1], 0.9, 0.9); continue; }
        g.fillStyle = 'rgba(30,20,10,0.25)'; g.beginPath(); g.ellipse(p[0] + rx * 0.35, p[1] + ry * 0.5, rx, ry, 0, 0, TAU); g.fill();
        g.fillStyle = `rgb(${col})`; g.beginPath(); g.ellipse(p[0], p[1], rx, ry, 0, 0, TAU); g.fill();
        g.fillStyle = 'rgba(255,245,225,0.3)'; g.beginPath(); g.ellipse(p[0] - rx * 0.3, p[1] - ry * 0.35, rx * 0.45, ry * 0.4, 0, 0, TAU); g.fill();
      }
    },
  };

  add({
    section: SEC2,
    name: 'Ant colony',
    desc: 'A nest of ants on bare earth. Click to drop cookie crumbs: scouts wander until one finds them, then lay a scent trail home and the colony lines up along it. Drag across a trail to wipe it and watch them lose the way. Big seeds are carried home by several ants at once.',
    stack: 'Canvas 2D · pheromone grid · tripod gait · 3D perspective camera · soft shadows',
    thought: [
      ['Idea', 'No ant knows where the trail is going. Each one follows a few local rules: wander, smell, carry, drop scent. The highway that forms between the nest and the food is something none of them planned, and that is the most lifelike thing about ants.'],
      ['How', 'The floor holds two invisible scent maps on a grid. Ants leaving the nest lay "home" scent; ants carrying food lay "food" scent that is strongest near the food. Searching ants sniff three points ahead and turn toward the strongest food scent; loaded ants steer home by their sense of direction. Both scents fade every second, so a trail lives only while it is used. Each ant has a head, a red thorax, a waist node and a glossy abdomen, six legs walking in alternating tripods and elbowed antennae that tap the ground.'],
      ['Detail', 'When two ants meet they stop and touch antennae; a searching ant that meets one carrying food turns back the way that ant came, which is how a colony recruits. Seeds are too heavy for one ant, so they wait until a few have grabbed hold, then shuffle home together, some walking backwards. Ants that reach the nest go underground for a moment, then come out for more. Turn on the scent view to see the trails they are reading.'],
    ],
    controls: [
      { type: 'range', key: 'n', label: 'Ants', min: 10, max: 150, step: 5, value: 60 },
      { type: 'choice', key: 'kind', label: 'Species', options: ['Wood ant', 'Black ant'], value: 'Wood ant' },
      { type: 'range', key: 'speed', label: 'Speed', min: 0.5, max: 1.6, step: 0.05, value: 1, unit: '×' },
      { type: 'range', key: 'fade', label: 'Scent lasts', min: 4, max: 40, step: 1, value: 14, unit: 's' },
      { type: 'range', key: 'tilt', label: 'Camera tilt', min: 35, max: 90, step: 1, value: 60, unit: '°' },
      { type: 'toggle', key: 'scent', label: 'Show scent trails', value: false },
      { type: 'toggle', key: 'auto', label: 'Drop food on its own', value: true },
      { type: 'button', key: 'crumb', label: 'Drop crumbs' },
      { type: 'button', key: 'seed', label: 'Drop a seed' },
      { type: 'button', key: 'wipe', label: 'Wipe all trails' },
    ],
    build(s, P, api) {
      let nest = [0, 0], gx = 0, gy = 0, gc = 1, gX0 = 0, gY0 = 0, home = new Float32Array(1), food = new Float32Array(1), ovMap = null, ovW = 0, ovH = 0;
      const ov = document.createElement('canvas'), ovx = ov.getContext('2d');
      const floor = Object.assign({}, FLOOR_EARTH, {
        over(g, cam, w, h) {
          const B = K.bounds, Ym = lerp(B.yMin, B.yMax, 0.42); nest = [-B.xAt(Ym) * 0.42, Ym];
          // the nest: a crater of dug-out grains around a dark hole
          const A = K.S, r = spRand(4242);
          for (let i = 0; i < 260; i++) {
            const an = r() * TAU, d = A * (0.9 + Math.pow(r(), 0.7) * 3.2), X = nest[0] + Math.cos(an) * d, Y = nest[1] + Math.sin(an) * d * 0.9, p = cam.pr(X, Y, 0), rad = (0.35 + r() * 0.5) * p[3], t = r();
            g.fillStyle = 'rgba(30,20,10,0.3)'; g.beginPath(); g.ellipse(p[0] + rad * 0.4, p[1] + rad * 0.4, rad, rad * (0.3 + 0.7 * cam.sp), 0, 0, TAU); g.fill();
            g.fillStyle = `rgb(${150 + t * 50 | 0},${126 + t * 44 | 0},${92 + t * 36 | 0})`; g.beginPath(); g.ellipse(p[0], p[1], rad, rad * (0.3 + 0.7 * cam.sp), 0, 0, TAU); g.fill();
          }
          const c = cam.pr(nest[0], nest[1], 0), rx = A * 0.85 * c[3], ry = rx * (0.3 + 0.7 * cam.sp), gr = g.createRadialGradient(c[0], c[1] + ry * 0.2, 0, c[0], c[1], rx * 1.25);
          gr.addColorStop(0, 'rgba(12,8,4,1)'); gr.addColorStop(0.55, 'rgba(26,17,9,0.95)'); gr.addColorStop(1, 'rgba(60,42,24,0)');
          g.save(); g.translate(c[0], c[1]); g.scale(1, ry / rx); g.translate(-c[0], -c[1]); g.fillStyle = gr; g.beginPath(); g.arc(c[0], c[1], rx * 1.25, 0, TAU); g.fill(); g.restore();
        },
      });
      const K = bugScene(s, P, { unit: [0.019, 6, 12], tilt: 60, margin: [1.6, 1.6, 1.6], floor, onLayout });
      const x = K.x, cam = K.cam;
      let ants = [], items = [], spawnT = 0, autoT = 2, stored = 0, kind = '', wipes = 0;
      function onLayout() {
        // a scent grid covering the visible floor, in floor coordinates
        const B = K.bounds, A = K.S; gc = A * 1.1; const xm = Math.max(B.xAt(B.yMin), B.xAt(B.yMax)) + 2 * A;
        gX0 = -xm; gY0 = B.yMin - 2 * A; gx = Math.ceil((2 * xm) / gc); gy = Math.ceil((B.yMax - B.yMin + 4 * A) / gc);
        home = new Float32Array(gx * gy); food = new Float32Array(gx * gy);
        ants.forEach((a) => K.clampB(a)); items.forEach((it) => K.clampB(it, A));
        // which grid cell every pixel of the scent view shows
        ovW = Math.ceil(K.w / 4); ovH = Math.ceil(K.h / 4); ov.width = ovW; ov.height = ovH; ovMap = new Float32Array(ovW * ovH * 2);
        for (let j = 0; j < ovH; j++) for (let i = 0; i < ovW; i++) { const [X, Y] = cam.un(i * 4 + 2, j * 4 + 2); ovMap[(j * ovW + i) * 2] = (X - gX0) / gc - 0.5; ovMap[(j * ovW + i) * 2 + 1] = (Y - gY0) / gc - 0.5; }
      }
      const cellAt = (X, Y) => { const i = Math.floor((X - gX0) / gc), j = Math.floor((Y - gY0) / gc); return i < 0 || j < 0 || i >= gx || j >= gy ? -1 : j * gx + i; };
      const smell = (F, X, Y) => { const c = cellAt(X, Y); return c < 0 ? 0 : F[c]; };

      // ── ants ──
      function rest(a, f, lead, turn) {
        const A = K.S, L = ANT_LEG[f.j], an = a.a + (turn || 0), ca = Math.cos(an), sa = Math.sin(an), u = L[1] * A + lead, v = f.s * L[2] * A;
        return [a.x + ca * u - sa * v, a.y + sa * u + ca * v];
      }
      function makeAnt() {
        const a = { x: nest[0], y: nest[1], a: rand(0, TAU), v: 0, w: 0, wantA: 0, mode: 'search', load: null, away: 0, carryT: 0, meetT: 0, lastMeet: 0, wob: rand(0, 10), lastG: 0, feet: [], ph: rand(0, 10), k: rand(0.92, 1.08), sense: Math.floor(rand(0, 3)), inside: 0, seed: null, slot: 0 };
        a.wantA = a.a;
        [1, -1].forEach((sd) => { for (let j = 0; j < 3; j++) a.feet.push({ s: sd, j, g: (j + (sd > 0 ? 0 : 1)) % 2, p: [0, 0], z: 0, from: [0, 0], t: 1, lift: 0, d: j * 0.06 }); });
        a.feet.forEach((f) => (f.p = rest(a, f, 0)));
        return a;
      }
      function dropCrumbs(X, Y) {
        if (X == null) { for (let i = 0; i < 8; i++) { [X, Y] = K.randPt(0.8); if (Math.hypot(X - nest[0], Y - nest[1]) > 8 * K.S) break; } }
        const r = spRand(Math.random() * 1e9), pcs = [];
        for (let i = 0; i < 26; i++) { const an = r() * TAU, d = Math.sqrt(r()) * K.S * 1.5; pcs.push([Math.cos(an) * d, Math.sin(an) * d, 0.22 + r() * 0.3, r(), r() * TAU]); }
        items.push({ kind: 'crumb', x: X, y: Y, amt: pcs.length, pcs }); if (items.length > 6) items.shift();
      }
      function dropSeed(X, Y) {
        if (X == null) { for (let i = 0; i < 8; i++) { [X, Y] = K.randPt(0.75); if (Math.hypot(X - nest[0], Y - nest[1]) > 9 * K.S) break; } }
        items.push({ kind: 'seed', x: X, y: Y, a: rand(0, TAU), carriers: [], wob: 0 }); if (items.length > 6) items.shift();
      }
      function deposit(F, X, Y, amt) { const c = cellAt(X, Y); if (c >= 0) F[c] = Math.min(12, F[c] + amt); }
      function wipeAt(X, Y, R) {
        const i0 = Math.floor((X - R - gX0) / gc), i1 = Math.floor((X + R - gX0) / gc), j0 = Math.floor((Y - R - gY0) / gc), j1 = Math.floor((Y + R - gY0) / gc);
        for (let j = Math.max(0, j0); j <= Math.min(gy - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(gx - 1, i1); i++) { const cx = gX0 + (i + 0.5) * gc, cy = gY0 + (j + 0.5) * gc; if (Math.hypot(cx - X, cy - Y) < R) { home[j * gx + i] = 0; food[j * gx + i] = 0; } }
      }
      function think(a, dt, cur, fi) {
        const A = K.S * a.k, spd = P.speed;
        if (a.inside > 0) { a.inside -= dt; if (a.inside <= 0) { a.x = nest[0]; a.y = nest[1]; a.a = rand(0, TAU); a.wantA = a.a; a.mode = 'search'; a.away = 0; a.feet.forEach((f) => { f.p = rest(a, f, 0); f.t = 1; }); } return; }
        a.away += dt; a.carryT += dt; a.lastMeet -= dt;
        if (a.mode === 'meet') { a.meetT -= dt; a.v *= Math.exp(-dt * 20); if (a.meetT <= 0) a.mode = a.load ? 'return' : 'search'; return; }
        if (a.mode === 'haul') {
          const sd = a.seed; if (!sd || !items.includes(sd)) { a.seed = null; a.mode = 'search'; return; }
          const an = sd.a + a.slot, ea = 1.35 * K.S, eb = 0.68 * K.S, R = 1.15 * K.S + (ea * eb) / Math.hypot(eb * Math.cos(a.slot), ea * Math.sin(a.slot)); a.x = sd.x + Math.cos(an) * R; a.y = sd.y + Math.sin(an) * R; a.wantA = an + Math.PI; a.v = 0; a.w = 0;
          a.a = wrapA(a.a + clamp(wrapA(a.wantA - a.a), -8 * dt, 8 * dt));
          return;
        }
        let want = a.wantA;
        a.wob += dt * rand(0.5, 2.5);
        const noise = (spNoise(a.wob, a.ph) - 0.5) * 2;
        if (a.mode === 'search') {
          // food in sight beats any smell
          let tgt = null, bd = 3.5 * A;
          for (const it of items) { const d = Math.hypot(it.x - a.x, it.y - a.y); if (d < bd) { bd = d; tgt = it; } }
          if (tgt) {
            want = Math.atan2(tgt.y - a.y, tgt.x - a.x);
            if (bd < (tgt.kind === 'seed' ? 2.2 : 1.2) * A) {
              if (tgt.kind === 'crumb' && tgt.amt > 0) { tgt.amt--; const pc = tgt.pcs.pop(); a.load = pc; a.mode = 'return'; a.carryT = 0; a.wantA = a.a + Math.PI; if (tgt.amt <= 0) items.splice(items.indexOf(tgt), 1); return; }
              if (tgt.kind === 'seed' && tgt.carriers.length < 5) {
                const used = tgt.carriers.map((c) => c.slot), here = wrapA(Math.atan2(a.y - tgt.y, a.x - tgt.x) - tgt.a); let slot = here;
                for (let tries = 0; tries < 8 && used.some((u) => Math.abs(wrapA(u - slot)) < 0.9); tries++) slot = here + (tries % 2 ? 1 : -1) * Math.ceil((tries + 1) / 2) * 0.7;
                a.slot = slot; a.seed = tgt; a.mode = 'haul'; tgt.carriers.push(a); return;
              }
            }
          } else if (a.sense === fi) {
            // sniff three points ahead and lean toward the strongest food scent
            const sd = 1.7 * A, sa = 0.55, l = smell(food, a.x + Math.cos(a.a + sa) * sd, a.y + Math.sin(a.a + sa) * sd), c = smell(food, a.x + Math.cos(a.a) * sd, a.y + Math.sin(a.a) * sd), r = smell(food, a.x + Math.cos(a.a - sa) * sd, a.y + Math.sin(a.a - sa) * sd);
            const m = Math.max(l, c, r);
            if (m > 0.08) { a.trail = true; want = a.a + (m === c ? 0 : m === l ? sa : -sa) * 0.9; } else { a.trail = false; want = a.wantA + noise * dt * 3; }
          } else want = a.wantA + (a.trail ? 0 : noise * dt * 3);
          deposit(home, a.x, a.y, Math.max(0, 1 - a.away / 30) * dt * 4);
        } else if (a.mode === 'return') {
          const dn = Math.hypot(nest[0] - a.x, nest[1] - a.y);
          want = Math.atan2(nest[1] - a.y, nest[0] - a.x) + noise * 0.35;
          deposit(food, a.x, a.y, Math.max(0.15, 1 - a.carryT / 25) * dt * 9);
          if (dn < 0.7 * K.S) { stored++; a.load = null; a.inside = rand(0.8, 2.5); return; }
        }
        // the edges of the view and a pressed finger both turn ants away
        if (!K.inView(a.x + Math.cos(want) * A * 2, a.y + Math.sin(want) * A * 2)) want = Math.atan2(lerp(K.bounds.yMin, K.bounds.yMax, 0.5) - a.y, -a.x) + noise * 0.5;
        if (cur && cur.down) { const d = Math.hypot(a.x - cur.X, a.y - cur.Y); if (d < 2.2 * A) want = Math.atan2(a.y - cur.Y, a.x - cur.X) + noise * 0.4; }
        a.wantA = want;
        const run = (a.mode === 'return' ? 5.2 : 6) * A * spd * (a.trail || a.mode === 'return' ? 1.1 : 0.85);
        const da = wrapA(a.wantA - a.a), turn = clamp(da, -9 * dt * spd, 9 * dt * spd); a.a = wrapA(a.a + turn); a.w = turn / dt;
        const vt = run * Math.max(0.25, Math.cos(da)); a.v += (vt - a.v) * Math.min(1, dt * 10);
        a.x += Math.cos(a.a) * a.v * dt; a.y += Math.sin(a.a) * a.v * dt; K.clampB(a);
      }
      // two ants that meet stop and touch antennae; a searcher meeting a loaded ant heads off the way it came
      function meetings() {
        const A = K.S, act = ants.filter((a) => a.inside <= 0 && (a.mode === 'search' || a.mode === 'return'));
        for (let i = 0; i < act.length; i++) {
          const a = act[i]; if (a.lastMeet > 0) continue;
          for (let j = i + 1; j < act.length; j++) {
            const b = act[j]; if (b.lastMeet > 0) continue;
            const dx = b.x - a.x, dy = b.y - a.y; if (Math.abs(dx) > 1.6 * A || Math.abs(dy) > 1.6 * A) continue;
            const d = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
            if (d < 1.55 * A && Math.cos(ang - a.a) > 0.6 && Math.cos(ang + Math.PI - b.a) > 0.6) {
              a.mode = b.mode = 'meet'; a.meetT = b.meetT = rand(0.25, 0.5); a.lastMeet = b.lastMeet = rand(2, 4); a.wantA = ang; b.wantA = ang + Math.PI;
              if (!a.load && b.load) { a.after = b.a + Math.PI; } if (!b.load && a.load) { b.after = a.a + Math.PI; }
              break;
            }
          }
        }
        act.forEach((a) => { if (a.mode !== 'meet' && a.after != null) { a.wantA = a.after; a.a = wrapA(a.a + wrapA(a.after - a.a) * 0.6); a.after = null; } });
      }
      function haulSeeds(dt) {
        items.forEach((sd) => {
          if (sd.kind !== 'seed') return;
          sd.carriers = sd.carriers.filter((c) => c.seed === sd && c.mode === 'haul');
          const n = sd.carriers.length; if (n < 2) return;
          const dx = nest[0] - sd.x, dy = nest[1] - sd.y, d = Math.hypot(dx, dy), sp = K.S * (0.6 + 0.45 * n) * P.speed;
          sd.wob += dt * 3; const an = Math.atan2(dy, dx) + Math.sin(sd.wob) * 0.4;
          sd.x += Math.cos(an) * sp * dt; sd.y += Math.sin(an) * sp * dt; sd.a += Math.sin(sd.wob * 0.7) * dt * 0.3;
          if (d < 0.8 * K.S) { stored += 10; sd.carriers.forEach((c) => { c.seed = null; c.mode = 'search'; c.inside = rand(0.8, 2); }); items.splice(items.indexOf(sd), 1); }
        });
      }

      // ── drawing ──
      function antParts(a, now) {
        const A = K.S * a.k, F = bkFrame(a, A), W = F.W, V = F.V, meet = a.mode === 'meet';
        const hd = { C: W(0.98, 0, 0.42), A: [V(1, 0, -0.25, 0.3), V(0, 1, 0, 0.27), V(0.25, 0, 1, 0.22)] };
        const ms = { C: W(0.43, 0, 0.4), A: [V(1, 0, 0.28, 0.37), V(0, 1, 0, 0.15), V(-0.28, 0, 1, 0.16)] };
        const pt = { C: W(0.04, 0, 0.42), A: [V(1, 0, 0, 0.07), V(0, 1, 0, 0.1), V(0, 0, 1, 0.13)] };
        const gs = { C: W(-0.5, 0, 0.42), A: [V(1, 0, 0.18, 0.46), V(0, 1, 0, 0.36), V(-0.18, 0, 1, 0.31)] };
        const legs = a.feet.map((f) => { const L = ANT_LEG[f.j]; return { f, pts: bkLeg(W(L[0], f.s * 0.07, 0.32), [f.p[0], f.p[1], f.z], L[3] * A, L[4] * A, L[5] * A, 0.35) }; });
        const ant = [1, -1].map((sd) => {
          const t = now * 7 + a.ph + (sd > 0 ? 0 : 1.7), sw = Math.sin(t) * 0.18, tp = Math.max(0, Math.sin(t * 1.3)) * 0.18;
          return [W(1.16, sd * 0.1, 0.52), W(1.26, sd * 0.42, 0.82), meet ? W(1.95, sd * 0.16, 0.42) : W(1.72 + sw, sd * (0.55 + sw * 0.4), 0.14 + tp)];
        });
        return { A, W, hd, ms, pt, gs, legs, ant };
      }
      function drawAnt(a, G, pal) {
        const A = G.A, dC = K.dep(G.ms.C), far = [], near = [];
        G.legs.forEach((L) => (K.dep(L.pts[1]) > dC ? far : near).push(L));
        const legs = (list) => {
          x.lineCap = 'round'; x.lineJoin = 'round';
          x.strokeStyle = pal.leg2; x.beginPath();
          list.forEach((L) => { const Q = L.pts.map(K.pr); x.lineWidth = Math.max(0.7, A * 0.1 * Q[0][3]); x.moveTo(Q[0][0], Q[0][1]); x.lineTo(Q[1][0], Q[1][1]); x.lineTo(Q[2][0], Q[2][1]); x.lineTo(Q[3][0], Q[3][1]); });
          x.stroke();
          x.strokeStyle = pal.leg; x.lineWidth = Math.max(0.4, A * 0.045); x.beginPath();
          list.forEach((L) => { const Q = L.pts.map(K.pr); x.moveTo(Q[0][0] - 0.3, Q[0][1] - 0.4); x.lineTo(Q[1][0] - 0.3, Q[1][1] - 0.4); x.lineTo(Q[2][0] - 0.3, Q[2][1] - 0.4); });
          x.stroke();
        };
        const part = (Eo, stops, gl) => { const e = K.ell(Eo); x.beginPath(); K.ellPath(e); K.shadeIn(e, K.focus(Eo, 0.6), stops); if (gl) { const p = K.glint(Eo, 0.8), r = Math.max(0.5, Math.min(e.rx, e.ry) * 0.28); x.fillStyle = `rgba(255,246,232,${gl})`; x.beginPath(); x.ellipse(p[0], p[1], r * 1.3, r * 0.8, e.rot, 0, TAU); x.fill(); } return e; };
        legs(far);
        const body = [
          { d: K.dep(G.gs.C), f: () => { const e = part(G.gs, pal.dark, 0.5); x.strokeStyle = 'rgba(255,230,200,0.12)'; x.lineWidth = Math.max(0.4, A * 0.04); [0.25, -0.15, -0.5].forEach((s2) => { K.sPoly(G.gs, [[s2, -0.85], [s2 + 0.05, 0], [s2, 0.85]]); x.stroke(); }); return e; } },
          { d: K.dep(G.pt.C), f: () => part(G.pt, pal.mid, 0) },
          { d: K.dep(G.ms.C), f: () => part(G.ms, pal.mid, 0.35) },
          { d: K.dep(G.hd.C), f: () => {
            // mandibles, the crumb they hold, the head, then two dark eyes
            const mj = [1, -1].map((sd) => [G.W(1.2, sd * 0.13, 0.36), G.W(1.38, sd * 0.06, 0.34)]);
            x.strokeStyle = pal.leg2; x.lineWidth = Math.max(0.6, A * 0.07); x.beginPath(); mj.forEach(([p, q]) => { const P1 = K.pr(p), Q1 = K.pr(q); x.moveTo(P1[0], P1[1]); x.lineTo(Q1[0], Q1[1]); }); x.stroke();
            part(G.hd, pal.dark, 0.45);
            [1, -1].forEach((sd) => { const p = K.onS(G.hd, 0.1, sd * 0.78); x.fillStyle = 'rgba(8,6,4,0.85)'; x.beginPath(); x.arc(p[0], p[1], Math.max(0.5, A * 0.07 * p[3]), 0, TAU); x.fill(); });
            if (a.load) { const c = G.W(1.48, 0, 0.36), p = K.pr(c), r = a.load[2] * K.S * p[3]; x.fillStyle = '#b98a4f'; x.beginPath(); x.ellipse(p[0], p[1], r, r * 0.8, a.load[4], 0, TAU); x.fill(); x.fillStyle = 'rgba(255,236,200,0.5)'; x.beginPath(); x.arc(p[0] - r * 0.3, p[1] - r * 0.3, r * 0.35, 0, TAU); x.fill(); }
          } },
        ];
        body.sort((p, q) => q.d - p.d).forEach((q) => q.f());
        legs(near);
        x.strokeStyle = pal.leg2; x.lineWidth = Math.max(0.5, A * 0.055); x.beginPath();
        G.ant.forEach((an) => { const Q = an.map(K.pr); x.moveTo(Q[0][0], Q[0][1]); x.lineTo(Q[1][0], Q[1][1]); x.lineTo(Q[2][0], Q[2][1]); });
        x.stroke();
      }
      function drawItem(it) {
        const A = K.S;
        if (it.kind === 'crumb') {
          it.pcs.forEach(([u, v, r, t, an]) => {
            const p = cam.pr(it.x + u, it.y + v, r * A * 0.6), R = r * A * p[3], ry = R * (0.55 + 0.45 * cam.sp);
            x.fillStyle = 'rgba(30,20,10,0.3)'; x.beginPath(); x.ellipse(p[0] + R * 0.4, p[1] + R * 0.5, R, ry, an, 0, TAU); x.fill();
            const g = x.createRadialGradient(p[0] - R * 0.35, p[1] - R * 0.4, R * 0.1, p[0], p[1], R * 1.1); g.addColorStop(0, '#e8c48e'); g.addColorStop(0.6, '#b9864c'); g.addColorStop(1, '#7a5228');
            x.fillStyle = g; x.beginPath(); x.ellipse(p[0], p[1], R, ry, an, 0, TAU); x.fill();
            if (t > 0.6) { x.fillStyle = '#3a2214'; x.beginPath(); x.arc(p[0] + R * 0.2, p[1] + R * 0.1, R * 0.32, 0, TAU); x.fill(); }
          });
        } else {
          // a striped sunflower seed
          const ca = Math.cos(it.a), sa = Math.sin(it.a), Eo = { C: [it.x, it.y, 0.4 * A], A: [[ca * 1.35 * A, sa * 1.35 * A, 0], [-sa * 0.68 * A, ca * 0.68 * A, 0], [0, 0, 0.4 * A]] };
          K.ao([it.x, it.y], 1.7 * A, 1.0 * A, 0.3, it.a);
          const e = K.blob(Eo, [[0, '#6a6a68'], [0.4, '#3a3a3a'], [0.85, '#1c1c1c'], [1, '#101010']], 0.55);
          x.save(); x.beginPath(); K.ellPath(e); x.clip(); x.strokeStyle = 'rgba(232,228,214,0.75)'; x.lineWidth = Math.max(0.6, A * 0.09 * e.k);
          [-0.5, -0.15, 0.2, 0.55].forEach((t) => { K.sPoly(Eo, [[-0.95, t * 0.7], [-0.4, t], [0.4, t], [0.95, t * 0.6]]); x.stroke(); }); x.restore();
        }
      }
      function drawScent(upd) {
        if (!ovMap) return;
        if (upd) {
        const id = ovx.createImageData(ovW, ovH), d = id.data;
        const bil = (F, i0, j0, fx, fy) => { const o = j0 * gx + i0; return (F[o] * (1 - fx) + F[o + 1] * fx) * (1 - fy) + (F[o + gx] * (1 - fx) + F[o + gx + 1] * fx) * fy; };
        for (let i = 0, n = ovW * ovH; i < n; i++) {
          const gi = ovMap[i * 2], gj = ovMap[i * 2 + 1], i0 = Math.floor(gi), j0 = Math.floor(gj), o = i * 4; if (i0 < 0 || j0 < 0 || i0 >= gx - 1 || j0 >= gy - 1) { d[o + 3] = 0; continue; }
          const fx = gi - i0, fy = gj - j0, f = Math.min(1, bil(food, i0, j0, fx, fy) / 3), hm = Math.min(1, bil(home, i0, j0, fx, fy) / 4);
          d[o] = 255 * f + 70 * hm * (1 - f); d[o + 1] = 150 * f + 140 * hm * (1 - f); d[o + 2] = 30 * f + 235 * hm * (1 - f); d[o + 3] = 230 * Math.min(1, f * 0.85 + hm * 0.4);
        }
        ovx.putImageData(id, 0, 0);
        }
        x.imageSmoothingEnabled = true; x.globalAlpha = 0.75; x.drawImage(ov, 0, 0, K.w, K.h); x.globalAlpha = 1;
      }

      // a click drops crumbs; a drag wipes the scent under your finger
      let downAt = null, dragged = 0, lastW = null;
      K.cv.c.addEventListener('pointerdown', (e) => { const r = K.cv.c.getBoundingClientRect(); downAt = [e.clientX - r.left, e.clientY - r.top]; dragged = 0; lastW = null; });
      K.cv.c.addEventListener('pointermove', (e) => {
        if (!downAt) return; const r = K.cv.c.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top; dragged = Math.max(dragged, Math.hypot(px - downAt[0], py - downAt[1]));
        if (dragged > 6) { const [X, Y] = K.world(px, py); if (lastW) { const n = Math.ceil(Math.hypot(X - lastW[0], Y - lastW[1]) / (K.S * 0.5)); for (let i = 1; i <= n; i++) wipeAt(lerp(lastW[0], X, i / n), lerp(lastW[1], Y, i / n), K.S * 1.4); } else wipeAt(X, Y, K.S * 1.4); lastW = [X, Y]; wipes++; }
      });
      window.addEventListener('pointerup', (e) => { if (!downAt) return; if (dragged <= 6) { const r = K.cv.c.getBoundingClientRect(); const [X, Y] = K.world(e.clientX - r.left, e.clientY - r.top); if (K.inView(X, Y)) dropCrumbs(X, Y); } downAt = null; });
      K.cv.onresize();

      let fi = 0, frame = 0;
      const L1 = loop((dt, now) => {
        dt = Math.min(dt, 1 / 30); if (!(dt > 0)) return; K.Tk.decay(dt); frame++;
        K.sync(); if (P.kind !== kind) kind = P.kind;
        const pal = ANT_PAL[kind] || ANT_PAL['Wood ant'];
        // the colony grows out of the nest one ant at a time
        spawnT -= dt; if (ants.length < P.n && spawnT <= 0) { ants.push(makeAnt()); spawnT = 0.18; }
        if (ants.length > P.n) { const drop = ants.splice(P.n); drop.forEach((a) => { if (a.seed) a.seed.carriers = a.seed.carriers.filter((c) => c !== a); }); }
        if (P.auto && K.idle.idle() && !items.length) { autoT -= dt; if (autoT <= 0) { if (Math.random() < 0.3) dropSeed(); else dropCrumbs(); autoT = rand(5, 9); } }
        const cur = K.cursor();
        const ev = Math.exp(-dt * (0.69 / Math.max(1, P.fade))); for (let i = 0; i < food.length; i++) { food[i] *= ev; home[i] *= ev; }
        fi = (fi + 1) % 3;
        ants.forEach((a) => think(a, dt, cur, fi));
        meetings(); haulSeeds(dt);
        const vis = ants.filter((a) => a.inside <= 0);
        vis.forEach((a) => bkGait(a, a.feet, dt, { S: K.S * a.k, dur: 0.11 / Math.sqrt(P.speed), durK: 0.004, lead: 0.6, lift: 0.3, thr: [0.5, 0.3], rest: (f, l, t) => rest(a, f, l, t) }));
        const G = new Map(); vis.forEach((a) => G.set(a, antParts(a, now)));

        K.drawFloor();
        if (P.scent) drawScent(frame % 3 === 0);
        const shx = K.shadowBegin();
        vis.forEach((a) => { const g = G.get(a); K.shEll(g.gs); K.shEll(g.ms); K.shEll(g.hd); });
        items.forEach((it) => { if (it.kind === 'seed') { const ca = Math.cos(it.a), sa = Math.sin(it.a); K.shEll({ C: [it.x, it.y, 0.4 * K.S], A: [[ca * 1.35 * K.S, sa * 1.35 * K.S, 0], [-sa * 0.68 * K.S, ca * 0.68 * K.S, 0], [0, 0, 0.4 * K.S]] }); } });
        K.shadowEnd(0.45, 0.6);
        const acts = [];
        items.forEach((it) => acts.push({ d: K.dep([it.x, it.y, 0]), f: () => drawItem(it) }));
        vis.forEach((a) => acts.push({ d: K.dep([a.x, a.y, 0]), f: () => drawAnt(a, G.get(a), pal) }));
        acts.sort((p, q) => q.d - p.d).forEach((q) => q.f());
        if (cur && cur.down && dragged > 6) { const p = cam.pr(cur.X, cur.Y, 0); x.fillStyle = 'rgba(255,250,240,0.12)'; x.strokeStyle = 'rgba(20,14,8,0.35)'; x.lineWidth = 1; x.beginPath(); x.ellipse(p[0], p[1], K.S * 1.4 * p[3], K.S * 1.4 * p[3] * Math.max(0.3, cam.sp), 0, 0, TAU); x.fill(); x.stroke(); }
        else K.ring(cur);
        const carrying = ants.filter((a) => a.load).length, onTrail = ants.filter((a) => a.trail && a.mode === 'search' && a.inside <= 0).length, hauling = ants.filter((a) => a.mode === 'haul').length;
        const label = hauling >= 2 ? `${hauling} ants hauling a seed` : carrying ? `${carrying} carrying food home · ${onTrail} following the trail` : items.length ? 'scouts searching' : 'foraging';
        K.label(label, 'rgba(40,28,16,0.8)');
        K.read(api, { ants: String(ants.length), carrying: String(carrying), 'on a trail': String(onTrail), 'food stored': String(stored) });
      });
      return { start() { L1.start(); }, stop() { L1.stop(); }, act(k) { if (k === 'crumb') dropCrumbs(); if (k === 'seed') dropSeed(); if (k === 'wipe') { food.fill(0); home.fill(0); ants.forEach((a) => (a.trail = false)); } } };
    },
  });

  /* ───────── Scorpion: claws, a curled tail, and a glow under ultraviolet ───────── */
  const SC_HIP = [[1.25, 0.4], [1.05, 0.48], [0.85, 0.5], [0.62, 0.48]], SC_REST = [[1.8, 1.35], [1.05, 1.72], [0.12, 1.78], [-0.78, 1.55]], SC_PAIR = [0.82, 0.92, 1.0, 1.1];
  const SC_TAIL = [0.5, 0.52, 0.55, 0.58, 0.66], SC_TR = [0.24, 0.225, 0.215, 0.205, 0.2];
  const SC_CURL = [0.42, 1.0, 1.6, 2.15, 2.55], SC_THREAT = [0.62, 1.25, 1.9, 2.45, 2.8], SC_JAB = [0.75, 1.45, 2.2, 2.95, 3.55];
  const SC_DAY = { body: ['#e4c47f', '#b48a45', '#6e4f22', '#3e2a10'], leg: ['#f2dea6', '#d4b46e', '#9a7838', '#5a4018'], claw: ['#ead090', '#bb9049', '#6a4a1e', '#3a260c'], sting: '#3a2208' };
  const SC_UV = { body: ['#eafff8', '#7cf2d0', '#22907c', '#0b3b36'], leg: ['#ddfff3', '#92f5d8', '#3aa892', '#145248'], claw: ['#e6fff7', '#84f4d2', '#2a9a84', '#0e423a'], sting: '#0b2a26' };
  const FLOOR_SAND = {
    cell: 50,
    base(X, Y, c) {
      const n = 0.5 * spNoise(X * 0.008, Y * 0.008) + 0.3 * spNoise(X * 0.03 + 5, Y * 0.03) + 0.2 * spNoise(X * 0.12, Y * 0.12 + 7);
      const rp = Math.sin((Y * 0.92 + X * 0.3) * 0.085 + spNoise(X * 0.006, Y * 0.006) * 7), sh = Math.max(0, rp) * 9 - Math.max(0, -rp) ** 3 * 14;
      c[0] = 198 + n * 36 + sh; c[1] = 172 + n * 32 + sh * 0.9; c[2] = 128 + n * 26 + sh * 0.75;
    },
    scatter(g, r, X0, Y0, C, cam, w, h) {
      const n = 26 + Math.floor(r() * 10);
      for (let m = 0; m < n; m++) {
        const X = X0 + r() * C, Y = Y0 + r() * C, big = r(), rad = big > 0.992 ? 2.2 + r() * 3 : big > 0.94 ? 0.8 + r() * 0.9 : 0.3 + r() * 0.45, tone = r(), p = cam.pr(X, Y, 0);
        if (p[0] < -10 || p[0] > w + 10 || p[1] < -10 || p[1] > h + 10) continue;
        const rx = rad * p[3], ry = rx * (0.3 + 0.7 * cam.sp), cR = tone < 0.4 ? 120 + tone * 120 : 190 + tone * 50, col = `${cR | 0},${(cR - 18) | 0},${(cR - 44) | 0}`;
        if (rx < 0.7) { g.fillStyle = `rgba(${col},0.6)`; g.fillRect(p[0], p[1], 0.9, 0.9); continue; }
        g.fillStyle = 'rgba(70,50,24,0.22)'; g.beginPath(); g.ellipse(p[0] + rx * 0.35, p[1] + ry * 0.5, rx, ry, 0, 0, TAU); g.fill();
        g.fillStyle = `rgb(${col})`; g.beginPath(); g.ellipse(p[0], p[1], rx, ry, 0, 0, TAU); g.fill();
        g.fillStyle = 'rgba(255,250,235,0.35)'; g.beginPath(); g.ellipse(p[0] - rx * 0.3, p[1] - ry * 0.35, rx * 0.45, ry * 0.4, 0, 0, TAU); g.fill();
      }
    },
  };

  add({
    section: SEC2,
    name: 'Scorpion',
    desc: 'A desert scorpion on rippled sand, claws forward and tail curled over its back. Come close and it raises its claws and cocks the tail; linger and it stings. Click the sand to make a tap it can feel, and it walks over to investigate. Switch on the UV torch to see it glow in the dark.',
    stack: 'Canvas 2D · 3D perspective camera · claw IK · tail chain · tetrapod gait · bloom',
    thought: [
      ['Idea', 'A scorpion is all threat posture: claws held out in front, a tail held high and ready. The interaction is about that tension, plus one real party trick: scorpions glow blue-green under ultraviolet light, so a UV torch turns the sand dark and the animal into a lantern.'],
      ['How', 'The body is built from ellipsoids in 3D: a flat carapace, seven overlapping plates and five tail segments that end in a bulb and a curved sting. The tail is a chain of angles that can relax, cock or jab; the claws are two-bone IK arms that reach for a hand position, with a pincer that opens and snaps shut. Eight legs walk in alternating groups of four, and everything is sorted by depth so the tail passes in front of or behind the body correctly as the camera tilts.'],
      ['Detail', 'Scorpions feel vibrations through their legs, so a click is a tap on the sand: it turns, walks over and grabs at the spot. Rush at it and it backs off with claws still raised. Under UV the colours fade to night, the glow is brightest where the torch points, and a cheap bloom (the frame drawn tiny, then stretched back over itself) makes the light bleed.'],
    ],
    controls: [
      { type: 'toggle', key: 'uv', label: 'UV torch (night)', value: false },
      { type: 'range', key: 'size', label: 'Size', min: 0.6, max: 1.4, step: 0.05, value: 1, unit: '×' },
      { type: 'range', key: 'speed', label: 'Speed', min: 0.5, max: 1.6, step: 0.05, value: 1, unit: '×' },
      { type: 'range', key: 'tilt', label: 'Camera tilt', min: 30, max: 90, step: 1, value: 50, unit: '°' },
      { type: 'button', key: 'tap', label: 'Tap the sand' },
    ],
    build(s, P, api) {
      const K = bugScene(s, P, { unit: [0.058, 13, 30], tilt: 50, margin: [3.2, 3.4, 4], floor: FLOOR_SAND });
      const x = K.x, cam = K.cam, bl = document.createElement('canvas'), blx = bl.getContext('2d');
      const sc = { x: 0, y: 0, a: -0.4, v: 0, w: 0, wantA: -0.4, wantV: 0, mode: 'pause', t: 1, z: 0, lastG: 0, feet: [], cl: { u: 2.35, v: 0.95, z: 0.42, open: 0.15 }, st: 0, stT: 0, cool: 0, psi: 0, curl: SC_CURL.slice(), tgt: null, tap: null, strikes: 0, taps: 0, wpt: [0, 0] };
      let torch = [0, 0], torchV = [0, 0], uvAmt = 0, pal = SC_DAY;
      [1, -1].forEach((sd) => { for (let j = 0; j < 4; j++) sc.feet.push({ s: sd, j, g: (j + (sd > 0 ? 0 : 1)) % 2, p: [0, 0], z: 0, from: [0, 0], t: 1, lift: 0, d: j * 0.07 }); });
      const rest = (f, lead, turn) => { const U = K.S, an = sc.a + (turn || 0), ca = Math.cos(an), sa = Math.sin(an), u = SC_REST[f.j][0] * U + lead, v = f.s * SC_REST[f.j][1] * U; return [sc.x + ca * u - sa * v, sc.y + sa * u + ca * v]; };
      K.cv.onresize(); sc.feet.forEach((f) => (f.p = rest(f, 0)));

      function tapAt(X, Y) { sc.tap = { x: X, y: Y, t: 0 }; sc.taps++; if (sc.mode !== 'strike') { sc.mode = 'tap'; sc.t = 6; } }
      function think(dt, cur) {
        const U = K.S, spd = P.speed, fx = sc.x + Math.cos(sc.a) * 1.9 * U, fy = sc.y + Math.sin(sc.a) * 1.9 * U;
        sc.t -= dt; sc.cool -= dt; if (sc.tap) sc.tap.t += dt;
        let cl = { u: 2.35 + Math.sin(performance.now() / 900) * 0.05, v: 0.95, z: 0.42, open: 0.1 }, curl = SC_CURL, zT = 0;
        let cd = 1e9, toCur = 0, closing = 0;
        if (cur) { const dx = fx - cur.X, dy = fy - cur.Y; cd = Math.hypot(dx, dy) / U; toCur = Math.atan2(cur.Y - sc.y, cur.X - sc.x); closing = (cur.vX * dx + cur.vY * dy) / Math.max(1, cd * U) / U; }
        if (sc.mode === 'strike') {
          sc.stT += dt; const T = sc.stT; sc.st = T < 0.09 ? E.out3(T / 0.09) : T < 0.16 ? 1 : Math.max(0, 1 - (T - 0.16) / 0.32);
          cl = { u: 2.15, v: 1.05, z: 0.75, open: T < 0.12 ? 0.6 : 0 }; curl = SC_THREAT; zT = 0.08; sc.wantV = 0;
          if (T > 0.5) { sc.st = 0; sc.mode = cur && cd < 7 ? 'alert' : 'pause'; sc.t = rand(0.5, 1); sc.cool = rand(0.9, 1.6); }
        } else if (cur && closing > 7 && cd < 6) {
          sc.mode = 'back'; sc.t = 0.6;
        }
        if (sc.mode === 'back') {
          sc.wantA = toCur; sc.wantV = -3.4 * U * spd; cl = { u: 2.1, v: 1.25, z: 1.0, open: 0.55 }; curl = SC_THREAT; zT = 0.1;
          if (sc.t <= 0) { sc.mode = 'alert'; sc.t = 1; }
        } else if (sc.mode !== 'strike' && cur && cd < 7) {
          // claws up, tail cocked, facing you; stay close and it stings
          sc.mode = 'alert'; sc.wantA = toCur; sc.wantV = 0; cl = { u: 2.15, v: 1.28, z: 1.0, open: 0.5 + Math.sin(performance.now() / 160) * 0.08 }; curl = SC_THREAT; zT = 0.1;
          if (cd < 3.4 && sc.cool <= 0 && Math.abs(wrapA(toCur - sc.a)) < 0.5) { sc.mode = 'strike'; sc.stT = 0; sc.tgt = [cur.X, cur.Y]; sc.strikes++; }
        } else if (sc.mode === 'alert') { sc.mode = 'pause'; sc.t = rand(0.8, 1.6); }
        else if (sc.mode === 'tap') {
          const T = sc.tap; if (!T) { sc.mode = 'pause'; sc.t = 1; }
          else {
            const d = Math.hypot(T.x - fx, T.y - fy) / U, want = Math.atan2(T.y - sc.y, T.x - sc.x); sc.wantA = want;
            sc.wantV = T.t < 0.5 ? 0 : d > 1 ? Math.min(3.6, d * 1.5) * U * spd : 0; cl = { u: 2.5, v: 1.15, z: 0.55, open: 0.45 }; curl = SC_THREAT;
            if (d < 1.2 || sc.t <= 0) { cl.open = 0; cl.u = 2.7; cl.v = 0.7; if (d < 1.2 && Math.random() < 0.5 && sc.cool <= 0) { sc.mode = 'strike'; sc.stT = 0; sc.tgt = [T.x, T.y]; sc.strikes++; } else { sc.mode = 'pause'; sc.t = rand(1.2, 2.2); } sc.tap = null; }
          }
        } else if (sc.mode === 'pause') {
          sc.wantV = 0; if (sc.t <= 0) { for (let i = 0; i < 6; i++) { sc.wpt = K.randPt(0.8); if (Math.hypot(sc.wpt[0] - sc.x, sc.wpt[1] - sc.y) > 4 * U) break; } sc.mode = 'walk'; sc.t = rand(2.5, 5); }
        } else if (sc.mode === 'walk') {
          const dx = sc.wpt[0] - sc.x, dy = sc.wpt[1] - sc.y, d = Math.hypot(dx, dy); sc.wantA = Math.atan2(dy, dx); sc.wantV = Math.min(2.4 * U * spd, d * 2);
          if (d < U || sc.t <= 0) { sc.mode = 'pause'; sc.t = rand(1, 3); }
        }
        // ease claws, tail and stance toward this moment's pose
        const k = Math.min(1, dt * (sc.mode === 'strike' ? 30 : 8)); ['u', 'v', 'z', 'open'].forEach((q) => (sc.cl[q] += (cl[q] - sc.cl[q]) * k));
        for (let i = 0; i < 5; i++) sc.curl[i] += (curl[i] - sc.curl[i]) * Math.min(1, dt * 6);
        sc.z += (zT - sc.z) * Math.min(1, dt * 6);
        const aim = sc.mode === 'strike' && sc.tgt ? wrapA(Math.atan2(sc.tgt[1] - sc.y, sc.tgt[0] - sc.x) - sc.a) : cur && sc.mode !== 'walk' ? wrapA(toCur - sc.a) : Math.sin(performance.now() / 1400) * 0.15;
        sc.psi += (clamp(aim, -0.6, 0.6) - sc.psi) * Math.min(1, dt * 5);
      }
      function move(dt) {
        const U = K.S, da = wrapA(sc.wantA - sc.a), rate = 3.2 * Math.min(1.5, P.speed), turn = clamp(da, -rate * dt, rate * dt);
        sc.a = wrapA(sc.a + turn); sc.w = turn / dt;
        const wv = sc.wantV < 0 ? sc.wantV : Math.abs(da) > 0.9 ? 0 : sc.wantV * Math.max(0, Math.cos(da));
        sc.v += (wv - sc.v) * Math.min(1, dt * 6); sc.x += Math.cos(sc.a) * sc.v * dt; sc.y += Math.sin(sc.a) * sc.v * dt; K.clampB(sc, U * 0.5);
      }

      const up = [0, 0, 1], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
      const segE = (a, b, r, rz, ext = 1.08) => { const d = V3.sub(b, a), L = V3.len(d) / 2, dir = V3.nrm(d); let side = cross(dir, up); if (V3.len(side) < 1e-3) side = [1, 0, 0]; side = V3.nrm(side); const upv = cross(side, dir); return { C: V3.mul(V3.add(a, b), 0.5), A: [V3.mul(dir, L * ext), V3.mul(side, r), V3.mul(upv, rz)] }; };
      // the whole animal in 3D for this frame, as a list of depth-sorted drawing jobs
      function pose(now) {
        const U = K.S, F = bkFrame(sc, U), W = F.W, V = F.V, parts = [], shadow = [];
        const BODY = (Eo, stops, gl = 0.45) => () => K.blob(Eo, stops, gl * (1 - uvAmt * 0.6));
        const stops4 = (c) => [[0, c[0]], [0.35, c[1]], [0.8, c[2]], [1, c[3]]];
        // carapace and the seven plates behind it
        const car = { C: W(1.0, 0, 0.42), A: [V(1, 0, 0.06, 0.62), V(0, 1, 0, 0.5), V(-0.06, 0, 1, 0.17)] };
        parts.push({ d: K.dep(car.C) - 0.01, f: () => {
          const e = BODY(car, stops4(pal.body), 0.5)(); x.save(); x.beginPath(); K.ellPath(e); x.clip();
          x.strokeStyle = 'rgba(40,24,8,0.35)'; x.lineWidth = Math.max(0.6, U * 0.03 * e.k); K.sPoly(car, [[0.85, 0], [0.2, 0], [-0.4, 0.08]]); x.stroke(); K.sPoly(car, [[0.2, 0], [-0.5, -0.4]]); x.stroke(); K.sPoly(car, [[0.2, 0], [-0.5, 0.4]]); x.stroke();
          x.restore();
          [1, -1].forEach((sd) => { const p = K.onS(car, 0.45, sd * 0.09, 1.05), R = Math.max(0.7, U * 0.055 * p[3]); x.fillStyle = '#0a0705'; x.beginPath(); x.arc(p[0], p[1], R, 0, TAU); x.fill(); x.fillStyle = 'rgba(255,255,255,0.7)'; x.beginPath(); x.arc(p[0] - R * 0.3, p[1] - R * 0.35, R * 0.35, 0, TAU); x.fill(); });
          [1, -1].forEach((sd) => [0, 1, 2].forEach((i) => { const p = K.onS(car, 0.86 - i * 0.05, sd * (0.42 + i * 0.07)); x.fillStyle = '#120a05'; x.beginPath(); x.arc(p[0], p[1], Math.max(0.5, U * 0.025 * p[3]), 0, TAU); x.fill(); }));
        } });
        shadow.push(car);
        for (let i = 0; i < 7; i++) {
          const u = 0.36 - i * 0.3, hw = 0.52 + 0.08 * Math.sin((Math.PI * (i + 1)) / 8) - (i > 4 ? (i - 4) * 0.07 : 0), T = { C: W(u, 0, 0.4 - i * 0.008), A: [V(1, 0, 0.08, 0.25), V(0, 1, 0, hw), V(-0.08, 0, 1, 0.12)] };
          parts.push({ d: K.dep(T.C), f: () => {
            const e = K.blob(T, stops4(pal.body), 0.35 * (1 - uvAmt * 0.6));
            x.save(); x.beginPath(); K.ellPath(e); x.clip(); x.strokeStyle = 'rgba(40,24,8,0.4)'; x.lineWidth = Math.max(0.6, U * 0.035 * e.k);
            K.sPoly(T, [[-0.62, -0.92], [-0.78, 0], [-0.62, 0.92]]); x.stroke(); x.lineWidth = Math.max(0.5, U * 0.02 * e.k); x.strokeStyle = 'rgba(40,24,8,0.25)'; K.sPoly(T, [[0.5, 0], [-0.6, 0]]); x.stroke(); x.restore();
          } });
          shadow.push(T);
        }
        // the tail: a chain of segments in a plane that turns toward whatever it is aiming at
        const ps = sc.psi, hd = [-Math.cos(ps), -Math.sin(ps), 0], dirB = (phi) => [hd[0] * Math.cos(phi), hd[1] * Math.cos(phi), Math.sin(phi)];
        const st = sc.st, ang = sc.curl.map((c, i) => lerp(c, SC_JAB[i], st));
        let pb = [-1.72, 0, 0.45]; const tp = [W(...pb)];
        ang.forEach((phi, i) => { const d = dirB(phi); pb = [pb[0] + d[0] * SC_TAIL[i], pb[1] + d[1] * SC_TAIL[i], pb[2] + d[2] * SC_TAIL[i]]; tp.push(W(...pb)); });
        for (let i = 0; i < 5; i++) { const Eo = segE(tp[i], tp[i + 1], SC_TR[i] * U, SC_TR[i] * 0.92 * U); parts.push({ d: K.dep(Eo.C), f: () => { const e = K.blob(Eo, stops4(pal.body), 0.45 * (1 - uvAmt * 0.6)); x.save(); x.beginPath(); K.ellPath(e); x.clip(); x.strokeStyle = 'rgba(40,24,8,0.35)'; x.lineWidth = Math.max(0.5, U * 0.025 * e.k); [-0.35, 0.35].forEach((t) => { K.sPoly(Eo, [[-0.9, t], [0.9, t]]); x.stroke(); }); x.restore(); } }); shadow.push(Eo); }
        const lastA = ang[4] + 0.45, dT = dirB(lastA), ves = V3.add(tp[5], V3.mul(F.V(dT[0], dT[1], dT[2], 1), 0.26)), vE = segE(tp[5], V3.add(tp[5], V3.mul(F.V(dT[0], dT[1], dT[2], 1), 0.56)), 0.22 * U, 0.2 * U, 1.0);
        const ac = [V3.add(tp[5], V3.mul(F.V(dT[0], dT[1], dT[2], 1), 0.5))]; [0.9, 1.6].forEach((da, i) => { const d = dirB(lastA + da); ac.push(V3.add(ac[i], V3.mul(F.V(d[0], d[1], d[2], 1), i ? 0.17 : 0.2))); });
        parts.push({ d: K.dep(ves) - 0.02, f: () => {
          K.blob(vE, [[0, pal.claw[0]], [0.4, pal.claw[1]], [1, pal.claw[3]]], 0.6 * (1 - uvAmt * 0.6));
          const Q = ac.map(K.pr); K.limb(Q[0], Q[1], U * 0.08 * Q[0][3], U * 0.05 * Q[1][3], [pal.claw[1], pal.claw[2], pal.sting, pal.sting]); K.limb(Q[1], Q[2], U * 0.05 * Q[1][3], U * 0.012 * Q[2][3], [pal.claw[2], pal.sting, pal.sting, pal.sting]);
        } });
        shadow.push(vE);
        // claws: two-bone arms reaching for a hand position, then a heavy hand with a pincer
        [1, -1].forEach((sd) => {
          const c = sc.cl, Sh = W(1.48, sd * 0.3, 0.4), H = W(c.u, sd * c.v, c.z), arm = bkIK(Sh, H, 0.8 * U, 0.82 * U, V(0.2, sd, 0.5, 1));
          const side = V3.nrm(V(0, sd, 0, 1)), d0 = V3.nrm(V3.sub(arm[2], arm[1])), d = bkTurn(d0, V3.mul(side, -1), 0.3), hc = V3.add(arm[2], V3.mul(d, 0.4 * U));
          let sv = cross(d, up); sv = V3.len(sv) < 1e-3 ? side : V3.nrm(sv); const uv2 = cross(sv, d);
          const hand = { C: hc, A: [V3.mul(d, 0.52 * U), V3.mul(sv, 0.3 * U), V3.mul(uv2, 0.25 * U)] };
          const base = V3.add(arm[2], V3.mul(d, 0.7 * U)), fo = bkTurn(d, side, 0.06 + c.open * 0.12), fi = bkTurn(d, V3.mul(side, -1), 0.02 + c.open * 0.6);
          // each finger curves in toward the other, thick at the base
          const finger = (b0, dir, toward, L) => { const m = V3.add(b0, V3.mul(dir, L * 0.55)), d2 = bkTurn(dir, toward, 0.35); return [b0, m, V3.add(m, V3.mul(d2, L * 0.5))]; };
          const fing = [finger(V3.add(base, V3.mul(side, 0.07 * U)), fo, V3.mul(side, -1), 0.82 * U), finger(V3.add(base, V3.mul(side, -0.12 * U)), fi, side, 0.74 * U)];
          parts.push({ d: K.dep(arm[1]), f: () => { const Q = arm.map(K.pr); K.limb(Q[0], Q[1], U * 0.13 * Q[0][3], U * 0.12 * Q[1][3], pal.leg); K.limb(Q[1], Q[2], U * 0.13 * Q[1][3], U * 0.15 * Q[2][3], pal.leg); } });
          parts.push({ d: K.dep(hc), f: () => {
            fing.forEach((fg) => K.chain(fg, [0.13 * U, 0.08 * U, 0.025 * U], pal.claw));
            const e = K.blob(hand, stops4(pal.claw), 0.6 * (1 - uvAmt * 0.6));
            x.save(); x.beginPath(); K.ellPath(e); x.clip(); x.strokeStyle = 'rgba(40,24,8,0.3)'; x.lineWidth = Math.max(0.5, U * 0.025 * e.k); [-0.4, 0, 0.4].forEach((t) => { K.sPoly(hand, [[-0.9, t], [0.9, t * 0.8]]); x.stroke(); }); x.restore();
          } });
          shadow.push(hand); shadow.push({ line: arm, w: 0.25 * U }); fing.forEach((f) => shadow.push({ line: f, w: 0.14 * U }));
        });
        // eight legs, three segments each, tarsi on the sand
        sc.feet.forEach((f) => {
          const k = SC_PAIR[f.j], pts = bkLeg(W(SC_HIP[f.j][0], f.s * SC_HIP[f.j][1], 0.3), [f.p[0], f.p[1], f.z], 0.72 * k * U, 0.8 * k * U, 0.42 * k * U, 0.55);
          parts.push({ d: K.dep(pts[1]), f: () => { K.chain(pts, [0.1 * U, 0.085 * U, 0.065 * U, 0.03 * U], pal.leg, [[pal.leg[2], pal.leg[2], pal.leg[3], pal.leg[3]], 0.35]); } });
          shadow.push({ line: pts, w: 0.14 * U });
        });
        return { parts, shadow, tip: ac[2] };
      }
      const uvc = (d, u, g) => { const A = bkRgb(d), B = bkRgb(u); return '#' + [0, 1, 2].map((i) => { const n = A[i] * 0.12 + 5 * (i === 2 ? 3 : 1); return Math.round(lerp(n, B[i], g)).toString(16).padStart(2, '0'); }).join(''); };

      K.cv.c.addEventListener('pointerdown', (e) => { const r = K.cv.c.getBoundingClientRect(), [X, Y] = K.world(e.clientX - r.left, e.clientY - r.top); const U = K.S, fx = sc.x + Math.cos(sc.a) * 1.9 * U, fy = sc.y + Math.sin(sc.a) * 1.9 * U; if (Math.hypot(X - fx, Y - fy) > 3.4 * U) tapAt(X, Y); });
      const LABEL = { pause: 'still', walk: 'wandering', alert: 'claws up', strike: 'stinging', back: 'backing off', tap: 'feeling a tap · investigating' };
      let autoT = 4;
      const L1 = loop((dt, now) => {
        dt = Math.min(dt, 1 / 30); if (!(dt > 0)) return; K.Tk.decay(dt);
        K.sync();
        const cur = K.cursor();
        if (K.idle.idle() && !sc.tap && sc.mode !== 'strike') { autoT -= dt; if (autoT <= 0) { tapAt(...K.randPt(0.8)); autoT = rand(6, 10); } }
        think(dt, cur); move(dt);
        bkGait(sc, sc.feet, dt, { S: K.S, dur: 0.2 / Math.sqrt(P.speed), durK: 0.01, lead: 0.5, lift: 0.3, thr: [0.6, 0.3], rest });
        uvAmt += ((P.uv ? 1 : 0) - uvAmt) * Math.min(1, dt * 4);
        // the torch follows the pointer; left alone it drifts around the scorpion
        const tg = cur ? [cur.X, cur.Y] : [sc.x + Math.cos(now * 0.5) * 2.5 * K.S, sc.y + Math.sin(now * 0.7) * 2 * K.S];
        torchV = [torchV[0] + (tg[0] - torch[0]) * dt * 30 - torchV[0] * dt * 9, torchV[1] + (tg[1] - torch[1]) * dt * 30 - torchV[1] * dt * 9]; torch = [torch[0] + torchV[0] * dt, torch[1] + torchV[1] * dt];
        const gRel = 0.3 + 0.7 * Math.exp(-((torch[0] - sc.x) ** 2 + (torch[1] - sc.y) ** 2) / (16 * K.S * K.S));
        if (uvAmt > 0.01) { const m = (k) => SC_DAY[k].map((c, i) => mixHex(c, uvc(c, SC_UV[k][i], gRel), uvAmt)); pal = { body: m('body'), leg: m('leg'), claw: m('claw'), sting: mixHex(SC_DAY.sting, uvc(SC_DAY.sting, SC_UV.sting, gRel), uvAmt) }; } else pal = SC_DAY;
        const G = pose(now);

        K.drawFloor();
        if (uvAmt > 0.01) {
          x.fillStyle = `rgba(6,5,22,${0.9 * uvAmt})`; x.fillRect(0, 0, K.w, K.h);
          const p = cam.pr(torch[0], torch[1], 0), R = 4.5 * K.S * p[3]; x.save(); x.translate(p[0], p[1]); x.scale(1, Math.max(0.35, cam.sp)); x.globalCompositeOperation = 'lighter';
          const g = x.createRadialGradient(0, 0, 0, 0, 0, R); g.addColorStop(0, `rgba(80,40,190,${0.4 * uvAmt})`); g.addColorStop(0.5, `rgba(50,20,140,${0.2 * uvAmt})`); g.addColorStop(1, 'rgba(30,10,90,0)'); x.fillStyle = g; x.beginPath(); x.arc(0, 0, R, 0, TAU); x.fill(); x.restore();
        }
        K.shadowBegin(); const shx = K.shx;
        G.shadow.forEach((q) => { if (q.line) K.shLine(q.line, q.w); else K.shEll(q); });
        K.shadowEnd(0.45 * (1 - uvAmt * 0.7));
        K.ao([sc.x + Math.cos(sc.a) * -0.2 * K.S, sc.y + Math.sin(sc.a) * -0.2 * K.S], 2 * K.S, 1.1 * K.S, 0.28 * (1 - uvAmt * 0.8), sc.a);
        void shx;
        sc.feet.forEach((f) => { if (f.z < 0.02 * K.S) K.contact([f.p[0], f.p[1]], 0.07 * K.S, 0.3 * (1 - uvAmt)); });
        if (sc.tap && sc.tap.t < 1.2) { const p = cam.pr(sc.tap.x, sc.tap.y, 0), k = sc.tap.t / 1.2; for (let i = 0; i < 3; i++) { const r = (k * 3 + i * 0.6) % 3 / 3; x.strokeStyle = uvAmt > 0.5 ? `rgba(200,180,255,${(1 - r) * 0.5})` : `rgba(90,64,30,${(1 - r) * 0.5})`; x.lineWidth = 1; x.beginPath(); x.ellipse(p[0], p[1], r * 2 * K.S * p[3], r * 2 * K.S * p[3] * Math.max(0.3, cam.sp), 0, 0, TAU); x.stroke(); } }
        G.parts.sort((a, b) => b.d - a.d).forEach((q) => q.f());
        if (uvAmt > 0.05) {
          // bloom: the frame drawn tiny, then stretched back over itself, so the glow bleeds
          bl.width = Math.ceil(K.w / 8); bl.height = Math.ceil(K.h / 8); blx.drawImage(K.cv.c, 0, 0, bl.width, bl.height);
          x.save(); x.globalCompositeOperation = 'lighter'; x.globalAlpha = 0.7 * uvAmt; x.imageSmoothingEnabled = true; x.drawImage(bl, 0, 0, K.w, K.h); x.restore();
        }
        if (!uvAmt || uvAmt < 0.5) K.ring(cur);
        const label = LABEL[sc.mode] || '';
        K.label(label, uvAmt > 0.5 ? 'rgba(200,190,255,0.8)' : 'rgba(60,40,18,0.78)');
        K.read(api, { scorpion: label, stings: String(sc.strikes), taps: String(sc.taps), light: uvAmt > 0.5 ? 'ultraviolet' : 'daylight' });
      });
      const mixHex = (a, b, t) => { const A = bkRgb(a), B = bkRgb(b); return '#' + [0, 1, 2].map((i) => Math.round(lerp(A[i], B[i], t)).toString(16).padStart(2, '0')).join(''); };
      return { start() { L1.start(); }, stop() { L1.stop(); }, act(k) { if (k === 'tap') tapAt(...K.randPt(0.8)); } };
    },
  });

  /* ───────── Praying mantis: patience, then the fastest strike on the page ───────── */
  const MA_BODY = [[0, '#e6f2a8'], [0.35, '#a9cc5e'], [0.8, '#628a2c'], [1, '#334d14']], MA_LEG = ['#e6f4ae', '#acd064', '#6a9232', '#3a561a'];
  const MA_POSE = { // raptorial foreleg angles in the body's vertical plane (coxa, femur, tibia) and how far they spread
    pray: [-1.25, 0.95, -2.55, 0], strike: [-0.15, 0.2, -0.05, 0.05], hold: [-0.7, 1.25, -2.3, 0], threat: [0.35, 1.5, -0.9, 0.55],
  };
  const FLOOR_LEAF = {
    cell: 70, glow: 0.3, vig: 0.38,
    base(X, Y, c) {
      // one big leaf: a pale midrib running across, side veins leaving it at an angle, fine cells between
      const ca = 0.94, sa = 0.34, al = X * ca + Y * sa, d = -X * sa + Y * ca + 40, ad = Math.abs(d);
      const n = 0.55 * spNoise(X * 0.012, Y * 0.012) + 0.45 * spNoise(X * 0.06 + 3, Y * 0.06);
      const vein = Math.abs(Math.sin((al - ad * 0.9) * 0.035 + spNoise(al * 0.004, ad * 0.004) * 1.5)), v1 = Math.pow(Math.max(0, vein - 0.93) / 0.07, 1.5);
      const cellN = spNoise(X * 0.22, Y * 0.22), mid = Math.max(0, 1 - ad / 9), midE = Math.max(0, 1 - Math.abs(ad - 10) / 3);
      let r = 46 + n * 30 + cellN * 7, g = 88 + n * 36 + cellN * 8, b = 38 + n * 18;
      r += v1 * 26; g += v1 * 28; b += v1 * 14; r = lerp(r, 140, mid * 0.85); g = lerp(g, 168, mid * 0.85); b = lerp(b, 90, mid * 0.85); r -= midE * 18; g -= midE * 16; b -= midE * 8;
      c[0] = r; c[1] = g; c[2] = b;
    },
    scatter(g, r, X0, Y0, C, cam, w, h) {
      // dew drops and specks on the leaf's surface
      for (let m = 0; m < 3; m++) {
        const X = X0 + r() * C, Y = Y0 + r() * C, big = r(), p = cam.pr(X, Y, 0); if (p[0] < -10 || p[0] > w + 10 || p[1] < -10 || p[1] > h + 10) continue;
        if (big > 0.8) { const rx = (1.2 + r() * 2.4) * p[3], ry = rx * (0.4 + 0.6 * cam.sp); g.fillStyle = 'rgba(20,40,10,0.25)'; g.beginPath(); g.ellipse(p[0] + rx * 0.3, p[1] + ry * 0.6, rx, ry, 0, 0, TAU); g.fill(); const gr = g.createRadialGradient(p[0] - rx * 0.3, p[1] - ry * 0.3, 0, p[0], p[1], rx); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.3, 'rgba(200,230,170,0.35)'); gr.addColorStop(1, 'rgba(120,170,80,0.25)'); g.fillStyle = gr; g.beginPath(); g.ellipse(p[0], p[1], rx, ry, 0, 0, TAU); g.fill(); }
        else { g.fillStyle = `rgba(${r() > 0.5 ? '40,60,20' : '200,220,150'},0.35)`; g.fillRect(p[0], p[1], 1, 1); }
      }
    },
  };

  add({
    section: SEC2,
    name: 'Praying mantis',
    desc: 'A green mantis on a leaf, swaying like a leaf in the breeze. Its head turns to follow you and any fly nearby. Click to release a fly: it creeps closer, rocking, then strikes faster than you can see and eats. Rush at it and it rears up with wings spread.',
    stack: 'Canvas 2D · 3D perspective camera · raptorial foreleg poses · head tracking · four-legged gait',
    thought: [
      ['Idea', 'A mantis is stillness and then violence. It sways to look like a leaf, turns its head to watch you (it is one of the few insects that can), creeps up with a rocking walk and then strikes in a few hundredths of a second. The whole card is that rhythm.'],
      ['How', 'The forelegs are not IK: they blend between hand-made poses (praying, striking, holding, threatening), each a set of angles for the coxa, the spiny femur and the folding tibia. A strike snaps to the extended pose in 70 ms and back. The head is a wide triangle with two big compound eyes that turns toward its target, and the four walking legs step in diagonal pairs while the body rocks side to side over planted feet.'],
      ['Detail', 'Each eye has a dark spot that seems to follow you: real mantis eyes do this, because you only see down the facets that point straight at you. Here the spot sits on the part of the eye facing the camera. A fly in reach is caught about four times in five, held to the jaws and eaten. Rush at it and it rears, spreads its wings and raises its forelegs, a bluff called a deimatic display.'],
    ],
    controls: [
      { type: 'range', key: 'size', label: 'Size', min: 0.6, max: 1.4, step: 0.05, value: 1, unit: '×' },
      { type: 'range', key: 'sway', label: 'Sway', min: 0, max: 1, step: 0.05, value: 0.6 },
      { type: 'range', key: 'tilt', label: 'Camera tilt', min: 25, max: 90, step: 1, value: 42, unit: '°' },
      { type: 'toggle', key: 'auto', label: 'Release flies on its own', value: true },
      { type: 'button', key: 'fly', label: 'Release a fly' },
    ],
    build(s, P, api) {
      const K = bugScene(s, P, { unit: [0.062, 13, 30], tilt: 42, margin: [4, 2.6, 4.5], floor: FLOOR_LEAF, shadow: '#16240a' });
      const x = K.x, cam = K.cam;
      const m = { x: 0, y: 0, a: Math.PI * 0.6, v: 0, w: 0, wantA: Math.PI * 0.6, wantV: 0, mode: 'wait', t: 1, lastG: 0, feet: [], fl: MA_POSE.pray.slice(), stT: 0, hy: 0, hp: 0, pitch: 0, wing: 0, prey: null, eatT: 0, caught: 0, missed: 0, cool: 0, sub: 0, subT: 0, sway: 0 };
      const LEGS = [{ j: 0, hip: [0.22, 0.17], rest: [0.95, 1.55], l: [1.0, 1.0, 0.38] }, { j: 1, hip: [-0.05, 0.2], rest: [-1.25, 1.65], l: [1.2, 1.2, 0.45] }];
      [1, -1].forEach((sd) => LEGS.forEach((L) => m.feet.push({ s: sd, j: L.j, L, g: (L.j + (sd > 0 ? 0 : 1)) % 2, p: [0, 0], z: 0, from: [0, 0], t: 1, lift: 0, d: L.j * 0.12 })));
      const rest = (f, lead, turn) => { const U = K.S, an = m.a + (turn || 0), ca = Math.cos(an), sa = Math.sin(an), u = f.L.rest[0] * U + lead, v = f.s * f.L.rest[1] * U; return [m.x + ca * u - sa * v, m.y + sa * u + ca * v]; };
      const flies = bkFlies(K, { scale: 0.75, max: 3, avoid: (X, Y) => Math.hypot(X - m.x, Y - m.y) > 3 * K.S, scare: (f, dt) => m.mode === 'stalk' && m.v > 2 * K.S && Math.hypot(f.x - m.x, f.y - m.y) < 4 * K.S && Math.random() < dt * 0.5 });
      K.cv.onresize(); m.feet.forEach((f) => (f.p = rest(f, 0)));

      // where the forelegs can reach: a point in front of the head
      const reachPt = () => { const U = K.S, ca = Math.cos(m.a), sa = Math.sin(m.a); return [m.x + ca * 2.9 * U, m.y + sa * 2.9 * U]; };
      function target() {
        let best = null, bd = 1e9;
        flies.list.forEach((f) => { if (f.st === 'held') return; const d = Math.hypot(f.x - m.x, f.y - m.y); if (d < bd) { bd = d; best = f; } });
        return best;
      }
      function think(dt, cur, now) {
        const U = K.S; m.t -= dt; m.cool -= dt;
        const tg = target(), rp = reachPt();
        let pose = MA_POSE.pray, pitchT = 0, wingT = 0, look = null;
        let cd = 1e9, closing = 0;
        if (cur) { const dx = m.x - cur.X, dy = m.y - cur.Y; cd = Math.hypot(dx, dy) / U; closing = (cur.vX * dx + cur.vY * dy) / Math.max(1, cd * U) / U; look = [cur.X, cur.Y, 0]; }
        if (tg && (!cur || Math.hypot(tg.x - m.x, tg.y - m.y) < cd * U)) look = [tg.x, tg.y, tg.st === 'air' ? tg.z : 0.1 * U];
        if (m.mode !== 'strike' && m.mode !== 'eat' && m.mode !== 'threat' && cur && m.cool <= 0 && ((closing > 6 && cd < 5) || cd < 1.8)) { m.mode = 'threat'; m.t = 1.8; }
        if (m.mode === 'threat') { pose = MA_POSE.threat; pitchT = 0.32; wingT = 1; m.wantV = 0; if (cur) m.wantA = Math.atan2(cur.Y - m.y, cur.X - m.x); if (m.t <= 0) { m.mode = 'wait'; m.t = 1; m.cool = 2.5; } }
        else if (m.mode === 'strike') {
          m.stT += dt; const T = m.stT, k = T < 0.07 ? E.out3(T / 0.07) : T < 0.12 ? 1 : Math.max(0, 1 - (T - 0.12) / 0.25);
          pose = MA_POSE.strike.map((v, i) => lerp(m.prey ? MA_POSE.hold[i] : MA_POSE.pray[i], v, k));
          if (T >= 0.1 && !m.hit) {
            m.hit = true; const f = tg, d = f ? Math.hypot(f.x - rp[0], f.y - rp[1]) : 1e9;
            if (f && d < 1.15 * U && (f.st !== 'air' || f.z < 2 * U) && Math.random() < 0.82) { m.prey = f; f.st = 'held'; m.caught++; } else { m.missed++; if (f && f.st === 'ground') flies.takeoff(f); }
          }
          if (T > 0.4) { m.mode = m.prey ? 'eat' : 'wait'; m.eatT = 0; m.t = rand(0.6, 1.2); }
        } else if (m.mode === 'eat') {
          pose = MA_POSE.hold; m.eatT += dt; m.wantV = 0;
          if (m.eatT > 5) { flies.list.splice(flies.list.indexOf(m.prey), 1); m.prey = null; m.mode = 'wait'; m.t = rand(1, 2); }
        } else {
          // wait and sway; creep toward a landed fly in short rocking bursts; strike when it is in reach
          if (tg) {
            const d = Math.hypot(tg.x - rp[0], tg.y - rp[1]) / U, want = Math.atan2(tg.y - m.y, tg.x - m.x);
            m.wantA = want;
            if (d < 1.0 && Math.abs(wrapA(want - m.a)) < 0.35 && (tg.st === 'ground' || tg.z < 1.8 * U)) { m.mode = 'strike'; m.stT = 0; m.hit = false; }
            else if (tg.st === 'ground' && d > 0.8) { m.mode = 'stalk'; m.subT -= dt; if (m.subT <= 0) { m.sub = 1 - m.sub; m.subT = m.sub ? rand(0.5, 1.1) : rand(0.4, 1.4); } m.wantV = m.sub && Math.abs(wrapA(want - m.a)) < 0.4 ? Math.min(1.4, d) * U : 0; }
            else { m.mode = 'wait'; m.wantV = 0; }
          } else { m.mode = 'wait'; m.wantV = 0; if (m.t <= 0) { m.wantA = m.a + rand(-0.8, 0.8); m.t = rand(2, 5); } }
        }
        const k = Math.min(1, dt * (m.mode === 'strike' ? 60 : 7)); for (let i = 0; i < 4; i++) m.fl[i] += (pose[i] - m.fl[i]) * k;
        m.pitch += (pitchT - m.pitch) * Math.min(1, dt * 6); m.wing += (wingT - m.wing) * Math.min(1, dt * (wingT ? 9 : 4));
        // the head turns toward whatever it is watching
        if (look) { const rel = wrapA(Math.atan2(look[1] - m.y, look[0] - m.x) - m.a), dd = Math.hypot(look[0] - m.x, look[1] - m.y); m.hy += (clamp(rel, -1.3, 1.3) - m.hy) * Math.min(1, dt * 8); m.hp += (clamp(Math.atan2(look[2] - 1.5 * U, dd) * 0.8, -0.6, 0.4) - m.hp) * Math.min(1, dt * 8); }
        else { m.hy += (Math.sin(now * 0.4) * 0.3 - m.hy) * Math.min(1, dt * 2); m.hp += (-0.2 - m.hp) * Math.min(1, dt * 2); }
        m.sway = (m.mode === 'wait' || m.mode === 'stalk') ? Math.sin(now * (m.mode === 'stalk' ? 4.2 : 1.8)) * P.sway * (m.mode === 'stalk' ? 0.2 : 0.14) : m.sway * Math.exp(-dt * 6);
      }
      function move(dt) {
        const U = K.S, da = wrapA(m.wantA - m.a), turn = clamp(da, -1.6 * dt, 1.6 * dt); m.a = wrapA(m.a + (m.mode === 'strike' || m.mode === 'eat' ? 0 : turn)); m.w = turn / dt;
        const wv = Math.abs(da) > 0.5 ? 0 : m.wantV; m.v += (wv - m.v) * Math.min(1, dt * 5); m.x += Math.cos(m.a) * m.v * dt; m.y += Math.sin(m.a) * m.v * dt; K.clampB(m, U);
      }

      const camV = () => [0, -cam.cp, cam.sp];
      const facing = (Eo, mm) => { const vc = camV(); let p = Eo.C.slice(); Eo.A.forEach((a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1, d = ((a[0] * vc[0] + a[1] * vc[1] + a[2] * vc[2]) / l) * mm; p = [p[0] + a[0] * d, p[1] + a[1] * d, p[2] + a[2] * d]; }); return cam.pr(p[0], p[1], p[2]); };
      function pose() {
        const U = K.S, b = { x: m.x - Math.sin(m.a) * m.sway * U, y: m.y + Math.cos(m.a) * m.sway * U, a: m.a, zc: 0.5 }, F = bkFrame(b, U, -m.sway * 0.25, m.pitch), W = F.W, V = F.V, parts = [], shadow = [];
        const seg = (a, c, r) => { const d = V3.sub(c, a), dir = V3.nrm(d); let sv = [-dir[1], dir[0], 0]; sv = V3.len(sv) < 1e-3 ? [1, 0, 0] : V3.nrm(sv); const uv = [dir[1] * sv[2] - dir[2] * sv[1], dir[2] * sv[0] - dir[0] * sv[2], dir[0] * sv[1] - dir[1] * sv[0]]; return { C: V3.mul(V3.add(a, c), 0.5), A: [V3.mul(d, 0.55), V3.mul(sv, r * U), V3.mul(uv, r * U)] }; };
        // abdomen under folded wings, thorax, a long neck (prothorax) up to the head
        const ab = { C: W(-1.35, 0, 0.6), A: [V(1, 0, 0.1, 1.25), V(0, 1, 0, 0.36), V(-0.1, 0, 1, 0.28)] };
        const th = { C: W(0.1, 0, 0.62), A: [V(1, 0, 0.2, 0.38), V(0, 1, 0, 0.24), V(-0.2, 0, 1, 0.22)] };
        const n0 = W(0.3, 0, 0.66), n1 = W(1.55, 0, 1.38), nk = seg(n0, n1, 0.12);
        parts.push({ d: K.dep(ab.C), f: () => { const e = K.blob(ab, MA_BODY, 0.25); x.save(); x.beginPath(); K.ellPath(e); x.clip(); x.strokeStyle = 'rgba(30,50,10,0.3)'; x.lineWidth = Math.max(0.6, U * 0.03 * e.k); for (let i = 0; i < 7; i++) { const s2 = 0.7 - i * 0.22; K.sPoly(ab, [[s2, -0.9], [s2 - 0.06, 0], [s2, 0.9]]); x.stroke(); } x.restore(); } });
        shadow.push(ab, th, nk);
        // folded wings: two long leaves over the abdomen; in a threat they lift and fan out, hind wings showing
        const wl = m.wing;
        if (wl > 0.02) [1, -1].forEach((sd) => {
          const root = W(-0.05, sd * 0.12, 0.85), pts = [root]; for (let i = 0; i <= 8; i++) { const an = lerp(-2.7, -1.1, i / 8), r = 2.0 * wl; pts.push(W(-0.05 + Math.cos(an) * r * 0.7, sd * (0.12 + Math.abs(Math.sin(an)) * r * 0.75), 0.85 + (1 - i / 8) * 0.9 * wl + i / 8 * 0.5 * wl)); }
          parts.push({ d: K.dep(W(-0.9, sd * 1.0 * wl, 1.2)) - 5, f: () => { const Q = pts.map(K.pr); x.fillStyle = `rgba(160,190,110,${0.45 * wl})`; x.strokeStyle = `rgba(60,80,30,${0.5 * wl})`; x.lineWidth = 0.7; x.beginPath(); Q.forEach((q, i) => (i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1]))); x.closePath(); x.fill(); x.beginPath(); for (let i = 1; i < Q.length; i++) { x.moveTo(Q[0][0], Q[0][1]); x.lineTo(Q[i][0], Q[i][1]); } x.stroke(); } });
        });
        [1, -1].forEach((sd) => {
          const lift = wl * 0.9, wg = { C: W(-1.2 + lift * 0.3, sd * (0.13 + lift * 0.5), 0.86 + lift * 0.5), A: [V(1, sd * lift * 0.5, lift * 0.6, 1.2), V(-sd * lift * 0.4, 1, 0, 0.3), V(0, 0, 1, 0.045)] };
          parts.push({ d: K.dep(ab.C) - 2 - (sd > 0 ? 0.5 : 0), f: () => {
            const e = K.blob(wg, [[0, '#c4dc8c'], [0.4, '#8db04c'], [0.9, '#557a2a'], [1, '#3a5a1a']], 0.3);
            x.save(); x.beginPath(); K.ellPath(e); x.clip(); x.strokeStyle = 'rgba(40,64,16,0.4)'; x.lineWidth = Math.max(0.5, U * 0.02 * e.k); K.sPoly(wg, [[0.95, 0.1], [0, 0.2], [-0.95, 0.15]]); x.stroke();
            x.strokeStyle = 'rgba(230,245,190,0.25)'; for (let i = 0; i < 6; i++) { const s2 = 0.75 - i * 0.28; K.sPoly(wg, [[s2, 0.2], [s2 - 0.2, 0.85]]); x.stroke(); K.sPoly(wg, [[s2, 0.2], [s2 - 0.15, -0.6]]); x.stroke(); } x.restore();
          } });
        });
        parts.push({ d: K.dep(th.C), f: () => K.blob(th, MA_BODY, 0.3) });
        parts.push({ d: K.dep(nk.C), f: () => K.blob(nk, MA_BODY, 0.35) });
        // the head: wide and triangular, two big eyes at its corners, antennae and jaws
        const hy = m.hy, hp = m.hp, fwd = [Math.cos(hy) * Math.cos(hp), Math.sin(hy) * Math.cos(hp), Math.sin(hp)], side = [-Math.sin(hy), Math.cos(hy), 0], upv = [-Math.cos(hy) * Math.sin(hp), -Math.sin(hy) * Math.sin(hp), Math.cos(hp)];
        const H = (f, sv, u) => W(1.72 + fwd[0] * f + side[0] * sv + upv[0] * u, fwd[1] * f + side[1] * sv + upv[1] * u, 1.5 + fwd[2] * f + side[2] * sv + upv[2] * u);
        const Hv = (a, len) => V(a[0], a[1], a[2], len);
        const head = { C: H(0, 0, 0), A: [Hv(fwd, 0.16), Hv(side, 0.36), Hv(upv, 0.26)] };
        const jaw = { C: H(0.06, 0, -0.26), A: [Hv(fwd, 0.1), Hv(side, 0.12), Hv(upv, 0.12)] };
        const eyes = [1, -1].map((sd) => ({ C: H(0.02, sd * 0.36, 0.1), A: [Hv(fwd, 0.15), Hv(side, 0.13), Hv(upv, 0.17)] }));
        const ants = [1, -1].map((sd) => [H(0.1, sd * 0.07, 0.2), H(0.7, sd * 0.3, 0.6), H(1.3, sd * 0.62, 0.75), H(1.8, sd * 0.95, 0.65)]);
        parts.push({ d: K.dep(head.C) - 3, f: () => {
          K.blob(jaw, MA_BODY, 0.2);
          K.blob(head, MA_BODY, 0.35);
          eyes.forEach((ey) => { const e = K.blob(ey, [[0, '#eef5c4'], [0.4, '#b4cc6c'], [1, '#56702a']], 0.7); const p = facing(ey, 0.9); x.fillStyle = 'rgba(20,24,10,0.85)'; x.beginPath(); x.ellipse(p[0], p[1], Math.max(0.6, e.rx * 0.18), Math.max(0.6, e.ry * 0.22), e.rot, 0, TAU); x.fill(); });
          ants.forEach((an) => K.line(an, 0.025 * U, 'rgba(70,90,40,0.85)'));
          if (m.prey && m.mode === 'eat') { const jp = K.pr(jaw.C), ch = Math.sin(performance.now() / 70) * 0.8; x.strokeStyle = '#3a5018'; x.lineWidth = 1; x.beginPath(); x.moveTo(jp[0] - 2, jp[1] + 1 + ch); x.lineTo(jp[0] + 2, jp[1] + 1 - ch); x.stroke(); }
        } });
        shadow.push(head);
        // raptorial forelegs: angle blends between poses; spines along femur and tibia
        const fl = m.fl, dirP = (a, sd, sp) => [Math.cos(a), sd * sp, Math.sin(a)];
        const fore = [1, -1].map((sd) => {
          const sp = fl[3], p0 = [1.45, sd * 0.12, 1.22], c1 = V3.add(p0, V3.mul(V3.nrm(dirP(fl[0], sd, 0.15 + sp)), 0.55)), f1 = V3.add(c1, V3.mul(V3.nrm(dirP(fl[1], sd, 0.08 + sp * 0.6)), 0.85)), t1 = V3.add(f1, V3.mul(V3.nrm(dirP(fl[2], sd, 0.04)), 0.62)), ta = V3.add(t1, V3.mul(V3.nrm(dirP(fl[2] - 0.9, sd, 0.1)), 0.18));
          return [p0, c1, f1, t1, ta].map((q) => W(...q));
        });
        fore.forEach((pts, i) => {
          const sd = i ? -1 : 1;
          parts.push({ d: K.dep(pts[1]) - (sd > 0 ? 0.3 : 0) - 4, f: () => {
            const Q = K.chain(pts, [0.09 * U, 0.08 * U, 0.1 * U, 0.05 * U, 0.025 * U], MA_LEG);
            x.strokeStyle = 'rgba(40,60,16,0.85)'; x.lineWidth = Math.max(0.5, U * 0.018); x.beginPath();
            [[1, 6, 0.12], [2, 5, 0.08]].forEach(([s0, n, ln]) => { const a = Q[s0], c = Q[s0 + 1], dx = c[0] - a[0], dy = c[1] - a[1], l = Math.hypot(dx, dy) || 1; for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, bx = lerp(a[0], c[0], t), by = lerp(a[1], c[1], t), L = ln * U * a[3]; x.moveTo(bx, by); x.lineTo(bx + (dy / l) * L * 0.8 * (s0 === 1 ? 1 : -1) - (dx / l) * L * 0.4, by - (dx / l) * L * 0.8 * (s0 === 1 ? 1 : -1) - (dy / l) * L * 0.4); } });
            x.stroke();
          } });
          shadow.push({ line: pts, w: 0.14 * U });
        });
        if (m.prey) { const tp = V3.mul(V3.add(fore[0][3], fore[1][3]), 0.5), f = m.prey; f.x = tp[0]; f.y = tp[1]; f.z = tp[2]; f.a = m.a + m.hy + Math.PI / 2; }
        // four long walking legs
        m.feet.forEach((f) => {
          const L = f.L, pts = bkLeg(W(L.hip[0], f.s * L.hip[1], 0.52), [f.p[0], f.p[1], f.z], L.l[0] * U, L.l[1] * U, L.l[2] * U, 0.45);
          parts.push({ d: K.dep(pts[1]), f: () => K.chain(pts, [0.06 * U, 0.05 * U, 0.04 * U, 0.025 * U], MA_LEG) });
          shadow.push({ line: pts, w: 0.08 * U });
        });
        return { parts, shadow };
      }

      K.cv.c.addEventListener('pointerdown', (e) => { const r = K.cv.c.getBoundingClientRect(); flies.add(e.clientX - r.left, e.clientY - r.top); });
      const LABEL = { wait: 'waiting, swaying like a leaf', stalk: 'creeping up on a fly', strike: 'strike!', eat: 'eating', threat: 'rearing up, wings spread' };
      let autoT = 1.5;
      const L1 = loop((dt, now) => {
        dt = Math.min(dt, 1 / 30); if (!(dt > 0)) return; K.Tk.decay(dt);
        K.sync();
        const cur = K.cursor();
        if (P.auto && K.idle.idle() && !flies.list.some((f) => f.st !== 'held')) { autoT -= dt; if (autoT <= 0) { flies.add(); autoT = rand(3, 5); } }
        flies.list.forEach((f) => { if (f.st !== 'held') flies.step(f, dt, cur); });
        think(dt, cur, now); move(dt);
        bkGait(m, m.feet, dt, { S: K.S, dur: 0.32, durK: 0.02, lead: 0.4, lift: 0.4, thr: [0.45, 0.35], rest });
        const G = pose();
        K.drawFloor();
        K.shadowBegin(); G.shadow.forEach((q) => { if (q.line) K.shLine(q.line, q.w); else K.shEll(q); }); flies.list.forEach((f) => flies.shadow(f)); K.shadowEnd(0.4);
        m.feet.forEach((f) => { if (f.z < 0.02 * K.S) K.contact([f.p[0], f.p[1]], 0.06 * K.S, 0.25); });
        const acts = G.parts.slice();
        flies.list.forEach((f) => { if (f.st === 'ground') acts.push({ d: K.dep([f.x, f.y, 0]), f: () => flies.draw(f, now) }); else if (f.st === 'held') acts.push({ d: K.dep([f.x, f.y, f.z]) - 6, f: () => { x.globalAlpha = m.mode === 'eat' ? clamp(1.4 - m.eatT / 5, 0, 1) : 1; flies.draw(f, now); x.globalAlpha = 1; } }); });
        acts.sort((a, b) => b.d - a.d).forEach((q) => q.f());
        flies.list.forEach((f) => { if (f.st === 'air') flies.draw(f, now); });
        K.ring(cur);
        const label = LABEL[m.mode] || '';
        K.label(label, 'rgba(24,40,10,0.8)');
        K.read(api, { mantis: label, flies: String(flies.list.filter((f) => f.st !== 'held').length), caught: String(m.caught), missed: String(m.missed) });
      });
      return { start() { L1.start(); }, stop() { L1.stop(); }, act(k) { if (k === 'fly') flies.add(); } };
    },
  });

  /* ───────── Ghost crab: sideways on wet sand, one eye on the waves ───────── */
  const CR_HIP = [[0.36, 0.86], [0.08, 0.95], [-0.22, 0.93], [-0.48, 0.8]], CR_REST = [[1.0, 2.0], [0.28, 2.35], [-0.45, 2.28], [-1.05, 1.9]], CR_PAIR = [0.92, 1.05, 1.06, 0.94];
  const CR_SHELL = [[0, '#f6eedb'], [0.35, '#dccba5'], [0.8, '#a08a62'], [1, '#5e4e34']], CR_LEG = ['#f6ecd2', '#dccaa0', '#a89060', '#6a5634'];
  add({
    section: SEC2,
    name: 'Ghost crab',
    desc: 'A pale ghost crab on a beach, scuttling sideways and picking at the sand. Waves wash up and it runs ahead of them. Come close and it lifts its eyestalks and claws; rush at it and it bolts sideways and digs itself into the sand, eyes peeking out.',
    stack: 'Canvas 2D · 3D perspective camera · sideways gait · claw IK · procedural waves',
    thought: [
      ['Idea', 'Crabs walk sideways, which instantly reads as "crab" and gives the motion its odd charm. A ghost crab also lives with two threats at once: you, and the next wave. So it is always watching both, with eyes on stalks.'],
      ['How', 'The crab faces one way and moves along its side axis. Eight legs on each side step in alternating groups, with the resting spots for each foot shifted along the direction of travel so the leading legs reach and the trailing legs push. The squarish shell is a rounded square outline lifted off the sand and shaded like a dome; the claws are two-bone IK arms, one bigger than the other, as in real ghost crabs.'],
      ['Detail', 'Waves are a front line with a noisy edge that surges up the beach, slows, and slides back, leaving darker wet sand that dries over time and a scatter of foam. When water reaches the crab it races up the beach, or gets pushed around if it is caught. Startle it near the end of a dash and it digs in: it sinks, sand sprays out, and only its two black eyes stay above the surface until it feels safe.'],
    ],
    controls: [
      { type: 'range', key: 'size', label: 'Size', min: 0.6, max: 1.4, step: 0.05, value: 1, unit: '×' },
      { type: 'range', key: 'speed', label: 'Speed', min: 0.5, max: 1.6, step: 0.05, value: 1, unit: '×' },
      { type: 'range', key: 'tilt', label: 'Camera tilt', min: 30, max: 90, step: 1, value: 48, unit: '°' },
      { type: 'toggle', key: 'waves', label: 'Waves on their own', value: true },
      { type: 'button', key: 'wave', label: 'Send a wave' },
    ],
    build(s, P, api) {
      const floor = {
        cell: 50, glow: 0.3,
        base(X, Y, c) {
          const B = K.bounds, t = (Y - B.yMin) / Math.max(1, B.yMax - B.yMin), wet = E.smooth(clamp((t - 0.45) / 0.5, 0, 1));
          const n = 0.5 * spNoise(X * 0.01, Y * 0.01) + 0.3 * spNoise(X * 0.04 + 2, Y * 0.04) + 0.2 * spNoise(X * 0.15, Y * 0.15 + 4), sw = Math.sin((Y + spNoise(X * 0.004, 1) * 120) * 0.06) * 0.5 + 0.5;
          c[0] = lerp(208, 150, wet) + n * 26 - sw * wet * 8; c[1] = lerp(190, 132, wet) + n * 24 - sw * wet * 8; c[2] = lerp(154, 104, wet) + n * 20 - sw * wet * 6;
        },
        scatter(g, r, X0, Y0, C, cam, w, h) {
          const n = 18 + Math.floor(r() * 10);
          for (let m = 0; m < n; m++) {
            const X = X0 + r() * C, Y = Y0 + r() * C, big = r(), p = cam.pr(X, Y, 0); if (p[0] < -10 || p[0] > w + 10 || p[1] < -10 || p[1] > h + 10) continue;
            if (big > 0.985) { const rx = (1.5 + r() * 2.5) * p[3], ry = rx * (0.4 + 0.6 * cam.sp), an = r() * TAU; g.fillStyle = 'rgba(60,44,24,0.25)'; g.beginPath(); g.ellipse(p[0] + 1, p[1] + 1, rx, ry, an, 0, TAU); g.fill(); g.fillStyle = r() > 0.5 ? '#efe4d2' : '#d9c2a8'; g.beginPath(); g.ellipse(p[0], p[1], rx, ry * 0.8, an, 0, TAU); g.fill(); g.strokeStyle = 'rgba(150,120,90,0.5)'; g.lineWidth = 0.6; for (let k = 1; k < 3; k++) { g.beginPath(); g.ellipse(p[0], p[1], rx * k / 3, ry * 0.8 * k / 3, an, 0, Math.PI); g.stroke(); } continue; }
            if (big > 0.975) { const rx = (0.8 + r()) * p[3]; g.fillStyle = 'rgba(40,28,14,0.45)'; g.beginPath(); g.ellipse(p[0], p[1], rx, rx * (0.4 + 0.6 * cam.sp), 0, 0, TAU); g.fill(); continue; }
            const tone = r(), cR = tone < 0.5 ? 130 + tone * 100 : 190 + tone * 50; g.fillStyle = `rgba(${cR | 0},${(cR - 14) | 0},${(cR - 36) | 0},0.55)`; g.fillRect(p[0], p[1], 0.9, 0.9);
          }
        },
      };
      const K = bugScene(s, P, { unit: [0.068, 14, 32], tilt: 48, margin: [3, 3, 4], floor });
      const x = K.x, cam = K.cam;
      const c = { x: 0, y: 0, a: Math.PI / 2, v: 0, w: 0, wantA: Math.PI / 2, wantV: 0, mode: 'pause', t: 1, lastG: 0, feet: [], eye: 1, claw: 0, pick: 0, pickT: 0, z: 0, dig: 0, hideT: 0, flees: 0, digs: 0, wet: 0 };
      [1, -1].forEach((sd) => { for (let j = 0; j < 4; j++) c.feet.push({ s: sd, j, g: (j + (sd > 0 ? 0 : 1)) % 2, p: [0, 0], z: 0, from: [0, 0], t: 1, lift: 0, d: j * 0.03 }); });
      const rest = (f, lead, turn) => { const U = K.S, an = c.a + (turn || 0), ca = Math.cos(an), sa = Math.sin(an), u = CR_REST[f.j][0] * U, v = f.s * CR_REST[f.j][1] * U + lead; return [c.x + ca * u - sa * v, c.y + sa * u + ca * v]; };
      // the sea: one wave at a time surges up the beach and slides back
      const wave = { on: false, t: 0, reach: 0, up: 2.6, back: 3.4, seed: 0 }; let wetY = 1e9, foam = [], waveT = 3;
      const yTop = () => K.bounds.yMax + 4 * K.S;
      const frontY = (X, now) => {
        if (!wave.on) return yTop() + 10 * K.S;
        const T = wave.t, top = yTop(), k = T < wave.up ? E.out3(T / wave.up) : T < wave.up + 0.3 ? 1 : 1 - E.io3(Math.min(1, (T - wave.up - 0.3) / wave.back));
        return lerp(top, wave.reach, k) + (spNoise(X * 0.012 + wave.seed, now * 0.15) - 0.5) * 3 * K.S * (0.4 + 0.6 * k);
      };
      function sendWave() { if (wave.on && wave.t < wave.up) return; const B = K.bounds; wave.on = true; wave.t = 0; wave.reach = lerp(B.yMin, B.yMax, rand(0.15, 0.6)); wave.seed = rand(0, 100); waveT = rand(7, 11); }
      K.cv.onresize(); c.y = lerp(K.bounds.yMin, K.bounds.yMax, 0.35); c.feet.forEach((f) => (f.p = rest(f, 0)));

      // pick a heading that lets it run sideways toward dir, turning as little as possible
      const sideTo = (dir) => { const a1 = dir - Math.PI / 2, a2 = dir + Math.PI / 2; return Math.abs(wrapA(a1 - c.a)) < Math.abs(wrapA(a2 - c.a)) ? [a1, 1] : [a2, -1]; };
      function think(dt, cur, now) {
        const U = K.S, spd = P.speed; c.t -= dt;
        let cd = 1e9, toCur = 0, closing = 0;
        if (cur) { const dx = c.x - cur.X, dy = c.y - cur.Y; cd = Math.hypot(dx, dy) / U; toCur = Math.atan2(-dy, -dx); closing = (cur.vX * dx + cur.vY * dy) / Math.max(1, cd * U) / U; }
        const fy = frontY(c.x, now), water = wave.on && fy < c.y + 3.5 * U && c.mode !== 'hide' && c.mode !== 'dig';
        c.wet = wave.on && fy < c.y ? 1 : 0;
        let eyeT = 0.8, clawT = 0;
        if (c.mode === 'dig') {
          c.dig = Math.min(1, c.dig + dt / 1.1); c.wantV = 0; c.v *= Math.exp(-dt * 10); eyeT = 1;
          if (Math.random() < dt * 40) sand.push({ x: c.x + rand(-1, 1) * U, y: c.y + rand(-1, 1) * U, z: 0.2 * U, vx: rand(-3, 3) * U, vy: rand(-3, 3) * U, vz: rand(2, 5) * U, t: 0 });
          if (c.dig >= 1) { c.mode = 'hide'; c.hideT = rand(3, 5); }
        } else if (c.mode === 'hide') {
          eyeT = 1; c.hideT -= dt; if (cur && cd < 4) c.hideT = Math.max(c.hideT, 2);
          if (wave.on && fy < c.y) c.hideT = Math.max(c.hideT, 1.5);
          if (c.hideT <= 0) { c.dig = Math.max(0, c.dig - dt / 0.8); if (c.dig <= 0) { c.mode = 'pause'; c.t = 1; } }
        } else if (water) {
          // run up the beach, sideways, ahead of the water
          const [a, sg] = sideTo(-Math.PI / 2); c.wantA = a; c.wantV = sg * 10 * U * spd; c.mode = 'run'; eyeT = 1;
        } else if (cur && ((closing > 7 && cd < 7) || cd < 2.2) && c.mode !== 'flee') {
          const away = Math.atan2(c.y - cur.Y, c.x - cur.X), [a, sg] = sideTo(away); c.wantA = a; c.wantV = sg * 12 * U * spd; c.mode = 'flee'; c.t = rand(0.6, 1.0); c.flees++;
        } else if (c.mode === 'flee') {
          eyeT = 1; if (c.t <= 0) { if (cur && cd < 7 && Math.random() < 0.7) { c.mode = 'dig'; c.digs++; } else { c.mode = 'pause'; c.t = rand(0.8, 1.5); } }
        } else if (cur && cd < 7) {
          // stand tall, eyes up, face you; closer and the claws come up
          c.mode = 'watch'; const want = toCur; c.wantA = want; c.wantV = 0; eyeT = 1; clawT = cd < 4.2 ? 1 : 0.3;
        } else if (c.mode === 'run' || c.mode === 'watch') { c.mode = 'pause'; c.t = rand(0.4, 1); }
        else if (c.mode === 'pause') {
          c.wantV = 0; c.pickT -= dt; if (c.pickT <= 0) { c.pickT = rand(0.25, 0.5); c.pick = c.pick ? 0 : Math.random() < 0.6 ? (Math.random() < 0.5 ? 1 : -1) : 0; }
          if (c.t <= 0) { const [X, Y] = K.randPt(0.8), dir = Math.atan2(Y - c.y, X - c.x), [a, sg] = sideTo(dir); c.wantA = a + rand(-0.3, 0.3); c.wantV = sg * rand(5, 9) * U * spd; c.mode = 'dash'; c.t = rand(0.3, 0.8); }
        } else if (c.mode === 'dash') { eyeT = 0.9; if (c.t <= 0) { c.mode = 'pause'; c.t = rand(0.8, 2.5); } }
        if (c.mode !== 'pause') c.pick = 0;
        c.eye += (eyeT - c.eye) * Math.min(1, dt * 8); c.claw += (clawT - c.claw) * Math.min(1, dt * 6);
        c.z += ((c.mode === 'watch' ? 0.12 : 0) - c.z) * Math.min(1, dt * 6);
      }
      function move(dt, now) {
        const U = K.S, da = wrapA(c.wantA - c.a), rate = 6 * Math.min(1.5, P.speed), turn = clamp(da, -rate * dt, rate * dt);
        c.a = wrapA(c.a + turn); c.w = turn / dt;
        const wv = Math.abs(da) > 0.6 ? c.wantV * 0.3 : c.wantV; c.v += (wv - c.v) * Math.min(1, dt * 12);
        const sx = -Math.sin(c.a), sy = Math.cos(c.a); c.x += sx * c.v * dt; c.y += sy * c.v * dt;
        // caught by the water: the surge shoves it up the beach, the backwash drags it down
        if (c.wet && c.mode !== 'hide' && c.mode !== 'dig') c.y += (wave.t < wave.up ? -1 : 0.6) * 2.2 * U * dt;
        K.clampB(c, U * 0.5);
        void now;
      }
      const sand = [];
      function pose(now) {
        const U = K.S, F = bkFrame({ x: c.x, y: c.y, a: c.a, z: c.z - c.dig * 0.75 }, U), W = F.W, V = F.V, parts = [], shadow = [];
        // a rounded-square shell, lifted off the sand and shaded like a dome
        const sh = { C: W(0, 0, 0.62), A: [V(1, 0, 0, 0.82), V(0, 1, 0, 1.0), V(0, 0, 1, 0.3)] }, rim = [];
        for (let i = 0; i < 40; i++) { const t = (i / 40) * TAU, ct = Math.cos(t), st = Math.sin(t), u = Math.sign(ct) * Math.pow(Math.abs(ct), 0.55) * 0.82, v = Math.sign(st) * Math.pow(Math.abs(st), 0.55) * 1.0; rim.push(W(u - (u > 0 ? 0.08 * (1 - Math.abs(v)) : 0), v, 0.62 + 0.18 * (1 - Math.min(1, Math.hypot(u / 0.82, v)) ** 2))); }
        parts.push({ d: K.dep(sh.C), f: () => {
          const e = K.ell(sh), Q = rim.map(K.pr); x.beginPath(); Q.forEach((q, i) => (i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1]))); x.closePath();
          K.shadeIn(e, K.focus(sh, 0.6), CR_SHELL);
          x.save(); x.clip(); x.fillStyle = 'rgba(120,96,60,0.25)'; for (let i = 0; i < 26; i++) { const r = spRand(i * 31 + 7), p = K.onS(sh, r() * 1.6 - 0.8, r() * 1.6 - 0.8); x.beginPath(); x.arc(p[0], p[1], Math.max(0.5, U * 0.03 * p[3]), 0, TAU); x.fill(); }
          x.strokeStyle = 'rgba(110,88,56,0.4)'; x.lineWidth = Math.max(0.6, U * 0.03); K.sPoly(sh, [[0.35, -0.5], [0.05, -0.18], [0.05, 0.18], [0.35, 0.5]]); x.stroke(); K.sPoly(sh, [[-0.15, -0.35], [-0.45, 0], [-0.15, 0.35]]); x.stroke();
          const g = K.glint(sh, 0.7), gg = x.createRadialGradient(g[0], g[1], 0, g[0], g[1], e.rx * 0.5); gg.addColorStop(0, 'rgba(255,252,240,0.35)'); gg.addColorStop(1, 'rgba(255,252,240,0)'); x.fillStyle = gg; x.fillRect(g[0] - e.rx, g[1] - e.rx, e.rx * 2, e.rx * 2); x.restore();
        } });
        shadow.push(sh);
        // eyes on stalks: raised when alert, folded into their grooves at rest
        const ey = c.eye;
        [1, -1].forEach((sd) => {
          const b0 = W(0.7, sd * 0.5, 0.72), tip = W(0.78 + 0.1 * (1 - ey), sd * (0.56 + 0.2 * (1 - ey)), 0.78 + 0.55 * ey), dir = V3.nrm(V3.sub(tip, b0));
          const eye = { C: V3.add(tip, V3.mul(dir, 0.05 * U)), A: [V3.mul(dir, 0.22 * U), V(0, 1, 0, 0.11), V(1, 0, 0, 0.11)] };
          parts.push({ d: K.dep(tip) - 3, f: () => { const Q = [b0, tip].map(K.pr); K.limb(Q[0], Q[1], U * 0.07 * Q[0][3], U * 0.06 * Q[1][3], CR_LEG); K.blob(eye, [[0, '#4a4440'], [0.4, '#1a1715'], [1, '#050404']], 0.8, 0.3); } });
          shadow.push(eye);
        });
        // claws: the right one bigger; tucked in front of the face, raised in a display, picking at sand when feeding
        [1, -1].forEach((sd) => {
          const big = sd < 0 ? 1.25 : 1, cl = c.claw, pk = c.pick === sd ? 1 : 0;
          const Sh = W(0.62, sd * 0.72, 0.5), H = W(lerp(1.15 + pk * 0.35, 1.25, cl), sd * lerp(0.42, 0.85, cl), lerp(0.42 - pk * 0.32, 1.25, cl));
          const arm = bkIK(Sh, H, 0.6 * U * big, 0.55 * U * big, V(0, sd, -0.3, 1)), d = V3.nrm(V3.sub(arm[2], arm[1])), sv = V3.nrm(V(0, sd, 0, 1));
          const hand = { C: V3.add(arm[2], V3.mul(d, 0.28 * U * big)), A: [V3.mul(d, 0.34 * U * big), V3.mul(sv, 0.17 * U * big), V(0, 0, 1, 0.24 * big)] };
          const fb = V3.add(arm[2], V3.mul(d, 0.55 * U * big)), op = cl * 0.4 + pk * 0.3, f1 = bkTurn(d, [0, 0, 1], 0.1 + op), f2 = bkTurn(d, [0, 0, -1], 0.15);
          const fing = [[fb, V3.add(fb, V3.mul(f1, 0.42 * U * big))], [V3.add(fb, [0, 0, -0.1 * U * big]), V3.add(fb, V3.add(V3.mul(f2, 0.38 * U * big), [0, 0, -0.1 * U * big]))]];
          parts.push({ d: K.dep(hand.C) - 2, f: () => { const Q = arm.map(K.pr); K.limb(Q[0], Q[1], U * 0.13 * big * Q[0][3], U * 0.12 * big * Q[1][3], CR_LEG); K.limb(Q[1], Q[2], U * 0.12 * big * Q[1][3], U * 0.14 * big * Q[2][3], CR_LEG); fing.forEach(([a, b]) => { const A1 = K.pr(a), B1 = K.pr(b); K.limb(A1, B1, U * 0.08 * big * A1[3], U * 0.025 * B1[3], ['#f0e2c4', '#cdb486', '#8a7044', '#4e3e22']); }); K.blob(hand, CR_SHELL, 0.4); } });
          shadow.push(hand); shadow.push({ line: arm, w: 0.22 * U * big });
        });
        // eight long legs, pointed tips down in the sand
        c.feet.forEach((f) => {
          const k = CR_PAIR[f.j], pts = bkLeg(W(CR_HIP[f.j][0], f.s * CR_HIP[f.j][1], 0.48), [f.p[0], f.p[1], f.z], 0.95 * k * U, 0.9 * k * U, 0.45 * k * U, 1.05);
          parts.push({ d: K.dep(pts[1]), f: () => { const Q = K.chain(pts, [0.12 * U, 0.1 * U, 0.07 * U, 0.015 * U], CR_LEG); x.strokeStyle = 'rgba(90,70,40,0.6)'; x.lineWidth = Math.max(0.5, U * 0.02); x.beginPath(); for (let i = 1; i < 3; i++) { const p = Q[i]; x.moveTo(p[0] - 1, p[1]); x.lineTo(p[0] + 1, p[1]); } x.stroke(); } });
          shadow.push({ line: pts, w: 0.16 * U });
        });
        return { parts, shadow };
      }
      const seaW = () => ((K.w / 2) * (cam.D + (yTop() + 30 * K.S) * cam.cp)) / cam.F * 1.3;
      function drawSea(now) {
        if (wetY < 1e8) {
          // sand the last wave reached stays dark and shiny for a while
          const pts = []; const xm = seaW();
          for (let i = 0; i <= 24; i++) { const X = lerp(-xm, xm, i / 24); pts.push(cam.pr(X, wetY + (spNoise(X * 0.012 + 50, 3) - 0.5) * 2 * K.S, 0)); }
          pts.push(cam.pr(xm, yTop() + 20 * K.S, 0), cam.pr(-xm, yTop() + 20 * K.S, 0));
          x.fillStyle = 'rgba(70,50,26,0.16)'; x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.closePath(); x.fill();
        }
        foam.forEach((b) => { const p = cam.pr(b.x, b.y, 0), al = 1 - b.t / b.life; x.fillStyle = `rgba(255,255,255,${0.55 * al})`; x.beginPath(); x.ellipse(p[0], p[1], b.r * p[3], b.r * p[3] * Math.max(0.35, cam.sp), 0, 0, TAU); x.fill(); });
        if (!wave.on) return;
        const xm = seaW(), N = 48, front = [];
        for (let i = 0; i <= N; i++) { const X = lerp(-xm, xm, i / N); front.push([X, frontY(X, now)]); }
        const Q = front.map(([X, Y]) => cam.pr(X, Y, 0)), far = [cam.pr(xm, yTop() + 30 * K.S, 0), cam.pr(-xm, yTop() + 30 * K.S, 0)];
        let ymin = Infinity, ymax = -Infinity; Q.forEach((q) => { ymin = Math.min(ymin, q[1]); ymax = Math.max(ymax, q[1]); });
        const g = x.createLinearGradient(0, ymax, 0, Math.min(ymin, far[0][1])); g.addColorStop(0, 'rgba(170,190,180,0.25)'); g.addColorStop(0.15, 'rgba(110,150,150,0.5)'); g.addColorStop(1, 'rgba(40,90,105,0.85)');
        x.fillStyle = g; x.beginPath(); Q.forEach((q, i) => (i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1]))); x.lineTo(far[0][0], far[0][1]); x.lineTo(far[1][0], far[1][1]); x.closePath(); x.fill();
        // glints on the moving water
        x.save(); x.clip(); x.strokeStyle = 'rgba(255,255,255,0.22)'; x.lineWidth = 1;
        for (let i = 0; i < 26; i++) { const X = lerp(-xm, xm, spHash(i, 1)), Y = front[0][1] + (spHash(i, 2) * 12 + 0.5) * K.S + Math.sin(now + i) * 0.5 * K.S, p = cam.pr(X, Y, 0), L = (6 + spHash(i, 3) * 14) * p[3]; x.beginPath(); x.moveTo(p[0] - L, p[1]); x.lineTo(p[0] + L, p[1]); x.stroke(); }
        x.restore();
        // the foam: a lacy band along the front, thick in places, broken into bubbles
        const band = front.map(([X, Y]) => { const n = spNoise(X * 0.02 + wave.seed, now * 0.6); return [X, Y, (0.25 + n * n * 1.4) * K.S]; });
        const lo = band.map(([X, Y]) => cam.pr(X, Y, 0)), hi = band.map(([X, Y, t]) => cam.pr(X, Y + t, 0));
        x.fillStyle = 'rgba(250,252,250,0.55)'; x.beginPath(); lo.forEach((q, i) => (i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1]))); for (let i = hi.length - 1; i >= 0; i--) x.lineTo(hi[i][0], hi[i][1]); x.closePath(); x.fill();
        x.strokeStyle = 'rgba(255,255,255,0.9)'; x.lineWidth = 1.4; x.lineJoin = 'round'; x.beginPath(); lo.forEach((q, i) => (i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1]))); x.stroke();
        x.fillStyle = 'rgba(90,130,135,0.35)';
        for (let i = 0; i < 160; i++) { const k = spHash(i, 9) * (band.length - 1), j = Math.floor(k), fr = k - j, X = lerp(band[j][0], band[j + 1][0], fr), Y = lerp(band[j][1], band[j + 1][1], fr) + spHash(i, 10) * band[j][2], p = cam.pr(X, Y, 0), r = (0.6 + spHash(i, 11) * 1.8) * p[3]; x.beginPath(); x.ellipse(p[0], p[1], r, r * Math.max(0.35, cam.sp), 0, 0, TAU); x.fill(); }
        x.fillStyle = 'rgba(255,255,255,0.7)';
        for (let i = 0; i < 90; i++) { const k = spHash(i, 19) * (band.length - 1), j = Math.floor(k), fr = k - j, X = lerp(band[j][0], band[j + 1][0], fr), Y = lerp(band[j][1], band[j + 1][1], fr) + (spHash(i, 20) * 2.5 + 0.3) * band[j][2], p = cam.pr(X, Y, 0), r = (0.5 + spHash(i, 21)) * p[3]; x.beginPath(); x.ellipse(p[0], p[1], r, r * Math.max(0.35, cam.sp), 0, 0, TAU); x.fill(); }
      }

      K.cv.c.addEventListener('pointerdown', (e) => { const r = K.cv.c.getBoundingClientRect(), [X, Y] = K.world(e.clientX - r.left, e.clientY - r.top); if (Math.hypot(X - c.x, Y - c.y) < 6 * K.S && c.mode !== 'hide' && c.mode !== 'dig') { const away = Math.atan2(c.y - Y, c.x - X), [a, sg] = sideTo(away); c.wantA = a; c.wantV = sg * 12 * K.S * P.speed; c.mode = 'flee'; c.t = 0.7; c.flees++; } });
      const LABEL = { pause: 'picking at the sand', dash: 'scuttling sideways', run: 'outrunning a wave', flee: 'bolting sideways', watch: 'eyes up, watching you', dig: 'digging in', hide: 'buried, eyes peeking out' };
      const L1 = loop((dt, now) => {
        dt = Math.min(dt, 1 / 30); if (!(dt > 0)) return; K.Tk.decay(dt);
        K.sync();
        const cur = K.cursor();
        if (P.waves) { waveT -= dt; if (waveT <= 0) sendWave(); }
        if (wave.on) {
          wave.t += dt; const xm = K.bounds.xAt(K.bounds.yMax);
          for (let i = 0; i < 6; i++) { const X = rand(-xm, xm), Y = frontY(X, now); wetY = Math.min(wetY, Y); if (wave.t > wave.up && Math.random() < 0.4) foam.push({ x: X, y: Y + rand(0, 0.5) * K.S, r: rand(0.6, 2.2), t: 0, life: rand(1.5, 4) }); }
          if (wave.t > wave.up + 0.3 + wave.back) wave.on = false;
        }
        if (wetY < 1e8) { wetY += dt * 0.35 * K.S; if (wetY > yTop()) wetY = 1e9; }
        foam.forEach((b) => (b.t += dt)); foam = foam.filter((b) => b.t < b.life && b.y < (wave.on ? frontY(b.x, now) + 0.2 * K.S : 1e9)); if (foam.length > 300) foam.splice(0, foam.length - 300);
        think(dt, cur, now); move(dt, now);
        if (c.mode !== 'hide' && c.mode !== 'dig') bkGait(c, c.feet, dt, { S: K.S, dur: 0.11 / Math.sqrt(P.speed), durK: 0.002, lead: 0.7, lift: 0.35, thr: [0.6, 0.35], rest });
        sand.forEach((p) => { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vz -= 30 * K.S * dt; }); for (let i = sand.length - 1; i >= 0; i--) if (sand[i].z < 0) sand.splice(i, 1);
        const G = pose(now);
        K.drawFloor();
        drawSea(now);
        const vis = 1 - c.dig * 0.92;
        K.shadowBegin(); G.shadow.forEach((q) => { if (q.line) K.shLine(q.line, q.w); else K.shEll(q); }); K.shadowEnd(0.45 * vis);
        if (c.dig > 0) { const p = cam.pr(c.x, c.y, 0), R = 1.3 * K.S * p[3] * Math.min(1, c.dig * 2); x.fillStyle = 'rgba(40,28,14,0.55)'; x.beginPath(); x.ellipse(p[0], p[1], R, R * Math.max(0.3, cam.sp), 0, 0, TAU); x.fill(); x.strokeStyle = 'rgba(220,200,160,0.7)'; x.lineWidth = 2 * p[3]; x.beginPath(); x.ellipse(p[0], p[1], R * 1.25, R * 1.25 * Math.max(0.3, cam.sp), 0, 0, TAU); x.stroke(); }
        else c.feet.forEach((f) => { if (f.z < 0.02 * K.S) K.contact([f.p[0], f.p[1]], 0.06 * K.S, 0.3); });
        G.parts.sort((a, b) => b.d - a.d);
        if (c.dig > 0.01) {
          // digging in: the body sinks and fades; the eyes on their stalks stay up
          x.globalAlpha = vis; G.parts.forEach((q) => q.f()); x.globalAlpha = 1;
          [1, -1].forEach((sd) => { const ca = Math.cos(c.a), sa = Math.sin(c.a), u = 0.75, v = sd * 0.45, p = cam.pr(c.x + (ca * u - sa * v) * K.S, c.y + (sa * u + ca * v) * K.S, 0.38 * K.S * c.dig), R = 0.16 * K.S * p[3]; x.fillStyle = '#c8b48c'; x.fillRect(p[0] - R * 0.35, p[1], R * 0.7, R * 2.2); x.fillStyle = '#0a0908'; x.beginPath(); x.ellipse(p[0], p[1], R * 0.7, R, 0, 0, TAU); x.fill(); x.fillStyle = 'rgba(255,255,255,0.7)'; x.beginPath(); x.arc(p[0] - R * 0.2, p[1] - R * 0.4, R * 0.25, 0, TAU); x.fill(); });
        } else G.parts.forEach((q) => q.f());
        sand.forEach((p) => { const q = cam.pr(p.x, p.y, p.z); x.fillStyle = 'rgba(190,168,128,0.9)'; x.fillRect(q[0], q[1], 1.6, 1.6); });
        K.ring(cur);
        const label = LABEL[c.mode] || '';
        K.label(label, 'rgba(60,44,24,0.8)');
        K.read(api, { crab: label, sea: wave.on ? (wave.t < wave.up ? 'wave coming in' : 'wave going out') : 'calm', bolts: String(c.flees), 'dug in': String(c.digs) });
      });
      return { start() { L1.start(); }, stop() { L1.stop(); }, act(k) { if (k === 'wave') sendWave(); } };
    },
  });

  /* ───────── Centipede: forty legs and a wave that runs through them ───────── */
  const CE_HEAD = [[0, '#f0a070'], [0.35, '#c4542a'], [0.8, '#6e2410'], [1, '#3a1206']], CE_TERG = [[0, '#6a7464'], [0.35, '#2a322a'], [0.8, '#121612'], [1, '#080a08']], CE_LEG = ['#ffe2a0', '#f0b54c', '#b87a1e', '#6a420c'];
  const FLOOR_LITTER = {
    cell: 60, glow: 0.18, vig: 0.42,
    base(X, Y, c) { const n = 0.5 * spNoise(X * 0.012, Y * 0.012) + 0.3 * spNoise(X * 0.05 + 4, Y * 0.05) + 0.2 * spNoise(X * 0.2, Y * 0.2 + 2); c[0] = 62 + n * 46; c[1] = 48 + n * 38; c[2] = 34 + n * 28; },
    scatter(g, r, X0, Y0, C, cam, w, h) {
      // dead leaves, twigs and crumbs of soil
      const n = 14 + Math.floor(r() * 8);
      for (let m = 0; m < n; m++) {
        const X = X0 + r() * C, Y = Y0 + r() * C, k = r(), p = cam.pr(X, Y, 0); if (p[0] < -40 || p[0] > w + 40 || p[1] < -40 || p[1] > h + 40) continue;
        if (k > 0.972) {
          const an = r() * TAU, L = 22 + r() * 26, W2 = L * (0.3 + r() * 0.15), ca = Math.cos(an), sa = Math.sin(an), tone = r(), pts = [];
          for (let i = 0; i <= 16; i++) { const t = (i / 16) * TAU, u = Math.cos(t) * L * 0.5, v = Math.sin(t) * W2 * 0.5 * (1 - 0.35 * Math.cos(t)) * (1 + 0.12 * Math.sin(t * 5 + r())); pts.push(cam.pr(X + ca * u - sa * v, Y + sa * u + ca * v, 0)); }
          g.fillStyle = 'rgba(15,10,5,0.3)'; g.beginPath(); pts.forEach((q, i) => (i ? g.lineTo(q[0] + 1.5, q[1] + 1.5) : g.moveTo(q[0] + 1.5, q[1] + 1.5))); g.fill();
          g.fillStyle = tone < 0.4 ? `rgb(${(70 + tone * 60) | 0},${(48 + tone * 40) | 0},${(28 + tone * 20) | 0})` : tone < 0.8 ? `rgb(${(120 + tone * 40) | 0},${(78 + tone * 20) | 0},${(38 + tone * 10) | 0})` : `rgb(${(150 + tone * 30) | 0},${(120 + tone * 20) | 0},${(60 + tone * 10) | 0})`; g.beginPath(); pts.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.fill();
          const a1 = cam.pr(X - ca * L * 0.55, Y - sa * L * 0.55, 0), b1 = cam.pr(X + ca * L * 0.5, Y + sa * L * 0.5, 0); g.strokeStyle = 'rgba(40,24,10,0.45)'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(a1[0], a1[1]); g.lineTo(b1[0], b1[1]); g.stroke();
          for (let i = -3; i <= 3; i++) { const u = (i / 4) * L * 0.4, q0 = cam.pr(X + ca * u, Y + sa * u, 0); [1, -1].forEach((sd) => { const q1 = cam.pr(X + ca * (u + L * 0.12) - sa * sd * W2 * 0.35, Y + sa * (u + L * 0.12) + ca * sd * W2 * 0.35, 0); g.beginPath(); g.moveTo(q0[0], q0[1]); g.lineTo(q1[0], q1[1]); g.stroke(); }); }
        } else if (k > 0.86) {
          const an = r() * TAU, L = 8 + r() * 20, q = cam.pr(X + Math.cos(an) * L, Y + Math.sin(an) * L, 0); g.strokeStyle = 'rgba(15,10,5,0.35)'; g.lineWidth = 2.2 * p[3]; g.beginPath(); g.moveTo(p[0] + 1.5, p[1] + 1.5); g.lineTo(q[0] + 1.5, q[1] + 1.5); g.stroke(); g.strokeStyle = '#6a5038'; g.lineWidth = 1.6 * p[3]; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke();
        } else { const rad = (0.4 + r() * 1.2) * p[3], tone = r(); g.fillStyle = `rgba(${(40 + tone * 70) | 0},${(30 + tone * 50) | 0},${(20 + tone * 34) | 0},0.8)`; g.beginPath(); g.ellipse(p[0], p[1], rad, rad * (0.4 + 0.6 * cam.sp), 0, 0, TAU); g.fill(); }
      }
    },
  };

  add({
    section: SEC2,
    name: 'Centipede',
    desc: 'A giant centipede on damp leaf litter: red head, dark armoured segments and a pair of yellow legs on each. It follows your cursor, and waves of steps ripple down its body; when it runs, the whole body snakes. Click to startle it and it bolts.',
    stack: 'Canvas 2D · 3D perspective camera · follow-the-leader body · metachronal leg waves',
    thought: [
      ['Idea', 'With so many legs, no single step matters; what you see is the wave. Each leg moves a little after the one in front, so ripples of lifted feet travel down the body. Get that wave right and a pile of segments becomes an animal.'],
      ['How', 'The head steers and leaves a trail; every segment sits a fixed distance back along that trail, so the body follows exactly where the head went. Each leg has a phase that advances with distance travelled, offset by its place along the body and by side, so legs on the left and right alternate and the lifts travel from head to tail. A foot stays planted through its stance and swings forward only in its part of the cycle.'],
      ['Detail', 'At speed the body adds a sideways wave on top of the path, as real centipedes do when they run. The last pair of legs is long and trails behind instead of walking. Antennae sweep the ground and point at what it is approaching; the curved fangs under the head are its first pair of legs, turned into weapons. The floor is wet soil with dead leaves and twigs, so the yellow legs stand out.'],
    ],
    controls: [
      { type: 'range', key: 'segs', label: 'Segments', min: 11, max: 31, step: 2, value: 21 },
      { type: 'range', key: 'size', label: 'Size', min: 0.6, max: 1.4, step: 0.05, value: 1, unit: '×' },
      { type: 'range', key: 'speed', label: 'Speed', min: 0.5, max: 1.6, step: 0.05, value: 1, unit: '×' },
      { type: 'range', key: 'tilt', label: 'Camera tilt', min: 30, max: 90, step: 1, value: 55, unit: '°' },
      { type: 'toggle', key: 'follow', label: 'Follow the cursor', value: true },
    ],
    build(s, P, api) {
      const K = bugScene(s, P, { unit: [0.04, 10, 22], tilt: 55, margin: [2, 2, 2.5], floor: FLOOR_LITTER, shadow: '#0a0603' });
      const x = K.x, cam = K.cam;
      const hd = { x: 0, y: 0, a: 0, v: 0, wantA: 0, wantV: 0, mode: 'roam', t: 0, s: 0, wob: 0, bolts: 0 };
      let trail = [], feet = [], nSeg = 0, wander = 0, steps = 0;
      const SP = () => 0.56 * K.S; // spacing between segments
      function reset() {
        nSeg = P.segs; trail = []; const U = K.S;
        for (let i = 0; i < nSeg * 8 + 20; i++) trail.push([hd.x - Math.cos(hd.a) * i * U * 0.1, hd.y - Math.sin(hd.a) * i * U * 0.1]);
        feet = []; for (let i = 0; i < nSeg; i++) [1, -1].forEach((sd) => feet.push({ i, s: sd, p: null, z: 0, from: [0, 0], swing: false }));
      }
      K.cv.onresize(); reset();

      // where each segment sits: walk back along the head's trail
      function segments() {
        const out = [], sp = SP(); let acc = 0, k = 0, want = 0;
        let px = hd.x, py = hd.y;
        for (let i = 0; i < nSeg; i++) {
          want = (i + 0.7) * sp;
          while (k < trail.length - 1) { const q = trail[k], d = Math.hypot(q[0] - px, q[1] - py); if (acc + d >= want) { const t = (want - acc) / (d || 1); px = lerp(px, q[0], t); py = lerp(py, q[1], t); acc = want; break; } acc += d; px = q[0]; py = q[1]; k++; }
          out.push([px, py]);
        }
        // headings, plus a sideways wave when running
        const amp = clamp((hd.v / K.S - 5) / 8, 0, 1) * 0.32 * K.S;
        return out.map((p, i) => { const q = i ? out[i - 1] : [hd.x, hd.y], a = Math.atan2(q[1] - p[1], q[0] - p[0]), off = amp * Math.sin(hd.s / (1.4 * K.S) - i * 0.75) * Math.min(1, i / 2); return { x: p[0] - Math.sin(a) * off, y: p[1] + Math.cos(a) * off, a }; });
      }
      function think(dt, cur, now) {
        const U = K.S, spd = P.speed; hd.t -= dt;
        if (hd.mode === 'bolt') { hd.wantV = 13 * U * spd; if (hd.t <= 0) { hd.mode = 'roam'; } }
        else if (P.follow && cur) {
          const d = Math.hypot(cur.X - hd.x, cur.Y - hd.y) / U; hd.wantA = Math.atan2(cur.Y - hd.y, cur.X - hd.x); hd.wantV = d > 2.2 ? Math.min(6, (d - 2) * 2) * U * spd : 0; hd.mode = d > 2.2 ? 'follow' : 'probe';
        } else {
          hd.mode = 'roam'; wander += dt * 0.6; hd.wantA = hd.a + (spNoise(wander, 3.3) - 0.5) * 2.2; hd.wantV = (3 + spNoise(wander * 0.7, 9) * 3) * U * spd;
          if (spNoise(wander * 0.4, 20) < 0.3) hd.wantV = 0;
        }
        if (!K.inView(hd.x + Math.cos(hd.a) * 3 * U, hd.y + Math.sin(hd.a) * 3 * U, U)) hd.wantA = Math.atan2(lerp(K.bounds.yMin, K.bounds.yMax, 0.5) - hd.y, -hd.x);
        const da = wrapA(hd.wantA - hd.a), rate = (hd.mode === 'bolt' ? 4 : 2.6) * Math.min(1.4, spd), turn = clamp(da, -rate * dt, rate * dt);
        hd.a = wrapA(hd.a + (hd.v > 0.3 * U ? turn : turn * 0.4));
        const wv = Math.abs(da) > 1.4 && hd.mode !== 'bolt' ? hd.wantV * 0.4 : hd.wantV; hd.v += (wv - hd.v) * Math.min(1, dt * 5);
        hd.x += Math.cos(hd.a) * hd.v * dt; hd.y += Math.sin(hd.a) * hd.v * dt; hd.s += hd.v * dt; K.clampB(hd, U * 0.3);
        const last = trail[0]; if (!last || Math.hypot(hd.x - last[0], hd.y - last[1]) > U * 0.1) trail.unshift([hd.x, hd.y]);
        const need = Math.ceil((nSeg + 2) * SP() / (U * 0.1)) + 10; if (trail.length > need) trail.length = need;
      }
      // a phase per leg that advances with distance: each leg lags the one in front, left and right alternate
      function legs(G) {
        const U = K.S, stride = 1.1 * U, swF = 0.38, n = nSeg;
        feet.forEach((f) => {
          if (f.i >= n - 1) return;
          const g = G[f.i], ca = Math.cos(g.a), sa = Math.sin(g.a), fw = lerp(0.35, -0.15, f.i / n) * U, sideD = 1.15 * U;
          const restP = [g.x + ca * fw - sa * f.s * sideD, g.y + sa * fw + ca * f.s * sideD];
          if (!f.p) f.p = restP.slice();
          const ph = hd.s / stride - f.i * 0.11 + (f.s > 0 ? 0 : 0.5), fr = ph - Math.floor(ph), sw = fr < swF;
          if (sw && !f.swing) { f.from = f.p.slice(); steps++; }
          f.swing = sw;
          if (sw) { const t = fr / swF, e = E.smooth(t), lead = stride * 0.45, tgt = [restP[0] + ca * lead, restP[1] + sa * lead]; f.p = [lerp(f.from[0], tgt[0], e), lerp(f.from[1], tgt[1], e)]; f.z = Math.sin(Math.PI * t) * 0.3 * U; }
          else { f.z = 0; if (Math.hypot(f.p[0] - restP[0], f.p[1] - restP[1]) > 1.8 * U) f.p = restP.slice(); }
        });
      }
      function pose(G, now, cur) {
        const U = K.S, parts = [], shadow = [], n = nSeg;
        const tube = G.map((g) => [g.x, g.y, 0.22 * U]);
        parts.push({ d: 1e9, f: () => { const Q = tube.map(K.pr); x.strokeStyle = '#1a140c'; x.lineCap = 'round'; x.lineJoin = 'round'; x.lineWidth = 0.62 * U * Q[0][3]; x.beginPath(); Q.forEach((q, i) => (i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1]))); x.stroke(); x.strokeStyle = 'rgba(200,150,70,0.35)'; x.lineWidth = 0.7 * U * Q[0][3]; x.setLineDash([1.5, 0.4 * U * Q[0][3]]); x.stroke(); x.setLineDash([]); } });
        G.forEach((g, i) => {
          const F = bkFrame(g, U), W = F.W, V = F.V, taper = i > n - 4 ? 1 - (i - (n - 4)) * 0.08 : i < 2 ? 0.9 + i * 0.05 : 1;
          const T = { C: W(0, 0, 0.3), A: [V(1, 0, 0.12, 0.42), V(0, 1, 0, 0.47 * taper), V(-0.12, 0, 1, 0.12)] };
          parts.push({ d: K.dep(T.C), f: () => {
            const e = K.blob(T, i === 0 ? CE_HEAD : CE_TERG, 0.3, 0.45);
            x.save(); x.beginPath(); K.ellPath(e); x.clip(); x.strokeStyle = 'rgba(190,150,60,0.35)'; x.lineWidth = Math.max(0.6, U * 0.04 * e.k); K.sPoly(T, [[-0.75, -0.95], [-0.88, 0], [-0.75, 0.95]]); x.stroke();
            x.strokeStyle = 'rgba(0,0,0,0.35)'; x.lineWidth = Math.max(0.4, U * 0.02 * e.k); [-0.35, 0.35].forEach((t) => { K.sPoly(T, [[0.7, t], [-0.7, t]]); x.stroke(); }); x.restore();
          } });
          shadow.push(T);
          if (i === n - 1) {
            // the last pair: long legs held out behind
            [1, -1].forEach((sd) => { const pts = [W(-0.1, sd * 0.3, 0.25), W(-0.6, sd * 0.75, 0.35), W(-1.3, sd * 0.95, 0.3), W(-2.0, sd * 0.9, 0.22)]; parts.push({ d: K.dep(pts[1]), f: () => K.chain(pts, [0.1 * U, 0.08 * U, 0.06 * U, 0.03 * U], CE_LEG) }); shadow.push({ line: pts, w: 0.12 * U }); });
          }
        });
        feet.forEach((f) => {
          if (f.i >= n - 1 || !f.p) return;
          const g = G[f.i], F = bkFrame(g, U), pts = bkLeg(F.W(0.05, f.s * 0.36, 0.22), [f.p[0], f.p[1], f.z], 0.55 * U, 0.7 * U, 0.28 * U, 0.6);
          parts.push({ d: K.dep(pts[1]), f: () => K.chain(pts, [0.075 * U, 0.06 * U, 0.045 * U, 0.02 * U], CE_LEG) });
          shadow.push({ line: pts, w: 0.09 * U });
        });
        // the head: fangs, eyes, and long antennae that sweep or point
        const hF = bkFrame({ x: hd.x, y: hd.y, a: hd.a }, U), W = hF.W, V = hF.V;
        const head = { C: W(0.05, 0, 0.32), A: [V(1, 0, 0, 0.4), V(0, 1, 0, 0.4), V(0, 0, 1, 0.15)] };
        const fangs = [1, -1].map((sd) => [W(0.25, sd * 0.22, 0.18), W(0.55, sd * 0.3, 0.14), W(0.75, sd * 0.12, 0.12)]);
        let aim = null; if (cur && P.follow && hd.mode !== 'bolt') aim = [cur.X, cur.Y];
        const antn = [1, -1].map((sd, k) => {
          const sw = Math.sin(now * 3 + k * 1.7) * 0.35, pts = [W(0.38, sd * 0.13, 0.35)];
          let dir = hd.a + sd * (0.45 + sw * 0.5); if (aim) { const ta = Math.atan2(aim[1] - hd.y, aim[0] - hd.x); dir = ta + sd * 0.25 + sw * 0.15; }
          let p = pts[0];
          for (let j = 1; j <= 6; j++) { const a = dir + sd * j * 0.05, L = 0.28 * U; p = [p[0] + Math.cos(a) * L, p[1] + Math.sin(a) * L, Math.max(0.05 * U, p[2] + (j < 3 ? 0.05 : -0.06) * U)]; pts.push(p); }
          return pts;
        });
        parts.push({ d: K.dep(head.C) - 2, f: () => {
          fangs.forEach((fp) => K.chain(fp, [0.08 * U, 0.06 * U, 0.02 * U], ['#e09060', '#a04020', '#4a1608', '#1a0804']));
          K.blob(head, CE_HEAD, 0.6, 0.3);
          [1, -1].forEach((sd) => { const p = K.onS(head, 0.55, sd * 0.55); x.fillStyle = '#140804'; x.beginPath(); x.arc(p[0], p[1], Math.max(0.6, U * 0.05 * p[3]), 0, TAU); x.fill(); });
          antn.forEach((pts) => { const Q = K.chain(pts, [0.05 * U, 0.045 * U, 0.04 * U, 0.035 * U, 0.03 * U, 0.025 * U, 0.02 * U], ['#ffcf90', '#e0904a', '#9a5420', '#5a2c0c']); void Q; });
        } });
        shadow.push(head); antn.forEach((pts) => shadow.push({ line: pts, w: 0.05 * U }));
        return { parts, shadow };
      }

      K.cv.c.addEventListener('pointerdown', (e) => { const r = K.cv.c.getBoundingClientRect(), [X, Y] = K.world(e.clientX - r.left, e.clientY - r.top); hd.mode = 'bolt'; hd.t = 1.3; hd.wantA = Math.atan2(hd.y - Y, hd.x - X) + rand(-0.4, 0.4); hd.bolts++; });
      const LABEL = { roam: 'roaming the leaf litter', follow: 'following you', probe: 'feeling for you with its antennae', bolt: 'bolting' };
      const L1 = loop((dt, now) => {
        dt = Math.min(dt, 1 / 30); if (!(dt > 0)) return; K.Tk.decay(dt);
        if (K.sync()) { hd.x = clamp(hd.x, -K.bounds.xAt(hd.y), K.bounds.xAt(hd.y)); }
        if (P.segs !== nSeg) reset();
        const cur = K.cursor();
        think(dt, cur, now);
        const G = segments(); legs(G);
        const Gp = pose(G, now, cur);
        K.drawFloor();
        K.shadowBegin(); Gp.shadow.forEach((q) => { if (q.line) K.shLine(q.line, q.w); else K.shEll(q); }); K.shadowEnd(0.5, 0.6);
        Gp.parts.sort((a, b) => b.d - a.d).forEach((q) => q.f());
        K.ring(cur);
        const label = LABEL[hd.mode] || '';
        K.label(label, 'rgba(230,210,180,0.75)');
        K.read(api, { centipede: label, legs: String((nSeg - 1) * 2 + 2), pace: hd.v > 8 * K.S ? 'running' : hd.v > 0.5 * K.S ? 'walking' : 'still', 'steps taken': String(Math.floor(steps / 10) * 10) });
      });
      return { start() { L1.start(); }, stop() { L1.stop(); } };
    },
  });

  /* ───────── Beetle: flip it over and watch it right itself ───────── */
  const BE_KIND = {
    'Ground beetle': { sz: 1, speed: 1.3, gloss: 0.85, ely: [-0.35, 0.95, 0.6, 0.4], pro: [0.52, 0.3, 0.44, 0.26], head: [0.88, 0.2, 0.24, 0.17], legL: [0.55, 0.62, 0.42], ant: 1.25,
      top: [[0, '#62627a'], [0.3, '#26262e'], [0.75, '#0e0e12'], [1, '#050507']], pt: [[0, '#62627a'], [0.3, '#26262e'], [0.75, '#0e0e12'], [1, '#050507']], leg: ['#74747c', '#2c2c32', '#141418', '#08080a'], scare: 'run' },
    'Jewel beetle': { sz: 1, speed: 0.9, gloss: 0.95, ely: [-0.35, 1.0, 0.55, 0.36], pro: [0.5, 0.26, 0.44, 0.24], head: [0.82, 0.18, 0.26, 0.16], legL: [0.45, 0.5, 0.32], ant: 0.6,
      top: [[0, '#f8ffb8'], [0.22, '#86e466'], [0.5, '#1f9a5a'], [0.82, '#0c4a5a'], [1, '#1c1050']], pt: [[0, '#fff2a8'], [0.3, '#b8c444'], [0.7, '#2a7a40'], [1, '#0a3030']], leg: ['#a4e888', '#3e9e5e', '#1a5a40', '#0a2a20'], scare: 'freeze' },
    Ladybird: { sz: 0.72, speed: 0.75, gloss: 0.9, ely: [-0.12, 0.78, 0.72, 0.52], pro: [0.6, 0.22, 0.5, 0.3], head: [0.84, 0.14, 0.24, 0.15], legL: [0.36, 0.38, 0.26], ant: 0.32,
      top: [[0, '#ffb09a'], [0.28, '#ea341c'], [0.78, '#9a1406'], [1, '#4a0802']], pt: [[0, '#5a5a5a'], [0.3, '#1e1e1e'], [0.8, '#0a0a0a'], [1, '#000']], leg: ['#5a5a5a', '#222', '#111', '#050505'], scare: 'freeze' },
  };
  const BE_BELLY = [[0, '#55504a'], [0.4, '#26221e'], [1, '#0a0908']];
  const BE_HIP = [[0.5, 0.2], [0.18, 0.24], [-0.12, 0.24]], BE_REST = [[1.0, 0.8], [0.12, 1.0], [-0.78, 0.9]];
  const FLOOR_WOOD = {
    cell: 80, glow: 0.35,
    base(X, Y, c) {
      // planks running across, with grain, knots and dark seams between boards
      const pw = 150, row = Math.floor(Y / pw), yy = Y - row * pw, off = spHash(row, 7) * 900, xx = X + off;
      const st = spNoise(xx * 0.004, yy * 0.22) * 0.6 + spNoise(xx * 0.012, yy * 0.9) * 0.4, ln = Math.pow(Math.abs(Math.sin((yy + spNoise(xx * 0.0025, row * 3.1) * 50) * 0.11)), 10), fine = spNoise(xx * 0.05, yy * 0.3);
      const tone = 0.62 + spHash(row, 3) * 0.38, seam = yy < 2.5 || yy > pw - 2.5 ? 1 : 0;
      c[0] = (170 + st * 50 + fine * 12 - ln * 46) * tone + 20; c[1] = (112 + st * 36 + fine * 9 - ln * 36) * tone + 12; c[2] = (64 + st * 20 + fine * 5 - ln * 22) * tone + 6;
      if (seam) { c[0] *= 0.35; c[1] *= 0.35; c[2] *= 0.35; }
    },
  };

  add({
    section: SEC2,
    name: 'Beetle',
    desc: 'A glossy beetle walking across wooden boards. Pick a ground beetle, a metallic jewel beetle or a ladybird. Click it to flip it on its back: it kicks its legs, rocks harder and harder, and finally rolls itself the right way up. Rush at it and it runs, or freezes and plays dead.',
    stack: 'Canvas 2D · 3D perspective camera · body roll · tripod gait · specular highlights',
    thought: [
      ['Idea', 'Everyone has seen a beetle stuck on its back, legs going. It is funny and a little tense, and it shows off the body in a way a walking beetle never does: the belly, the legs reaching for something to grab, the rocking that finally works.'],
      ['How', 'Every point of the beetle is defined in its own body frame and then rolled around its long axis, so a flip is one angle animating from 0 to 180 degrees with a little hop. Legs blend between feet planted on the boards and targets in the body frame that cycle in the air. When the belly faces the camera the shell switches to the dark underside with its plates. The shell is a shaded dome with a sharp highlight placed where the light would bounce straight to the camera, so it looks lacquered.'],
      ['Detail', 'On its back it rocks with growing swings until one carries it over; ladybirds and jewel beetles crack their wing cases open to help, as they really do. The three species differ in shape, gloss, antennae and nerve: the ground beetle sprints away from a fast cursor, the others freeze and tuck their legs in to play dead. The jewel beetle shifts from green to blue toward its edges, like real structural colour.'],
    ],
    controls: [
      { type: 'choice', key: 'kind', label: 'Species', options: ['Ground beetle', 'Jewel beetle', 'Ladybird'], value: 'Ground beetle' },
      { type: 'range', key: 'size', label: 'Size', min: 0.6, max: 1.4, step: 0.05, value: 1, unit: '×' },
      { type: 'range', key: 'tilt', label: 'Camera tilt', min: 25, max: 90, step: 1, value: 45, unit: '°' },
      { type: 'button', key: 'flip', label: 'Flip it over' },
    ],
    build(s, P, api) {
      const K = bugScene(s, P, { unit: [0.1, 20, 46], tilt: 45, margin: [2.5, 2.5, 3], floor: FLOOR_WOOD, shadow: '#1a0e04' });
      const x = K.x, cam = K.cam;
      const b = { x: 0, y: 0, a: 0.4, v: 0, w: 0, wantA: 0.4, wantV: 0, mode: 'pause', t: 1, lastG: 0, feet: [], roll: 0, rollV: 0, hop: 0, ft: 0, rock: 0, rockT: 0, open: 0, tuck: 0, flips: 0, rights: 0, dir: 1, zc: 0.45 };
      [1, -1].forEach((sd) => { for (let j = 0; j < 3; j++) b.feet.push({ s: sd, j, g: (j + (sd > 0 ? 0 : 1)) % 2, p: [0, 0], z: 0, from: [0, 0], t: 1, lift: 0, d: j * 0.04, air: 0, ph: rand(0, 6) }); });
      let kind = P.kind; const KD = () => BE_KIND[kind] || BE_KIND['Ground beetle'];
      const U = () => K.S * KD().sz;
      const rest = (f, lead, turn) => { const u0 = U(), an = b.a + (turn || 0), ca = Math.cos(an), sa = Math.sin(an), r = BE_REST[f.j], sc = KD().legL[0] / 0.55, u = r[0] * u0 * (0.6 + 0.4 * sc) + lead, v = f.s * r[1] * u0 * (0.6 + 0.4 * sc); return [b.x + ca * u - sa * v, b.y + sa * u + ca * v]; };
      K.cv.onresize(); b.feet.forEach((f) => (f.p = rest(f, 0)));

      function flip() { if (b.mode === 'flip' || b.mode === 'back' || b.mode === 'right') return; b.mode = 'flip'; b.ft = 0; b.dir = Math.random() < 0.5 ? 1 : -1; b.flips++; b.wantV = 0; }
      function think(dt, cur, now) {
        const u0 = U(), kd = KD(); b.t -= dt;
        let cd = 1e9, closing = 0; if (cur) { const dx = b.x - cur.X, dy = b.y - cur.Y; cd = Math.hypot(dx, dy) / u0; closing = (cur.vX * dx + cur.vY * dy) / Math.max(1, cd * u0) / u0; }
        let tuckT = 0;
        if (b.mode === 'flip') {
          // a little hop and a roll onto its back
          b.ft += dt; const T = b.ft; const k = clamp(T / 0.4, 0, 1); b.roll = b.dir * Math.PI * E.io3(k); b.hop = Math.sin(Math.PI * k) * 0.6;
          if (k >= 1) { b.mode = 'back'; b.ft = 0; b.rock = 0; b.hop = 0; }
        } else if (b.mode === 'back') {
          // legs flail; it rocks with growing swings until one carries it over
          b.ft += dt; const T = b.ft; b.rock = Math.min(0.75, 0.05 + T * 0.14); b.roll = b.dir * Math.PI + Math.sin(T * 5.5) * b.rock;
          if (kd.scare === 'freeze') b.open = Math.min(1, Math.max(0, T - 1.5) * 0.8) * (0.5 + 0.5 * Math.sin(T * 9));
          if (T > 2.2 && Math.abs(Math.sin(T * 5.5)) > 0.97 && Math.random() < dt * 6) { b.mode = 'right'; b.ft = 0; b.rollFrom = b.roll; b.rollTo = b.dir * Math.PI + Math.sign(Math.sin(T * 5.5)) * Math.PI; }
        } else if (b.mode === 'right') {
          b.ft += dt; const T = b.ft, k = clamp(T / 0.45, 0, 1); b.roll = lerp(b.rollFrom, b.rollTo, E.io3(k)); b.hop = Math.sin(Math.PI * k) * 0.25; b.open *= Math.exp(-dt * 6);
          if (k >= 1) { b.roll = 0; b.hop = 0; b.open = 0; b.mode = 'pause'; b.t = rand(0.5, 1); b.rights++; b.feet.forEach((f) => { f.p = rest(f, 0); f.t = 1; f.air = 0; }); }
        } else if (cur && ((closing > 6 && cd < 6) || cd < 1.6) && b.mode !== 'run' && b.mode !== 'dead') {
          if (kd.scare === 'run') { b.mode = 'run'; b.t = rand(0.8, 1.3); b.wantA = Math.atan2(b.y - cur.Y, b.x - cur.X) + rand(-0.4, 0.4); }
          else { b.mode = 'dead'; b.t = rand(1.8, 3); }
        } else if (b.mode === 'run') { b.wantV = 11 * u0 * kd.speed; if (!K.inView(b.x + Math.cos(b.a) * 2 * u0, b.y + Math.sin(b.a) * 2 * u0)) b.wantA = Math.atan2(-b.y + lerp(K.bounds.yMin, K.bounds.yMax, 0.5), -b.x); if (b.t <= 0) { b.mode = 'pause'; b.t = rand(0.8, 1.6); } }
        else if (b.mode === 'dead') { b.wantV = 0; tuckT = 1; if (b.t <= 0 && !(cur && cd < 2)) { b.mode = 'pause'; b.t = 0.6; } }
        else if (b.mode === 'pause') { b.wantV = 0; if (b.t <= 0) { for (let i = 0; i < 6; i++) { b.wpt = K.randPt(0.8); if (Math.hypot(b.wpt[0] - b.x, b.wpt[1] - b.y) > 3 * u0) break; } b.mode = 'walk'; b.t = rand(2, 4); } }
        else if (b.mode === 'walk') { const dx = b.wpt[0] - b.x, dy = b.wpt[1] - b.y, d = Math.hypot(dx, dy); b.wantA = Math.atan2(dy, dx) + Math.sin(now * 1.3) * 0.2; b.wantV = Math.min(3.2 * u0 * kd.speed, d * 2); if (d < u0 || b.t <= 0) { b.mode = 'pause'; b.t = rand(0.6, 2); } }
        b.tuck += (tuckT - b.tuck) * Math.min(1, dt * 8);
        if (b.mode !== 'back') b.open *= Math.exp(-dt * 4);
      }
      function move(dt) {
        if (b.mode === 'flip' || b.mode === 'back' || b.mode === 'right') { b.v *= Math.exp(-dt * 10); b.w = 0; return; }
        const u0 = U(), da = wrapA(b.wantA - b.a), turn = clamp(da, -5 * dt, 5 * dt); b.a = wrapA(b.a + turn); b.w = turn / dt;
        const wv = Math.abs(da) > 0.8 ? 0 : b.wantV * Math.max(0, Math.cos(da)); b.v += (wv - b.v) * Math.min(1, dt * 10); b.x += Math.cos(b.a) * b.v * dt; b.y += Math.sin(b.a) * b.v * dt; K.clampB(b, u0);
      }
      function legsAir(dt, now) {
        const up = b.mode === 'flip' || b.mode === 'back' || b.mode === 'right';
        b.feet.forEach((f) => { const want = up && !(b.mode === 'right' && b.ft > 0.3) ? 1 : b.tuck * 0.7; f.air += (want - f.air) * Math.min(1, dt * (up ? 10 : 6)); if (f.air < 0.002) f.air = 0; });
        void now;
      }
      function pose(now) {
        const kd = KD(), u0 = U(), cr = Math.cos(b.roll), belly = cr < 0;
        const F = bkFrame({ x: b.x, y: b.y, a: b.a, zc: b.zc, z: b.hop + (1 - cr) * 0.22 }, u0, b.roll), W = F.W, V = F.V, parts = [], shadow = [];
        const e1 = kd.ely, p1 = kd.pro, h1 = kd.head;
        const op = b.open * 0.5;
        const elys = [1, -1].map((sd) => { const o = op * sd; return { C: W(e1[0], sd * e1[2] * 0.5 * (1 + op * 0.6), 0.55 + op * 0.15), A: [V(1, 0, 0, e1[1]), V(0, Math.cos(o), Math.sin(o) * 0.8, e1[2] * 0.52), V(0, -Math.sin(o) * 0.8, Math.cos(o), e1[3])] }; });
        const dome = { C: W(e1[0], 0, 0.55), A: [V(1, 0, 0, e1[1]), V(0, 1, 0, e1[2]), V(0, 0, 1, e1[3])] };
        const pro = { C: W(p1[0], 0, 0.52), A: [V(1, 0, 0.1, p1[1]), V(0, 1, 0, p1[2]), V(-0.1, 0, 1, p1[3])] };
        const head = { C: W(h1[0], 0, 0.45), A: [V(1, 0, -0.15, h1[1]), V(0, 1, 0, h1[2]), V(0.15, 0, 1, h1[3])] };
        const topDraw = () => {
          if (b.open > 0.05) {
            // wing cases cracked open: the membranous wings show between them
            [1, -1].forEach((sd) => { const pts = [W(0.2, sd * 0.1, 0.6), W(-0.5, sd * (0.5 + op), 0.75), W(-1.2, sd * (0.6 + op * 1.5), 0.6), W(-1.3, sd * 0.1, 0.55)]; const Q = pts.map(K.pr); x.fillStyle = 'rgba(200,190,170,0.5)'; x.strokeStyle = 'rgba(80,60,40,0.5)'; x.lineWidth = 0.7; x.beginPath(); Q.forEach((q, i) => (i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1]))); x.closePath(); x.fill(); x.stroke(); });
            elys.forEach((Eo) => K.blob(Eo, kd.top, kd.gloss));
            return;
          }
          const e = K.blob(dome, kd.top, kd.gloss, 0.18);
          x.save(); x.beginPath(); K.ellPath(e); x.clip();
          x.strokeStyle = 'rgba(0,0,0,0.5)'; x.lineWidth = Math.max(0.7, u0 * 0.03 * e.k); K.sPoly(dome, [[0.98, 0], [-0.98, 0]]); x.stroke();
          if (kind === 'Ground beetle') { x.lineWidth = Math.max(0.5, u0 * 0.016 * e.k); [0.22, 0.42, 0.6, 0.76].forEach((t) => [1, -1].forEach((sd) => { x.strokeStyle = 'rgba(0,0,0,0.45)'; K.sPoly(dome, [[0.9, sd * t * 0.8], [0, sd * t], [-0.9, sd * t * 0.6]]); x.stroke(); x.strokeStyle = 'rgba(160,160,200,0.12)'; K.sPoly(dome, [[0.9, sd * (t * 0.8 + 0.04)], [0, sd * (t + 0.04)], [-0.9, sd * (t * 0.6 + 0.04)]]); x.stroke(); })); }
          if (kind === 'Ladybird') { x.fillStyle = '#0a0606'; [[0.55, 0, 0.17], [0.25, 0.45, 0.15], [-0.15, 0.3, 0.17], [-0.5, 0.55, 0.13], [0.25, -0.45, 0.15], [-0.15, -0.3, 0.17], [-0.5, -0.55, 0.13]].forEach(([s2, t, r]) => { const pts = []; for (let i = 0; i < 12; i++) { const an = (i / 12) * TAU; pts.push([s2 + Math.cos(an) * r, t + Math.sin(an) * r]); } K.sPoly(dome, pts); x.closePath(); x.fill(); }); }
          if (kind === 'Jewel beetle') { x.lineWidth = Math.max(0.5, u0 * 0.015 * e.k); x.strokeStyle = 'rgba(255,220,140,0.25)'; [0.3, 0.55, 0.78].forEach((t) => [1, -1].forEach((sd) => { K.sPoly(dome, [[0.85, sd * t * 0.85], [-0.85, sd * t * 0.7]]); x.stroke(); })); }
          x.restore();
          // a second, sharp glint for the lacquered look
          const g = K.glint(dome, 0.8); x.fillStyle = 'rgba(255,255,255,0.75)'; x.beginPath(); x.ellipse(g[0], g[1], Math.max(0.7, e.rx * 0.08), Math.max(0.5, e.ry * 0.05), e.rot, 0, TAU); x.fill();
        };
        const proDraw = () => {
          const e = K.blob(pro, kd.pt, kd.gloss, 0.2);
          if (kind === 'Ladybird') { x.save(); x.beginPath(); K.ellPath(e); x.clip(); x.fillStyle = 'rgba(245,240,230,0.92)'; [1, -1].forEach((sd) => { K.sPoly(pro, [[0.6, sd * 0.45], [0.2, sd * 0.85], [-0.6, sd * 0.9], [-0.4, sd * 0.5], [0.3, sd * 0.35]]); x.closePath(); x.fill(); }); x.restore(); }
        };
        const headDraw = () => {
          K.blob(head, kd.pt, kd.gloss * 0.8, 0.25);
          [1, -1].forEach((sd) => { const p = K.onS(head, 0.25, sd * 0.85); x.fillStyle = kind === 'Ladybird' ? '#f2eee6' : '#0a0a0a'; x.beginPath(); x.arc(p[0], p[1], Math.max(0.6, u0 * 0.045 * p[3]), 0, TAU); x.fill(); });
        };
        const bellyDraw = (Eo, lines) => { const e = K.blob(Eo, BE_BELLY, 0.45); if (lines) { x.save(); x.beginPath(); K.ellPath(e); x.clip(); x.strokeStyle = 'rgba(160,150,140,0.25)'; x.lineWidth = Math.max(0.5, u0 * 0.02 * e.k); for (let i = 0; i < 5; i++) { const s2 = 0.5 - i * 0.28; K.sPoly(Eo, [[s2, -0.9], [s2 - 0.08, 0], [s2, 0.9]], -1); x.stroke(); } x.restore(); } };
        if (belly) {
          parts.push({ d: K.dep(dome.C), f: () => bellyDraw(dome, true) }); parts.push({ d: K.dep(pro.C), f: () => bellyDraw(pro, false) }); parts.push({ d: K.dep(head.C), f: () => bellyDraw(head, false) });
        } else {
          parts.push({ d: K.dep(dome.C), f: topDraw }); parts.push({ d: K.dep(pro.C), f: proDraw }); parts.push({ d: K.dep(head.C), f: headDraw });
        }
        shadow.push(dome, pro, head);
        // mandibles and antennae
        const antL = kd.ant, antn = [1, -1].map((sd, k) => { const sw = Math.sin(now * 2.2 + k * 2) * 0.25, pts = [W(h1[0] + h1[1] * 0.6, sd * 0.15, 0.5)]; const n = kind === 'Ground beetle' ? 6 : 3; for (let i = 1; i <= n; i++) { const t = i / n, a = sd * (0.35 + sw + t * 0.4), L = antL * t; pts.push(W(h1[0] + h1[1] * 0.6 + Math.cos(a) * L, sd * 0.15 + Math.sin(a) * L, 0.5 + Math.sin(Math.PI * t) * 0.15)); } return pts; });
        parts.push({ d: K.dep(head.C) - 1, f: () => { antn.forEach((pts) => { const Q = K.line(pts, 0.035 * u0, kd.leg[2]); if (kind !== 'Ground beetle') { const t = Q[Q.length - 1]; x.fillStyle = kd.leg[2]; x.beginPath(); x.arc(t[0], t[1], Math.max(0.8, u0 * 0.05 * t[3]), 0, TAU); x.fill(); } }); if (kind === 'Ground beetle') [1, -1].forEach((sd) => K.line([W(h1[0] + 0.12, sd * 0.1, 0.4), W(h1[0] + 0.32, sd * 0.06, 0.38)], 0.05 * u0, '#111')); } });
        // six legs: planted on the boards, or cycling in the air from the body frame
        const L = kd.legL;
        b.feet.forEach((f) => {
          const hip = W(BE_HIP[f.j][0], f.s * BE_HIP[f.j][1], 0.3), ph = now * 9 + f.ph + f.j * 1.3;
          const tuck = b.tuck, airB = [BE_REST[f.j][0] * 0.8 + Math.sin(ph) * 0.25 * (1 - tuck), f.s * (0.75 + Math.cos(ph) * 0.15) * (1 - tuck * 0.6), -0.55 + Math.sin(ph + 1) * 0.25 * (1 - tuck)];
          const air = tuck > 0.05 && b.mode === 'dead' ? W(BE_REST[f.j][0] * 0.5, f.s * 0.45, 0.15) : W(airB[0], airB[1], airB[2]), base = [f.p[0], f.p[1], f.z];
          const foot = f.air ? V3.lerp(base, air, f.air) : base, pts = bkLeg(hip, foot, L[0] * u0, L[1] * u0, L[2] * u0, 0.4);
          parts.push({ d: K.dep(pts[1]) + (belly ? -1 : 0), f: () => K.chain(pts, [0.06 * u0, 0.055 * u0, 0.036 * u0, 0.018 * u0], kd.leg) });
          shadow.push({ line: pts, w: 0.08 * u0 });
        });
        return { parts, shadow };
      }

      K.cv.c.addEventListener('pointerdown', (e) => { const r = K.cv.c.getBoundingClientRect(), [X, Y] = K.world(e.clientX - r.left, e.clientY - r.top); if (Math.hypot(X - b.x, Y - b.y) < 2.2 * U()) flip(); });
      const LABEL = { pause: 'still', walk: 'walking', run: 'running away', dead: 'playing dead', flip: 'flipped!', back: 'stuck on its back, kicking', right: 'rolling the right way up' };
      let autoT = 6;
      const L1 = loop((dt, now) => {
        dt = Math.min(dt, 1 / 30); if (!(dt > 0)) return; K.Tk.decay(dt);
        K.sync(); if (P.kind !== kind) { kind = P.kind; b.feet.forEach((f) => (f.p = rest(f, 0))); }
        const cur = K.cursor();
        if (K.idle.idle(6000) && b.mode === 'pause') { autoT -= dt; if (autoT <= 0) { flip(); autoT = rand(9, 14); } }
        think(dt, cur, now); move(dt); legsAir(dt, now);
        if (b.mode !== 'flip' && b.mode !== 'back' && b.mode !== 'right') bkGait(b, b.feet, dt, { S: U(), dur: 0.13 / Math.sqrt(KD().speed), durK: 0.004, lead: 0.6, lift: 0.3, thr: [0.45, 0.3], rest });
        const G = pose(now);
        K.drawFloor();
        K.shadowBegin(); G.shadow.forEach((q) => { if (q.line) K.shLine(q.line, q.w); else K.shEll(q); }); K.shadowEnd(0.5);
        K.ao([b.x - Math.cos(b.a) * 0.2 * U(), b.y - Math.sin(b.a) * 0.2 * U()], 1.2 * U(), 0.8 * U(), 0.3, b.a);
        G.parts.sort((a, c) => c.d - a.d).forEach((q) => q.f());
        K.ring(cur);
        const label = LABEL[b.mode] || '';
        K.label(label, 'rgba(255,240,220,0.8)');
        K.read(api, { beetle: label, species: kind, flipped: String(b.flips), 'righted itself': String(b.rights) });
      });
      return { start() { L1.start(); }, stop() { L1.stop(); }, act(k) { if (k === 'flip') flip(); } };
    },
  });

  /* ───────── Water strider: walking on a skin of water ───────── */
  const WS_BODY = [[0, '#6a6058'], [0.35, '#3a322c'], [0.8, '#1a1612'], [1, '#0c0a08']], WS_LEG = ['#7a7066', '#3c342e', '#1e1a16', '#0e0c0a'];
  const WS_LEGS = [ // hip u, v, rest foot u, v, femur, tibia, tarsus
    { j: 0, hip: [0.62, 0.08], rest: [1.15, 0.5], l: [0.42, 0.36, 0.16], dimple: 0.16 },
    { j: 1, hip: [0.18, 0.1], rest: [0.55, 2.55], l: [1.45, 1.15, 0.85], dimple: 0.42 },
    { j: 2, hip: [0.05, 0.08], rest: [-2.35, 1.15], l: [1.5, 0.95, 0.5], dimple: 0.38 },
  ];
  const FLOOR_BED = {
    cell: 50, glow: 0.2, vig: 0.45,
    base(X, Y, c) { const n = 0.5 * spNoise(X * 0.01, Y * 0.01) + 0.3 * spNoise(X * 0.035 + 8, Y * 0.035) + 0.2 * spNoise(X * 0.12, Y * 0.12 + 1); c[0] = 92 + n * 40; c[1] = 96 + n * 38; c[2] = 72 + n * 26; },
    scatter(g, r, X0, Y0, C, cam, w, h) {
      // pebbles on the stream bed, seen through a little water
      const n = 9 + Math.floor(r() * 6);
      for (let m = 0; m < n; m++) {
        const X = X0 + r() * C, Y = Y0 + r() * C, big = r(), rad = big > 0.9 ? 4 + r() * 6 : big > 0.6 ? 1.6 + r() * 2.4 : 0.6 + r() * 0.8, tone = r(), p = cam.pr(X, Y, 0); if (p[0] < -20 || p[0] > w + 20 || p[1] < -20 || p[1] > h + 20) continue;
        const rx = rad * p[3] * (0.8 + r() * 0.4), ry = rad * p[3] * (0.35 + 0.65 * cam.sp), an = r() * 0.6 - 0.3, cR = 70 + tone * 90, col = `${(cR + 6) | 0},${(cR + 10) | 0},${(cR - 8) | 0}`;
        g.fillStyle = 'rgba(20,24,14,0.35)'; g.beginPath(); g.ellipse(p[0] + rx * 0.25, p[1] + ry * 0.5, rx, ry, an, 0, TAU); g.fill();
        const gr = g.createRadialGradient(p[0] - rx * 0.35, p[1] - ry * 0.4, 0, p[0], p[1], Math.max(rx, ry)); gr.addColorStop(0, `rgb(${(cR + 50) | 0},${(cR + 52) | 0},${(cR + 30) | 0})`); gr.addColorStop(1, `rgb(${col})`);
        g.fillStyle = gr; g.beginPath(); g.ellipse(p[0], p[1], rx, ry, an, 0, TAU); g.fill();
      }
    },
    over(g, cam, w, h) { g.fillStyle = 'rgba(30,70,60,0.28)'; g.fillRect(0, 0, w, h); },
  };

  add({
    section: SEC2,
    name: 'Water strider',
    desc: 'Water striders skating on a still pond over a pebbly bed. Each one rows with its long middle legs and glides, and its feet press dimples into the surface that cast round shadows with bright rims on the bottom. Click the water to drop an insect: the striders feel the ripples and race to grab it.',
    stack: 'Canvas 2D · 3D perspective camera · rowing gait · ripples · caustics · surface-dimple shadows',
    thought: [
      ['Idea', 'The giveaway of a water strider in real life is not the insect, it is its shadow: six round dark spots with glowing rims on the stream bed, one under each foot. The feet do not break the surface, they dent it, and each dent bends the light like a little lens. That is the picture this card is built around.'],
      ['How', 'The bed is painted once; the water is drawn over it every frame: moving caustics, a sky reflection that grows toward the far edge, and ripple rings in floor coordinates. A strider rows: its middle feet grip the water while the body surges forward, then lift and swing back while it glides and slows. Every stroke leaves two sets of rings. The long hind legs trail and steer; the short front legs are for grabbing.'],
      ['Detail', 'Each foot dimple is drawn twice: a dent on the surface with a bright edge, and a larger round shadow on the bed, offset by the light direction, with a bright ring around it where the dent focuses light. Striders hunt by feel: a struggling insect sends out rings, every strider within range turns toward it and rows over, and the first one to arrive grabs it with its front legs. Rush the cursor at one and it skitters away with a jump.'],
    ],
    controls: [
      { type: 'range', key: 'n', label: 'Striders', min: 1, max: 5, step: 1, value: 3 },
      { type: 'range', key: 'size', label: 'Size', min: 0.6, max: 1.4, step: 0.05, value: 1, unit: '×' },
      { type: 'range', key: 'tilt', label: 'Camera tilt', min: 35, max: 90, step: 1, value: 58, unit: '°' },
      { type: 'toggle', key: 'caus', label: 'Caustics', value: true },
      { type: 'toggle', key: 'auto', label: 'Drop insects on their own', value: true },
      { type: 'button', key: 'bug', label: 'Drop an insect' },
    ],
    build(s, P, api) {
      const K = bugScene(s, P, { unit: [0.046, 11, 24], tilt: 58, margin: [3, 3, 3.5], floor: FLOOR_BED, shadow: '#060c08' });
      const x = K.x, cam = K.cam, DP = 2.6; // depth of the bed below the surface, in body units
      const flyKit = bkFlies(K, { scale: 0.55 });
      let striders = [], rings = [], bugs = [], weed = [], caught = 0, strokes = 0, autoT = 3;
      // a caustic tile: ridged noise, sharpened into the bright web light makes under rippling water
      const ct = document.createElement('canvas'); ct.width = ct.height = 128; { const cx = ct.getContext('2d'), id = cx.createImageData(128, 128), d = id.data; for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) { const nx = i / 128, ny = j / 128; const T2 = TAU, v0 = (Math.cos(T2 * (nx * 2 + 0.25 * Math.sin(T2 * ny * 3))) + Math.cos(T2 * (ny * 2 + 0.25 * Math.sin(T2 * nx * 3))) + Math.cos(T2 * ((nx + ny) * 3 + 0.2 * Math.sin(T2 * (nx - ny) * 2)))) / 3, v = Math.pow(Math.max(0, 1 - Math.abs(v0) * 2.2), 3); const o = (j * 128 + i) * 4; d[o] = 255; d[o + 1] = 255; d[o + 2] = 235; d[o + 3] = Math.min(255, v * 255); } cx.putImageData(id, 0, 0); }
      function makeStrider(i) {
        const r = spRand(911 * (i + 1)), [X, Y] = K.randPt(0.7);
        const w = { x: X, y: Y, a: r() * TAU, v: 0, w: 0, wantA: 0, mode: 'glide', t: r() * 2, st: 0, feet: [], k: 0.9 + r() * 0.2, prey: null, hop: 0, anchor: null, rec: 1, said: 0 };
        w.wantA = w.a; [1, -1].forEach((sd) => WS_LEGS.forEach((L) => w.feet.push({ s: sd, L, p: null })));
        return w;
      }
      const restW = (w, L, sd, du = 0) => { const U = K.S * w.k, ca = Math.cos(w.a), sa = Math.sin(w.a), u = (L.rest[0] + du) * U, v = sd * L.rest[1] * U; return [w.x + ca * u - sa * v, w.y + sa * u + ca * v]; };
      function ring(X, Y, amp = 1) { rings.push({ x: X, y: Y, r: 0, t: 0, a: amp }); if (rings.length > 90) rings.shift(); }
      function dropBug(px, py) {
        let X, Y; if (px != null) [X, Y] = K.world(px, py); else [X, Y] = K.randPt(0.75);
        const b = { x: X, y: Y, z: 0.05 * K.S, a: rand(0, TAU), st: 'ground', groom: 1, ph: rand(0, 9), gT: 1e9, tt: 1e9, hop: 0, pulse: 0, held: null };
        bugs.push(b); if (bugs.length > 3) bugs.shift(); ring(X, Y, 1.6); ring(X, Y, 1.0);
      }
      K.cv.onresize();
      for (let i = 0; i < 6; i++) { const [X, Y] = K.randPt(0.95); weed.push({ x: X, y: Y, a: rand(0, TAU), r: rand(0.5, 0.9), vx: rand(-0.15, 0.15), vy: rand(-0.1, 0.1) }); }

      function think(w, dt, cur, now) {
        const U = K.S * w.k; w.t -= dt;
        let target = null;
        if (w.prey) { w.mode = 'feed'; w.v *= Math.exp(-dt * 3); if (w.t <= 0) { const b = w.prey; bugs.splice(bugs.indexOf(b), 1); w.prey = null; w.mode = 'glide'; w.t = 1; } return; }
        // a struggling insect within range: they feel the rings and go for it
        let bd = 14 * U; bugs.forEach((b) => { if (b.held) return; const d = Math.hypot(b.x - w.x, b.y - w.y); if (d < bd) { bd = d; target = b; } });
        let flee = null;
        if (cur) { const d = Math.hypot(w.x - cur.X, w.y - cur.Y) / U; if ((d < 4 && cur.sp > 350) || d < 1.6) flee = Math.atan2(w.y - cur.Y, w.x - cur.X); }
        striders.forEach((o) => { if (o === w) return; const d = Math.hypot(o.x - w.x, o.y - w.y); if (d < 3 * U && !target) flee = flee ?? Math.atan2(w.y - o.y, w.x - o.x); });
        if (target) { w.wantA = Math.atan2(target.y - w.y, target.x - w.x); const hx = w.x + Math.cos(w.a) * 1.4 * U, hy = w.y + Math.sin(w.a) * 1.4 * U; if (Math.hypot(target.x - hx, target.y - hy) < 0.9 * U) { w.prey = target; target.held = w; caught++; w.t = rand(4, 7); return; } }
        else if (flee != null) w.wantA = flee;
        else if (w.t <= 0) { w.wantA = w.a + rand(-1.2, 1.2); if (!K.inView(w.x + Math.cos(w.wantA) * 5 * U, w.y + Math.sin(w.wantA) * 5 * U, U)) w.wantA = Math.atan2(lerp(K.bounds.yMin, K.bounds.yMax, 0.5) - w.y, -w.x); w.t = rand(0.8, 2.5); w.wantRow = Math.random() < 0.7; }
        // row when gliding has slowed: hard toward prey or away from danger, gently otherwise
        const urgent = !!target || flee != null;
        if (w.mode === 'glide' && w.rec >= 1 && (w.v < (urgent ? 5 : 1.2) * U) && (urgent || w.wantRow)) { w.mode = 'stroke'; w.st = 0; w.power = flee != null && cur ? 2.2 : urgent ? 1.5 : rand(0.6, 1); if (flee != null && cur) w.hop = 1; w.anchor = [1, -1].map((sd) => restW(w, WS_LEGS[1], sd, 0.2)); w.wantRow = false; }
      }
      function move(w, dt) {
        const U = K.S * w.k;
        const da = wrapA(w.wantA - w.a), rate = w.mode === 'stroke' ? 7 : 1.8, turn = clamp(da, -rate * dt, rate * dt); w.a = wrapA(w.a + turn); w.w = turn / dt;
        if (w.mode === 'stroke') {
          // the middle feet grip the water while the body surges past them
          w.st += dt; w.v += (12 * U * w.power) * dt / 0.14 * (Math.abs(da) < 1.2 ? 1 : 0.3);
          if (w.st >= 0.14) { w.mode = 'glide'; w.rec = 0; w.anchor.forEach((p) => { ring(p[0], p[1], 0.8 * w.power); ring(p[0], p[1], 0.5 * w.power); }); strokes++; w.recFrom = w.anchor.map((p) => p.slice()); }
        } else { w.v *= Math.exp(-dt * 1.6); w.rec = Math.min(1, w.rec + dt / 0.22); }
        w.hop = Math.max(0, w.hop - dt * 3);
        w.x += Math.cos(w.a) * w.v * dt; w.y += Math.sin(w.a) * w.v * dt;
        if (!K.inView(w.x, w.y, U)) { w.wantA = Math.atan2(lerp(K.bounds.yMin, K.bounds.yMax, 0.5) - w.y, -w.x); }
        K.clampB(w, U * 0.5);
      }
      function pose(w, now) {
        const U = K.S * w.k, hz = 0.32 + Math.sin(Math.PI * Math.min(1, (1 - w.hop))) * 1.2 * w.hop;
        const F = bkFrame({ x: w.x, y: w.y, a: w.a, z: 0 }, U), W = F.W, V = F.V;
        const head = { C: W(0.98, 0, hz + 0.02), A: [V(1, 0, 0, 0.16), V(0, 1, 0, 0.1), V(0, 0, 1, 0.08)] };
        const thx = { C: W(0.35, 0, hz), A: [V(1, 0, 0.05, 0.55), V(0, 1, 0, 0.15), V(0, 0, 1, 0.11)] };
        const abd = { C: W(-0.55, 0, hz - 0.02), A: [V(1, 0, -0.05, 0.48), V(0, 1, 0, 0.11), V(0, 0, 1, 0.08)] };
        const legs = w.feet.map((f) => {
          const L = f.L; let foot;
          if (L.j === 1) {
            if (w.mode === 'stroke' && w.anchor) foot = w.anchor[f.s > 0 ? 0 : 1];
            else if (w.rec < 1 && w.recFrom) { const r = restW(w, L, f.s, 0.2), e = E.smooth(w.rec), p = w.recFrom[f.s > 0 ? 0 : 1]; foot = [lerp(p[0], r[0], e), lerp(p[1], r[1], e)]; }
            else foot = restW(w, L, f.s, 0.2);
          } else foot = restW(w, L, f.s);
          const lift = L.j === 1 && w.rec < 1 && w.mode === 'glide' ? Math.sin(Math.PI * w.rec) * 0.4 * U : 0, fz = w.hop > 0.05 ? w.hop * 0.8 * U : lift;
          f.p = foot; f.z = fz;
          const pts = bkLeg(W(L.hip[0], f.s * L.hip[1], hz - 0.05), [foot[0], foot[1], fz], L.l[0] * U, L.l[1] * U, L.l[2] * U, 0.02);
          return { f, pts, contact: fz < 0.05 * U };
        });
        const ant = [1, -1].map((sd) => [W(1.1, sd * 0.05, hz + 0.05), W(1.5, sd * 0.25, hz + 0.18), W(1.85, sd * 0.38, hz + 0.1)]);
        return { U, head, thx, abd, legs, ant, W };
      }
      function drawStrider(w, G) {
        const U = G.U, dC = K.dep(G.thx.C), far = [], near = [];
        G.legs.forEach((L) => (K.dep(L.pts[1]) > dC ? far : near).push(L));
        const leg = (L) => K.chain(L.pts, [0.05 * U, 0.04 * U, 0.03 * U, 0.02 * U], WS_LEG);
        far.forEach(leg);
        [G.abd, G.thx, G.head].sort((a, b) => K.dep(b.C) - K.dep(a.C)).forEach((Eo) => { const e = K.blob(Eo, WS_BODY, 0.25); if (Eo === G.thx) { x.save(); x.beginPath(); K.ellPath(e); x.clip(); x.strokeStyle = 'rgba(200,180,150,0.25)'; x.lineWidth = Math.max(0.5, U * 0.025); K.sPoly(Eo, [[0.9, 0.5], [-0.9, 0.55]]); x.stroke(); K.sPoly(Eo, [[0.9, -0.5], [-0.9, -0.55]]); x.stroke(); x.restore(); } });
        [1, -1].forEach((sd) => { const p = K.onS(G.head, 0.3, sd * 0.85); x.fillStyle = '#2a1e14'; x.beginPath(); x.arc(p[0], p[1], Math.max(0.6, U * 0.06 * p[3]), 0, TAU); x.fill(); });
        G.ant.forEach((a) => K.line(a, 0.02 * U, 'rgba(30,26,22,0.9)'));
        near.forEach(leg);
      }
      // where a leg touches the water: the dent, and the round lens-shadow it throws on the bed
      function dimples(G, bed) {
        const U = G.U;
        G.legs.forEach((L) => {
          if (!L.contact) return; const a = L.pts[2], b = L.pts[3], r = L.f.L.dimple * U;
          for (let k = 0; k < (L.f.L.j ? 2 : 1); k++) {
            const t = L.f.L.j ? 0.35 + k * 0.5 : 1, X = lerp(a[0], b[0], t), Y = lerp(a[1], b[1], t);
            if (bed) {
              const p = K.prS(X, Y, DP * U), R = r * p[3] * 1.5, ry = R * Math.max(0.35, cam.sp);
              x.save(); x.translate(p[0], p[1]); x.scale(1, ry / R);
              const g = x.createRadialGradient(0, 0, 0, 0, 0, R * 1.45); g.addColorStop(0, 'rgba(10,16,10,0.55)'); g.addColorStop(0.55, 'rgba(10,16,10,0.42)'); g.addColorStop(0.7, 'rgba(255,250,215,0.55)'); g.addColorStop(0.82, 'rgba(255,250,215,0.18)'); g.addColorStop(1, 'rgba(255,250,215,0)');
              x.fillStyle = g; x.beginPath(); x.arc(0, 0, R * 1.45, 0, TAU); x.fill(); x.restore();
            } else {
              const p = cam.pr(X, Y, 0), R = r * p[3] * 0.8, ry = R * Math.max(0.35, cam.sp);
              x.save(); x.translate(p[0], p[1]); x.scale(1, ry / R); const g = x.createRadialGradient(0, -R * 0.2, 0, 0, 0, R); g.addColorStop(0, 'rgba(0,10,8,0.25)'); g.addColorStop(0.7, 'rgba(0,10,8,0.1)'); g.addColorStop(0.85, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.arc(0, 0, R, 0, TAU); x.fill(); x.restore();
            }
          }
        });
      }

      K.cv.c.addEventListener('pointerdown', (e) => { const r = K.cv.c.getBoundingClientRect(); dropBug(e.clientX - r.left, e.clientY - r.top); });
      let cT = 0;
      const L1 = loop((dt, now) => {
        dt = Math.min(dt, 1 / 30); if (!(dt > 0)) return; K.Tk.decay(dt);
        K.sync();
        while (striders.length < P.n) striders.push(makeStrider(striders.length));
        if (striders.length > P.n) { striders.slice(P.n).forEach((w) => { if (w.prey) w.prey.held = null; }); striders.length = P.n; }
        const cur = K.cursor();
        if (P.auto && K.idle.idle() && !bugs.length) { autoT -= dt; if (autoT <= 0) { dropBug(); autoT = rand(6, 10); } }
        // the insect struggles, sending out rings
        bugs.forEach((b) => { b.pulse -= dt; if (b.pulse <= 0 && !b.held) { ring(b.x, b.y, rand(0.4, 0.8)); b.pulse = rand(0.25, 0.7); } if (!b.held) { b.a += Math.sin(now * 3 + b.ph) * dt * 0.8; } });
        striders.forEach((w) => { think(w, dt, cur, now); move(w, dt); });
        striders.forEach((w) => { if (w.prey) { const U = K.S * w.k; w.prey.x = w.x + Math.cos(w.a) * 1.35 * U; w.prey.y = w.y + Math.sin(w.a) * 1.35 * U; } });
        rings.forEach((r) => { r.t += dt; r.r += dt * 6 * K.S; }); rings = rings.filter((r) => r.t < 2.2);
        weed.forEach((q) => { q.x += q.vx * K.S * dt; q.y += q.vy * K.S * dt; q.a += dt * 0.05; if (!K.inView(q.x, q.y, -2 * K.S)) { q.vx *= -1; q.vy *= -1; } });
        const G = striders.map((w) => pose(w, now));

        // ── the bed, light through the water, shadows, then the surface and what stands on it ──
        K.drawFloor();
        if (P.caus) {
          cT += dt; x.save(); x.globalCompositeOperation = 'lighter'; x.globalAlpha = 0.07;
          [[0, 1.7, 22, 9], [1, 2.6, -15, 13]].forEach(([k, sc, vx, vy]) => { const S2 = 128 * sc * (K.S / 14); const pat = x.createPattern(ct, 'repeat'); const m = new DOMMatrix().translateSelf((cT * vx) % S2, (cT * vy) % S2).scaleSelf(S2 / 128, (S2 / 128) * Math.max(0.4, cam.sp)); pat.setTransform(m); x.fillStyle = pat; x.fillRect(0, 0, K.w, K.h); void k; });
          x.restore();
        }
        K.shadowBegin(); const shx = K.shx;
        G.forEach((g) => { [g.head, g.thx, g.abd].forEach((Eo) => { const e = spEll(K.prS, [Eo.C[0], Eo.C[1], Eo.C[2] + DP * g.U], Eo.A); shx.beginPath(); shx.ellipse(e.x, e.y, e.rx, e.ry, e.rot, 0, TAU); shx.fill(); }); g.legs.forEach((L) => K.shLine(L.pts.map((p) => [p[0], p[1], p[2] + DP * g.U]), 0.04 * g.U)); });
        weed.forEach((q) => { const p = K.prS(q.x, q.y, DP * K.S); shx.beginPath(); shx.ellipse(p[0], p[1], q.r * K.S * p[3], q.r * K.S * p[3] * 0.7 * Math.max(0.35, cam.sp), q.a, 0, TAU); shx.fill(); });
        bugs.forEach((b) => { const p = K.prS(b.x, b.y, DP * K.S); shx.beginPath(); shx.ellipse(p[0], p[1], 0.35 * K.S * p[3], 0.25 * K.S * p[3], 0, 0, TAU); shx.fill(); });
        K.shadowEnd(0.42, 1.2);
        G.forEach((g) => dimples(g, true));
        // the surface: sky reflection toward the far edge, ripple rings
        const sky = x.createLinearGradient(0, 0, 0, K.h * 0.75); sky.addColorStop(0, 'rgba(225,238,245,0.42)'); sky.addColorStop(0.5, 'rgba(225,238,245,0.12)'); sky.addColorStop(1, 'rgba(225,238,245,0)'); x.fillStyle = sky; x.fillRect(0, 0, K.w, K.h);
        rings.forEach((r) => { const p = cam.pr(r.x, r.y, 0), al = r.a * (1 - r.t / 2.2) ** 1.5 * 0.3, R = r.r * p[3], ry = R * Math.max(0.3, cam.sp); if (R < 0.5) return; x.lineWidth = Math.max(0.7, 1.1 * p[3]); x.strokeStyle = `rgba(255,255,255,${al})`; x.beginPath(); x.ellipse(p[0], p[1] - 0.6, R, ry, 0, 0, TAU); x.stroke(); x.strokeStyle = `rgba(0,20,16,${al * 0.7})`; x.beginPath(); x.ellipse(p[0], p[1] + 0.9, R * 0.95, ry * 0.95, 0, 0, TAU); x.stroke(); });
        weed.forEach((q) => { const p = cam.pr(q.x, q.y, 0), rx = q.r * K.S * p[3], ry = rx * 0.7 * Math.max(0.35, cam.sp); const g = x.createRadialGradient(p[0] - rx * 0.3, p[1] - ry * 0.3, 0, p[0], p[1], rx); g.addColorStop(0, '#b8d86a'); g.addColorStop(1, '#4a7a24'); x.fillStyle = g; x.beginPath(); x.ellipse(p[0], p[1], rx, ry, q.a, 0, TAU); x.fill(); x.fillStyle = 'rgba(255,255,255,0.4)'; x.beginPath(); x.ellipse(p[0] - rx * 0.3, p[1] - ry * 0.3, rx * 0.25, ry * 0.15, q.a, 0, TAU); x.fill(); });
        G.forEach((g) => dimples(g, false));
        const acts = [];
        bugs.forEach((b) => acts.push({ d: K.dep([b.x, b.y, 0]), f: () => flyKit.draw(b, now) }));
        striders.forEach((w, i) => acts.push({ d: K.dep([w.x, w.y, 0]), f: () => drawStrider(w, G[i]) }));
        acts.sort((a, b) => b.d - a.d).forEach((q) => q.f());
        K.ring(cur);
        const feeding = striders.filter((w) => w.prey).length, hunting = bugs.some((b) => !b.held);
        const label = feeding ? 'feeding' : hunting ? 'racing to the ripples' : 'skating and gliding';
        K.label(label, 'rgba(230,240,235,0.8)');
        K.read(api, { striders: label, strokes: String(strokes), 'insects caught': String(caught), ripples: String(rings.length) });
      });
      return { start() { L1.start(); }, stop() { L1.stop(); }, act(k) { if (k === 'bug') dropBug(); } };
    },
  });
})();
