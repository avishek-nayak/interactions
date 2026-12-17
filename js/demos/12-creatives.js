/* ─────────────────────────────────────────────────────────────
   Creatives · expressive one-off interactions
   Glass, light, water, paper and silk: each card is a small scene with
   its own physics or shader. Most are plain Canvas 2D or WebGL; Silk page
   uses Three.js through the xyz loader, so the library loads once.
   Each build carries a `thought` (idea, how, detail) for the right panel.
   ───────────────────────────────────────────────────────────── */
(function () {
  const { add, css, loop, clamp, lerp, rand } = IX;
  const INK = '#141414', CARD = '#FBFAF7', PAPER = '#F3F2EE', PAPER2 = '#E9E7E1', LINE = '#D9D6CE', MUTED = '#8a867d', ACCENT = '#E8462B', HL = '#F4D35E';
  const SEC = 'creatives';
  const FONT = "'Karla', sans-serif";
  const TAU = Math.PI * 2;

  IX.sections[SEC] = {
    title: 'Creatives',
    intro: 'Expressive pieces built around one material or idea: glass that breaks, light you carry, water you touch, pages you turn or tear. Select a card to read the thinking behind it.',
    tags: ['Canvas 2D', 'WebGL shaders', 'Three.js', 'Physics'],
  };

  /* ── easing ── */
  const E = {
    out3: (t) => 1 - Math.pow(1 - t, 3),
    in3: (t) => t * t * t,
    io3: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    out5: (t) => 1 - Math.pow(1 - t, 5),
    back: (t, s = 1.70158) => 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2),
    smooth: (t) => t * t * (3 - 2 * t),
  };
  const sat = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
  const mixHex = (a, b, t) => {
    const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const A = p(a), B = p(b);
    return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')})`;
  };
  /* keyframed colour ramp: stops = [[t, '#hex'], ...] */
  const ramp = (stops) => (t) => {
    if (t <= stops[0][0]) return mixHex(stops[0][1], stops[0][1], 0);
    for (let i = 1; i < stops.length; i++) {
      if (t <= stops[i][0]) { const [t0, c0] = stops[i - 1], [t1, c1] = stops[i]; return mixHex(c0, c1, (t - t0) / (t1 - t0)); }
    }
    const l = stops[stops.length - 1][1];
    return mixHex(l, l, 0);
  };

  /* polygon helpers */
  function clipPoly(poly, inside, cut) {
    // Sutherland–Hodgman against one boundary: inside(p) -> bool, cut(a, b) -> intersection
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length], ia = inside(a), ib = inside(b);
      if (ia) out.push(a);
      if (ia !== ib) out.push(cut(a, b));
    }
    return out;
  }
  function clipRect(poly, x0, y0, x1, y1) {
    const lx = (x) => (a, b) => [x, a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0])];
    const ly = (y) => (a, b) => [a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]), y];
    poly = clipPoly(poly, (p) => p[0] >= x0, lx(x0));
    if (poly.length) poly = clipPoly(poly, (p) => p[0] <= x1, lx(x1));
    if (poly.length) poly = clipPoly(poly, (p) => p[1] >= y0, ly(y0));
    if (poly.length) poly = clipPoly(poly, (p) => p[1] <= y1, ly(y1));
    return poly;
  }
  /* keep the side of the line through m with normal n where dot(p - m, n) * sign >= 0 */
  function clipHalf(poly, m, n, sign = 1) {
    const f = (p) => ((p[0] - m[0]) * n[0] + (p[1] - m[1]) * n[1]) * sign;
    return clipPoly(poly, (p) => f(p) >= 0, (a, b) => { const fa = f(a), fb = f(b), t = fa / (fa - fb); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; });
  }
  const polyArea = (P) => { let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s) / 2; };
  const centroid = (P) => { let x = 0, y = 0; P.forEach((p) => { x += p[0]; y += p[1]; }); return [x / P.length, y / P.length]; };
  const tracePoly = (ctx, P) => { ctx.beginPath(); P.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); };

  /* offscreen canvas at device resolution, drawn in CSS pixels */
  function off(w, h, dprMax = 2) {
    const dpr = Math.min(dprMax, window.devicePixelRatio || 1);
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * dpr)); c.height = Math.max(1, Math.round(h * dpr));
    const x = c.getContext('2d');
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { c, x, w, h, dpr };
  }

  /* "is the visitor doing something?" — drives the auto demos */
  function idler(s, ms = 2200) {
    let last = -1e9;
    const poke = () => (last = performance.now());
    ['pointerdown', 'pointermove', 'wheel', 'keydown', 'touchstart'].forEach((ev) => s.addEventListener(ev, poke, { passive: true }));
    return { poke, idle: (t = ms) => performance.now() - last > t, since: () => performance.now() - last };
  }

  /* raw WebGL: one full-screen fragment shader (vUv: 0,0 = top-left, like a 2D canvas) */
  function glPass(box, frag) {
    const cv = document.createElement('canvas');
    cv.className = 'ix-cv';
    const gl = cv.getContext('webgl', { antialias: false, premultipliedAlpha: false, preserveDrawingBuffer: false });
    if (!gl) throw new Error('WebGL unavailable');
    box.appendChild(cv);
    const sh = (type, src) => {
      const o = gl.createShader(type);
      gl.shaderSource(o, src); gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o));
      return o;
    };
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 p;varying vec2 vUv;void main(){vUv=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}'));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, frag));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    gl.useProgram(pr);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const U = {};
    const u = (n) => (n in U ? U[n] : (U[n] = gl.getUniformLocation(pr, n)));
    const o = {
      gl, cv, w: 1, h: 1, dpr: 1, onresize: null,
      f(n, ...v) { const l = u(n); if (l) gl['uniform' + v.length + 'f'](l, ...v); },
      tex(unit, name, filter = gl.LINEAR) {
        const t = gl.createTexture();
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        const l = u(name); if (l) gl.uniform1i(l, unit);
        return {
          img(src) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); },
          data(wd, ht, arr) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, wd, ht, 0, gl.RGBA, gl.UNSIGNED_BYTE, arr); },
        };
      },
      draw() { gl.viewport(0, 0, cv.width, cv.height); gl.drawArrays(gl.TRIANGLES, 0, 3); },
    };
    const fit = () => {
      const w = box.clientWidth, h = box.clientHeight;
      if (!w || !h) return;
      o.dpr = Math.min(2, window.devicePixelRatio || 1);
      o.w = w; o.h = h;
      cv.width = Math.round(w * o.dpr); cv.height = Math.round(h * o.dpr);
      o.f('uRes', w, h);
      if (o.onresize) o.onresize();
    };
    new ResizeObserver(fit).observe(box);
    o.fit = fit;
    fit();
    return o;
  }

  /* an inner scroll box with a sticky view: the card becomes a small page */
  function scroller(s, screens, inner) {
    s.insertAdjacentHTML('beforeend', `<div class="cr-sc"><div class="cr-tall" style="height:${screens * 100}%"><div class="cr-view" style="height:${100 / screens}%">${inner}<div class="cr-hint">Scroll inside</div></div></div></div>`);
    const sc = s.querySelector('.cr-sc'), view = s.querySelector('.cr-view'), hint = s.querySelector('.cr-hint');
    const st = { sc, view, p: 0, target: 0, v: 0, auto: true, user: -1e9, dir: 1, hold: 0 };
    const mark = () => { st.user = performance.now(); hint.style.opacity = 0; };
    ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach((ev) => sc.addEventListener(ev, mark, { passive: true }));
    // smooth the scroll position; when idle and auto is on, scroll for the visitor
    st.step = (dt) => {
      const max = sc.scrollHeight - sc.clientHeight;
      if (st.auto && performance.now() - st.user > 4000 && max > 0) {
        if (st.hold > 0) st.hold -= dt;
        else {
          sc.scrollTop = clamp(sc.scrollTop + st.dir * max * dt * (st.dir > 0 ? 0.11 : 0.5), 0, max);
          if (st.dir > 0 && sc.scrollTop >= max - 1) { st.dir = -1; st.hold = 1.6; }
          else if (st.dir < 0 && sc.scrollTop <= 0) { st.dir = 1; st.hold = 1.2; }
        }
      }
      st.target = max > 0 ? sc.scrollTop / max : 0;
      const prev = st.p;
      st.p += (st.target - st.p) * (1 - Math.exp(-dt * 9));
      st.v = (st.p - prev) / Math.max(dt, 1e-3);
      return st.p;
    };
    st.top = () => { st.user = performance.now(); sc.scrollTo({ top: 0, behavior: 'smooth' }); };
    return st;
  }

  css(`
  .cr-sc{position:absolute;inset:0;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin}
  .cr-tall{position:relative}
  .cr-view{position:sticky;top:0;overflow:hidden}
  .cr-view .ix-cv{position:absolute;inset:0;width:100%;height:100%;display:block}
  .cr-hint{position:absolute;left:0;right:0;bottom:8px;text-align:center;font-size:12px;color:var(--muted);transition:opacity .4s;pointer-events:none;z-index:4}
  .cr-msg{font-size:13px;color:var(--muted)}
  .cr-free{position:absolute;inset:0;touch-action:none;-webkit-user-select:none;user-select:none}
  `);

  /* ── Glass shatter ── */
  add({
    section: SEC,
    name: 'Glass shatter',
    desc: 'Click the glass once to crack it and again to shatter it. The shards fall away to show the button behind, and pressing it rebuilds the glass.',
    stack: 'Canvas 2D · polygon clipping',
    thought: [
      ['Idea', 'Breaking something should feel physical, so the glass cracks on the first hit and only gives way on the second. The emergency box gives the gesture a reason: you break the glass to reach the button.'],
      ['How', 'From the impact point I cast slightly crooked rays out to the frame, with rings of cracks between them: the spider-web pattern real glass makes. Each cell becomes a shard that carries its own piece of the glass picture, so the printed words break apart with it.'],
      ['Detail', 'A shard’s path is worked out from time alone (launch speed, gravity, spin and a tilt that flashes as it catches the light), so rebuilding is just time played backwards. Pieces near the impact fly first and fastest, and a few big edge pieces hang in the frame for a moment before they drop.'],
    ],
    controls: [
      { type: 'range', key: 'rays', label: 'Cracks', min: 8, max: 22, step: 1, value: 14 },
      { type: 'range', key: 'grav', label: 'Gravity', min: 300, max: 2600, step: 50, value: 1400 },
      { type: 'toggle', key: 'auto', label: 'Rebuild on its own', value: true },
      { type: 'button', key: 'rebuild', label: 'Rebuild' },
    ],
    build(s, P, api) {
      s.innerHTML = '<div class="cr-sh"><div class="cr-sh-box"><small>In case of emergency</small><button class="cr-sh-btn" type="button">Press</button></div></div>';
      const btn = s.querySelector('.cr-sh-btn');
      const K = IX.canvas(s), ctx = K.ctx;
      const idle = idler(s, 2600);
      let x0, y0, x1, y1, glass = null;
      let state = 'intact', I = [0, 0], rays = [], rings = [], mids = [], radii = [], shards = [];
      let crackT = 0, t = 0, tEnd = 0, goneT = 0, rewT = 0, healT = 1, intactT = 0, autoCrack = false, shake = 0;

      function paintGlass() {
        const pad = 12;
        x0 = pad; y0 = pad; x1 = K.w - pad; y1 = K.h - pad;
        const g = off(K.w, K.h), x = g.x, pw = x1 - x0, ph = y1 - y0;
        x.save();
        x.beginPath(); x.rect(x0, y0, pw, ph); x.clip();
        x.fillStyle = 'rgba(190, 212, 216, 0.30)'; x.fillRect(x0, y0, pw, ph);
        // reflections: two soft diagonal bands
        [[0.16, 0.13, 0.5], [0.42, 0.05, 0.42], [0.78, 0.09, 0.28]].forEach(([c, wd, a]) => {
          const cx = x0 + c * pw, W = wd * pw;
          const gr = x.createLinearGradient(cx - W, 0, cx + W, 0);
          gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, `rgba(255,255,255,${a})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
          x.fillStyle = gr;
          x.beginPath(); x.moveTo(cx - W + ph * 0.6, y0); x.lineTo(cx + W + ph * 0.6, y0); x.lineTo(cx + W - ph * 0.6, y1); x.lineTo(cx - W - ph * 0.6, y1); x.closePath(); x.fill();
        });
        // words printed on the glass break with it
        x.fillStyle = ACCENT; x.textAlign = 'center'; x.textBaseline = 'middle';
        x.font = `${Math.round(clamp(pw / 15, 13, 19))}px ${FONT}`;
        if ('letterSpacing' in x) x.letterSpacing = '3px';
        x.fillText('BREAK GLASS', K.w / 2, y0 + 26);
        x.fillRect(K.w / 2 - pw * 0.16, y0 + 40, pw * 0.32, 1);
        x.restore();
        x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 1; x.strokeRect(x0 + 1.5, y0 + 1.5, pw - 3, ph - 3);
        glass = g;
      }

      function crack(pt) {
        I = pt;
        const N = P.rays | 0, slot = TAU / N;
        const corners = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]];
        const maxD = Math.max(...corners.map((c) => Math.hypot(c[0] - I[0], c[1] - I[1])));
        radii = [4];
        while (radii[radii.length - 1] < maxD * 1.1) radii.push(radii[radii.length - 1] * 1.55 + 9);
        const Kn = radii.length, base = rand(0, TAU);
        rays = [];
        for (let i = 0; i < N; i++) {
          const a = base + (i + rand(-0.25, 0.25)) * slot;
          let wob = 0;
          const pts = radii.map((r, k) => {
            if (k) wob = clamp(wob + rand(-0.03, 0.03), -0.2 * slot, 0.2 * slot);
            const rr = r * (k ? 1 + rand(-0.06, 0.06) : 1);
            return [I[0] + Math.cos(a + wob) * rr, I[1] + Math.sin(a + wob) * rr];
          });
          rays.push({ pts, len: rand(0.45, 1) });
        }
        rings = []; mids = [];
        for (let i = 0; i < N; i++) {
          const A = rays[i].pts, B = rays[(i + 1) % N].pts, ks = [0];
          for (let k = 1; k < Kn - 1; k++) if (Math.random() < (k < 3 ? 0.9 : 0.6)) ks.push(k);
          ks.push(Kn - 1);
          rings.push(ks);
          mids.push(radii.map((r, k) => {
            const m = [(A[k][0] + B[k][0]) / 2, (A[k][1] + B[k][1]) / 2];
            const dx = m[0] - I[0], dy = m[1] - I[1], d = Math.hypot(dx, dy) || 1, j = rand(-0.12, 0.12) * r * slot;
            return [m[0] + (dx / d) * j, m[1] + (dy / d) * j];
          }));
        }
        shards = [];
        for (let i = 0; i < N; i++) {
          const A = rays[i].pts, B = rays[(i + 1) % N].pts, ks = rings[i], M = mids[i];
          for (let q = 0; q < ks.length - 1; q++) {
            const ka = ks[q], kb = ks[q + 1], poly = [];
            for (let k = ka; k <= kb; k++) poly.push(A[k]);
            poly.push(M[kb]);
            for (let k = kb; k >= ka; k--) poly.push(B[k]);
            poly.push(M[ka]);
            const cp = clipRect(poly, x0, y0, x1, y1);
            if (cp.length < 3 || polyArea(cp) < 3) continue;
            const c = centroid(cp), area = polyArea(cp);
            const dx = c[0] - I[0], dy = c[1] - I[1], d = Math.hypot(dx, dy) || 1, near = 1 / (1 + d / 70);
            shards.push({
              c, area, pts: cp.map((p) => [p[0] - c[0], p[1] - c[1]]),
              delay: d / 1100 + rand(0, 0.06) + (area > 2400 && Math.random() < 0.35 ? rand(0.25, 0.7) : 0),
              vx: (dx / d) * (40 + 380 * near) + rand(-30, 30),
              vy: (dy / d) * (40 + 380 * near) + rand(-60, 10) - 40 * near,
              spin: rand(-1, 1) * (1.5 + 5 * near), axis: rand(0, Math.PI),
              tilt: rand(1.5, 5) * (Math.random() < 0.5 ? -1 : 1), grow: 0.2 * near,
            });
          }
        }
        state = 'cracked'; crackT = 0; shake = 0.16;
        tell();
      }
      function shatter() { state = 'falling'; t = 0; goneT = 0; autoCrack = false; tell(); }
      function rebuild() {
        if (state === 'falling' || state === 'gone') { tEnd = Math.min(t, 1.8); rewT = 0; state = 'rewind'; tell(); }
        else if (state === 'cracked') { state = 'intact'; healT = 0; tell(); }
      }
      const tell = () => {
        K.c.style.pointerEvents = state === 'intact' || state === 'cracked' ? 'auto' : 'none';
        K.c.style.cursor = state === 'intact' ? 'crosshair' : 'pointer';
        const label = { intact: 'intact', cracked: 'cracked', falling: 'shattering', gone: 'broken', rewind: 'rebuilding' }[state];
        api.read({ glass: label, shards: state === 'intact' ? '—' : String(shards.length), impact: state === 'intact' ? '—' : `${Math.round(I[0])}, ${Math.round(I[1])}` });
      };

      K.c.addEventListener('pointerdown', (e) => {
        const r = K.c.getBoundingClientRect(), p = [e.clientX - r.left, e.clientY - r.top];
        if (state === 'intact') { autoCrack = false; crack(p); }
        else if (state === 'cracked') shatter();
      });
      btn.addEventListener('click', () => {
        btn.classList.remove('hit'); void btn.offsetWidth; btn.classList.add('hit');
        rebuild();
      });

      const shardAt = (sh, time) => {
        const tau = time - sh.delay;
        if (tau <= 0) return null;
        return {
          x: sh.c[0] + sh.vx * tau, y: sh.c[1] + sh.vy * tau + 0.5 * P.grav * tau * tau,
          rot: sh.spin * tau, tilt: sh.tilt * tau, sc: 1 + sh.grow * Math.min(1, tau * 2),
        };
      };
      function drawInPlace(sh) {
        ctx.save();
        ctx.translate(sh.c[0], sh.c[1]);
        tracePoly(ctx, sh.pts);
        ctx.save(); ctx.clip(); ctx.drawImage(glass.c, -sh.c[0], -sh.c[1], K.w, K.h); ctx.restore();
        ctx.strokeStyle = 'rgba(20,20,20,.5)'; ctx.lineWidth = 0.7; ctx.stroke();
        ctx.restore();
      }
      function drawFlying(sh, q) {
        ctx.save();
        ctx.translate(q.x, q.y);
        ctx.rotate(q.rot + sh.axis);
        ctx.scale(Math.cos(q.tilt) * q.sc, q.sc);
        ctx.rotate(-sh.axis);
        tracePoly(ctx, sh.pts);
        ctx.save(); ctx.clip();
        ctx.drawImage(glass.c, -sh.c[0], -sh.c[1], K.w, K.h);
        const glint = Math.pow(Math.abs(Math.sin(q.tilt * 0.5 + sh.axis)), 10) * 0.6;
        ctx.fillStyle = `rgba(255,255,255,${0.08 + glint})`; ctx.fill();
        ctx.restore();
        ctx.strokeStyle = 'rgba(20,20,20,.55)'; ctx.lineWidth = 0.8; ctx.stroke();
        ctx.restore();
      }
      function drawCracks(grow, alpha) {
        ctx.save();
        ctx.beginPath(); ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.clip();
        const reach = (i) => radii[radii.length - 1] * rays[i].len * grow;
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        for (const pass of [['rgba(255,255,255,.9)', 1.6, 0.6], [`rgba(20,20,20,${0.8 * alpha})`, 0.8, 0]]) {
          ctx.strokeStyle = pass[0]; ctx.lineWidth = pass[1];
          ctx.beginPath();
          rays.forEach((ray, i) => {
            const R = reach(i);
            ctx.moveTo(ray.pts[0][0] + pass[2], ray.pts[0][1] + pass[2]);
            for (let k = 1; k < ray.pts.length; k++) {
              const a = ray.pts[k - 1], b = ray.pts[k];
              if (radii[k] <= R) ctx.lineTo(b[0] + pass[2], b[1] + pass[2]);
              else { const f = (R - radii[k - 1]) / (radii[k] - radii[k - 1]); if (f > 0) ctx.lineTo(a[0] + (b[0] - a[0]) * f + pass[2], a[1] + (b[1] - a[1]) * f + pass[2]); break; }
            }
          });
          rings.forEach((ks, i) => {
            const j = (i + 1) % rays.length, R = Math.min(reach(i), reach(j));
            ks.forEach((k) => {
              if (k === 0 || radii[k] > R) return;
              const a = rays[i].pts[k], m = mids[i][k], b = rays[j].pts[k];
              ctx.moveTo(a[0] + pass[2], a[1] + pass[2]); ctx.lineTo(m[0] + pass[2], m[1] + pass[2]); ctx.lineTo(b[0] + pass[2], b[1] + pass[2]);
            });
          });
          ctx.globalAlpha = pass[2] ? 0.55 * alpha : 1;
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
        const gl = ctx.createRadialGradient(I[0], I[1], 0, I[0], I[1], 16);
        gl.addColorStop(0, `rgba(255,255,255,${0.85 * alpha})`); gl.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = gl; ctx.fillRect(I[0] - 16, I[1] - 16, 32, 32);
        ctx.restore();
      }

      const L = loop((dt) => {
        if (!glass) return;
        ctx.clearRect(0, 0, K.w, K.h);
        // the auto demo: crack, shatter, rebuild
        intactT = state === 'intact' ? intactT + dt : 0;
        if (state === 'intact' && healT >= 1 && intactT > 1.2 && idle.idle()) { autoCrack = true; crack([lerp(x0, x1, rand(0.3, 0.7)), lerp(y0, y1, rand(0.32, 0.68))]); }
        else if (state === 'cracked' && crackT > 1 && (autoCrack || idle.idle())) shatter();
        else if (state === 'gone' && P.auto && (goneT += dt) > 1.4) rebuild();

        ctx.save();
        if (shake > 0) { shake -= dt; ctx.translate(rand(-1.5, 1.5) * shake * 8, rand(-1.5, 1.5) * shake * 8); }
        if (state === 'intact') {
          ctx.drawImage(glass.c, 0, 0, K.w, K.h);
          if (healT < 1) { healT = Math.min(1, healT + dt / 0.35); drawCracks(1, 1 - healT); }
        } else if (state === 'cracked') {
          crackT += dt;
          ctx.drawImage(glass.c, 0, 0, K.w, K.h);
          drawCracks(E.out3(sat(crackT / 0.3)), 1);
        } else {
          if (state === 'falling') { t += dt; } else if (state === 'gone') { /* hold */ }
          else if (state === 'rewind') { rewT += dt / 0.9; t = tEnd * (1 - E.io3(sat(rewT))); }
          let onScreen = 0;
          const flying = [];
          shards.forEach((sh) => {
            const q = shardAt(sh, t);
            if (!q) { drawInPlace(sh); onScreen++; return; }
            if (q.y < K.h + 90) { flying.push([sh, q]); onScreen++; }
          });
          flying.forEach(([sh, q]) => drawFlying(sh, q));
          if (state === 'falling' && (!onScreen || t > 3.5)) { state = 'gone'; tEnd = Math.min(t, 1.8); goneT = 0; tell(); }
          if (state === 'rewind' && rewT >= 1) { state = 'intact'; healT = 0; tell(); }
        }
        ctx.restore();
        // the frame stays put
        ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.strokeRect(x0 - 0.5, y0 - 0.5, x1 - x0 + 1, y1 - y0 + 1);
      });
      K.onresize = () => { paintGlass(); state = 'intact'; healT = 1; tell(); };
      (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => { paintGlass(); tell(); });
      return {
        start() { idle.poke(); L.start(); },
        stop() { L.stop(); },
        update(k) { if (k === 'rays' && state === 'cracked') crack(I); },
        act(k) { if (k === 'rebuild') { idle.poke(); rebuild(); } },
      };
    },
  });

  css(`
  .cr-sh{position:absolute;inset:12px;display:grid;place-items:center;background:repeating-linear-gradient(135deg,var(--paper2) 0 6px,var(--card) 6px 12px)}
  .cr-sh-box{display:flex;flex-direction:column;align-items:center;gap:12px;padding:16px 22px;background:var(--card);border:1px solid var(--line)}
  .cr-sh-box small{font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:var(--muted)}
  .cr-sh-btn{width:78px;height:78px;border-radius:50%;border:1px solid var(--ink);background:var(--accent);color:var(--paper);font:inherit;font-size:15px;cursor:pointer;box-shadow:0 5px 0 #9c2c19;transition:transform .08s,box-shadow .08s;position:relative}
  .cr-sh-btn:active{transform:translateY(4px);box-shadow:0 1px 0 #9c2c19}
  .cr-sh-btn.hit::after{content:'';position:absolute;inset:-2px;border-radius:50%;border:2px solid var(--accent);animation:cr-ring .7s var(--ease) forwards}
  @keyframes cr-ring{to{inset:-26px;opacity:0}}
  `);

  /* ── Flashlight mode ── */
  add({
    section: SEC,
    name: 'Flashlight mode',
    desc: 'The page goes dark and your cursor becomes a torch. Hidden notes only show up in its beam, and the switch on the page turns the lights back on.',
    stack: 'CSS masks · Canvas 2D dust',
    thought: [
      ['Idea', 'Dark mode taken literally: the page is still there, but you need light to read it. A torch turns reading into searching, which suits reveals, easter eggs and 404 pages.'],
      ['How', 'A black layer covers the page, and a radial-gradient mask cuts a soft hole in it at the beam. A second layer of hidden ink uses the opposite mask, so it only shows inside the beam, like UV ink under a blacklight.'],
      ['Detail', 'The beam trails the pointer slightly, wobbles like a hand and now and then dims like a tired battery. Dust shows only in the light. Turning the lights on flickers like a fluorescent tube before it holds; turning them off is instant, and the torch clicks back on.'],
    ],
    controls: [
      { type: 'toggle', key: 'lights', label: 'Lights on', value: false },
      { type: 'range', key: 'size', label: 'Beam size', min: 40, max: 150, step: 1, value: 84, unit: 'px' },
      { type: 'range', key: 'soft', label: 'Softness', min: 0, max: 1, step: 0.05, value: 0.5 },
      { type: 'toggle', key: 'uv', label: 'Hidden ink', value: true },
    ],
    build(s, P, api) {
      s.innerHTML = `<div class="cr-fl">
        <div class="cr-fl-page">
          <nav><b>Nightfall</b><span>Work</span><span>Notes</span><button class="cr-fl-sw" type="button" aria-label="Light switch"><i></i></button></nav>
          <h4>Lights out.<br>Look around.</h4>
          <p>Move the torch across the page. Some things only show up in the dark.</p>
          <div class="cr-fl-img"><i></i></div>
          <ul><li></li><li></li><li></li></ul>
        </div>
        <div class="cr-fl-uv"><span class="n0">lights ↑</span><span class="n1">you found a secret ✶</span><span class="n2">room 404 is<br>behind the moon</span></div>
        <div class="cr-fl-warm"></div>
        <div class="cr-fl-dark"></div>
        <canvas class="cr-fl-dust"></canvas>
      </div>`;
      const root = s.querySelector('.cr-fl'), dark = s.querySelector('.cr-fl-dark'), uv = s.querySelector('.cr-fl-uv'), warm = s.querySelector('.cr-fl-warm');
      const sw = s.querySelector('.cr-fl-sw'), dc = s.querySelector('.cr-fl-dust'), dx = dc.getContext('2d');
      const notes = [...uv.children].map((el) => ({ el, found: false }));
      const ptr = IX.pointer(root);
      let W = 1, H = 1, bx = 0, by = 0, bloom = 1, dim = 0, dust = [], lit = P.lights;
      const fit = () => {
        W = root.clientWidth; H = root.clientHeight;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        dc.width = W * dpr; dc.height = H * dpr; dx.setTransform(dpr, 0, 0, dpr, 0, 0);
        if (!bx) { bx = W * 0.5; by = H * 0.45; }
        dust = Array.from({ length: 46 }, () => ({ x: rand(0, W), y: rand(0, H), s: rand(0.5, 1.6), ph: rand(0, TAU), v: rand(4, 11) }));
        notes.forEach((n) => { const r = n.el.getBoundingClientRect(), o = root.getBoundingClientRect(); n.x = r.left - o.left + r.width / 2; n.y = r.top - o.top + r.height / 2; });
      };
      new ResizeObserver(fit).observe(root);

      function setLights(on, fromPage) {
        if (on === lit) return;
        lit = on;
        dark.getAnimations().forEach((a) => a.cancel());
        if (on) {
          dark.animate([{ opacity: 1 }, { opacity: 0.2, offset: 0.1 }, { opacity: 0.95, offset: 0.18 }, { opacity: 0.1, offset: 0.36 }, { opacity: 0.75, offset: 0.44 }, { opacity: 0.05, offset: 0.7 }, { opacity: 0 }], { duration: 950, easing: 'linear', fill: 'forwards' });
        } else { dark.style.opacity = 1; bloom = 0; }
        root.classList.toggle('lit', on);
        if (fromPage) api.set('lights', on);
        tell();
      }
      sw.addEventListener('click', () => setLights(!lit, true));
      const tell = () => {
        const n = notes.filter((x) => x.found).length;
        api.read({ mode: lit ? 'lights on' : 'torch', beam: Math.round(P.size) + ' px', 'hidden notes': P.uv ? (n === notes.length ? 'all 3 found' : `${n} of ${notes.length} found`) : 'off' });
      };

      const L = loop((dt, now) => {
        // aim: the pointer, or a slow search pattern when the pointer is away
        let tx, ty;
        if (ptr.in) { tx = ptr.x; ty = ptr.y; }
        else { tx = W * (0.5 + 0.34 * Math.sin(now * 0.55) + 0.08 * Math.sin(now * 1.7)); ty = H * (0.48 + 0.3 * Math.sin(now * 0.8 + 1.1)); }
        const k = 1 - Math.exp(-dt * (ptr.in ? 14 : 3));
        bx += (tx - bx) * k; by += (ty - by) * k;
        const hx = bx + Math.sin(now * 9.1) * 0.6 + Math.sin(now * 6.3) * 0.5, hy = by + Math.cos(now * 7.7) * 0.6;
        // battery: rare short dips
        if (dim <= 0 && Math.random() < dt * 0.15) dim = 0.22;
        dim -= dt;
        const flick = dim > 0 ? 0.86 + 0.08 * Math.sin(now * 90) : 1;
        bloom = Math.min(1, bloom + dt / 0.32);
        const R = P.size * E.back(bloom, 2.2) * flick, rin = R * (1 - P.soft) * 0.92;
        const m = `radial-gradient(circle at ${hx}px ${hy}px, transparent ${rin}px, rgba(0,0,0,.62) ${R}px, rgba(0,0,0,.93) ${R * 1.7}px, #000 ${R * 2.4}px)`;
        dark.style.webkitMaskImage = dark.style.maskImage = m;
        const um = `radial-gradient(circle at ${hx}px ${hy}px, #000 ${R * 0.45}px, transparent ${R * 0.95}px)`;
        uv.style.webkitMaskImage = uv.style.maskImage = um;
        warm.style.background = `radial-gradient(circle at ${hx}px ${hy}px, rgba(244,211,94,${0.34 * flick}) 0, rgba(244,211,94,.1) ${R * 0.75}px, transparent ${R * 1.2}px)`;
        // dust drifts everywhere but only shows in the beam
        dx.clearRect(0, 0, W, H);
        if (!lit) {
          dust.forEach((d) => {
            d.y -= d.v * dt * 0.4; d.x += Math.sin(now * 0.6 + d.ph) * dt * 5;
            if (d.y < -4) { d.y = H + 4; d.x = rand(0, W); }
            const dd = Math.hypot(d.x - hx, d.y - hy), a = (1 - E.smooth(sat((dd - R * 0.2) / (R * 0.85)))) * 0.75 * flick;
            if (a <= 0.01) return;
            dx.fillStyle = `rgba(255,248,226,${a})`;
            dx.beginPath(); dx.arc(d.x, d.y, d.s, 0, TAU); dx.fill();
          });
          // hidden notes count once the beam has really been on them
          // a pin-prick at the real pointer, since the beam trails it slightly
          if (ptr.in) { dx.fillStyle = 'rgba(255,248,226,.9)'; dx.beginPath(); dx.arc(ptr.x, ptr.y, 1.6, 0, TAU); dx.fill(); }
          if (P.uv) notes.forEach((n) => { if (!n.found && Math.hypot(n.x - hx, n.y - hy) < R * 0.55) { n.found = true; n.el.classList.add('seen'); tell(); } });
        }
      });
      fit();
      tell();
      return {
        start() { bloom = lit ? 1 : 0; L.start(); },
        stop() { L.stop(); },
        update(k, v) {
          if (k === 'lights') setLights(!!v, false);
          if (k === 'uv') { root.classList.toggle('no-uv', !v); tell(); }
          if (k === 'size') tell();
        },
      };
    },
  });

  css(`
  .cr-fl{position:absolute;inset:0;overflow:hidden;cursor:none;touch-action:none;container-type:inline-size}
  .cr-fl-page{position:absolute;inset:0;padding:14px 16px;background:var(--card);color:var(--ink)}
  .cr-fl-page nav{display:flex;align-items:center;gap:12px;font-size:12px;color:var(--muted);padding-bottom:9px;border-bottom:1px solid var(--line)}
  .cr-fl-page nav b{font-weight:400;color:var(--ink);margin-right:auto}
  .cr-fl-sw{width:30px;height:16px;border-radius:9px;border:1px solid var(--ink);background:var(--paper2);position:relative;cursor:pointer;padding:0}
  .cr-fl-sw i{position:absolute;top:2px;left:2px;width:10px;height:10px;border-radius:50%;background:var(--ink);transition:left .25s var(--ease)}
  .cr-fl.lit .cr-fl-sw{background:var(--hl)}
  .cr-fl.lit .cr-fl-sw i{left:16px}
  .cr-fl-page h4{font-weight:400;font-size:clamp(20px,7.4cqw,30px);line-height:1.04;letter-spacing:-.01em;margin:16px 0 8px}
  .cr-fl-page p{font-size:12px;line-height:1.4;color:var(--muted);max-width:62%}
  .cr-fl-img{position:absolute;right:16px;bottom:16px;width:38%;aspect-ratio:1;border:1px solid var(--ink);background:repeating-linear-gradient(135deg,var(--paper2) 0 5px,var(--card) 5px 10px)}
  .cr-fl-img i{position:absolute;left:50%;top:44%;width:42%;aspect-ratio:1;border-radius:50%;transform:translate(-50%,-50%);background:var(--card);border:1px solid var(--ink)}
  .cr-fl-page ul{position:absolute;left:16px;bottom:18px;width:44%;list-style:none;display:grid;gap:7px}
  .cr-fl-page li{height:6px;background:var(--line)}
  .cr-fl-page li:nth-child(2){width:80%}
  .cr-fl-page li:nth-child(3){width:58%}
  .cr-fl-uv{position:absolute;inset:0;pointer-events:none;color:var(--accent);font-size:13px;transition:opacity .4s}
  .cr-fl-uv span{position:absolute;white-space:nowrap;text-shadow:0 0 6px rgba(232,70,43,.45);transform:rotate(-4deg)}
  .cr-fl-uv .n0{right:14px;top:36px}
  .cr-fl-uv .n1{left:18px;top:62%}
  .cr-fl-uv .n2{right:22px;bottom:calc(24px + 38cqw);transform:rotate(5deg);text-align:right;line-height:1.1}
  .cr-fl-warm{position:absolute;inset:0;pointer-events:none;mix-blend-mode:multiply;transition:opacity .4s}
  .cr-fl-dark{position:absolute;inset:0;background:#0c0c0b;pointer-events:none}
  .cr-fl-dust{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
  .cr-fl.lit,.cr-fl.lit .cr-fl-page{cursor:auto}
  .cr-fl.lit .cr-fl-uv,.cr-fl.lit .cr-fl-warm,.cr-fl.no-uv .cr-fl-uv{opacity:0}
  `);

  /* ── Photo trail ── */
  /* ten small "prints", drawn once and shared by every build */
  let PRINTS = null;
  function prints() {
    if (PRINTS) return PRINTS;
    const W = 160, H = 200, BLUE = '#9DB4C0', CLAY = '#C9734F', DEEP = '#26303A';
    const draw = [
      ['Low tide', (x) => {
        const g = x.createLinearGradient(0, 0, 0, 120); g.addColorStop(0, '#F2E6CF'); g.addColorStop(1, '#F6D29A'); x.fillStyle = g; x.fillRect(0, 0, W, H);
        x.fillStyle = ACCENT; x.beginPath(); x.arc(102, 96, 24, 0, TAU); x.fill();
        x.fillStyle = '#3B4A52'; x.fillRect(0, 118, W, 82);
        x.fillStyle = 'rgba(232,70,43,.8)'; for (let i = 0; i < 7; i++) x.fillRect(102 - 18 + i * 2.5, 124 + i * 9, 36 - i * 5, 2);
        x.fillStyle = 'rgba(243,242,238,.28)'; for (let i = 0; i < 9; i++) x.fillRect(rand(0, 120), rand(126, 196), rand(14, 40), 1);
      }],
      ['Ridge', (x) => {
        x.fillStyle = '#DCE3E2'; x.fillRect(0, 0, W, H);
        x.fillStyle = CARD; x.beginPath(); x.arc(46, 52, 14, 0, TAU); x.fill();
        x.fillStyle = BLUE; x.beginPath(); x.moveTo(0, 130); x.lineTo(50, 78); x.lineTo(84, 112); x.lineTo(120, 70); x.lineTo(160, 118); x.lineTo(160, 200); x.lineTo(0, 200); x.fill();
        x.fillStyle = INK; x.beginPath(); x.moveTo(0, 168); x.lineTo(40, 128); x.lineTo(70, 150); x.lineTo(112, 112); x.lineTo(160, 160); x.lineTo(160, 200); x.lineTo(0, 200); x.fill();
      }],
      ['Arch', (x) => {
        x.fillStyle = PAPER2; x.fillRect(0, 0, W, H);
        x.fillStyle = CLAY; x.beginPath(); x.moveTo(30, 200); x.lineTo(30, 86); x.arc(80, 86, 50, Math.PI, 0); x.lineTo(130, 200); x.fill();
        x.fillStyle = '#8E4A33'; x.beginPath(); x.moveTo(52, 200); x.lineTo(52, 100); x.arc(80, 100, 28, Math.PI, 0); x.lineTo(108, 200); x.fill();
        x.fillStyle = 'rgba(20,20,20,.18)'; x.beginPath(); x.moveTo(108, 200); x.lineTo(108, 120); x.lineTo(160, 170); x.lineTo(160, 200); x.fill();
        x.fillStyle = INK; x.fillRect(76, 168, 6, 22); x.beginPath(); x.arc(79, 163, 4, 0, TAU); x.fill();
      }],
      ['Monstera', (x) => {
        x.fillStyle = HL; x.fillRect(0, 0, W, H);
        x.fillStyle = INK;
        [[-0.9, 58, 70], [-0.25, 82, 52], [0.5, 104, 74], [-0.55, 62, 104], [0.85, 100, 110]].forEach(([a, cx, cy]) => { x.save(); x.translate(cx, cy); x.rotate(a); x.beginPath(); x.ellipse(0, 0, 30, 15, 0, 0, TAU); x.fill(); x.restore(); });
        x.strokeStyle = INK; x.lineWidth = 2; x.beginPath(); x.moveTo(80, 160); x.lineTo(70, 96); x.moveTo(80, 160); x.lineTo(100, 110); x.stroke();
        x.fillStyle = ACCENT; x.beginPath(); x.moveTo(54, 150); x.lineTo(106, 150); x.lineTo(98, 196); x.lineTo(62, 196); x.fill();
      }],
      ['Sitter', (x) => {
        x.fillStyle = ACCENT; x.fillRect(0, 0, W, H);
        x.fillStyle = INK; x.beginPath(); x.arc(80, 78, 24, 0, TAU); x.fill();
        x.beginPath(); x.moveTo(30, 200); x.quadraticCurveTo(34, 118, 80, 116); x.quadraticCurveTo(126, 118, 130, 200); x.fill();
        x.fillStyle = 'rgba(243,242,238,.85)'; x.fillRect(0, 0, W, 6);
      }],
      ['Stairs', (x) => {
        x.fillStyle = PAPER; x.fillRect(0, 0, W, H);
        x.fillStyle = LINE; x.beginPath(); x.moveTo(0, 200); for (let i = 0; i < 6; i++) { x.lineTo(i * 28 + 14, 200 - i * 26); x.lineTo(i * 28 + 42, 200 - i * 26); } x.lineTo(160, 200); x.fill();
        x.fillStyle = INK; x.beginPath(); x.moveTo(0, 200); for (let i = 0; i < 6; i++) { x.lineTo(i * 28, 190 - i * 26); x.lineTo(i * 28 + 28, 190 - i * 26); } x.lineTo(168, 200); x.fill();
      }],
      ['Bauhaus', (x) => {
        x.fillStyle = CARD; x.fillRect(0, 0, W, H);
        x.fillStyle = ACCENT; x.beginPath(); x.arc(62, 70, 36, 0, TAU); x.fill();
        x.fillStyle = INK; x.save(); x.translate(104, 124); x.rotate(0.3); x.fillRect(-30, -30, 60, 60); x.restore();
        x.fillStyle = HL; x.beginPath(); x.arc(56, 176, 34, Math.PI, 0); x.fill();
        x.fillStyle = INK; x.fillRect(16, 112, 70, 2);
      }],
      ['Swell', (x) => {
        x.fillStyle = DEEP; x.fillRect(0, 0, W, H);
        x.strokeStyle = 'rgba(243,242,238,.85)'; x.lineWidth = 1.4;
        for (let r = 0; r < 11; r++) { x.beginPath(); for (let i = 0; i <= 40; i++) { const px = (i / 40) * W, py = 26 + r * 16 + Math.sin(i * 0.5 + r * 0.7) * (4 + r * 0.6); i ? x.lineTo(px, py) : x.moveTo(px, py); } x.stroke(); }
      }],
      ['Window', (x) => {
        x.fillStyle = CLAY; x.fillRect(0, 0, W, H);
        x.fillStyle = '#DCE3E2'; x.fillRect(36, 34, 88, 112);
        x.fillStyle = CARD; x.fillRect(36, 88, 88, 4); x.fillRect(78, 34, 4, 112);
        x.strokeStyle = CARD; x.lineWidth = 5; x.strokeRect(36, 34, 88, 112);
        x.fillStyle = INK; x.fillRect(28, 146, 104, 6);
        x.fillStyle = ACCENT; x.fillRect(64, 128, 20, 18);
        x.fillStyle = '#5E7A57'; x.beginPath(); x.ellipse(74, 120, 14, 9, 0, 0, TAU); x.fill();
      }],
      ['Night', (x) => {
        x.fillStyle = '#141B2A'; x.fillRect(0, 0, W, H);
        x.fillStyle = 'rgba(243,242,238,.9)'; for (let i = 0; i < 40; i++) { x.globalAlpha = rand(0.3, 1); x.fillRect(rand(0, W), rand(0, 130), 1.4, 1.4); }
        x.globalAlpha = 1;
        x.fillStyle = HL; x.beginPath(); x.arc(110, 52, 18, 0, TAU); x.fill();
        x.fillStyle = '#141B2A'; x.beginPath(); x.arc(118, 46, 16, 0, TAU); x.fill();
        x.fillStyle = INK; x.beginPath(); x.moveTo(0, 160); x.quadraticCurveTo(50, 120, 96, 150); x.quadraticCurveTo(130, 168, 160, 140); x.lineTo(160, 200); x.lineTo(0, 200); x.fill();
      }],
    ];
    PRINTS = draw.map(([name, fn], i) => {
      const c = document.createElement('canvas'); c.width = W * 2; c.height = H * 2;
      const x = c.getContext('2d'); x.scale(2, 2); fn(x);
      for (let k = 0; k < 500; k++) { x.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,.07)' : 'rgba(255,255,255,.07)'; x.fillRect(rand(0, W), rand(0, H), 1, 1); }
      return { name, no: String(i + 1).padStart(2, '0'), url: c.toDataURL('image/jpeg', 0.88) };
    });
    return PRINTS;
  }

  add({
    section: SEC,
    name: 'Photo trail',
    desc: 'Move across the stage and a trail of prints follows your cursor, each one gliding in from the last and leaving on a timer.',
    stack: 'DOM transforms · object pool',
    thought: [
      ['Idea', 'A portfolio dealt out by the cursor: wherever you move, prints follow and fade, so a gallery becomes something to play with rather than a grid to scroll. It makes a strong hero for a photographer or studio.'],
      ['How', 'A new print drops each time the pointer has travelled a set distance, not on every move, so speed sets the rhythm: quick moves scatter prints, slow moves stack them. Each print glides from the previous drop point to the pointer, which ties the trail together.'],
      ['Detail', 'The prints come from a small pool reused in turn, so the page never piles up elements. The newest always lands on top, and each leaves on its own timer, so the trail shrinks back once you stop. When nobody is moving, a phantom cursor keeps the trail going.'],
    ],
    controls: [
      { type: 'range', key: 'gap', label: 'Spacing', min: 30, max: 160, step: 1, value: 70, unit: 'px' },
      { type: 'range', key: 'life', label: 'Linger', min: 0.2, max: 2.5, step: 0.1, value: 0.7, unit: 's' },
      { type: 'choice', key: 'exit', label: 'Exit', options: ['Shrink', 'Fall', 'Fade'], value: 'Shrink' },
      { type: 'choice', key: 'look', label: 'Look', options: ['Prints', 'Bare'], value: 'Prints' },
      { type: 'toggle', key: 'tilt', label: 'Tilt', value: true },
    ],
    build(s, P, api) {
      s.innerHTML = '<div class="cr-pt cr-free"><p class="cr-pt-hint">Move across the stage</p></div>';
      const root = s.querySelector('.cr-pt');
      const imgs = prints();
      const N = 16;
      const pool = Array.from({ length: N }, () => {
        const el = document.createElement('figure');
        el.className = 'cr-pt-f';
        el.innerHTML = '<img alt="" draggable="false"><figcaption></figcaption>';
        root.appendChild(el);
        return { el, img: el.firstChild, cap: el.lastChild, on: false };
      });
      const ptr = IX.pointer(root);
      let W = 1, H = 1, pw = 100, ph = 150, last = null, next = 0, z = 1, total = 0, slot = 0, latest = '—', said = '';
      const fit = () => { W = root.clientWidth; H = root.clientHeight; pw = clamp(W * 0.27, 70, 132); ph = pw * 1.25 + (P.look === 'Bare' ? 0 : 25); pool.forEach((p) => (p.el.style.width = pw + 'px')); };
      new ResizeObserver(fit).observe(root);
      fit();

      function drop(x, y, now) {
        const p = pool[slot]; slot = (slot + 1) % N;
        const pic = imgs[next]; next = (next + 1) % imgs.length;
        p.img.src = pic.url; p.cap.textContent = `No. ${pic.no} — ${pic.name}`;
        Object.assign(p, { on: true, t0: now, fx: last ? last[0] : x, fy: last ? last[1] : y, x, y, rot: P.tilt ? rand(-9, 9) : 0, exit: P.exit, life: P.life });
        p.el.style.zIndex = ++z;
        total++; latest = `No. ${pic.no} — ${pic.name}`;
        root.classList.add('used');
      }

      const L = loop((dt, now) => {
        let cx, cy;
        if (ptr.in) { cx = ptr.x; cy = ptr.y; }
        else { cx = W * (0.5 + 0.36 * Math.sin(now * 0.9)); cy = H * (0.5 + 0.3 * Math.sin(now * 1.37 + 0.6)); }
        if (!last) last = [cx, cy];
        if (Math.hypot(cx - last[0], cy - last[1]) >= P.gap) { drop(cx, cy, now); last = [cx, cy]; }
        let live = 0;
        pool.forEach((p) => {
          if (!p.on) return;
          const age = now - p.t0, h = ph;
          const e = E.out5(sat(age / 0.55));
          let x = lerp(p.fx, p.x, e), y = lerp(p.fy, p.y, e), sc = lerp(0.55, 1, E.out3(sat(age / 0.4))), op = sat(age / 0.1), rot = p.rot;
          const te = age - p.life;
          if (te > 0) {
            const q = sat(te / 0.6);
            if (p.exit === 'Shrink') { sc *= 1 - 0.8 * E.in3(q); op *= 1 - q * q; }
            else if (p.exit === 'Fall') { y += 0.5 * 1500 * te * te; rot += te * 70 * Math.sign(p.rot || 1); op *= 1 - E.in3(q); }
            else op *= 1 - E.in3(q);
            if (q >= 1) { p.on = false; p.el.style.opacity = 0; return; }
          }
          live++;
          p.el.style.opacity = op;
          p.el.style.transform = `translate(${x - pw / 2}px, ${y - h / 2}px) rotate(${rot}deg) scale(${sc})`;
        });
        const say = live + '|' + total;
        if (say !== said) { said = say; api.read({ 'on stage': String(live), dropped: String(total), latest }); }
      });
      return {
        start() { L.start(); },
        stop() { L.stop(); },
        update(k, v) { if (k === 'look') { root.classList.toggle('bare', v === 'Bare'); fit(); } },
      };
    },
  });

  css(`
  .cr-pt{overflow:hidden;cursor:crosshair}
  .cr-pt-hint{position:absolute;left:0;right:0;top:50%;transform:translateY(-50%);text-align:center;font-size:13px;color:var(--muted);transition:opacity .5s}
  .cr-pt.used .cr-pt-hint{opacity:0}
  .cr-pt-f{position:absolute;left:0;top:0;margin:0;padding:5px 5px 0;background:#fff;box-shadow:0 1px 2px rgba(20,20,20,.18),0 8px 22px -10px rgba(20,20,20,.35);opacity:0;will-change:transform,opacity;pointer-events:none}
  .cr-pt-f img{display:block;width:100%;aspect-ratio:4/5;object-fit:cover}
  .cr-pt-f figcaption{font-size:9px;line-height:1;color:var(--muted);padding:5px 1px 6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .cr-pt.bare .cr-pt-f{padding:0;background:none;box-shadow:0 10px 24px -12px rgba(20,20,20,.45)}
  .cr-pt.bare .cr-pt-f figcaption{display:none}
  `);

  /* ── Dot matrix reveal ── */
  add({
    section: SEC,
    name: 'Dot matrix reveal',
    desc: 'A picture prints itself as a halftone of dots that spreads out in a wave. Click anywhere and the next picture spreads out from that point.',
    stack: 'Canvas 2D · halftone sampling',
    thought: [
      ['Idea', 'Instead of fading in, the picture prints itself dot by dot, like a newspaper halftone or a stadium screen coming on. The wave flashes red as it passes, so you can watch the reveal travel.'],
      ['How', 'Each picture is drawn once off screen and sampled on a grid; a dot’s size comes from how dark that spot is. To change picture, every dot gets a start delay from its distance to the wave’s origin, then springs from its old size to its new one.'],
      ['Detail', 'All the ink dots are drawn as one path and filled once, so a couple of thousand dots still run smoothly. Dots near the pointer swell slightly, like a loupe over the print. Four reveal patterns share the same code; only the delay formula changes.'],
    ],
    controls: [
      { type: 'choice', key: 'pic', label: 'Picture', options: ['Type', 'Portrait', 'Sun', 'Bloom'], value: 'Type' },
      { type: 'choice', key: 'wave', label: 'Reveal', options: ['Radial', 'Sweep', 'Rows', 'Random'], value: 'Radial' },
      { type: 'range', key: 'pitch', label: 'Dot pitch', min: 5, max: 16, step: 1, value: 8, unit: 'px' },
      { type: 'choice', key: 'ink', label: 'Colour', options: ['Ink', 'Colour'], value: 'Ink' },
      { type: 'toggle', key: 'auto', label: 'Auto play', value: true },
    ],
    build(s, P, api) {
      const K = IX.canvas(s), ctx = K.ctx;
      K.c.style.cursor = 'pointer';
      const ptr = IX.pointer(K.c), idle = idler(s, 2500);
      const PICS = ['Type', 'Portrait', 'Sun', 'Bloom'];
      let dots = [], cols = 0, rows = 0, mx = 0, my = 0, pic = P.pic, lastSwap = 0, ready = false;

      function source(name, w, h) {
        const o = off(w, h, 1), x = o.x;
        x.fillStyle = '#fff'; x.fillRect(0, 0, w, h);
        if (name === 'Type') {
          x.fillStyle = INK; x.textAlign = 'center'; x.textBaseline = 'middle';
          let fs = h * 0.62; x.font = `800 ${fs}px ${FONT}`;
          const tw = x.measureText('Hello').width; if (tw > w * 0.8) { fs *= (w * 0.8) / tw; x.font = `800 ${fs}px ${FONT}`; }
          // heavy weight plus a stroke so the dots land inside the letters
          x.lineJoin = 'round'; x.strokeStyle = INK; x.lineWidth = P.pitch * 0.35;
          x.strokeText('Hello', w / 2, h * 0.5); x.fillText('Hello', w / 2, h * 0.5);
          const g = x.createLinearGradient(0, h * 0.82, 0, h); g.addColorStop(0, 'rgba(232,70,43,0)'); g.addColorStop(1, 'rgba(232,70,43,.55)'); x.fillStyle = g; x.fillRect(0, h * 0.82, w, h * 0.18);
        } else if (name === 'Portrait') {
          const bg = x.createLinearGradient(0, 0, w, 0); bg.addColorStop(0, '#f4f1ea'); bg.addColorStop(1, '#bdb6a8'); x.fillStyle = bg; x.fillRect(0, 0, w, h);
          const cx = w * 0.5, cy = h * 0.4, r = h * 0.21;
          const sh = x.createLinearGradient(0, h * 0.7, 0, h); sh.addColorStop(0, '#5a2c20'); sh.addColorStop(1, '#141414');
          x.fillStyle = sh; x.beginPath(); x.ellipse(cx, h * 1.02, w * 0.36, h * 0.32, 0, 0, TAU); x.fill();
          const g = x.createRadialGradient(cx - r * 0.4, cy - r * 0.45, r * 0.1, cx, cy, r * 1.1); g.addColorStop(0, '#f6d9c4'); g.addColorStop(0.55, '#d9774f'); g.addColorStop(1, '#3b1a12');
          x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fill();
        } else if (name === 'Sun') {
          const g = x.createLinearGradient(0, 0, 0, h * 0.62); g.addColorStop(0, '#20264a'); g.addColorStop(0.6, '#b4515a'); g.addColorStop(1, '#f2a65a'); x.fillStyle = g; x.fillRect(0, 0, w, h * 0.62);
          const sg = x.createRadialGradient(w * 0.5, h * 0.52, 0, w * 0.5, h * 0.52, h * 0.24); sg.addColorStop(0, '#fff6d8'); sg.addColorStop(0.55, '#f4d35e'); sg.addColorStop(1, 'rgba(244,211,94,0)');
          x.fillStyle = sg; x.fillRect(0, 0, w, h * 0.62);
          x.fillStyle = '#1b2238'; x.fillRect(0, h * 0.62, w, h * 0.38);
          x.fillStyle = '#f4d35e'; for (let i = 0; i < 7; i++) { const yy = h * 0.65 + i * h * 0.045, ww = w * (0.3 - i * 0.035); x.globalAlpha = 0.9 - i * 0.1; x.fillRect(w * 0.5 - ww / 2, yy, ww, h * 0.018); }
          x.globalAlpha = 1;
        } else {
          x.fillStyle = '#f3f2ee'; x.fillRect(0, 0, w, h);
          const cx = w * 0.5, cy = h * 0.5, R = Math.min(w, h) * 0.42;
          for (let i = 0; i < 8; i++) {
            x.save(); x.translate(cx, cy); x.rotate((i / 8) * TAU);
            const g = x.createLinearGradient(0, 0, R, 0); g.addColorStop(0, '#7d1f12'); g.addColorStop(0.6, '#e8462b'); g.addColorStop(1, '#f7c2a8');
            x.fillStyle = g; x.beginPath(); x.ellipse(R * 0.52, 0, R * 0.5, R * 0.2, 0, 0, TAU); x.fill(); x.restore();
          }
          const c = x.createRadialGradient(cx, cy, 0, cx, cy, R * 0.22); c.addColorStop(0, '#f4d35e'); c.addColorStop(1, '#8a6a12');
          x.fillStyle = c; x.beginPath(); x.arc(cx, cy, R * 0.2, 0, TAU); x.fill();
        }
        // sample one pixel per dot
        const smp = document.createElement('canvas'); smp.width = cols; smp.height = rows;
        const sx = smp.getContext('2d', { willReadFrequently: true });
        sx.drawImage(o.c, mx, my, cols * P.pitch, rows * P.pitch, 0, 0, cols, rows);
        const d = sx.getImageData(0, 0, cols, rows).data, out = [];
        for (let i = 0; i < cols * rows; i++) {
          const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2], L = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
          out.push({ ink: Math.pow(sat(1 - L), 0.85), col: [r, g, b], tone: Math.pow(sat(1 - L * 0.82), 0.9) });
        }
        return out;
      }

      function grid() {
        const p = P.pitch;
        cols = Math.max(4, Math.floor((K.w - p) / p)); rows = Math.max(4, Math.floor((K.h - p) / p));
        mx = (K.w - cols * p) / 2; my = (K.h - rows * p) / 2;
        dots = [];
        for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) dots.push({ x: mx + (i + 0.5) * p, y: my + (j + 0.5) * p, i, j, r0: 0, r1: 0, c0: [20, 20, 20], c1: [20, 20, 20], d: 0, t0: 0 });
      }
      function show(name, origin, wave) {
        if (!ready) return;
        pic = name;
        const smp = source(name, K.w, K.h), now = performance.now() / 1000, maxR = P.pitch * 0.5;
        const o = origin || [K.w / 2, K.h / 2];
        const far = Math.max(...[[0, 0], [K.w, 0], [0, K.h], [K.w, K.h]].map((c) => Math.hypot(c[0] - o[0], c[1] - o[1])));
        const S = 0.95;
        dots.forEach((d, k) => {
          const cur = radiusAt(d, now);
          d.r0 = cur; d.c0 = d.c1;
          const q = smp[k];
          d.r1 = maxR * (P.ink === 'Colour' ? q.tone : q.ink);
          d.c1 = q.col;
          d.d = wave === 'Sweep' ? ((d.x / K.w) * 0.8 + (d.y / K.h) * 0.2) * S
            : wave === 'Rows' ? ((d.j + (d.i / cols) * 0.85) / rows) * S * 1.4
            : wave === 'Random' ? Math.random() * S
            : (Math.hypot(d.x - o[0], d.y - o[1]) / far) * S;
          d.t0 = now;
        });
        lastSwap = now;
        api.read({ picture: name, dots: String(dots.length), reveal: origin ? 'from your click' : wave });
      }
      const prog = (d, now) => sat((now - d.t0 - d.d) / 0.5);
      const radiusAt = (d, now) => lerp(d.r0, d.r1, E.back(prog(d, now), 2.2));

      K.c.addEventListener('pointerdown', (e) => {
        const r = K.c.getBoundingClientRect(), n = PICS[(PICS.indexOf(pic) + 1) % PICS.length];
        api.set('pic', n);
        show(n, [e.clientX - r.left, e.clientY - r.top], 'Radial');
      });

      const L = loop(() => {
        const now = performance.now() / 1000;
        if (P.auto && idle.idle() && now - lastSwap > 3.4) {
          const n = PICS[(PICS.indexOf(pic) + 1) % PICS.length];
          api.set('pic', n);
          show(n, null, P.wave);
        }
        ctx.clearRect(0, 0, K.w, K.h);
        const ink = new Path2D(), hot = new Path2D(), colour = P.ink === 'Colour';
        const near = ptr.in ? 1 : 0, s2 = 2 * 34 * 34;
        dots.forEach((d) => {
          const p = prog(d, now);
          let r = lerp(d.r0, d.r1, E.back(p, 2.2));
          if (near) r *= 1 + 0.5 * Math.exp(-((d.x - ptr.x) ** 2 + (d.y - ptr.y) ** 2) / s2);
          if (r < 0.25) return;
          const front = p > 0 && p < 0.5 && d.r1 > 0.6;
          if (front) { hot.moveTo(d.x + r, d.y); hot.arc(d.x, d.y, r, 0, TAU); return; }
          if (colour) {
            const c = p >= 1 ? d.c1 : d.c0.map((v, i) => Math.round(lerp(v, d.c1[i], p)));
            ctx.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`;
            ctx.beginPath(); ctx.arc(d.x, d.y, r, 0, TAU); ctx.fill();
          } else { ink.moveTo(d.x + r, d.y); ink.arc(d.x, d.y, r, 0, TAU); }
        });
        ctx.fillStyle = INK; ctx.fill(ink);
        ctx.fillStyle = ACCENT; ctx.fill(hot);
      });
      K.onresize = () => { grid(); if (ready) show(pic, null, 'Radial'); };
      grid();
      (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => { ready = true; });
      let first = true;
      return {
        start() {
          idle.poke();
          L.start();
          if (first && ready) { first = false; show(pic, null, 'Radial'); }
          else if (first) (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => { if (first) { first = false; show(pic, null, 'Radial'); } });
        },
        stop() { L.stop(); },
        update(k, v) {
          if (k === 'pic') show(v, null, P.wave);
          else if (k === 'wave') show(pic, null, v);
          else if (k === 'pitch') { grid(); show(pic, null, 'Radial'); }
          else if (k === 'ink') show(pic, null, P.wave);
        },
      };
    },
  });

  /* ── Pour scroll ── */
  add({
    section: SEC,
    name: 'Pour scroll',
    desc: 'Scroll inside the card to pour: the kettle tilts, the stream arcs into the cup and the coffee rises. Scroll back up and it un-pours.',
    stack: 'Canvas 2D · scroll progress · spring surface',
    thought: [
      ['Idea', 'Scrolling becomes pouring: the further you read, the fuller the cup. The page is a four-step recipe, and the picture stays pinned while the steps scroll past, a pattern that suits any process or product story.'],
      ['How', 'Scroll position sets the kettle’s tilt and the cup’s level, so scrolling back up un-pours it. The stream is a real arc: it leaves the spout and falls under gravity, aimed so it always lands in the cup, and it thins as it speeds up like real water.'],
      ['Detail', 'The surface is a row of small springs. The stream pushes it down where it lands and fast scrolling sloshes it, so it ripples and settles in real time even though the pour follows the scroll. Splashes, steam and a millilitre counter finish the scene.'],
    ],
    controls: [
      { type: 'choice', key: 'drink', label: 'Pour', options: ['Coffee', 'Tea', 'Ink'], value: 'Coffee' },
      { type: 'toggle', key: 'auto', label: 'Auto scroll', value: true },
      { type: 'button', key: 'top', label: 'Back to top' },
    ],
    build(s, P, api) {
      const S = scroller(s, 4, '<canvas class="ix-cv"></canvas><ol class="cr-po-steps"><li>Heat</li><li>Tilt</li><li>Pour</li><li>Rest</li></ol><div class="cr-po-ml"><b>0</b> ml</div>');
      const cv = S.view.querySelector('canvas'), ctx = cv.getContext('2d');
      const steps = [...S.view.querySelectorAll('.cr-po-steps li')], mlEl = S.view.querySelector('.cr-po-ml b');
      const COL = { Coffee: ['#3a2418', '#6b4630'], Tea: ['#b0602a', '#d89a5e'], Ink: ['#141414', '#3a3a3a'] };
      let w = 1, h = 1, surf = [], drops = [], lastV = 0, said = '';
      const NS = 26;
      const fit = () => {
        w = S.view.clientWidth; h = S.view.clientHeight;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        cv.width = w * dpr; cv.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        surf = Array.from({ length: NS }, () => ({ y: 0, v: 0 }));
      };
      new ResizeObserver(fit).observe(S.view);
      fit();

      const tiltAt = (p) => p < 0.12 ? 0 : p < 0.3 ? 52 * E.io3((p - 0.12) / 0.18) : p < 0.76 ? 52 + 12 * ((p - 0.3) / 0.46) : p < 0.9 ? 64 * (1 - E.io3((p - 0.76) / 0.14)) : 0;
      const levelAt = (p) => 0.8 * E.smooth(sat((p - 0.26) / 0.56));

      function cupGeo() {
        const cx = w * 0.64, by = h * 0.86, ch = h * 0.36, bw = w * 0.17, tw = w * 0.23;
        return { cx, by, ch, bw, tw, top: by - ch };
      }
      function cupPath(c, inset) {
        ctx.beginPath();
        ctx.moveTo(c.cx - c.tw / 2 + inset, c.top);
        ctx.lineTo(c.cx - c.bw / 2 + inset * 0.9, c.by - inset);
        ctx.lineTo(c.cx + c.bw / 2 - inset * 0.9, c.by - inset);
        ctx.lineTo(c.cx + c.tw / 2 - inset, c.top);
      }
      function kettle(a) {
        // drawn around its body centre; returns the spout tip in stage coordinates
        const kx = w * 0.27, ky = h * 0.34, bw = w * 0.2, bh = h * 0.19;
        ctx.save();
        ctx.translate(kx, ky); ctx.rotate((a * Math.PI) / 180);
        ctx.lineWidth = 1.4; ctx.strokeStyle = INK; ctx.fillStyle = CARD; ctx.lineJoin = 'round';
        // gooseneck spout
        const sx0 = bw * 0.42, sy0 = bh * 0.28, tip = [bw * 0.5 + w * 0.12, -bh * 0.42];
        ctx.beginPath(); ctx.moveTo(sx0, sy0); ctx.bezierCurveTo(bw * 0.78, bh * 0.4, bw * 0.62, -bh * 0.3, tip[0], tip[1]);
        ctx.lineWidth = 5; ctx.stroke(); ctx.lineWidth = 2.6; ctx.strokeStyle = CARD; ctx.stroke(); ctx.strokeStyle = INK; ctx.lineWidth = 1.4;
        // handle
        ctx.beginPath(); ctx.moveTo(-bw * 0.44, -bh * 0.3); ctx.bezierCurveTo(-bw * 0.85, -bh * 0.3, -bw * 0.85, bh * 0.35, -bw * 0.46, bh * 0.32); ctx.lineWidth = 4; ctx.stroke(); ctx.lineWidth = 1.4;
        // body
        ctx.beginPath(); ctx.moveTo(-bw * 0.36, -bh * 0.5); ctx.lineTo(bw * 0.36, -bh * 0.5); ctx.quadraticCurveTo(bw * 0.5, bh * 0.1, bw * 0.48, bh * 0.5); ctx.lineTo(-bw * 0.48, bh * 0.5); ctx.quadraticCurveTo(-bw * 0.5, bh * 0.1, -bw * 0.36, -bh * 0.5); ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-bw * 0.42, -bh * 0.18); ctx.lineTo(bw * 0.42, -bh * 0.18); ctx.strokeStyle = LINE; ctx.stroke(); ctx.strokeStyle = INK;
        ctx.fillStyle = ACCENT; ctx.beginPath(); ctx.arc(0, -bh * 0.5 - 4, 4, 0, TAU); ctx.fill(); ctx.stroke();
        const m = ctx.getTransform(), dpr = cv.width / w, pt = new DOMPoint(tip[0], tip[1]).matrixTransform(m);
        ctx.restore();
        return [pt.x / dpr, pt.y / dpr, ((a - 35) * Math.PI) / 180];
      }
      function steam(x, y, now, amt) {
        if (amt <= 0.01) return;
        ctx.save(); ctx.lineWidth = 1.2; ctx.lineCap = 'round';
        for (let i = 0; i < 3; i++) {
          const ph = now * 1.6 + i * 2.1, len = h * 0.12;
          ctx.beginPath();
          for (let k = 0; k <= 10; k++) {
            const f = k / 10, px = x + (i - 1) * 9 + Math.sin(ph + f * 5) * 5 * f, py = y - f * len - ((now * 14 + i * 9) % 10);
            k ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
          }
          ctx.strokeStyle = `rgba(138,134,125,${0.55 * amt})`; ctx.stroke();
        }
        ctx.restore();
      }

      const L = loop((dt, now) => {
        S.auto = P.auto;
        const p = S.step(dt);
        const a = tiltAt(p), lvl = levelAt(p), c = cupGeo();
        const flow = sat((a - 40) / 10), surfY = c.by - 4 - lvl * (c.ch - 12);
        const [liq, liq2] = COL[P.drink] || COL.Coffee;
        ctx.clearRect(0, 0, w, h);
        // ground line
        ctx.fillStyle = LINE; ctx.fillRect(w * 0.42, c.by + 0.5, w * 0.5, 1);
        const tip = kettle(a);
        steam(tip[0] + 2, tip[1] - 4, now, 1 - sat(p / 0.14));

        // stream: launched from the spout, aimed to land in the cup
        let hit = null;
        if (flow > 0.001) {
          const g = 900, sp = 70 + 60 * flow, vy = Math.sin(tip[2]) * sp;
          const dy = surfY - tip[1], tHit = (-vy + Math.sqrt(vy * vy + 2 * g * Math.max(dy, 1))) / g;
          const aim = c.cx - c.tw * 0.12, vx = (aim - tip[0]) / tHit;
          const rising = p < 0.5, t0 = rising ? 0 : (1 - flow) * tHit, t1 = rising ? flow * tHit : tHit;
          const N = 22, left = [], right = [];
          for (let i = 0; i <= N; i++) {
            const t = lerp(t0, t1, i / N), f = t / tHit;
            const x = tip[0] + vx * t + Math.sin(now * 22 + f * 11) * 0.7 * f, y = tip[1] + vy * t + 0.5 * g * t * t;
            const wd = (1.2 + 3.4 * flow) * (1 - 0.45 * f) / 2;
            const tx = vx, ty = vy + g * t, tl = Math.hypot(tx, ty) || 1;
            left.push([x - (ty / tl) * wd, y + (tx / tl) * wd]); right.push([x + (ty / tl) * wd, y - (tx / tl) * wd]);
          }
          ctx.fillStyle = liq; ctx.beginPath();
          left.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])));
          for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]);
          ctx.closePath(); ctx.fill();
          if (!rising || flow >= 0.999 || t1 >= tHit * 0.98) hit = aim;
        }
        // surface springs: the stream pushes where it lands, scroll speed sloshes
        const inL = c.cx - c.tw / 2 + 4, inR = c.cx + c.tw / 2 - 4;
        const dv = S.v - lastV; lastV = S.v;
        surf.forEach((q, i) => { q.v += (i / (NS - 1) - 0.5) * dv * 18; });
        if (hit !== null && lvl > 0.01) {
          const j = Math.round(((hit - inL) / (inR - inL)) * (NS - 1));
          if (surf[j]) surf[j].v += 140 * flow * dt * 6;
          if (Math.random() < flow * dt * 26) drops.push({ x: hit, y: surfY, vx: rand(-70, 70), vy: rand(-170, -70), r: rand(0.8, 1.8) });
        }
        for (let it = 0; it < 2; it++) {
          surf.forEach((q, i) => {
            const l = surf[i - 1] ? surf[i - 1].y : q.y, r = surf[i + 1] ? surf[i + 1].y : q.y;
            q.v += (-90 * q.y - 4.5 * q.v + 260 * (l + r - 2 * q.y)) * (dt / 2);
          });
          surf.forEach((q) => { q.y = clamp(q.y + q.v * (dt / 2), -6, 6); });
        }
        // liquid
        ctx.save();
        cupPath(c, 3); ctx.closePath(); ctx.clip();
        if (lvl > 0.002) {
          ctx.beginPath();
          surf.forEach((q, i) => { const x = lerp(inL - 6, inR + 6, i / (NS - 1)), y = surfY + q.y * Math.min(1, lvl * 8); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
          ctx.lineTo(inR + 10, c.by + 2); ctx.lineTo(inL - 10, c.by + 2); ctx.closePath();
          ctx.fillStyle = liq; ctx.fill();
          ctx.fillStyle = liq2; ctx.globalAlpha = 0.7;
          ctx.beginPath(); surf.forEach((q, i) => { const x = lerp(inL - 6, inR + 6, i / (NS - 1)), y = surfY + q.y * Math.min(1, lvl * 8); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
          for (let i = NS - 1; i >= 0; i--) ctx.lineTo(lerp(inL - 6, inR + 6, i / (NS - 1)), surfY + surf[i].y * Math.min(1, lvl * 8) + 2.5);
          ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
        }
        ctx.restore();
        // splashes
        ctx.fillStyle = liq;
        drops = drops.filter((d) => { d.vy += 900 * dt; d.x += d.vx * dt; d.y += d.vy * dt; ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, TAU); ctx.fill(); return d.y < surfY + 2 || d.vy < 0; });
        // glass
        cupPath(c, 0);
        ctx.fillStyle = 'rgba(190,212,216,.16)'; ctx.fill();
        ctx.strokeStyle = INK; ctx.lineWidth = 1.3; ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(c.cx - c.tw / 2 + 7, c.top + 10); ctx.lineTo(c.cx - c.bw / 2 + 6, c.by - 14); ctx.stroke();
        ctx.strokeStyle = INK; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.ellipse(c.cx, c.top, c.tw / 2, 3, 0, 0, TAU); ctx.stroke();
        steam(c.cx, c.top - 6, now, sat((p - 0.86) / 0.08));

        // copy
        const step = p < 0.18 ? 0 : p < 0.3 ? 1 : p < 0.84 ? 2 : 3;
        steps.forEach((el, i) => el.classList.toggle('on', i === step));
        const ml = Math.round((lvl / 0.8) * 250);
        mlEl.textContent = ml;
        const say = step + '|' + ml + '|' + Math.round(a);
        if (say !== said) { said = say; api.read({ step: steps[step].textContent, volume: ml + ' ml', tilt: Math.round(a) + '°', scroll: Math.round(p * 100) + '%' }); }
      });
      return {
        start() { L.start(); },
        stop() { L.stop(); },
        act(k) { if (k === 'top') S.top(); },
      };
    },
  });

  css(`
  .cr-po-steps{position:absolute;left:14px;bottom:12px;list-style:none;display:grid;gap:3px;font-size:12px;color:var(--muted);counter-reset:st}
  .cr-po-steps li{counter-increment:st;transition:color .3s}
  .cr-po-steps li::before{content:'0' counter(st) '  ';color:var(--line);transition:color .3s}
  .cr-po-steps li.on,.cr-po-steps li.on::before{color:var(--ink)}
  .cr-po-ml{position:absolute;right:14px;top:10px;font-size:12px;color:var(--muted)}
  .cr-po-ml b{font-weight:400;font-size:22px;color:var(--ink);font-variant-numeric:tabular-nums}
  `);

  /* ── Sunset scroll ── */
  add({
    section: SEC,
    name: 'Sunset scroll',
    desc: 'Scroll inside the card to move the clock from late afternoon to night: the sun sinks, the sky changes colour, the town lights up and the stars come out.',
    stack: 'Canvas 2D · keyframed palettes',
    thought: [
      ['Idea', 'Scroll as time: one scroll is one evening, from five o’clock to nine. It works as a backdrop for storytelling: chapters of copy can sit on top while the light changes underneath.'],
      ['How', 'Scroll position becomes a clock time, and every colour in the scene comes from a short list of keyframed palettes blended at that time: sky, sun, sea, hills. The sun’s height follows the clock, and it grows and flattens as it nears the horizon, the way it looks in real life.'],
      ['Detail', 'Far hills take more of the sky’s colour than near ones, which gives depth without blur. After sunset the windows light up one by one at random moments, the lighthouse starts to sweep and the stars fade in, so night arrives gradually instead of switching on.'],
    ],
    controls: [
      { type: 'toggle', key: 'auto', label: 'Auto scroll', value: true },
      { type: 'toggle', key: 'lights', label: 'Town lights', value: true },
      { type: 'button', key: 'top', label: 'Back to top' },
    ],
    build(s, P, api) {
      const S = scroller(s, 4, '<canvas class="ix-cv"></canvas><div class="cr-ss-t"><b>17:00</b><span>Afternoon</span></div>');
      const cv = S.view.querySelector('canvas'), ctx = cv.getContext('2d'), txt = S.view.querySelector('.cr-ss-t'), clock = txt.querySelector('b'), phaseEl = txt.querySelector('span');
      const skyTop = ramp([[0, '#8FB6CC'], [0.3, '#9DB3C8'], [0.5, '#7B7FA6'], [0.62, '#4C4877'], [0.75, '#252B4D'], [0.88, '#10152A'], [1, '#080B17']]);
      const skyBot = ramp([[0, '#E6EEE8'], [0.3, '#F5DDA6'], [0.48, '#F5A266'], [0.6, '#E8705A'], [0.7, '#B45A6E'], [0.8, '#4B3F66'], [0.9, '#1E2340'], [1, '#121730']]);
      const sunCol = ramp([[0, '#FFF8DC'], [0.3, '#FDE7A0'], [0.45, '#F7B85C'], [0.58, '#EF7A45'], [0.66, '#E8462B'], [0.75, '#C4352A']]);
      const seaTop = ramp([[0, '#9CB8C2'], [0.35, '#B7A98A'], [0.5, '#B97A5E'], [0.62, '#8A5262'], [0.75, '#3A3558'], [0.88, '#151A30'], [1, '#0A0D1A']]);
      const seaBot = ramp([[0, '#5E7F8C'], [0.4, '#6E5E56'], [0.6, '#4A3346'], [0.8, '#1A1C30'], [1, '#05070F']]);
      const hillFar = ramp([[0, '#A9B9B4'], [0.4, '#B59B86'], [0.6, '#7D5866'], [0.8, '#2B2A45'], [1, '#0E1222']]);
      const hillNear = ramp([[0, '#6F807A'], [0.4, '#6B5A52'], [0.6, '#4A3442'], [0.8, '#181A2C'], [1, '#07090F']]);
      let w = 1, h = 1, stars = [], wins = [], said = '';
      const fit = () => {
        w = S.view.clientWidth; h = S.view.clientHeight;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        cv.width = w * dpr; cv.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        stars = Array.from({ length: 80 }, () => ({ x: rand(0, w), y: rand(0, h * 0.55), r: rand(0.4, 1.2), ph: rand(0, TAU), on: rand(0.7, 0.86) }));
        wins = [];
        for (let b = 0; b < 7; b++) {
          const bx = w * (0.05 + b * 0.045), bh = h * rand(0.05, 0.11), bw = w * 0.036;
          const rows = Math.max(1, Math.floor(bh / 7)), base = h * 0.6 - h * 0.012 * Math.sin(b * 0.7);
          for (let r = 0; r < rows; r++) for (let c = 0; c < 2; c++) wins.push({ b, x: bx + 3 + c * (bw / 2 - 1), y: base - bh + 4 + r * 7, on: rand(0.6, 0.9) });
          wins.push({ b, bx, bh, bw, base, building: true });
        }
      };
      new ResizeObserver(fit).observe(S.view);
      fit();

      const L = loop((dt, now) => {
        S.auto = P.auto;
        const p = S.step(dt), H0 = h * 0.62;
        // sky
        const sky = ctx.createLinearGradient(0, 0, 0, H0);
        sky.addColorStop(0, skyTop(p)); sky.addColorStop(1, skyBot(p));
        ctx.fillStyle = sky; ctx.fillRect(0, 0, w, H0 + 1);
        // stars and moon
        const night = sat((p - 0.7) / 0.16);
        if (night > 0) {
          stars.forEach((st) => { const a = night * sat((p - st.on + 0.15) / 0.1) * (0.55 + 0.45 * Math.sin(now * 2.2 + st.ph)); if (a > 0.02) { ctx.fillStyle = `rgba(243,242,238,${a})`; ctx.fillRect(st.x, st.y, st.r * 1.6, st.r * 1.6); } });
          const mu = sat((p - 0.8) / 0.2), mx = w * 0.16, my = H0 - h * 0.08 - h * 0.26 * E.out3(mu), mr = h * 0.032;
          if (mu > 0) { ctx.fillStyle = `rgba(243,242,238,${mu})`; ctx.beginPath(); ctx.arc(mx, my, mr, 0, TAU); ctx.fill(); ctx.fillStyle = skyTop(p); ctx.globalAlpha = mu; ctx.beginPath(); ctx.arc(mx + mr * 0.45, my - mr * 0.25, mr * 0.9, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; }
        }
        // sun: sinks with the clock, grows and flattens near the horizon
        const sy = H0 - h * 0.5 * (1 - p / 0.66), sx = w * (0.56 + 0.1 * p), sr = h * 0.06 * (1 + 0.35 * E.smooth(sat(p / 0.66))), flat = 1 - 0.2 * E.smooth(sat((p - 0.5) / 0.16));
        const sc = sunCol(Math.min(p, 0.75)), glowA = 0.28 + 0.4 * sat(p / 0.6);
        ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, H0); ctx.clip();
        const gl = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr * 6);
        gl.addColorStop(0, sc.replace('rgb', 'rgba').replace(')', `,${glowA * (1 - night)})`)); gl.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = gl; ctx.fillRect(0, 0, w, H0);
        ctx.fillStyle = sc; ctx.beginPath(); ctx.ellipse(sx, sy, sr, sr * flat, 0, 0, TAU); ctx.fill();
        ctx.restore();
        // sea and the sun's reflection
        const sea = ctx.createLinearGradient(0, H0, 0, h);
        sea.addColorStop(0, seaTop(p)); sea.addColorStop(1, seaBot(p));
        ctx.fillStyle = sea; ctx.fillRect(0, H0, w, h - H0);
        const refl = sat((H0 + sr * 0.7 - sy) / (sr * 1.6)) * (1 - night);
        if (refl > 0) {
          ctx.fillStyle = sc;
          for (let k = 0; k < 16; k++) {
            const f = k / 16, y = H0 + 3 + f * f * (h - H0) * 0.95, ww = sr * (1.5 - f * 0.9) * (0.7 + 0.6 * p);
            ctx.globalAlpha = refl * (1 - f) * 0.8;
            ctx.fillRect(sx - ww / 2 + Math.sin(now * 2.1 + k * 1.7) * 3, y, ww, 1.5 + f * 1.5);
          }
          ctx.globalAlpha = 1;
        }
        // far hill with the town
        ctx.fillStyle = hillFar(p);
        ctx.beginPath(); ctx.moveTo(0, H0 - h * 0.05); ctx.quadraticCurveTo(w * 0.25, H0 - h * 0.075, w * 0.5, H0 + 1); ctx.lineTo(0, H0 + 1); ctx.fill();
        wins.forEach((b) => { if (b.building) { ctx.fillStyle = hillFar(Math.min(1, p + 0.08)); ctx.fillRect(b.bx, b.base - b.bh, b.bw, b.bh + h * 0.04); } });
        if (P.lights) wins.forEach((b) => { if (!b.building && p > b.on) { ctx.fillStyle = `rgba(244,211,94,${sat((p - b.on) / 0.04) * 0.95})`; ctx.fillRect(b.x, b.y, 2.4, 3); } });
        // sailboat
        const bx = w * (0.3 + 0.05 * Math.sin(now * 0.1)), by = H0 + h * 0.07 + Math.sin(now * 1.6) * 1.2;
        ctx.fillStyle = hillNear(p); ctx.beginPath(); ctx.moveTo(bx - 12, by); ctx.lineTo(bx + 12, by); ctx.lineTo(bx + 8, by + 4); ctx.lineTo(bx - 8, by + 4); ctx.fill();
        ctx.beginPath(); ctx.moveTo(bx, by - 1); ctx.lineTo(bx, by - 22); ctx.lineTo(bx + 10, by - 2); ctx.fill();
        // near headland with a lighthouse
        ctx.fillStyle = hillNear(p);
        ctx.beginPath(); ctx.moveTo(w * 0.66, h); ctx.quadraticCurveTo(w * 0.8, H0 - h * 0.02, w, H0 - h * 0.05); ctx.lineTo(w, h); ctx.fill();
        const lx = w * 0.88, ly = H0 - h * 0.035;
        ctx.fillRect(lx - 4, ly - h * 0.11, 8, h * 0.11);
        ctx.fillStyle = mixHex('#E8462B', '#141414', sat(p * 1.1)); ctx.fillRect(lx - 4, ly - h * 0.075, 8, 4);
        const beam = sat((p - 0.72) / 0.08);
        if (beam > 0) {
          const ang = now * 0.9, dir = Math.cos(ang), len = w * 0.5;
          ctx.fillStyle = `rgba(244,211,94,${0.22 * beam * Math.abs(dir)})`;
          ctx.beginPath(); ctx.moveTo(lx, ly - h * 0.115); ctx.lineTo(lx + dir * len, ly - h * 0.115 - h * 0.05); ctx.lineTo(lx + dir * len, ly - h * 0.115 + h * 0.05); ctx.fill();
          ctx.fillStyle = `rgba(255,243,200,${beam})`; ctx.beginPath(); ctx.arc(lx, ly - h * 0.115, 2.5, 0, TAU); ctx.fill();
        }
        // clock
        const mins = Math.round(p * 240), hh = 17 + Math.floor(mins / 60), mm = mins % 60;
        const time = `${hh}:${String(mm).padStart(2, '0')}`;
        const phase = p < 0.28 ? 'Afternoon' : p < 0.5 ? 'Golden hour' : p < 0.68 ? 'Sunset' : p < 0.82 ? 'Blue hour' : 'Night';
        clock.textContent = time; phaseEl.textContent = phase;
        txt.classList.toggle('dark', p > 0.6);
        if (said !== time) { said = time; api.read({ time, light: phase, sun: sy < H0 ? Math.round(((H0 - sy) / (h * 0.5)) * 40) + '° up' : 'set' }); }
      });
      return {
        start() { L.start(); },
        stop() { L.stop(); },
        act(k) { if (k === 'top') S.top(); },
      };
    },
  });

  css(`
  .cr-ss-t{position:absolute;left:14px;top:10px;display:flex;flex-direction:column;color:var(--ink);transition:color .6s;pointer-events:none}
  .cr-ss-t b{font-weight:400;font-size:26px;line-height:1;font-variant-numeric:tabular-nums}
  .cr-ss-t span{font-size:12px;opacity:.75;margin-top:3px}
  .cr-ss-t.dark{color:var(--paper)}
  `);

  /* ── Book flip ── */
  add({
    section: SEC,
    name: 'Book flip',
    desc: 'Grab a page by any corner and drag it across the spine to turn it. Corners curl a little when you hover them, and letting go past the spine finishes the turn.',
    stack: 'Canvas 2D · reflection geometry',
    thought: [
      ['Idea', 'Turning a page by its corner is one of the most familiar physical gestures, and it reads instantly as “there’s more”. It suits lookbooks, annual reports and menus, anywhere the content really is a sequence of spreads.'],
      ['How', 'Where you hold the corner sets the fold: it is the line exactly halfway between the corner’s resting place and where it is now. The part of the page beyond that line is mirrored over it, showing the back of the sheet, and the next page shows through where it lifted.'],
      ['Detail', 'The corner is kept within a page-width of the spine so the paper never seems to stretch or tear. Shadows run along the fold on both sides, the corner travels in a slight arc when the page finishes on its own, and “Show the fold” draws the geometry so you can see how it works.'],
    ],
    controls: [
      { type: 'button', key: 'prev', label: '‹ Previous' },
      { type: 'button', key: 'next', label: 'Next ›' },
      { type: 'toggle', key: 'auto', label: 'Turn on its own', value: true },
      { type: 'toggle', key: 'shade', label: 'Shadows', value: true },
      { type: 'toggle', key: 'fold', label: 'Show the fold', value: false },
    ],
    build(s, P, api) {
      const K = IX.canvas(s), ctx = K.ctx;
      K.c.tabIndex = 0;
      K.c.style.touchAction = 'none';
      K.c.style.outline = 'none';
      const idle = idler(s, 2600);
      const NP = 12, SPREADS = NP / 2;
      let pw = 100, ph = 140, sx = 0, ty = 0, pages = [], k = 0, flip = null, hover = null, autoDir = 1, said = '';

      const CH = [['Ease', 'curve'], ['Spring', 'coil'], ['Stagger', 'bars'], ['Arc', 'arc'], ['Fold', 'fold']];
      function paint(i) {
        const o = off(pw, ph), x = o.x, left = i % 2 === 0, m = pw * 0.12;
        x.fillStyle = CARD; x.fillRect(0, 0, pw, ph);
        const g = left ? x.createLinearGradient(pw, 0, pw - pw * 0.16, 0) : x.createLinearGradient(0, 0, pw * 0.16, 0);
        g.addColorStop(0, 'rgba(20,20,20,.13)'); g.addColorStop(1, 'rgba(20,20,20,0)');
        x.fillStyle = g; x.fillRect(0, 0, pw, ph);
        x.fillStyle = MUTED; x.textBaseline = 'alphabetic';
        const fs = Math.max(6, pw * 0.055);
        x.font = `${fs}px ${FONT}`;
        x.textAlign = left ? 'left' : 'right';
        if (i > 1) x.fillText(left ? 'A small book of motion' : CH[Math.floor((i - 2) / 2)] ? CH[Math.floor((i - 2) / 2)][0] : '', left ? m : pw - m, m + fs * 0.4);
        if (i > 0) { x.textAlign = left ? 'left' : 'right'; x.fillText(String(i), left ? m : pw - m, ph - m * 0.7); }
        const lines = (y0, n) => { x.fillStyle = LINE; for (let r = 0; r < n; r++) { const ww = (pw - m * 2) * (r % 5 === 4 ? 0.55 : rand(0.86, 1)); x.fillRect(m, y0 + r * pw * 0.052, ww, Math.max(1.2, pw * 0.016)); } };
        x.fillStyle = INK; x.strokeStyle = INK; x.lineWidth = Math.max(1, pw * 0.01);
        if (i === 0) {
          x.fillStyle = PAPER2; x.fillRect(m, m, pw - m * 2, ph - m * 2);
          x.strokeStyle = LINE; for (let d = -ph; d < pw; d += pw * 0.06) { x.beginPath(); x.moveTo(m + d, m); x.lineTo(m + d + ph, m + ph); x.stroke(); }
          x.fillStyle = CARD; x.fillRect(pw * 0.28, ph * 0.42, pw * 0.44, ph * 0.14);
          x.fillStyle = MUTED; x.textAlign = 'center'; x.fillText('Ex libris', pw / 2, ph * 0.5 + fs * 0.3);
        } else if (i === 1) {
          x.textAlign = 'left'; x.fillStyle = INK; x.font = `${pw * 0.13}px ${FONT}`;
          x.fillText('A small', m, ph * 0.36); x.fillText('book of', m, ph * 0.36 + pw * 0.14); x.fillText('motion', m, ph * 0.36 + pw * 0.28);
          x.fillStyle = ACCENT; x.fillRect(m, ph * 0.36 + pw * 0.36, pw * 0.2, Math.max(1.5, pw * 0.014));
          x.fillStyle = MUTED; x.font = `${fs}px ${FONT}`; x.fillText('Five chapters, twelve pages', m, ph * 0.36 + pw * 0.48);
        } else if (i === NP - 1) {
          x.textAlign = 'center'; x.fillStyle = INK; x.font = `${pw * 0.12}px ${FONT}`; x.fillText('The end', pw / 2, ph * 0.48);
          x.fillStyle = ACCENT; x.beginPath(); x.arc(pw / 2, ph * 0.56, pw * 0.02, 0, TAU); x.fill();
        } else if (left) {
          const [name] = CH[(i - 2) / 2];
          x.textAlign = 'left'; x.fillStyle = ACCENT; x.font = `${pw * 0.2}px ${FONT}`; x.fillText(String((i - 2) / 2 + 1).padStart(2, '0'), m, ph * 0.3);
          x.fillStyle = INK; x.font = `${pw * 0.1}px ${FONT}`; x.fillText(name, m, ph * 0.3 + pw * 0.13);
          lines(ph * 0.3 + pw * 0.22, Math.floor((ph * 0.62 - pw * 0.24) / (pw * 0.052)));
        } else {
          const kind = CH[(i - 3) / 2][1], cx = pw / 2, cy = ph * 0.46, R = pw * 0.3;
          x.strokeStyle = LINE; x.strokeRect(m, ph * 0.2, pw - m * 2, ph * 0.52);
          x.strokeStyle = INK; x.beginPath();
          if (kind === 'curve') { x.moveTo(cx - R, cy + R); x.bezierCurveTo(cx - R * 0.1, cy + R, cx - R * 0.2, cy - R, cx + R, cy - R); }
          else if (kind === 'coil') { for (let t = 0; t <= 1; t += 0.01) { const px = cx - R + 2 * R * t, py = cy + Math.sin(t * TAU * 5) * R * 0.35; t ? x.lineTo(px, py) : x.moveTo(px, py); } }
          else if (kind === 'bars') { for (let b = 0; b < 6; b++) { x.rect(cx - R + b * R * 0.34, cy + R - b * R * 0.3 - R * 0.2, R * 0.22, b * R * 0.3 + R * 0.2); } }
          else if (kind === 'arc') { for (let t = 0; t <= 1; t += 0.02) { const px = cx - R + 2 * R * t, py = cy + R - 4 * R * t * (1 - t) * 1.6; t ? x.lineTo(px, py) : x.moveTo(px, py); } }
          else { x.moveTo(cx - R, cy - R); x.lineTo(cx + R * 0.3, cy - R); x.lineTo(cx + R, cy - R * 0.3); x.lineTo(cx + R, cy + R); x.lineTo(cx - R, cy + R); x.closePath(); x.moveTo(cx + R * 0.3, cy - R); x.lineTo(cx + R * 0.3, cy - R * 0.3); x.lineTo(cx + R, cy - R * 0.3); }
          x.stroke();
          x.fillStyle = ACCENT;
          if (kind === 'arc') for (let t = 0.1; t < 1; t += 0.2) { x.beginPath(); x.arc(cx - R + 2 * R * t, cy + R - 4 * R * t * (1 - t) * 1.6, pw * 0.02, 0, TAU); x.fill(); }
          else if (kind === 'curve') { x.beginPath(); x.arc(cx + R, cy - R, pw * 0.022, 0, TAU); x.fill(); }
          x.fillStyle = MUTED; x.textAlign = 'right'; x.font = `${fs}px ${FONT}`; x.fillText('Fig. ' + ((i - 3) / 2 + 1), pw - m, ph * 0.78);
        }
        return o.c;
      }
      function layout() {
        pw = Math.min(K.w * 0.44, (K.h - 40) * 0.72); ph = pw / 0.72;
        sx = K.w / 2; ty = (K.h - ph) / 2 + 2;
        pages = Array.from({ length: NP }, (_, i) => paint(i));
      }
      const rectFor = (side) => side > 0 ? [[sx, ty], [sx + pw, ty], [sx + pw, ty + ph], [sx, ty + ph]] : [[sx - pw, ty], [sx, ty], [sx, ty + ph], [sx - pw, ty + ph]];
      const cornerOf = (dir, top) => [dir > 0 ? sx + pw : sx - pw, top ? ty : ty + ph];
      function constrain(C, top) {
        // the corner may not go further from the spine than the paper allows
        const near = [sx, top ? ty : ty + ph], far = [sx, top ? ty + ph : ty], diag = Math.hypot(pw, ph);
        let x = C[0], y = C[1];
        for (let it = 0; it < 2; it++) {
          let d = Math.hypot(x - near[0], y - near[1]); if (d > pw) { x = near[0] + ((x - near[0]) * pw) / d; y = near[1] + ((y - near[1]) * pw) / d; }
          d = Math.hypot(x - far[0], y - far[1]); if (d > diag) { x = far[0] + ((x - far[0]) * diag) / d; y = far[1] + ((y - far[1]) * diag) / d; }
        }
        return [x, y];
      }
      const spine = () => { ctx.fillStyle = 'rgba(20,20,20,.25)'; ctx.fillRect(sx - 0.5, ty, 1, ph); };
      const drawPage = (i, side) => { if (pages[i]) ctx.drawImage(pages[i], side > 0 ? sx : sx - pw, ty, pw, ph); };

      function drawTurn(f) {
        const B = f.B, C = constrain(f.C, f.top), dir = f.dir;
        const turning = dir > 0 ? 2 * k + 1 : 2 * k, back = dir > 0 ? 2 * k + 2 : 2 * k - 1, under = dir > 0 ? 2 * k + 3 : 2 * k - 2, still = dir > 0 ? 2 * k : 2 * k + 1;
        f.C = C;
        drawPage(still, -dir);
        drawPage(under, dir);
        const dx = C[0] - B[0], dy = C[1] - B[1], dl = Math.hypot(dx, dy);
        if (dl < 0.5) { drawPage(turning, dir); spine(); return null; }
        const n = [dx / dl, dy / dl], M = [(B[0] + C[0]) / 2, (B[1] + C[1]) / 2];
        const rect = rectFor(dir), lifted = clipHalf(rect, M, n, -1), flat = clipHalf(rect, M, n, 1);
        const refl = (p) => { const d = (p[0] - M[0]) * n[0] + (p[1] - M[1]) * n[1]; return [p[0] - 2 * d * n[0], p[1] - 2 * d * n[1]]; };
        const over = lifted.map(refl);
        // flat part of the turning page
        if (flat.length > 2) { ctx.save(); tracePoly(ctx, flat); ctx.clip(); drawPage(turning, dir); ctx.restore(); }
        spine();
        const D = Math.min(46, dl * 0.45);
        if (P.shade && lifted.length > 2) {
          // shadow cast on the page underneath, along the fold
          ctx.save(); tracePoly(ctx, lifted); ctx.clip();
          const g = ctx.createLinearGradient(M[0], M[1], M[0] - n[0] * D, M[1] - n[1] * D);
          g.addColorStop(0, 'rgba(20,20,20,.32)'); g.addColorStop(1, 'rgba(20,20,20,0)');
          ctx.fillStyle = g; ctx.fillRect(0, 0, K.w, K.h); ctx.restore();
        }
        if (over.length > 2) {
          if (P.shade) { ctx.save(); ctx.shadowColor = 'rgba(20,20,20,.28)'; ctx.shadowBlur = 16; ctx.fillStyle = CARD; tracePoly(ctx, over); ctx.fill(); ctx.restore(); }
          // the back of the sheet: mirrored about the spine, then about the fold
          const nx = n[0], ny = n[1], md = M[0] * nx + M[1] * ny;
          ctx.save(); tracePoly(ctx, over); ctx.clip();
          ctx.transform(-(1 - 2 * nx * nx), 2 * nx * ny, -2 * nx * ny, 1 - 2 * ny * ny, 2 * sx * (1 - 2 * nx * nx) + 2 * md * nx, 2 * sx * (-2 * nx * ny) + 2 * md * ny);
          drawPage(back, -dir);
          ctx.restore();
          if (P.shade) {
            ctx.save(); tracePoly(ctx, over); ctx.clip();
            const g = ctx.createLinearGradient(M[0], M[1], M[0] + n[0] * D * 2.2, M[1] + n[1] * D * 2.2);
            g.addColorStop(0, 'rgba(20,20,20,.16)'); g.addColorStop(0.3, 'rgba(255,255,255,.18)'); g.addColorStop(1, 'rgba(20,20,20,.05)');
            ctx.fillStyle = g; ctx.fillRect(0, 0, K.w, K.h); ctx.restore();
          }
          ctx.strokeStyle = 'rgba(20,20,20,.18)'; ctx.lineWidth = 0.8; tracePoly(ctx, over); ctx.stroke();
        }
        return { M, n, C };
      }

      function begin(dir, top, mode) {
        if (dir > 0 ? k >= SPREADS - 1 : k <= 0) return null;
        const B = cornerOf(dir, top);
        flip = { dir, top, B, C: B.slice(), mode, target: B.slice(), anim: null };
        return flip;
      }
      function animateTo(f, to, dur, done) {
        f.mode = 'anim';
        f.anim = { from: f.C.slice(), to, t: 0, dur, done, lift: (f.top ? 1 : -1) * ph * 0.16 * Math.min(1, Math.abs(to[0] - f.C[0]) / pw) };
      }
      function turn(dir) {
        if (flip && flip.mode !== 'peek') return;
        if (flip && flip.mode === 'peek' && flip.dir !== dir) flip = null;
        const f = flip || begin(dir, false, 'auto');
        if (!f) return;
        animateTo(f, [2 * sx - f.B[0], f.B[1]], 0.85, true);
      }

      const at = (e) => { const r = K.c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
      let drag = null;
      K.c.addEventListener('pointerdown', (e) => {
        const p = at(e);
        if (p[1] < ty - 10 || p[1] > ty + ph + 10 || Math.abs(p[0] - sx) > pw + 10) return;
        if (flip && flip.mode === 'anim') return;
        const dir = p[0] >= sx ? 1 : -1, top = p[1] < ty + ph / 2;
        if (!(flip && flip.mode === 'peek' && flip.dir === dir && flip.top === top)) { flip = null; if (!begin(dir, top, 'drag')) return; }
        flip.mode = 'drag'; flip.target = p;
        drag = { id: e.pointerId, hist: [[p[0], performance.now()]] };
        K.c.setPointerCapture(e.pointerId);
      });
      K.c.addEventListener('pointermove', (e) => {
        const p = at(e);
        hover = p;
        if (drag && flip) { flip.target = p; drag.hist.push([p[0], performance.now()]); if (drag.hist.length > 6) drag.hist.shift(); }
      });
      K.c.addEventListener('pointerleave', () => { hover = null; });
      const release = (e) => {
        if (e && e.pointerType !== 'mouse') hover = null;
        if (!drag || !flip) { drag = null; return; }
        const h = drag.hist, v = h.length > 1 ? (h[h.length - 1][0] - h[0][0]) / Math.max(1, h[h.length - 1][1] - h[0][1]) * 1000 : 0;
        drag = null;
        const f = flip, passed = f.dir > 0 ? f.C[0] < sx || v < -500 : f.C[0] > sx || v > 500;
        if (passed) animateTo(f, [2 * sx - f.B[0], f.B[1]], 0.55, true);
        else animateTo(f, f.B.slice(), 0.4, false);
      };
      K.c.addEventListener('pointerup', release);
      K.c.addEventListener('pointercancel', release);
      K.c.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') turn(1); if (e.key === 'ArrowLeft') turn(-1); });

      const L = loop((dt) => {
        if (!pages.length) return;
        // hover: let the nearest corner curl up a little
        if (!drag && (!flip || flip.mode === 'peek')) {
          let want = null;
          if (hover) {
            for (const dir of [1, -1]) for (const top of [true, false]) {
              const c = cornerOf(dir, top);
              if (Math.hypot(hover[0] - c[0], hover[1] - c[1]) < 44 && (dir > 0 ? k < SPREADS - 1 : k > 0)) want = { dir, top };
            }
          }
          if (want && (!flip || flip.dir !== want.dir || flip.top !== want.top)) begin(want.dir, want.top, 'peek');
          if (flip && flip.mode === 'peek') {
            flip.target = want ? [flip.B[0] - flip.dir * 30, flip.B[1] + (flip.top ? 22 : -22)] : flip.B.slice();
            if (!want && Math.hypot(flip.C[0] - flip.B[0], flip.C[1] - flip.B[1]) < 0.6) flip = null;
          }
        }
        if (flip && flip.mode === 'anim') {
          const a = flip.anim; a.t += dt / a.dur;
          const e = E.io3(sat(a.t));
          flip.C = [lerp(a.from[0], a.to[0], e), lerp(a.from[1], a.to[1], e) + a.lift * Math.sin(Math.PI * e)];
          if (a.t >= 1) { if (a.done) k += flip.dir; flip = null; }
        } else if (flip) {
          const q = 1 - Math.exp(-dt * (flip.mode === 'drag' ? 22 : 12));
          flip.C = [lerp(flip.C[0], flip.target[0], q), lerp(flip.C[1], flip.target[1], q)];
        }
        if (P.auto && !flip && !drag && idle.idle(2600)) {
          if (k >= SPREADS - 1) autoDir = -1; else if (k <= 0) autoDir = 1;
          idle.poke(); turn(autoDir);
        }

        ctx.clearRect(0, 0, K.w, K.h);
        // the book: shadow, page edges
        ctx.save(); ctx.shadowColor = 'rgba(20,20,20,.22)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6; ctx.fillStyle = CARD; ctx.fillRect(sx - pw, ty, pw * 2, ph); ctx.restore();
        ctx.strokeStyle = LINE; ctx.lineWidth = 1;
        for (let e = 1; e <= Math.min(4, k + 1); e++) ctx.strokeRect(sx - pw - e * 1.5, ty + e * 1.2, 0.01, ph - e * 2.4);
        for (let e = 1; e <= Math.min(4, SPREADS - 1 - k + 1); e++) ctx.strokeRect(sx + pw + e * 1.5, ty + e * 1.2, 0.01, ph - e * 2.4);
        let geo = null;
        if (flip) geo = drawTurn(flip);
        else { drawPage(2 * k, -1); drawPage(2 * k + 1, 1); spine(); }
        if (P.fold && geo) {
          const { M, n, C } = geo, tx = -n[1], tyy = n[0];
          ctx.save(); ctx.setLineDash([4, 4]); ctx.strokeStyle = ACCENT; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(M[0] - tx * 400, M[1] - tyy * 400); ctx.lineTo(M[0] + tx * 400, M[1] + tyy * 400); ctx.stroke();
          ctx.strokeStyle = MUTED; ctx.beginPath(); ctx.arc(sx, flip.top ? ty : ty + ph, pw, 0, TAU); ctx.stroke();
          ctx.setLineDash([]); ctx.fillStyle = ACCENT;
          [flip.B, C].forEach((q) => { ctx.beginPath(); ctx.arc(q[0], q[1], 3, 0, TAU); ctx.fill(); });
          ctx.restore();
        }
        const ang = geo ? Math.round(((Math.atan2(geo.n[0], -geo.n[1]) * 180) / Math.PI + 360) % 180) : null;
        const say = `${k}|${flip ? flip.top : '-'}|${ang}`;
        if (say !== said) { said = say; api.read({ spread: `${k + 1} / ${SPREADS}`, pages: `${2 * k}–${2 * k + 1}`, corner: flip ? (flip.top ? 'top' : 'bottom') : '—', fold: ang === null ? '—' : ang + '°' }); }
      });
      K.onresize = () => { layout(); flip = null; };
      (document.fonts ? document.fonts.ready : Promise.resolve()).then(layout);
      return {
        start() { idle.poke(); L.start(); },
        stop() { L.stop(); },
        update(key) { if (key === 'shade' || key === 'fold') said = ''; },
        act(key) { idle.poke(); if (key === 'next') turn(1); if (key === 'prev') turn(-1); },
      };
    },
  });

  /* ── Rift transition ── */
  add({
    section: SEC,
    name: 'Rift transition',
    desc: 'Draw a line across the page and it tears along your stroke. The two halves pull apart and the next page settles in behind them. A click tears a random rift.',
    stack: 'Canvas 2D · polygon split',
    thought: [
      ['Idea', 'A page transition you perform: draw across the page and it rips along your stroke, then the halves pull apart to show the next page. It turns “next” into a gesture, which suits launches, campaigns and story sites.'],
      ['How', 'Your stroke is smoothed, roughened into a jagged tear and extended to the edges of the page. That line cuts the page into two shapes; each carries its half of the page picture as it pulls away, tilts and casts a shadow, while the next page settles in from slightly enlarged.'],
      ['Detail', 'The tear first runs along your line as a glowing crack, so the cut reads before anything moves. The halves part a few pixels at once, then speed up as they leave, like heavy paper being pulled apart. A plain click makes a random rift through that point.'],
    ],
    controls: [
      { type: 'choice', key: 'edge', label: 'Edge', options: ['Glow', 'Paper'], value: 'Glow' },
      { type: 'range', key: 'dur', label: 'Duration', min: 0.8, max: 3, step: 0.1, value: 1.6, unit: 's' },
      { type: 'toggle', key: 'auto', label: 'Tear on its own', value: true },
      { type: 'button', key: 'tear', label: 'Tear' },
    ],
    build(s, P, api) {
      const K = IX.canvas(s), ctx = K.ctx;
      K.c.style.touchAction = 'none'; K.c.style.cursor = 'crosshair';
      const idle = idler(s, 2400);
      const PG = [
        { name: 'Field notes', bg: PAPER, fg: INK, sub: MUTED, acc: ACCENT },
        { name: 'Night shift', bg: '#141414', fg: PAPER, sub: MUTED, acc: HL },
        { name: 'Signal', bg: ACCENT, fg: CARD, sub: 'rgba(251,250,247,.7)', acc: INK },
      ];
      let w = 1, h = 1, pages = [], cur = 0, tear = null, stroke = null, rest = 0;

      function paint(i) {
        const o = off(w, h), x = o.x, pg = PG[i], m = 14;
        x.fillStyle = pg.bg; x.fillRect(0, 0, w, h);
        x.font = `13px ${FONT}`; x.textBaseline = 'alphabetic';
        x.fillStyle = pg.fg; x.textAlign = 'left'; x.fillText('Rift', m, 24);
        x.fillStyle = pg.sub; x.textAlign = 'right'; x.fillText('Index   Work   Contact', w - m, 24);
        x.globalAlpha = 0.25; x.fillStyle = pg.fg; x.fillRect(m, 34, w - m * 2, 1); x.globalAlpha = 1;
        x.textAlign = 'left'; x.fillStyle = pg.sub; x.font = `11px ${FONT}`; x.fillText(`0${i + 1} / 03`, m, 54);
        const fs = Math.min(w * 0.12, 36), [a, b] = pg.name.split(' ');
        x.fillStyle = pg.fg; x.font = `${fs}px ${FONT}`;
        x.fillText(a, m, h * 0.36 + fs * 0.4); x.fillText(b, m, h * 0.36 + fs * 1.4);
        x.fillStyle = pg.sub; for (let r = 0; r < 3; r++) x.fillRect(m, h * 0.36 + fs * 1.9 + r * 9, (w * 0.42) * (r === 2 ? 0.6 : 1), 3);
        x.strokeStyle = pg.fg; x.lineWidth = 1; x.beginPath(); x.roundRect ? x.roundRect(m, h - 44, 96, 26, 13) : x.rect(m, h - 44, 96, 26); x.stroke();
        x.fillStyle = pg.fg; x.font = `12px ${FONT}`; x.fillText('Read more →', m + 13, h - 27);
        const ax = w * 0.62, ay = h * 0.24, as = Math.min(w * 0.3, h * 0.5);
        if (i === 0) {
          for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { x.strokeStyle = pg.fg; x.strokeRect(ax + c * as / 4 + 2, ay + r * as / 4 + 2, as / 4 - 4, as / 4 - 4); }
          x.fillStyle = pg.acc; x.fillRect(ax + 2 * as / 4 + 2, ay + as / 4 + 2, as / 4 - 4, as / 4 - 4);
        } else if (i === 1) {
          x.fillStyle = 'rgba(243,242,238,.8)'; for (let k = 0; k < 30; k++) x.fillRect(rand(w * 0.5, w - 8), rand(40, h * 0.8), 1.3, 1.3);
          x.fillStyle = pg.acc; x.beginPath(); x.arc(ax + as / 2, ay + as / 2, as * 0.36, 0, TAU); x.fill();
          x.fillStyle = 'rgba(20,20,20,.18)'; [[0.4, 0.42, 0.07], [0.58, 0.6, 0.05], [0.52, 0.36, 0.035]].forEach(([u, v, r]) => { x.beginPath(); x.arc(ax + as * u, ay + as * v, as * r, 0, TAU); x.fill(); });
        } else {
          x.save(); x.beginPath(); x.rect(ax, ay, as, as); x.clip();
          x.fillStyle = pg.acc; for (let d = -as; d < as * 2; d += as / 5) { x.beginPath(); x.moveTo(ax + d, ay); x.lineTo(ax + d + as / 10, ay); x.lineTo(ax + d + as / 10 - as, ay + as); x.lineTo(ax + d - as, ay + as); x.fill(); }
          x.restore(); x.strokeStyle = pg.fg; x.strokeRect(ax, ay, as, as);
        }
        return o.c;
      }
      const fit = () => { w = K.w; h = K.h; pages = PG.map((_, i) => paint(i)); tear = null; };

      /* geometry */
      function edgeHit(p, d) {
        let t = Infinity;
        if (d[0] > 1e-6) t = Math.min(t, (w - p[0]) / d[0]); else if (d[0] < -1e-6) t = Math.min(t, -p[0] / d[0]);
        if (d[1] > 1e-6) t = Math.min(t, (h - p[1]) / d[1]); else if (d[1] < -1e-6) t = Math.min(t, -p[1] / d[1]);
        return [clamp(p[0] + d[0] * t, 0, w), clamp(p[1] + d[1] * t, 0, h)];
      }
      const perim = (q) => q[1] <= 0.5 ? q[0] : q[0] >= w - 0.5 ? w + q[1] : q[1] >= h - 0.5 ? w + h + (w - q[0]) : 2 * w + h + (h - q[1]);
      function split(path) {
        const Pm = 2 * (w + h), s1 = perim(path[0]), s2 = perim(path[path.length - 1]);
        const corners = [[0, [0, 0]], [w, [w, 0]], [w + h, [w, h]], [2 * w + h, [0, h]]];
        const walk = (dir) => {
          const D = dir > 0 ? (s1 - s2 + Pm) % Pm : (s2 - s1 + Pm) % Pm;
          return corners.map(([cs, c]) => [dir > 0 ? (cs - s2 + Pm) % Pm : (s2 - cs + Pm) % Pm, c]).filter(([o]) => o > 0 && o < D).sort((a, b) => a[0] - b[0]).map(([, c]) => c);
        };
        return [path.concat(walk(1)), path.concat(walk(-1))];
      }
      const inside = (p) => [clamp(p[0], 2, w - 2), clamp(p[1], 2, h - 2)];
      function jag(path) {
        // roughen every segment a little; the two ends stay on the page edge
        const out = [path[0]];
        for (let i = 1; i < path.length; i++) {
          const a = path[i - 1], b = path[i], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
          for (let k = 1; k <= 2; k++) { const f = k / 3, o = rand(-3.2, 3.2); out.push(inside([a[0] + dx * f - (dy / l) * o, a[1] + dy * f + (dx / l) * o])); }
          out.push(i === path.length - 1 ? b : inside([b[0] + rand(-1.5, 1.5), b[1] + rand(-1.5, 1.5)]));
        }
        return out;
      }
      function fromStroke(g) {
        // smooth (Chaikin), thin out, extend to the edges
        let q = g.map(inside);
        for (let it = 0; it < 2; it++) { const n = [q[0]]; for (let i = 0; i < q.length - 1; i++) { const a = q[i], b = q[i + 1]; n.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); } n.push(q[q.length - 1]); q = n; }
        const thin = [q[0]]; q.forEach((p) => { const l = thin[thin.length - 1]; if (Math.hypot(p[0] - l[0], p[1] - l[1]) >= 12) thin.push(p); });
        if (thin.length < 2) thin.push(q[q.length - 1]);
        const nrm = (a, b) => { const dx = a[0] - b[0], dy = a[1] - b[1], l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; };
        const E1 = edgeHit(thin[0], nrm(thin[0], thin[1])), E2 = edgeHit(thin[thin.length - 1], nrm(thin[thin.length - 1], thin[thin.length - 2]));
        return jag([E1, ...thin, E2]);
      }
      function randomRift(c) {
        const a = rand(-0.65, 0.65) + (Math.random() < 0.3 ? Math.PI / 2 : 0), d = [Math.sin(a), Math.cos(a)];
        const E1 = edgeHit(c, [-d[0], -d[1]]), E2 = edgeHit(c, d), len = Math.hypot(E2[0] - E1[0], E2[1] - E1[1]);
        const pts = [E1];
        const md = (p, q, amp, depth) => {
          if (!depth) { pts.push(q); return; }
          const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1, o = rand(-1, 1) * amp;
          const m = inside([(p[0] + q[0]) / 2 - (dy / l) * o, (p[1] + q[1]) / 2 + (dx / l) * o]);
          md(p, m, amp * 0.55, depth - 1); md(m, q, amp * 0.55, depth - 1);
        };
        md(E1, E2, len * 0.09, 6);
        return pts;
      }
      function start(path, src) {
        if (tear || pages.length < 3) return;
        const polys = split(path), cents = polys.map(centroid);
        let d = [cents[0][0] - cents[1][0], cents[0][1] - cents[1][1]];
        const dl = Math.hypot(d[0], d[1]) || 1; d = [d[0] / dl, d[1] / dl];
        const lens = [0]; for (let i = 1; i < path.length; i++) lens.push(lens[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
        const sp = rand(0.06, 0.12) * (Math.random() < 0.5 ? -1 : 1);
        tear = { path, polys, cents, dirs: [d, [-d[0], -d[1]]], spin: [sp, -sp * rand(0.6, 1.2)], lens, t: 0, dur: P.dur, next: (cur + 1) % PG.length, src };
        tell();
      }
      const tell = () => api.read({ page: PG[cur].name, next: PG[(cur + 1) % PG.length].name, rift: tear ? tear.src : '—' });

      const at = (e) => { const r = K.c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
      K.c.addEventListener('pointerdown', (e) => { if (tear) return; stroke = [at(e)]; K.c.setPointerCapture(e.pointerId); });
      K.c.addEventListener('pointermove', (e) => { if (!stroke) return; const p = at(e), l = stroke[stroke.length - 1]; if (Math.hypot(p[0] - l[0], p[1] - l[1]) > 4) stroke.push(p); });
      const up = () => {
        if (!stroke) return;
        const g = stroke; stroke = null;
        let len = 0; for (let i = 1; i < g.length; i++) len += Math.hypot(g[i][0] - g[i - 1][0], g[i][1] - g[i - 1][1]);
        if (len >= Math.min(w, h) * 0.3) start(fromStroke(g), 'your stroke');
        else start(randomRift(inside(g[0])), 'random, through your click');
      };
      K.c.addEventListener('pointerup', up);
      K.c.addEventListener('pointercancel', () => { stroke = null; });

      const L = loop((dt) => {
        if (!pages.length) return;
        if (!tear && !stroke) { rest += dt; if (P.auto && rest > 1.2 && idle.idle()) start(randomRift([w * rand(0.4, 0.6), h * rand(0.4, 0.6)]), 'random'); }
        ctx.clearRect(0, 0, w, h);
        if (!tear) {
          ctx.drawImage(pages[cur], 0, 0, w, h);
        } else {
          tear.t += dt;
          const T = tear.t / tear.dur, CR = 0.24, q = sat((T - CR) / (1 - CR)), glow = P.edge === 'Glow', pg = PG[cur];
          // next page, settling in from slightly enlarged and dimmed
          const ns = 1.1 - 0.1 * E.out3(q);
          ctx.save(); ctx.translate(w / 2, h / 2); ctx.scale(ns, ns); ctx.translate(-w / 2, -h / 2); ctx.drawImage(pages[tear.next], 0, 0, w, h); ctx.restore();
          ctx.fillStyle = `rgba(0,0,0,${0.55 * (1 - E.out3(q))})`; ctx.fillRect(0, 0, w, h);
          const trace = (n) => { ctx.beginPath(); tear.path.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); };
          if (glow && q > 0 && q < 0.4) {
            // a burst of light as the rift opens, added rather than painted so it never turns muddy
            const f = 1 - q / 0.4;
            ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineJoin = 'round'; ctx.shadowColor = ACCENT; ctx.shadowBlur = 30;
            ctx.strokeStyle = `rgba(232,70,43,${0.75 * f})`; ctx.lineWidth = 10 + 50 * q; trace(); ctx.stroke();
            ctx.shadowBlur = 12; ctx.strokeStyle = `rgba(244,211,94,${0.85 * f})`; ctx.lineWidth = 3 + 14 * q; trace(); ctx.stroke();
            ctx.restore();
          }
          const shake = T < CR ? (1 - T / CR) * 1.6 : 0;
          const away = 7 * E.out3(sat(q * 4)) + 1.25 * Math.max(w, h) * E.in3(q);
          [1, 0].forEach((i) => {
            const poly = tear.polys[i], c = tear.cents[i], d = tear.dirs[i], sc = 1 + 0.05 * E.in3(q);
            ctx.save();
            ctx.translate(c[0] + d[0] * away + rand(-shake, shake), c[1] + d[1] * away + rand(-shake, shake));
            ctx.rotate(tear.spin[i] * E.in3(q)); ctx.scale(sc, sc); ctx.translate(-c[0], -c[1]);
            if (q > 0) { ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 22; ctx.fillStyle = pg.bg; tracePoly(ctx, poly); ctx.fill(); ctx.restore(); }
            ctx.save(); tracePoly(ctx, poly); ctx.clip(); ctx.drawImage(pages[cur], 0, 0, w, h); ctx.restore();
            if (q > 0) {
              trace(); ctx.lineJoin = 'round';
              if (glow) { ctx.save(); ctx.shadowColor = HL; ctx.shadowBlur = 10; ctx.strokeStyle = ACCENT; ctx.lineWidth = 1.8; ctx.stroke(); ctx.restore(); }
              else { ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke(); ctx.strokeStyle = 'rgba(20,20,20,.35)'; ctx.lineWidth = 0.7; ctx.stroke(); }
            }
            ctx.restore();
          });
          if (T < CR + 0.05) {
            // the crack runs along the line before anything moves
            const total = tear.lens[tear.lens.length - 1], upto = total * E.out3(sat(T / CR));
            ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
            if (glow) { ctx.shadowColor = HL; ctx.shadowBlur = 14; ctx.strokeStyle = HL; ctx.lineWidth = 2; }
            else { ctx.strokeStyle = pg.fg; ctx.lineWidth = 1; }
            ctx.beginPath(); ctx.moveTo(tear.path[0][0], tear.path[0][1]);
            for (let i = 1; i < tear.path.length && tear.lens[i - 1] < upto; i++) {
              const a = tear.path[i - 1], b = tear.path[i], f = Math.min(1, (upto - tear.lens[i - 1]) / Math.max(1e-6, tear.lens[i] - tear.lens[i - 1]));
              ctx.lineTo(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f);
            }
            ctx.stroke(); ctx.restore();
          }
          if (T >= 1) { cur = tear.next; tear = null; rest = 0; tell(); }
        }
        if (stroke && stroke.length > 1) {
          ctx.save(); ctx.strokeStyle = ACCENT; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]); ctx.lineCap = 'round';
          ctx.beginPath(); stroke.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke(); ctx.restore();
        }
      });
      K.onresize = fit;
      (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => { fit(); tell(); });
      return {
        start() { idle.poke(); rest = 0; L.start(); },
        stop() { L.stop(); },
        update(k, v) { if (k === 'dur' && tear) tear.dur = v; },
        act(k) { if (k === 'tear') { idle.poke(); start(randomRift([w * rand(0.4, 0.6), h * rand(0.4, 0.6)]), 'random'); } },
      };
    },
  });

  /* ── Pond ripple ── */
  const POND_FRAG = `precision mediump float;
  varying vec2 vUv;
  uniform sampler2D uFloor, uWater;
  uniform vec2 uRes;
  void main(){
    vec4 wv = texture2D(uWater, vUv);
    vec2 sl = (wv.rg - 0.5) * 2.0;
    float lap = (wv.b - 0.5) * 2.0;
    vec3 c = texture2D(uFloor, clamp(vUv - sl * 16.0 / uRes, 0.001, 0.999)).rgb;
    vec2 e = min(vUv, 1.0 - vUv) * uRes;
    float edge = smoothstep(0.0, 34.0, min(e.x, e.y));
    c *= mix(vec3(0.78, 0.86, 0.87), vec3(0.92, 0.96, 0.96), edge);
    c *= 1.0 + clamp(-lap * 2.4, -0.3, 0.55);
    vec3 N = normalize(vec3(-sl * 2.6, 1.0));
    vec3 H = normalize(normalize(vec3(-0.45, -0.55, 0.7)) + vec3(0.0, 0.0, 1.0));
    float spec = pow(max(dot(N, H), 0.0), 110.0);
    float fres = pow(1.0 - N.z, 1.4);
    c = mix(c, vec3(0.97, 0.985, 0.99), clamp(fres * 1.6, 0.0, 0.55));
    c += spec * 0.8;
    gl_FragColor = vec4(c, 1.0);
  }`;
  add({
    section: SEC,
    name: 'Pond ripple',
    desc: 'Brush the water and ripples spread, cross and bounce off the edges, bending the pebbles and koi below. Click to drop a stone; the koi dart away.',
    stack: 'WebGL shader · wave equation · Canvas 2D',
    thought: [
      ['Idea', 'A pond you can touch: brush the surface and ripples spread, cross, bounce off the edges and bend the stones and fish below. The koi swim on their own and dart away from wherever you disturb the water.'],
      ['How', 'The surface is a grid of heights updated with the wave equation, so ripples interfere and reflect without any extra code. Each frame the slopes go to the GPU as a small texture, and a shader bends the pond floor by the slope, adds glints where the surface faces the light and brightens spots where waves focus it.'],
      ['Detail', 'The floor, pebbles and koi are an ordinary 2D canvas drawn every frame; only the bending happens on the GPU. The koi’s shadows sit offset on the floor so they read as swimming above it, and the lily pads ride the surface, drifting down the slopes of passing waves.'],
    ],
    controls: [
      { type: 'toggle', key: 'rain', label: 'Rain', value: false },
      { type: 'range', key: 'life', label: 'Wave life', min: 1, max: 10, step: 1, value: 6 },
      { type: 'range', key: 'drop', label: 'Drop size', min: 1, max: 6, step: 1, value: 3 },
      { type: 'toggle', key: 'koi', label: 'Koi', value: true },
    ],
    build(s, P, api) {
      let G;
      try { G = glPass(s, POND_FRAG); }
      catch (e) { s.innerHTML = '<p class="cr-msg">WebGL is not available in this browser.</p>'; return {}; }
      const pads = document.createElement('canvas'); pads.className = 'ix-cv'; s.appendChild(pads);
      const px = pads.getContext('2d');
      s.querySelectorAll('canvas').forEach((c) => { c.style.touchAction = 'none'; c.style.cursor = 'pointer'; });
      const floorTex = G.tex(0, 'uFloor'), waterTex = G.tex(1, 'uWater');
      const GW = 120;
      let w = 1, h = 1, GH = 100, a, b, tex, floor, stones, koi = [], lily = [], last = null, threat = null, drops = 0, acc = 0, energy = 0, frame = 0, nextDrip = 0, said = '';

      function stonesLayer() {
        const o = off(w, h, 1.5), x = o.x;
        const g = x.createRadialGradient(w * 0.5, h * 0.5, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.7);
        g.addColorStop(0, '#EFEDE7'); g.addColorStop(1, '#CFCAC0');
        x.fillStyle = g; x.fillRect(0, 0, w, h);
        const cols = ['#d8d4ca', '#c9c4b8', '#bfb9ab', '#e3e0d8', '#b3ad9f'];
        for (let i = 0; i < (w * h) / 900; i++) {
          const r = rand(2.5, 8), cx = rand(0, w), cy = rand(0, h);
          x.fillStyle = cols[i % cols.length]; x.beginPath(); x.ellipse(cx, cy, r, r * rand(0.6, 0.9), rand(0, Math.PI), 0, TAU); x.fill();
          x.strokeStyle = 'rgba(20,20,20,.22)'; x.lineWidth = 0.6; x.stroke();
        }
        x.fillStyle = '#8b917a';
        for (let i = 0; i < 5; i++) { x.save(); x.translate(rand(0, w), rand(0, h)); x.rotate(rand(0, TAU)); x.beginPath(); x.ellipse(0, 0, 9, 3.5, 0, 0, TAU); x.fill(); x.restore(); }
        return o;
      }
      function fit() {
        w = G.w; h = G.h;
        GH = Math.max(40, Math.round((GW * h) / w));
        a = new Float32Array(GW * GH); b = new Float32Array(GW * GH); tex = new Uint8Array(GW * GH * 4);
        stones = stonesLayer(); floor = off(w, h, 1.5);
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        pads.width = w * dpr; pads.height = h * dpr; px.setTransform(dpr, 0, 0, dpr, 0, 0);
        const L = clamp(w * 0.12, 26, 48);
        koi = [['#FBFAF7', ACCENT], [ACCENT, INK], ['#1d1d1d', '#FBFAF7']].map(([body, patch], i) => ({ x: w * (0.3 + 0.2 * i), y: h * (0.3 + 0.2 * (i % 2)), a: rand(0, TAU), turn: 0, boost: 0, ph: rand(0, TAU), body, patch, L: L * (1 - i * 0.08) }));
        lily = [[0.18, 0.24, 0.085], [0.8, 0.7, 0.07], [0.7, 0.18, 0.055]].map(([u, v, r], i) => ({ x: w * u, y: h * v, r: Math.min(w, h) * r * 1.3, rot: rand(0, TAU), vx: 0, vy: 0, flower: i === 0 }));
      }
      G.onresize = fit;
      fit();

      function poke(sx, sy, rad, amt) {
        const gx = (sx / w) * GW, gy = (sy / h) * GH;
        for (let y = Math.max(1, Math.floor(gy - rad)); y <= Math.min(GH - 2, Math.ceil(gy + rad)); y++)
          for (let x = Math.max(1, Math.floor(gx - rad)); x <= Math.min(GW - 2, Math.ceil(gx + rad)); x++) {
            const d = Math.hypot(x - gx, y - gy);
            if (d <= rad) a[y * GW + x] -= amt * (0.5 + 0.5 * Math.cos((Math.PI * d) / rad));
          }
      }
      const stone = (sx, sy, user) => { poke(sx, sy, 2 + P.drop * 0.9, 1.4 + P.drop * 0.5); drops++; if (user) threat = { x: sx, y: sy, t: performance.now() }; };
      function step() {
        const damp = 0.955 + P.life * 0.0042;
        for (let y = 1; y < GH - 1; y++) {
          const r = y * GW;
          for (let x = 1; x < GW - 1; x++) { const i = r + x; b[i] = ((a[i - 1] + a[i + 1] + a[i - GW] + a[i + GW]) * 0.5 - b[i]) * damp; }
        }
        const t = a; a = b; b = t;
      }
      const slopeAt = (sx, sy) => {
        const x = clamp(Math.round((sx / w) * GW), 1, GW - 2), y = clamp(Math.round((sy / h) * GH), 1, GH - 2), i = y * GW + x;
        return [a[i + 1] - a[i - 1], a[i + GW] - a[i - GW], a[i]];
      };

      const at = (e) => { const r = s.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
      s.addEventListener('pointermove', (e) => {
        const p = at(e), t = performance.now();
        if (last && t - last.t < 120) {
          const dx = p[0] - last.x, dy = p[1] - last.y, d = Math.hypot(dx, dy), sp = d / Math.max(1, t - last.t) * 1000, n = Math.max(1, Math.round(d / 4));
          for (let k = 1; k <= n; k++) poke(last.x + (dx * k) / n, last.y + (dy * k) / n, 2.2, clamp(sp / 900, 0.06, 0.5) / Math.sqrt(n));
          if (sp > 60) threat = { x: p[0], y: p[1], t };
        }
        last = { x: p[0], y: p[1], t };
      });
      s.addEventListener('pointerleave', () => { last = null; });
      s.addEventListener('pointerdown', (e) => { const p = at(e); stone(p[0], p[1], true); });

      function drawKoi(x, f, now) {
        const L = f.L, sway = Math.sin(f.ph) * 0.35;
        x.save(); x.translate(f.x + 5, f.y + 7); x.rotate(f.a);
        x.fillStyle = 'rgba(30,40,40,.16)'; x.beginPath(); x.ellipse(-L * 0.05, 0, L * 0.5, L * 0.15, 0, 0, TAU); x.fill();
        x.restore();
        x.save(); x.translate(f.x, f.y); x.rotate(f.a);
        // tail swings with the swim cycle
        x.save(); x.translate(-L * 0.3, 0); x.rotate(sway);
        x.fillStyle = f.body; x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(-L * 0.25, -L * 0.18, -L * 0.36, -L * 0.14); x.quadraticCurveTo(-L * 0.28, 0, -L * 0.36, L * 0.14); x.quadraticCurveTo(-L * 0.25, L * 0.18, 0, 0); x.fill();
        x.restore();
        x.fillStyle = f.body; x.beginPath(); x.ellipse(L * 0.04, 0, L * 0.38, L * 0.13, 0, 0, TAU); x.fill();
        x.beginPath(); x.ellipse(L * 0.02, L * 0.12, L * 0.1, L * 0.04, 0.6 + sway * 0.4, 0, TAU); x.ellipse(L * 0.02, -L * 0.12, L * 0.1, L * 0.04, -0.6 - sway * 0.4, 0, TAU); x.fill();
        x.fillStyle = f.patch; x.beginPath(); x.ellipse(L * 0.16, -L * 0.02, L * 0.11, L * 0.07, 0.3, 0, TAU); x.ellipse(-L * 0.12, L * 0.02, L * 0.08, L * 0.06, -0.2, 0, TAU); x.fill();
        x.restore();
      }
      const angTo = (from, to) => { let d = to - from; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; return d; };

      const L = loop((dt, now) => {
        const tn = performance.now();
        // the auto demo keeps the pond alive when nobody is touching it
        if (!last && tn > nextDrip) { stone(rand(w * 0.15, w * 0.85), rand(h * 0.15, h * 0.85), false); nextDrip = tn + rand(1100, 2200); }
        if (P.rain && Math.random() < dt * 9) { poke(rand(0, w), rand(0, h), 1.4, 0.5); drops++; }
        acc += dt; let n = 0;
        while (acc > 1 / 120 && n < 4) { step(); acc -= 1 / 120; n++; }
        if (n === 4) acc = 0;
        // koi: wander, keep off the walls, flee disturbances
        if (P.koi) koi.forEach((f) => {
          f.turn = clamp(f.turn + rand(-1, 1) * dt * 3, -1.2, 1.2) * 0.985;
          f.a += f.turn * dt;
          const m = 46, nearWall = f.x < m || f.x > w - m || f.y < m || f.y > h - m;
          if (nearWall) f.a += angTo(f.a, Math.atan2(h / 2 - f.y, w / 2 - f.x)) * dt * 2.8;
          if (threat && tn - threat.t < 900 && Math.hypot(f.x - threat.x, f.y - threat.y) < 95) { f.a += angTo(f.a, Math.atan2(f.y - threat.y, f.x - threat.x)) * dt * 7; f.boost = 1; }
          f.boost *= Math.exp(-dt * 1.4);
          const sp = 22 + 85 * f.boost;
          f.x = clamp(f.x + Math.cos(f.a) * sp * dt, 8, w - 8); f.y = clamp(f.y + Math.sin(f.a) * sp * dt, 8, h - 8);
          f.ph += dt * (5 + 12 * f.boost);
          if (Math.random() < dt * 0.5) poke(f.x, f.y, 1.4, 0.12);
        });
        // floor = stones + koi, sent to the GPU as a texture
        const x = floor.x;
        x.drawImage(stones.c, 0, 0, w, h);
        if (P.koi) koi.forEach((f) => drawKoi(x, f, now));
        floorTex.img(floor.c);
        let e = 0;
        for (let y = 0; y < GH; y++) for (let xx = 0; xx < GW; xx++) {
          const i = y * GW + xx, l = xx > 0 ? a[i - 1] : a[i], r = xx < GW - 1 ? a[i + 1] : a[i], u = y > 0 ? a[i - GW] : a[i], d = y < GH - 1 ? a[i + GW] : a[i];
          tex[i * 4] = clamp(128 + (r - l) * 70, 0, 255); tex[i * 4 + 1] = clamp(128 + (d - u) * 70, 0, 255);
          tex[i * 4 + 2] = clamp(128 + (l + r + u + d - 4 * a[i]) * 110, 0, 255); tex[i * 4 + 3] = 255;
          if (!(frame % 15)) e += Math.abs(a[i]);
        }
        waterTex.data(GW, GH, tex);
        G.draw();
        // lily pads ride the surface and slide down passing slopes
        px.clearRect(0, 0, w, h);
        lily.forEach((p) => {
          const [sx, sy, hh] = slopeAt(p.x, p.y);
          p.vx = (p.vx - sx * 260 * dt) * Math.exp(-dt * 1.2); p.vy = (p.vy - sy * 260 * dt) * Math.exp(-dt * 1.2);
          p.x = clamp(p.x + p.vx * dt, p.r, w - p.r); p.y = clamp(p.y + p.vy * dt, p.r, h - p.r); p.rot += p.vx * dt * 0.01;
          const sc = 1 - hh * 0.04;
          px.save(); px.translate(p.x, p.y); px.rotate(p.rot); px.scale(sc, sc);
          px.fillStyle = 'rgba(20,30,30,.14)'; px.beginPath(); px.arc(3, 4, p.r, 0.25, TAU - 0.25); px.lineTo(3, 4); px.fill();
          px.fillStyle = '#9cad86'; px.beginPath(); px.arc(0, 0, p.r, 0.25, TAU - 0.25); px.lineTo(0, 0); px.closePath(); px.fill();
          px.strokeStyle = 'rgba(52,70,40,.45)'; px.lineWidth = 0.8;
          for (let k = 1; k < 7; k++) { const an = 0.25 + (k / 7) * (TAU - 0.5); px.beginPath(); px.moveTo(0, 0); px.lineTo(Math.cos(an) * p.r * 0.92, Math.sin(an) * p.r * 0.92); px.stroke(); }
          if (p.flower) { px.fillStyle = '#f3b5a8'; for (let k = 0; k < 6; k++) { px.beginPath(); px.ellipse(Math.cos((k / 6) * TAU) * p.r * 0.22, Math.sin((k / 6) * TAU) * p.r * 0.22, p.r * 0.2, p.r * 0.1, (k / 6) * TAU, 0, TAU); px.fill(); } px.fillStyle = HL; px.beginPath(); px.arc(0, 0, p.r * 0.1, 0, TAU); px.fill(); }
          px.restore();
        });
        if (!(frame % 15)) energy = e;
        frame++;
        const surface = energy < 25 ? 'calm' : energy < 140 ? 'rippling' : 'choppy', fish = !P.koi ? 'hidden' : koi.some((f) => f.boost > 0.3) ? 'darting away' : 'swimming';
        const say = `${drops}|${surface}|${fish}`;
        if (say !== said) { said = say; api.read({ drops: String(drops), surface, koi: fish }); }
      });
      return { start() { L.start(); }, stop() { L.stop(); } };
    },
  });

  /* ── Liquid glass ── */
  const GLASS_FRAG = `precision highp float;
  varying vec2 vUv;
  uniform sampler2D uBg;
  uniform vec2 uRes;
  uniform vec4 uA, uB;
  uniform float uAr, uBr, uK, uRefr, uFrost, uDisp;
  float box(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
  float smin(float a, float b, float k){ float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
  float sdf(vec2 p){ return smin(box(p - uA.xy, uA.zw, uAr), box(p - uB.xy, uB.zw, uBr), uK); }
  // the page texture may be see-through (a PNG export): glass then shows it over paper
  vec3 bg(vec2 uv){ vec4 t = texture2D(uBg, clamp(uv, 0.0, 1.0)); return mix(vec3(0.984, 0.980, 0.969), t.rgb, t.a); }
  vec3 frost(vec2 uv, float r){
    if (r < 0.5) return bg(uv);
    vec3 c = bg(uv) * 2.0;
    for (int i = 0; i < 8; i++) { float a = float(i) * 0.7853982; c += bg(uv + vec2(cos(a), sin(a)) * r / uRes); }
    return c / 10.0;
  }
  void main(){
    vec2 px = vUv * uRes;
    float d = sdf(px);
    vec4 b4 = texture2D(uBg, vUv);
    float sh = 1.0 - smoothstep(-8.0, 24.0, sdf(px - vec2(0.0, 8.0))), sa = 0.13 * sh;
    // the shadow laid over the page (straight alpha; on an opaque page this is base × (1 − sa))
    float oa = sa + b4.a * (1.0 - sa);
    vec4 outside = vec4(oa > 0.0001 ? b4.rgb * b4.a * (1.0 - sa) / oa : vec3(0.0), oa);
    if (d > 1.0) { gl_FragColor = outside; return; }
    vec2 g = vec2(sdf(px + vec2(1.0, 0.0)) - sdf(px - vec2(1.0, 0.0)), sdf(px + vec2(0.0, 1.0)) - sdf(px - vec2(0.0, 1.0))) * 0.5;
    float gl = length(g); vec2 n = gl > 0.0001 ? g / gl : vec2(0.0);
    float t = clamp(-d / 20.0, 0.0, 1.0);
    float slope = 1.0 - sqrt(max(0.0, 1.0 - (1.0 - t) * (1.0 - t)));
    vec2 off = -n * slope * uRefr;
    vec3 c;
    c.r = frost(vUv + off * (1.0 + uDisp) / uRes, uFrost).r;
    c.g = frost(vUv + off / uRes, uFrost).g;
    c.b = frost(vUv + off * (1.0 - uDisp) / uRes, uFrost).b;
    c = mix(c, vec3(1.0), 0.08);
    vec2 Ld = normalize(vec2(-0.55, -0.85));
    float rim = pow(1.0 - t, 2.5);
    c += rim * (0.5 * pow(max(dot(n, Ld), 0.0), 1.5) + 0.2 * pow(max(dot(n, -Ld), 0.0), 2.0));
    c += smoothstep(1.5, 0.0, abs(d + 0.9)) * 0.3;
    vec4 pm = mix(vec4(outside.rgb * outside.a, outside.a), vec4(c, 1.0), smoothstep(0.8, -0.8, d));
    gl_FragColor = vec4(pm.a > 0.0001 ? pm.rgb / pm.a : vec3(0.0), pm.a);
  }`;
  add({
    section: SEC,
    name: 'Liquid glass',
    desc: 'Drag the glass lens over the page: its rim bends what is behind it, it stretches as it moves, and it melts into the tab bar when the two touch.',
    stack: 'WebGL shader · signed distance fields',
    thought: [
      ['Idea', 'Glass as a material rather than a blur: the panel bends what’s behind it at the edges, catches light on its rim and behaves like a liquid, stretching when you throw it and merging with the tab bar when they touch.'],
      ['How', 'For every pixel the shader works out how far it is from the glass shapes (a signed distance). Inside, that distance gives a slope that is steep at the rim and flat in the middle, and the background is sampled shifted by that slope, so the edges magnify and bend while the centre stays clear.'],
      ['Detail', 'The lens and the bar are joined with a smooth minimum, so they melt together instead of overlapping. Red, green and blue bend by slightly different amounts for a hint of rainbow at the rim, and the lens squashes along its direction of travel and wobbles back on a spring.'],
    ],
    controls: [
      { type: 'choice', key: 'shape', label: 'Shape', options: ['Pill', 'Circle', 'Card'], value: 'Pill' },
      { type: 'range', key: 'refr', label: 'Refraction', min: 0, max: 60, step: 1, value: 30, unit: 'px' },
      { type: 'range', key: 'frost', label: 'Frost', min: 0, max: 12, step: 0.5, value: 0, unit: 'px' },
      { type: 'toggle', key: 'disp', label: 'Rainbow rim', value: true },
      { type: 'toggle', key: 'merge', label: 'Merge with the bar', value: true },
    ],
    build(s, P, api) {
      let G;
      try { G = glPass(s, GLASS_FRAG); }
      catch (e) { s.innerHTML = '<p class="cr-msg">WebGL is not available in this browser.</p>'; return {}; }
      G.cv.style.touchAction = 'none'; G.cv.style.cursor = 'grab';
      const bar = document.createElement('div'); bar.className = 'cr-lg-bar';
      bar.innerHTML = ['search', 'heart', 'bookmark', 'share'].map((n) => IX.icon(n, 17)).join('');
      s.appendChild(bar);
      const bgTex = G.tex(0, 'uBg');
      const idle = idler(s, 3000);
      let w = 1, h = 1, u = 1, drag = null, said = '', clear = false;
      const pos = { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0 }, sq = { x: 1, vx: 0, y: 1, vy: 0 };

      function paintBg() {
        const o = off(w, h), x = o.x;
        x.clearRect(0, 0, w, h);
        if (!clear) { // the paper and its grid (left out for a transparent PNG)
          x.fillStyle = CARD; x.fillRect(0, 0, w, h);
          x.strokeStyle = 'rgba(20,20,20,.07)'; x.lineWidth = 1;
          for (let gx = 0; gx < w; gx += 16) { x.beginPath(); x.moveTo(gx + 0.5, 0); x.lineTo(gx + 0.5, h); x.stroke(); }
          for (let gy = 0; gy < h; gy += 16) { x.beginPath(); x.moveTo(0, gy + 0.5); x.lineTo(w, gy + 0.5); x.stroke(); }
        }
        x.fillStyle = ACCENT; x.beginPath(); x.arc(w * 0.74, h * 0.36, h * 0.24, 0, TAU); x.fill();
        x.fillStyle = HL; x.save(); x.translate(w * 0.2, h * 0.78); x.rotate(-0.35); x.fillRect(-w * 0.5, -h * 0.06, w, h * 0.12); x.restore();
        x.save(); x.beginPath(); x.rect(w * 0.06, h * 0.44, w * 0.3, h * 0.22); x.clip();
        x.strokeStyle = INK; x.lineWidth = 1.5; for (let d = -h; d < w; d += 7) { x.beginPath(); x.moveTo(d, h * 0.44); x.lineTo(d + h * 0.3, h * 0.74); x.stroke(); }
        x.restore();
        x.fillStyle = INK; x.textBaseline = 'alphabetic'; x.textAlign = 'left';
        x.font = `${Math.min(w * 0.12, 38)}px ${FONT}`; x.fillText('Liquid', 14, h * 0.2); x.fillText('glass', 14, h * 0.2 + Math.min(w * 0.12, 38));
        x.fillStyle = MUTED; x.font = `11px ${FONT}`;
        ['Light bends at the rim', 'and pools in the middle.', 'Drag the lens around.'].forEach((t, i) => x.fillText(t, w * 0.44, h * 0.66 + i * 14));
        x.fillStyle = INK; x.font = `10px ${FONT}`;
        for (let i = 0; i < 6; i++) x.fillText(String(i + 1).padStart(2, '0'), w * 0.66 + (i % 3) * 22, h * 0.12 + Math.floor(i / 3) * 12);
        bgTex.img(o.c);
      }
      const barBox = () => ({ x: w / 2, y: h - 30, hw: Math.min(w * 0.31, 120), hh: 21 });
      function fit() {
        w = G.w; h = G.h; u = Math.min(w, h) / 260;
        if (!pos.x) { pos.x = pos.tx = w * 0.5; pos.y = pos.ty = h * 0.27; }
        const B = barBox();
        bar.style.cssText = `left:${B.x - B.hw}px;top:${B.y - B.hh}px;width:${B.hw * 2}px;height:${B.hh * 2}px`;
        paintBg();
      }
      G.onresize = fit;
      (document.fonts ? document.fonts.ready : Promise.resolve()).then(fit);
      fit();

      const lensHalf = () => P.shape === 'Circle' ? [42 * u, 42 * u, 42 * u] : P.shape === 'Card' ? [58 * u, 40 * u, 14 * u] : [56 * u, 30 * u, 30 * u];
      const at = (e) => { const r = G.cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
      G.cv.addEventListener('pointerdown', (e) => {
        const p = at(e), [hx, hy] = lensHalf(), inside = Math.abs(p[0] - pos.x) < hx && Math.abs(p[1] - pos.y) < hy;
        drag = { ox: inside ? p[0] - pos.x : 0, oy: inside ? p[1] - pos.y : 0 };
        pos.tx = p[0] - drag.ox; pos.ty = p[1] - drag.oy;
        G.cv.setPointerCapture(e.pointerId); G.cv.style.cursor = 'grabbing';
      });
      G.cv.addEventListener('pointermove', (e) => { if (!drag) return; const p = at(e); pos.tx = p[0] - drag.ox; pos.ty = p[1] - drag.oy; });
      const up = () => { drag = null; G.cv.style.cursor = 'grab'; };
      G.cv.addEventListener('pointerup', up); G.cv.addEventListener('pointercancel', up);

      const L = loop((dt, now) => {
        if (!drag && idle.idle()) {
          // wander, dipping down to touch the bar now and then
          const t = now * 0.45;
          pos.tx = w * (0.5 + 0.3 * Math.sin(t)); pos.ty = h * (0.42 + 0.2 * Math.sin(t * 1.6)) + (Math.sin(t * 0.5) > 0.75 ? h * 0.26 : 0);
        }
        const [hx0, hy0, r0] = lensHalf();
        pos.tx = clamp(pos.tx, hx0 * 0.6, w - hx0 * 0.6); pos.ty = clamp(pos.ty, hy0 * 0.6, h - hy0 * 0.6);
        // position spring (a little under-damped) and a jelly spring on the squash
        const n = Math.max(1, Math.ceil(dt / 0.004)), st = dt / n;
        for (let i = 0; i < n; i++) {
          pos.vx += (170 * (pos.tx - pos.x) - 17 * pos.vx) * st; pos.vy += (170 * (pos.ty - pos.y) - 17 * pos.vy) * st;
          pos.x += pos.vx * st; pos.y += pos.vy * st;
          const ax = Math.abs(pos.vx), ay = Math.abs(pos.vy);
          const tx = 1 + clamp(ax / 1600 - ay / 3200, -0.14, 0.3), ty = 1 + clamp(ay / 1600 - ax / 3200, -0.14, 0.3);
          sq.vx += (320 * (tx - sq.x) - 9 * sq.vx) * st; sq.vy += (320 * (ty - sq.y) - 9 * sq.vy) * st;
          sq.x += sq.vx * st; sq.y += sq.vy * st;
        }
        const hx = hx0 * sq.x, hy = hy0 * sq.y, B = barBox();
        G.f('uA', pos.x, pos.y, hx, hy); G.f('uAr', Math.min(r0, hx, hy));
        G.f('uB', B.x, B.y, B.hw, B.hh); G.f('uBr', B.hh);
        G.f('uK', P.merge ? 30 * u : 0.001); G.f('uRefr', P.refr * u); G.f('uFrost', P.frost); G.f('uDisp', P.disp ? 0.18 : 0);
        G.draw();
        const gap = Math.max(0, Math.abs(pos.y - B.y) - hy - B.hh), merged = P.merge && gap < 30 * u * 0.5 && Math.abs(pos.x - B.x) < hx + B.hw;
        const say = `${Math.round(pos.x / 4)}|${Math.round(pos.y / 4)}|${merged}`;
        if (say !== said) { said = say; api.read({ lens: `${Math.round(pos.x)}, ${Math.round(pos.y)}`, speed: Math.round(Math.hypot(pos.vx, pos.vy)) + ' px/s', 'merged with bar': merged ? 'yes' : 'no' }); }
      });
      return {
        start() { idle.poke(); L.start(); }, stop() { L.stop(); },
        // PNG export: one frame without the paper, then back
        snapClear() { clear = true; paintBg(); G.draw(); return () => { clear = false; paintBg(); G.draw(); }; },
      };
    },
  });

  css(`
  .cr-lg-bar{position:absolute;display:flex;align-items:center;justify-content:space-evenly;color:var(--ink);pointer-events:none;z-index:2}
  `);

  /* ── Silk page ── */
  add({
    section: SEC,
    name: 'Silk page',
    desc: 'A page printed on silk hangs from a rod and moves in a light breeze. Brush across it to make it ripple, grab it to pull it around, and press Next page to let it slip off and drop in the next one.',
    stack: 'Three.js · Verlet cloth · sheen',
    thought: [
      ['Idea', 'A page printed on silk instead of paper: it hangs from the top, breathes in a light breeze and ripples when you brush across it. Grab it and it drapes from your pointer; Next page lets it slip off its rod and a fresh sheet drops in.'],
      ['How', 'The sheet is a grid of points joined by springs and stepped with Verlet integration, the usual way to fake cloth. Every frame those points feed a Three.js mesh whose normals are recomputed, so the light follows every fold.'],
      ['Detail', 'The silky look comes from a sheen layer: a soft highlight that grows at grazing angles, which is how fabric catches light, unlike glossy plastic. The breeze is a few sine waves with slow gusts on top, so the sheet never falls into an obvious loop.'],
    ],
    controls: [
      { type: 'choice', key: 'silk', label: 'Silk', options: ['Ivory', 'Ember', 'Ink'], value: 'Ivory' },
      { type: 'range', key: 'wind', label: 'Breeze', min: 0, max: 3, step: 0.1, value: 1.2 },
      { type: 'choice', key: 'hang', label: 'Hang from', options: ['Top edge', 'Two corners'], value: 'Top edge' },
      { type: 'button', key: 'next', label: 'Next page' },
    ],
    build(s, P, api) {
      return IX.xyz.lazy(s, true, (gsap, THREE) => {
        const box = document.createElement('div'); box.className = 'x-glwrap'; s.appendChild(box);
        const G = IX.xyz.scene3(box, THREE, { fov: 30 });
        const { scene, camera } = G;
        camera.position.set(0, 0, 6.4); camera.lookAt(0, 0, 0);
        G.cv.style.touchAction = 'none'; G.cv.style.cursor = 'grab';
        const THEMES = {
          Ivory: { bg: '#F4EFE6', ink: '#1d1b18', acc: ACCENT, sheen: '#ffffff' },
          Ember: { bg: '#C63A22', ink: '#FBEFE6', acc: '#F4D35E', sheen: '#ffd9c8' },
          Ink: { bg: '#18181c', ink: '#E9E4DA', acc: ACCENT, sheen: '#9aa0b4' },
        };
        const TITLES = [['Soft', 'motion'], ['Light', 'weight'], ['Slow', 'fall'], ['Loose', 'ends']];
        const NX = 26, NY = 20, CW = 2.5, CH = 2.05, TOP = CH / 2 + 0.02, N = NX * NY;
        const pc = document.createElement('canvas'); pc.width = 1024; pc.height = Math.round((1024 * CH) / CW);
        const tex = new THREE.CanvasTexture(pc); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
        let page = 0;
        function print() {
          const x = pc.getContext('2d'), W = pc.width, H = pc.height, t = THEMES[P.silk] || THEMES.Ivory, [a, b] = TITLES[page % TITLES.length];
          x.fillStyle = t.bg; x.fillRect(0, 0, W, H);
          x.globalAlpha = 0.05; x.fillStyle = t.ink; for (let y = 0; y < H; y += 3) x.fillRect(0, y, W, 1); x.globalAlpha = 1;
          const m = 84;
          x.fillStyle = t.ink; x.font = `28px ${FONT}`; x.textBaseline = 'alphabetic';
          x.fillText('SILK PAGE', m, m); x.textAlign = 'right'; x.fillText(`No. ${String(page + 1).padStart(2, '0')}`, W - m, m); x.textAlign = 'left';
          x.globalAlpha = 0.35; x.fillRect(m, m + 22, W - m * 2, 2); x.globalAlpha = 1;
          x.font = `190px ${FONT}`; x.fillText(a, m - 6, H * 0.43); x.fillText(b, m - 6, H * 0.43 + 175);
          x.fillStyle = t.acc; x.fillRect(m, H * 0.43 + 225, 150, 6);
          x.fillStyle = t.ink; x.globalAlpha = 0.6; x.font = `30px ${FONT}`;
          ['Printed on silk, it moves with the air in the room.', 'Brush across it, or take hold of it and pull.'].forEach((l, i) => x.fillText(l, m, H * 0.43 + 300 + i * 42));
          x.globalAlpha = 1; x.textAlign = 'right'; x.font = `28px ${FONT}`; x.fillText(String(page + 1), W - m, H - m * 0.7); x.textAlign = 'left';
          tex.needsUpdate = true;
          if (mat) mat.sheenColor.set(t.sheen);
        }
        const geo = new THREE.PlaneGeometry(CW, CH, NX - 1, NY - 1);
        const mat = new THREE.MeshPhysicalMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.5, sheen: 1, sheenRoughness: 0.32, sheenColor: new THREE.Color('#ffffff'), specularIntensity: 0.45 });
        const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; scene.add(mesh);
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, CW + 0.3, 12), new THREE.MeshStandardMaterial({ color: '#1a1a1a', roughness: 0.4, metalness: 0.3 }));
        rod.rotation.z = Math.PI / 2; rod.position.set(0, TOP + 0.005, 0.02); scene.add(rod);
        scene.add(new THREE.HemisphereLight('#ffffff', '#d6cfc2', 2.3));
        const key = new THREE.DirectionalLight('#ffffff', 2.8); key.position.set(2.5, 3, 4); scene.add(key);
        const back = new THREE.DirectionalLight('#ffe8d8', 1.1); back.position.set(-3, 1, -3); scene.add(back);
        print();

        // cloth state
        const X = new Float32Array(N * 3), O = new Float32Array(N * 3), pin = new Uint8Array(N), home = new Float32Array(N * 3);
        const base = geo.attributes.position.array.slice();
        const cons = [];
        const link = (i, j, k) => cons.push([i, j, Math.hypot(base[j * 3] - base[i * 3], base[j * 3 + 1] - base[i * 3 + 1]), k]);
        for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
          const a = j * NX + i;
          if (i < NX - 1) link(a, a + 1, 1);
          if (j < NY - 1) link(a, a + NX, 1);
          if (i < NX - 1 && j < NY - 1) { link(a, a + NX + 1, 0.9); link(a + 1, a + NX, 0.9); }
          if (i < NX - 2) link(a, a + 2, 0.25);
          if (j < NY - 2) link(a, a + 2 * NX, 0.25);
        }
        function reset(lift = 0) {
          for (let k = 0; k < N; k++) { X[k * 3] = O[k * 3] = home[k * 3] = base[k * 3]; X[k * 3 + 1] = O[k * 3 + 1] = base[k * 3 + 1] + lift; home[k * 3 + 1] = base[k * 3 + 1]; X[k * 3 + 2] = O[k * 3 + 2] = home[k * 3 + 2] = 0; }
          pins();
        }
        function pins() {
          pin.fill(0);
          for (let i = 0; i < NX; i++) if (P.hang === 'Top edge' || i === 0 || i === NX - 1) pin[i] = 1;
        }
        reset();

        let phase = 'hang', phaseT = 0, lift = 0, grab = -1, grabZ = 0, brush = null, sweep = -1, sweeps = 0, said = '';
        const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), hit = new THREE.Vector3(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
        const idle = idler(s, 3000);
        const toWorld = (e, z) => {
          const r = G.cv.getBoundingClientRect();
          ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
          ray.setFromCamera(ndc, camera); plane.constant = -z;
          return ray.ray.intersectPlane(plane, hit) ? hit.clone() : null;
        };
        G.cv.addEventListener('pointerdown', (e) => {
          if (phase !== 'hang') return;
          const p = toWorld(e, 0); if (!p) return;
          let best = -1, bd = 0.45;
          for (let k = 0; k < N; k++) { const d = Math.hypot(X[k * 3] - p.x, X[k * 3 + 1] - p.y); if (d < bd) { bd = d; best = k; } }
          if (best < 0) return;
          grab = best; grabZ = X[best * 3 + 2];
          G.cv.setPointerCapture(e.pointerId); G.cv.style.cursor = 'grabbing';
        });
        G.cv.addEventListener('pointermove', (e) => {
          const p = toWorld(e, grab >= 0 ? grabZ : 0); if (!p) return;
          if (grab >= 0) { X[grab * 3] = p.x; X[grab * 3 + 1] = p.y; X[grab * 3 + 2] = grabZ; O.set(X.subarray(grab * 3, grab * 3 + 3), grab * 3); return; }
          brush = brush ? { x: p.x, y: p.y, dx: p.x - brush.x, dy: p.y - brush.y, t: performance.now() } : { x: p.x, y: p.y, dx: 0, dy: 0, t: performance.now() };
        });
        const drop = () => { grab = -1; G.cv.style.cursor = 'grab'; };
        G.cv.addEventListener('pointerup', drop); G.cv.addEventListener('pointercancel', drop);
        G.cv.addEventListener('pointerleave', () => { brush = null; });

        function push(bx, by, strength) {
          for (let k = 0; k < N; k++) {
            const d = Math.hypot(X[k * 3] - bx, X[k * 3 + 1] - by);
            if (d < 0.42 && !pin[k]) X[k * 3 + 2] -= strength * (1 - d / 0.42);
          }
        }
        function next() {
          if (phase !== 'hang') return;
          phase = 'drop'; phaseT = 0; grab = -1; pin.fill(0);
        }
        function sim(dt, time) {
          const g = phase === 'drop' ? -9 : -4.2, wind = phase === 'hang' ? P.wind : P.wind * 0.3;
          const gust = 0.55 + 0.45 * Math.sin(time * 0.37) * Math.sin(time * 0.71 + 1.3);
          const h2 = dt * dt;
          for (let k = 0; k < N; k++) {
            if (pin[k] || k === grab) continue;
            const i3 = k * 3, x = X[i3], y = X[i3 + 1], z = X[i3 + 2];
            const wz = wind * gust * (0.5 + 0.5 * Math.sin(time * 1.3 + x * 1.7 + y * 0.9)) * (0.6 + 0.4 * Math.sin(time * 2.3 - y * 2.6)) * 2.6;
            const wx = wind * 0.15 * Math.sin(time * 0.8 + y * 2.1);
            X[i3] += (x - O[i3]) * 0.985 + wx * h2; X[i3 + 1] += (y - O[i3 + 1]) * 0.985 + g * h2; X[i3 + 2] += (z - O[i3 + 2]) * 0.985 - wz * h2;
            O[i3] = x; O[i3 + 1] = y; O[i3 + 2] = z;
          }
          for (let it = 0; it < 6; it++) {
            for (let c = 0; c < cons.length; c++) {
              const [i, j, rest, stiff] = cons[c], a3 = i * 3, b3 = j * 3;
              const dx = X[b3] - X[a3], dy = X[b3 + 1] - X[a3 + 1], dz = X[b3 + 2] - X[a3 + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
              const f = ((d - rest) / d) * stiff, ia = pin[i] || i === grab ? 0 : 1, ib = pin[j] || j === grab ? 0 : 1, sum = ia + ib;
              if (!sum) continue;
              const ka = (f * ia) / sum, kb = (f * ib) / sum;
              X[a3] += dx * ka; X[a3 + 1] += dy * ka; X[a3 + 2] += dz * ka;
              X[b3] -= dx * kb; X[b3 + 1] -= dy * kb; X[b3 + 2] -= dz * kb;
            }
          }
        }
        const tell = () => {
          const t = TITLES[page % TITLES.length].join(' ');
          const say = `${page}|${phase}|${P.hang}|${grab >= 0}`;
          if (say !== said) { said = say; api.read({ page: `No. ${page + 1} — ${t}`, state: phase === 'hang' ? (grab >= 0 ? 'held' : 'hanging') : phase === 'drop' ? 'slipping off' : 'dropping in', 'hangs from': P.hang.toLowerCase() }); }
        };

        const L = loop((dt, time) => {
          phaseT += dt;
          if (phase === 'drop' && phaseT > 0.9) { page++; print(); reset(3.4); lift = 3.4; phase = 'enter'; phaseT = 0; }
          if (phase === 'enter') {
            // the whole sheet drops in together (no crumpling), then a small kick lets it swing as it lands
            const nl = 3.4 * (1 - E.out3(sat(phaseT / 0.9))), dl = nl - lift;
            lift = nl;
            for (let k = 0; k < N; k++) { X[k * 3 + 1] += dl; O[k * 3 + 1] += dl; }
            if (phaseT > 0.9) { for (let k = 0; k < N; k++) if (!pin[k]) O[k * 3 + 1] += 0.03 * (k / N); phase = 'hang'; }
          }
          // brushing: the faster you move across it, the harder it is pushed
          if (brush && performance.now() - brush.t < 80 && grab < 0) push(brush.x, brush.y, clamp(Math.hypot(brush.dx, brush.dy) * 0.9, 0, 0.09));
          if (phase === 'hang' && !brush && grab < 0 && idle.idle()) {
            if (sweep < 0) sweep = 0;
            sweep += dt / 1.6;
            const bx = lerp(-CW * 0.7, CW * 0.7, sweep), by = Math.sin(sweep * 3) * 0.3 - 0.1;
            if (sweep > 0 && sweep < 1) push(bx, by, 0.035);
            if (sweep > 2.6) { sweep = -1; if (++sweeps % 3 === 0) next(); }
          }
          const sub = 2;
          for (let i = 0; i < sub; i++) sim(Math.min(dt, 1 / 30) / sub, time);
          const arr = geo.attributes.position.array;
          arr.set(X);
          geo.attributes.position.needsUpdate = true;
          geo.computeVertexNormals();
          G.render();
          tell();
        });
        return {
          start() { idle.poke(); L.start(); },
          stop() { L.stop(); },
          update(k) { if (k === 'silk') print(); if (k === 'hang' && phase === 'hang') { pins(); for (let i = 0; i < NX; i++) if (pin[i]) { X[i * 3] = O[i * 3] = home[i * 3]; X[i * 3 + 1] = O[i * 3 + 1] = home[i * 3 + 1]; X[i * 3 + 2] = O[i * 3 + 2] = 0; } } },
          act(k) { if (k === 'next') { idle.poke(); next(); } },
        };
      });
    },
  });
  /* ── Calendar ── */
  const CAL_MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const CAL_DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const calNum = (y, m, d) => Math.floor(Date.UTC(y, m, d) / 864e5);
  const calDate = (n) => { const D = new Date(n * 864e5); return { y: D.getUTCFullYear(), m: D.getUTCMonth(), d: D.getUTCDate() }; };
  const calWd = (n) => (((n + 4) % 7) + 7) % 7; // 0 = Sunday (1 Jan 1970 was a Thursday)
  const calFirst = (M) => calNum(Math.floor(M / 12), ((M % 12) + 12) % 12, 1);
  const calFmt = (n) => { const q = calDate(n); return `${CAL_DAY[calWd(n)]} ${q.d} ${CAL_MON[q.m].slice(0, 3)}`; };
  const calHash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

  add({
    section: SEC,
    name: 'Calendar',
    desc: 'Press a day and drag to pick a range: the highlight stretches like a band and wraps from week to week. Swipe the header to change month, hold a drag at the edge to carry the range over, and tap the title to zoom out to the whole year.',
    stack: 'Canvas 2D · springs · continuous zoom',
    thought: [
      ['Idea', 'A date picker is usually a grid of buttons that blinks from one state to the next. But picking a trip is a gesture: you press on the first day and pull to the last. Here the range is a highlighter band you stretch across the weeks.'],
      ['How', 'Both ends of the band are springs that chase the day under your finger, so it stretches, overshoots a little and settles. Each week row draws its own slice of the band, reaching one day past either edge and clipped to the grid, so when the end passes the last column it slides out of one row and into the next like a typewriter carriage.'],
      ['Detail', 'The month strip and the year view are one layout: every month has a place in the strip and a place in the year grid, and a single zoom value blends between them, so the month you tap grows out of its own cell. Hold a drag at the left or right edge and the page turns, so a range can run across months. Today gets the one red dot, and the length of the stay and its weekend days are read out as you go.'],
    ],
    controls: [
      { type: 'button', key: 'prev', label: '‹ Previous' },
      { type: 'button', key: 'next', label: 'Next ›' },
      { type: 'button', key: 'year', label: 'Month / year view' },
      { type: 'button', key: 'clear', label: 'Clear range' },
      { type: 'choice', key: 'week', label: 'Week starts on', options: ['Monday', 'Sunday'], value: 'Monday' },
      { type: 'toggle', key: 'auto', label: 'Play on its own', value: true },
    ],
    build(s, P, api) {
      const K = IX.canvas(s), ctx = K.ctx;
      K.c.tabIndex = 0;
      K.c.style.touchAction = 'none';
      K.c.style.outline = 'none';
      const idle = idler(s, 3200);
      const now = new Date();
      const TODAY = calNum(now.getFullYear(), now.getMonth(), now.getDate());
      const M0 = now.getFullYear() * 12 + now.getMonth();

      const m = IX.S(0);                 // month offset from M0 (float while sliding)
      const z = IX.S(0);                 // 0 = month view, 1 = year view
      const sA = IX.S(TODAY), sB = IX.S(TODAY);
      let sel = null;                    // { a, b } anchor and end day numbers
      let pending = false;               // a single tap waiting for its second tap
      let Y = now.getFullYear();         // the year the year view shows
      let yFade = 1, hover = null, hoverM = -1, drag = null, edgeT = 0, wheelX = 0;
      let boxes = { title: null, prev: null, next: null, yprev: null, ynext: null, cells: [] };
      const hv = new Array(12).fill(0);
      let ghost = null, auto = null, said = '';

      const ws = () => (P.week === 'Sunday' ? 0 : 1);
      const col = (n) => (calWd(n) - ws() + 7) % 7;
      const gridFirst = (M) => { const f = calFirst(M); return f - col(f); };
      const curM = () => M0 + Math.round(m.t);

      /* geometry of a month drawn into rect r */
      function metrics(r) {
        const k = clamp((r.w - K.w * 0.24) / (K.w * 0.76), 0, 1);
        const pd = r.w * lerp(0.05, 0.055, k);
        const hH = r.h * lerp(0.2, 0.15, k);
        const hW = r.h * 0.07 * k;
        const hF = r.h * 0.1 * k;
        const gx = r.x + pd, gw = r.w - pd * 2, gy = r.y + hH + hW, gh = r.h - hH - hW - hF - pd * 0.5;
        return { k, pd, hH, hW, hF, gx, gy, gw, gh, cw: gw / 7, ch: gh / 6 };
      }
      const monthRect = (M) => ({ x: clamp(M - (M0 + m.x), -1.6, 1.6) * K.w, y: 0, w: K.w, h: K.h });
      function yearRect(M) {
        const cols = K.w > K.h * 1.15 ? 4 : 3, rows = 12 / cols;
        const top = K.h * 0.15, pd = K.w * 0.04, gap = K.w * 0.018;
        const cw = (K.w - pd * 2) / cols, ch = (K.h - top - pd) / rows;
        const i = M - Y * 12;
        if (i < 0 || i > 11) {
          const r = monthRect(M), dir = M < Y * 12 ? -1 : 1;
          return { x: r.x + dir * K.w * 0.5, y: r.y, w: r.w, h: r.h, out: true };
        }
        return { x: pd + (i % cols) * cw + gap / 2, y: top + Math.floor(i / cols) * ch + gap / 2, w: cw - gap, h: ch - gap };
      }
      const ease = (t) => t * t * (3 - 2 * t);
      function rectFor(M) {
        const a = monthRect(M), b = yearRect(M), t = ease(clamp(z.x, 0, 1));
        return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), w: lerp(a.w, b.w, t), h: lerp(a.h, b.h, t), out: b.out };
      }

      function rr(x, y, w, h, r) {
        r = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
      }

      function drawMonth(M, r, alpha) {
        const g = metrics(r), { k, gx, gy, gw, cw, ch } = g;
        const q = calDate(calFirst(M)), gf = gridFirst(M), zt = clamp(z.x, 0, 1);
        ctx.save();
        ctx.globalAlpha = alpha;
        // card panel in the year view
        if (zt > 0.01) {
          const i = M - Y * 12, h = i >= 0 && i < 12 ? hv[i] : 0;
          ctx.globalAlpha = alpha * zt;
          rr(r.x, r.y, r.w, r.h, 6);
          ctx.fillStyle = CARD; ctx.fill();
          ctx.lineWidth = 1; ctx.strokeStyle = h > 0.02 ? mixHex(LINE, INK, h) : LINE; ctx.stroke();
          ctx.globalAlpha = alpha;
        }
        ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h); ctx.clip();
        // header
        const fT = Math.max(9, g.hH * lerp(0.5, 0.4, k));
        const isCur = M === TODAY_M;
        ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
        ctx.font = `${fT}px ${FONT}`; ctx.fillStyle = isCur && k < 0.5 ? ACCENT : INK;
        const name = r.w > K.w * 0.45 ? CAL_MON[q.m] : CAL_MON[q.m].slice(0, 3);
        const ty = r.y + g.hH * lerp(0.68, 0.64, k);
        ctx.fillText(name, gx + (k < 1 ? cw * 0.25 * (1 - k) : 0), ty);
        const nw = ctx.measureText(name).width;
        if (k > 0.4) {
          ctx.globalAlpha = alpha * clamp((k - 0.4) / 0.4, 0, 1);
          ctx.fillStyle = MUTED; ctx.fillText(String(q.y), gx + nw + fT * 0.35, ty);
          ctx.globalAlpha = alpha;
          if (k > 0.97 && alpha > 0.5 && Math.abs(r.x) < 2) boxes.title = { x: gx - 4, y: r.y, w: nw + fT * 3.2, h: g.hH };
        }
        // weekday initials
        if (k > 0.3) {
          ctx.globalAlpha = alpha * clamp((k - 0.3) / 0.4, 0, 1);
          ctx.fillStyle = MUTED; ctx.textAlign = 'center';
          ctx.font = `${Math.max(8, Math.min(12, cw * 0.26))}px ${FONT}`;
          for (let c = 0; c < 7; c++) {
            const wd = (c + ws()) % 7, lbl = cw > 44 ? CAL_DAY[wd] : CAL_DAY[wd][0];
            ctx.fillText(lbl.toUpperCase(), gx + cw * (c + 0.5), gy - g.hW * 0.32);
          }
          ctx.globalAlpha = alpha;
        }
        // weekend tint and hairlines
        ctx.fillStyle = 'rgba(20,20,20,.028)';
        for (let c = 0; c < 7; c++) { const wd = (c + ws()) % 7; if (wd === 0 || wd === 6) ctx.fillRect(gx + c * cw, gy, cw, ch * 6); }
        ctx.strokeStyle = LINE; ctx.lineWidth = 1;
        ctx.globalAlpha = alpha * lerp(0.5, 1, k);
        ctx.beginPath();
        for (let row = 0; row <= 6; row++) { const y = Math.round(gy + row * ch) + 0.5; ctx.moveTo(gx, y); ctx.lineTo(gx + gw, y); }
        ctx.stroke();
        ctx.globalAlpha = alpha;

        const bh = Math.min(ch * 0.76, cw * 0.9);
        // highlighter band: each row draws its slice, a day past both edges, clipped to the grid
        let lo = 0, hi = -1;
        if (sel) { lo = Math.min(sA.x, sB.x); hi = Math.max(sA.x, sB.x); }
        if (sel) {
          ctx.save();
          ctx.beginPath(); ctx.rect(gx, gy, gw, ch * 6); ctx.clip();
          ctx.fillStyle = HL; ctx.globalAlpha = alpha * 0.8;
          for (let row = 0; row < 6; row++) {
            const rs = gf + row * 7, a = Math.max(lo, rs - 1), b = Math.min(hi, rs + 7);
            if (b < a) continue;
            const x0 = gx + (a - rs + 0.5) * cw, x1 = gx + (b - rs + 0.5) * cw, yc = gy + (row + 0.5) * ch;
            rr(x0 - bh / 2, yc - bh / 2, x1 - x0 + bh, bh, bh / 2);
            ctx.fill();
          }
          // the two ends: ink discs that can also be mid-wrap between rows
          ctx.globalAlpha = alpha;
          ctx.fillStyle = INK;
          const ends = Math.abs(hi - lo) < 0.02 ? [lo] : [lo, hi];
          ends.forEach((D) => {
            const rel = D - gf, row = Math.floor(rel / 7), c = rel - row * 7;
            for (const [rw, cc] of [[row, c], [row + 1, c - 7], [row - 1, c + 7]]) {
              if (rw < 0 || rw > 5) continue;
              const x = gx + (cc + 0.5) * cw, y = gy + (rw + 0.5) * ch;
              if (x < gx - bh || x > gx + gw + bh) continue;
              ctx.beginPath(); ctx.arc(x, y, bh / 2, 0, TAU); ctx.fill();
            }
          });
          ctx.restore();
        }
        // day numbers
        const fD = Math.max(5, Math.min(cw * lerp(0.5, 0.3, k), ch * 0.42, 16));
        ctx.font = `${fD}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        for (let i = 0; i < 42; i++) {
          const n = gf + i, row = Math.floor(i / 7), c = i % 7, d = calDate(n);
          const inM = d.m === q.m;
          if (!inM && k < 0.5) continue;
          const x = gx + (c + 0.5) * cw, y = gy + (row + 0.5) * ch;
          const onEnd = sel && (Math.abs(n - lo) < 0.5 || Math.abs(n - hi) < 0.5);
          ctx.globalAlpha = alpha * (inM ? 1 : 0.4 * k);
          ctx.fillStyle = onEnd ? CARD : inM ? INK : MUTED;
          ctx.fillText(String(d.d), x, y + fD * 0.04);
          if (n === TODAY) {
            ctx.fillStyle = onEnd ? CARD : ACCENT;
            ctx.beginPath(); ctx.arc(x, y + fD * 0.72, Math.max(1.2, fD * 0.12), 0, TAU); ctx.fill();
          } else if (k > 0.6 && inM && calHash(n) > 0.78) {
            ctx.globalAlpha = alpha * (k - 0.6) * 2.5 * 0.7;
            ctx.fillStyle = onEnd ? CARD : MUTED;
            const nd = calHash(n + 9) > 0.6 ? 2 : 1;
            for (let j = 0; j < nd; j++) { ctx.beginPath(); ctx.arc(x + (j - (nd - 1) / 2) * fD * 0.36, y + fD * 0.72, Math.max(1, fD * 0.08), 0, TAU); ctx.fill(); }
          }
          if (hover === n && k > 0.97 && !drag && !onEnd) {
            ctx.globalAlpha = alpha; ctx.strokeStyle = INK; ctx.lineWidth = 1;
            ctx.beginPath(); ctx.arc(x, y, bh / 2 - 0.5, 0, TAU); ctx.stroke();
          }
        }
        // footer summary
        if (k > 0.5) {
          ctx.globalAlpha = alpha * clamp((k - 0.5) * 2, 0, 1);
          const fy = r.y + r.h - g.hF * 0.55 - g.pd * 0.25, fs = Math.max(10, Math.min(13, r.w * 0.034));
          ctx.font = `${fs}px ${FONT}`; ctx.textBaseline = 'middle';
          if (sel && !pending) {
            const a = Math.min(sel.a, sel.b), b = Math.max(sel.a, sel.b);
            ctx.textAlign = 'left'; ctx.fillStyle = INK; ctx.fillText(`${calFmt(a)}  →  ${calFmt(b)}`, gx, fy);
            ctx.textAlign = 'right'; ctx.fillStyle = MUTED; ctx.fillText(`${b - a + 1} day${b > a ? 's' : ''}`, gx + gw, fy);
          } else {
            ctx.textAlign = 'left'; ctx.fillStyle = MUTED;
            ctx.fillText(pending ? 'Now tap the last day' : 'Press a day and drag to the last one', gx, fy);
          }
        }
        ctx.restore();
        return g;
      }
      const TODAY_M = now.getFullYear() * 12 + now.getMonth();

      function chevron(b, dir, a) {
        if (a < 0.01) return;
        ctx.save(); ctx.globalAlpha = a;
        ctx.strokeStyle = LINE; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(b.x + b.w / 2, b.y + b.h / 2, b.w / 2 - 1, 0, TAU); ctx.stroke();
        ctx.strokeStyle = INK; ctx.lineWidth = 1.4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        const cx = b.x + b.w / 2, cy = b.y + b.h / 2, s2 = b.w * 0.13;
        ctx.beginPath(); ctx.moveTo(cx + s2 * 0.5 * dir, cy - s2); ctx.lineTo(cx - s2 * 0.5 * dir, cy); ctx.lineTo(cx + s2 * 0.5 * dir, cy + s2); ctx.stroke();
        ctx.restore();
      }

      function draw() {
        ctx.clearRect(0, 0, K.w, K.h);
        boxes = { title: null, prev: null, next: null, yprev: null, ynext: null, cells: [] };
        const zt = clamp(z.x, 0, 1), A = M0 + m.x;
        const set = new Set();
        if (zt < 0.999) for (let M = Math.floor(A) - 1; M <= Math.ceil(A) + 1; M++) set.add(M);
        if (zt > 0.001) for (let i = 0; i < 12; i++) set.add(Y * 12 + i);
        // year title and arrows
        if (zt > 0.01) {
          ctx.save(); ctx.globalAlpha = zt * yFade;
          const fs = Math.max(16, K.h * 0.07);
          ctx.font = `${fs}px ${FONT}`; ctx.fillStyle = INK; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
          ctx.fillText(String(Y), K.w * 0.04 + K.w * 0.009, K.h * 0.105);
          ctx.restore();
          const bs = Math.max(26, K.h * 0.075), by = K.h * 0.075 - bs / 2;
          boxes.yprev = { x: K.w - K.w * 0.04 - bs * 2.2, y: by, w: bs, h: bs };
          boxes.ynext = { x: K.w - K.w * 0.04 - bs, y: by, w: bs, h: bs };
          chevron(boxes.yprev, 1, zt); chevron(boxes.ynext, -1, zt);
        }
        set.forEach((M) => {
          const r = rectFor(M);
          let a = 1;
          if (r.out) a *= 1 - zt;
          if (zt < 0.01 && (r.x > K.w || r.x + r.w < 0)) return;
          if (!r.out && zt > 0) a *= lerp(Math.abs(M - A) < 1.6 ? 1 : 0, 1, zt) * (zt > 0.5 ? yFade : 1);
          if (a < 0.01) return;
          drawMonth(M, r, a);
          if (zt > 0.98 && !r.out) boxes.cells.push({ M, x: r.x, y: r.y, w: r.w, h: r.h });
        });
        // month arrows
        if (zt < 0.99) {
          const g = metrics({ x: 0, y: 0, w: K.w, h: K.h });
          const bs = Math.max(26, g.hH * 0.56), by = g.hH * 0.6 - bs / 2 - g.hH * 0.08;
          boxes.prev = { x: K.w - g.pd - bs * 2.2, y: by, w: bs, h: bs };
          boxes.next = { x: K.w - g.pd - bs, y: by, w: bs, h: bs };
          chevron(boxes.prev, 1, 1 - zt); chevron(boxes.next, -1, 1 - zt);
        }
        if (ghost) {
          ctx.save();
          ctx.globalAlpha = 0.85;
          ctx.fillStyle = 'rgba(20,20,20,.14)'; ctx.strokeStyle = INK; ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.arc(ghost.x, ghost.y, ghost.down ? 9 : 11, 0, TAU); ctx.fill(); ctx.stroke();
          ctx.restore();
        }
      }

      /* hit testing */
      const inBox = (b, x, y) => b && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
      function dayAt(x, y, clampIt) {
        const M = curM(), g = metrics({ x: 0, y: 0, w: K.w, h: K.h });
        let c = Math.floor((x - g.gx) / g.cw), row = Math.floor((y - g.gy) / g.ch);
        if (!clampIt && (c < 0 || c > 6 || row < 0 || row > 5)) return null;
        c = clamp(c, 0, 6); row = clamp(row, 0, 5);
        return gridFirst(M) + row * 7 + c;
      }
      const monthAt = (x, y) => { const b = boxes.cells.find((q) => inBox(q, x, y)); return b ? b.M : -1; };

      function go(d) {
        if (z.t > 0.5) { Y += d; yFade = 0; return; }
        m.t = Math.round(m.t) + d;
      }
      function zoomOut() { Y = Math.floor(curM() / 12); z.t = 1; drag = null; }
      function zoomIn(M) { m.x = m.t = M - M0; m.v = 0; z.t = 0; }
      function begin(d) { sel = { a: d, b: d }; sA.x = sA.t = d; sB.x = sB.t = d; sA.v = sB.v = 0; }
      function setEnd(d) { if (!sel) return; sel.b = d; sB.t = d; }

      const pt = (e) => { const r = K.c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
      K.c.addEventListener('pointerdown', (e) => {
        stopAuto();
        const [x, y] = pt(e);
        K.c.focus({ preventScroll: true });
        if (z.t > 0.5) {
          if (inBox(boxes.yprev, x, y)) return go(-1);
          if (inBox(boxes.ynext, x, y)) return go(1);
          const M = monthAt(x, y);
          if (M >= 0) zoomIn(M);
          return;
        }
        if (inBox(boxes.prev, x, y)) return go(-1);
        if (inBox(boxes.next, x, y)) return go(1);
        if (inBox(boxes.title, x, y)) return zoomOut();
        const d = dayAt(x, y, false);
        K.c.setPointerCapture(e.pointerId);
        if (d === null) { drag = { kind: 'swipe', x0: x, m0: m.x, hist: [[x, performance.now()]] }; return; }
        if (pending && sel) { setEnd(d); pending = false; drag = { kind: 'range', moved: true, d0: d }; return; }
        begin(d); pending = false;
        drag = { kind: 'range', moved: false, d0: d };
      });
      K.c.addEventListener('pointermove', (e) => {
        const [x, y] = pt(e);
        if (!drag) {
          hover = z.t < 0.5 ? dayAt(x, y, false) : null;
          hoverM = z.t > 0.5 ? monthAt(x, y) : -1;
          K.c.style.cursor = (z.t > 0.5 ? hoverM >= 0 || inBox(boxes.yprev, x, y) || inBox(boxes.ynext, x, y) : hover !== null || inBox(boxes.title, x, y) || inBox(boxes.prev, x, y) || inBox(boxes.next, x, y)) ? 'pointer' : 'default';
          return;
        }
        if (drag.kind === 'swipe') {
          m.x = drag.m0 - (x - drag.x0) / K.w; m.t = m.x; m.v = 0;
          drag.hist.push([x, performance.now()]); if (drag.hist.length > 6) drag.hist.shift();
          return;
        }
        drag.x = x; drag.y = y;
        const d = dayAt(x, y, true);
        if (d !== drag.d0) drag.moved = true;
        setEnd(d);
      });
      const release = () => {
        if (!drag) return;
        if (drag.kind === 'swipe') {
          const h = drag.hist, a = h[0], b = h[h.length - 1], dt = Math.max(16, b[1] - a[1]);
          const v = -((b[0] - a[0]) / dt) * 1000 / K.w;
          m.t = Math.round(clamp(m.x + v * 0.18, Math.round(drag.m0) - 1, Math.round(drag.m0) + 1)); m.v = v;
        } else if (drag.kind === 'range' && !drag.moved) {
          pending = true; // a plain tap: wait for the second tap
        }
        drag = null; edgeT = 0;
      };
      K.c.addEventListener('pointerup', release);
      K.c.addEventListener('pointercancel', release);
      K.c.addEventListener('pointerleave', () => { if (!drag) { hover = null; hoverM = -1; } });
      K.c.addEventListener('wheel', (e) => {
        if (e.ctrlKey) { e.preventDefault(); stopAuto(); if (e.deltaY > 2 && z.t < 0.5) zoomOut(); else if (e.deltaY < -2 && z.t > 0.5) zoomIn(hoverM >= 0 ? hoverM : curM()); return; }
        if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
          e.preventDefault(); stopAuto();
          wheelX += e.deltaX;
          if (Math.abs(wheelX) > 70) { go(Math.sign(wheelX)); wheelX = 0; }
        }
      }, { passive: false });
      K.c.addEventListener('keydown', (e) => {
        const map = { ArrowLeft: -1, ArrowRight: 1 };
        if (map[e.key]) { e.preventDefault(); stopAuto(); go(map[e.key]); }
        else if (e.key === 'y' || e.key === 'Escape') { stopAuto(); z.t > 0.5 ? zoomIn(curM()) : zoomOut(); }
      });

      /* the auto demo: a ghost finger picks a stay, flips a page and visits the year */
      function stopAuto() { if (auto) { auto = null; ghost = null; } idle.poke(); }
      function cellCentre(n) {
        const M = curM(), g = metrics({ x: 0, y: 0, w: K.w, h: K.h }), rel = n - gridFirst(M);
        return [g.gx + ((rel % 7) + 0.5) * g.cw, g.gy + (Math.floor(rel / 7) + 0.5) * g.ch];
      }
      function planAuto() {
        const M = curM(), f = calFirst(M), len = calFirst(M + 1) - f;
        const a = f + Math.floor(rand(3, len - 12)), b = a + Math.floor(rand(4, 10));
        return { t: 0, step: 0, a, b, gx: K.w * 0.5, gy: K.h * 1.1 };
      }
      function runAuto(dt) {
        if (!auto) {
          if (!P.auto || !idle.idle()) return;
          auto = planAuto();
          if (z.t > 0.5) zoomIn(curM());
        }
        const A = auto; A.t += dt;
        const move = (tx, ty, sp) => { const f = 1 - Math.exp(-dt * sp); A.gx += (tx - A.gx) * f; A.gy += (ty - A.gy) * f; };
        if (A.step === 0) { // walk to the first day
          const [x, y] = cellCentre(A.a); move(x, y, 6);
          if (A.t > 0.9) { begin(A.a); pending = false; A.step = 1; A.t = 0; }
        } else if (A.step === 1) { // drag across to the last day
          const u = ease(clamp(A.t / 1.5, 0, 1)), n = Math.round(lerp(A.a, A.b, u));
          const p0 = cellCentre(A.a), p1 = cellCentre(A.b), pn = cellCentre(n);
          const fx = lerp(p0[0], p1[0], u), fy = lerp(p0[1], p1[1], u);
          move(Math.abs(fy - pn[1]) > 4 ? pn[0] : fx, pn[1], 14);
          setEnd(n);
          if (A.t > 1.7) { A.step = 2; A.t = 0; }
        } else if (A.step === 2) { move(K.w * 0.82, K.h * 0.95, 3); if (A.t > 1.6) { go(1); A.step = 3; A.t = 0; } }
        else if (A.step === 3) { if (A.t > 1.3) { go(-1); A.step = 4; A.t = 0; } }
        else if (A.step === 4) { if (A.t > 1.3) { zoomOut(); A.step = 5; A.t = 0; } }
        else if (A.step === 5) {
          const r = yearRect(curM()); move(r.x + r.w / 2, r.y + r.h / 2, 4);
          if (A.t > 2.2) { zoomIn(curM()); A.step = 6; A.t = 0; }
        } else if (A.step === 6) { move(K.w * 0.5, K.h * 1.15, 2.5); if (A.t > 2.4) { auto = planAuto(); auto.gx = A.gx; auto.gy = A.gy; } }
        ghost = { x: A.gx, y: A.gy, down: A.step === 1 };
      }

      function tell() {
        const zt = z.t > 0.5;
        let range = '—', len = '—', wk = '—';
        if (sel && !pending) {
          const a = Math.min(sel.a, sel.b), b = Math.max(sel.a, sel.b);
          let we = 0; for (let n = a; n <= b; n++) { const w = calWd(n); if (w === 0 || w === 6) we++; }
          range = `${calFmt(a)} – ${calFmt(b)}`; len = `${b - a + 1} day${b > a ? 's' : ''} · ${b - a} night${b - a === 1 ? '' : 's'}`; wk = String(we);
        } else if (pending) range = `${calFmt(sel.a)} – pick the end`;
        const q = calDate(calFirst(curM()));
        const view = zt ? `year ${Y}` : `${CAL_MON[q.m]} ${q.y}`;
        const say = `${view}|${range}|${len}`;
        if (say !== said) { said = say; api.read({ view, range, length: len, 'weekend days': wk }); }
      }

      const L = loop((dt) => {
        runAuto(dt);
        // hold a drag at the edge to turn the page
        if (drag && drag.kind === 'range' && drag.x !== undefined) {
          const g = metrics({ x: 0, y: 0, w: K.w, h: K.h });
          const side = drag.x < g.gx + g.cw * 0.35 ? -1 : drag.x > g.gx + g.gw - g.cw * 0.35 ? 1 : 0;
          if (side) { edgeT += dt; if (edgeT > 0.55) { m.t = Math.round(m.t) + side; edgeT = -0.35; } } else edgeT = Math.min(edgeT, 0);
          if (Math.abs(m.x - m.t) < 0.5) setEnd(dayAt(drag.x, drag.y, true));
        }
        if (!drag || drag.kind !== 'swipe') IX.spring(m, 150, 24, dt);
        IX.spring(z, 90, 17, dt);
        IX.spring(sA, 420, 26, dt);
        IX.spring(sB, 420, 26, dt);
        yFade = Math.min(1, yFade + dt * 3.5);
        for (let i = 0; i < 12; i++) hv[i] += ((Y * 12 + i === hoverM ? 1 : 0) - hv[i]) * Math.min(1, dt * 12);
        draw();
        tell();
      });
      K.onresize = draw;
      (document.fonts ? document.fonts.ready : Promise.resolve()).then(draw);
      draw();
      return {
        start() { idle.poke(); L.start(); },
        stop() { L.stop(); },
        update(k) { if (k === 'auto' && !P.auto) stopAuto(); said = ''; },
        act(k) {
          stopAuto();
          if (k === 'prev') go(-1);
          if (k === 'next') go(1);
          if (k === 'year') { z.t > 0.5 ? zoomIn(Math.min(Math.max(curM(), Y * 12), Y * 12 + 11)) : zoomOut(); }
          if (k === 'clear') { sel = null; pending = false; }
        },
      };
    },
  });
  /* ── Loading states ── */
  /* draw-on helper: stroke the first u (0..1) of a polyline */
  function partialLine(ctxLine, pts, u) {
    if (u <= 0) return;
    let total = 0; const seg = [];
    for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(d); total += d; }
    let left = total * Math.min(1, u);
    ctxLine.beginPath(); ctxLine.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length && left > 0; i++) {
      const f = Math.min(1, left / seg[i - 1]);
      ctxLine.lineTo(lerp(pts[i - 1][0], pts[i][0], f), lerp(pts[i - 1][1], pts[i][1], f));
      left -= seg[i - 1];
    }
    ctxLine.stroke();
  }
  const LD_NAMES = ['Orbit', 'Bounce', 'Sweep', 'Ripple', 'Snake', 'Pen', 'Flip', 'Wave text', 'Lathe'];

  add({
    section: SEC,
    name: 'Loading states',
    desc: 'Nine loaders that know how to finish: each one waits, then turns itself into a tick or a cross. Click a loader to complete it, or switch on known progress to see them fill instead of spin.',
    stack: 'Canvas 2D · small state machines',
    thought: [
      ['Idea', 'Most loaders are designed for the waiting and forgotten at the end: they just vanish and the content pops in. The moment people actually remember is the result, so every loader here has a way to resolve into a clear yes or no.'],
      ['How', 'Each loader is a little state machine: loading, then success or failure. On success it closes into a ring and a tick draws on; on failure the ring turns red, a cross draws and the whole thing gives a short shake. With known progress on, the same nine shapes fill to a number instead of looping, and the simulated progress moves in bursts, slows near the end and never goes backwards.'],
      ['Detail', 'A loader is never shown for less than 0.6 s, because a spinner that flashes for a tenth of a second reads as a glitch. On its own, requests finish at different times and roughly one in seven fails, which is how real pages behave. The Lathe loader is a tiny guilloche being engraved, a preview of the Guilloche card.'],
    ],
    controls: [
      { type: 'button', key: 'ok', label: 'Succeed' },
      { type: 'button', key: 'fail', label: 'Fail' },
      { type: 'button', key: 'reset', label: 'Restart' },
      { type: 'toggle', key: 'known', label: 'Known progress', value: false },
      { type: 'range', key: 'speed', label: 'Speed', min: 0.5, max: 2, step: 0.1, value: 1, unit: '×' },
      { type: 'toggle', key: 'auto', label: 'Play on its own', value: true },
    ],
    build(s, P, api) {
      const K = IX.canvas(s), ctx = K.ctx;
      const idle = idler(s, 2600);
      const MIN_SHOW = 0.6;
      const mk = () => ({ st: 'load', t: 0, lt: rand(0, 3), p: 0, pt: 0, burst: rand(0.2, 0.6), want: null, due: rand(2.2, 5.2) });
      const cells = LD_NAMES.map(mk);
      let hover = -1, said = '';

      const geo = () => {
        const cols = 3, rows = 3, pad = Math.min(K.w, K.h) * 0.03;
        const cw = (K.w - pad * 2) / cols, ch = (K.h - pad * 2) / rows;
        return { cols, rows, pad, cw, ch, R: Math.min(cw, ch) * 0.24 };
      };
      const cellAt = (x, y) => {
        const g = geo(), c = Math.floor((x - g.pad) / g.cw), r = Math.floor((y - g.pad) / g.ch);
        return c >= 0 && c < 3 && r >= 0 && r < 3 ? r * 3 + c : -1;
      };
      function finish(c, kind) { if (c.st === 'load') c.want = kind; }
      function restart(i) { cells[i] = mk(); cells[i].lt = rand(0, 3); }

      /* the nine loaders: (x, y, R, t, p, known) with ink stroke set by the caller */
      const draw = [
        // Orbit: a growing and shrinking arc
        (x, y, R, t, p, kn) => {
          ctx.strokeStyle = LINE; ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.stroke();
          ctx.strokeStyle = INK;
          if (kn) { ctx.beginPath(); ctx.arc(x, y, R, -Math.PI / 2, -Math.PI / 2 + p * TAU); ctx.stroke(); return; }
          const rot = t * 4.2, len = 0.12 + 0.62 * (0.5 - 0.5 * Math.cos(t * 2.4));
          ctx.beginPath(); ctx.arc(x, y, R, rot, rot + len * TAU); ctx.stroke();
        },
        // Bounce: three dots that squash on landing
        (x, y, R, t, p, kn) => {
          for (let i = 0; i < 3; i++) {
            const lit = !kn || p > i / 3 + 0.02;
            const ph = kn ? (Math.floor(p * 3) === i ? 1 : 0) : 1;
            const b = Math.abs(Math.sin(t * 4.6 - i * 0.55)) * ph;
            const sq = b < 0.15 ? 1 - (0.15 - b) * 2.2 : 1;
            const rr = R * 0.17, cx = x + (i - 1) * R * 0.62, cy = y + R * 0.35 - b * R * 0.7;
            ctx.fillStyle = lit ? INK : LINE;
            ctx.beginPath(); ctx.ellipse(cx, cy + rr * (1 - sq), rr * (2 - sq), rr * sq, 0, 0, TAU); ctx.fill();
          }
        },
        // Sweep: an indeterminate bar that accelerates through the track
        (x, y, R, t, p, kn) => {
          const x0 = x - R * 1.15, w = R * 2.3, h = Math.max(3, R * 0.14);
          ctx.fillStyle = LINE; rrect(x0, y - h / 2, w, h, h / 2); ctx.fill();
          ctx.save(); rrect(x0, y - h / 2, w, h, h / 2); ctx.clip();
          ctx.fillStyle = INK;
          if (kn) { rrect(x0, y - h / 2, w * p, h, h / 2); ctx.fill(); }
          else {
            const f = (t * 0.75) % 1, a = E.io3(f) * 1.5 - 0.4, b = E.io3(Math.min(1, f * 1.25)) * 1.4 - 0.15;
            rrect(x0 + w * Math.min(a, b), y - h / 2, w * Math.abs(b - a) + h, h, h / 2); ctx.fill();
          }
          ctx.restore();
        },
        // Ripple: rings spreading from a dot
        (x, y, R, t, p, kn) => {
          for (let k = 0; k < 3; k++) {
            const f = (t * 0.6 + k / 3) % 1;
            ctx.strokeStyle = `rgba(20,20,20,${(1 - f) * 0.9})`;
            ctx.beginPath(); ctx.arc(x, y, R * (0.18 + f * 0.82), 0, TAU); ctx.stroke();
          }
          ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(x, y, kn ? R * (0.14 + 0.6 * Math.sqrt(p)) : R * (0.14 + 0.03 * Math.sin(t * 7)), 0, TAU); ctx.fill();
        },
        // Snake: a tail runs round a 3 × 3 grid
        (x, y, R, t, p, kn) => {
          const order = [0, 1, 2, 5, 8, 7, 6, 3], s2 = R * 0.46, gap = R * 0.66;
          const head = (t * 9) % 8;
          for (let i = 0; i < 9; i++) {
            const cx = x + ((i % 3) - 1) * gap, cy = y + (Math.floor(i / 3) - 1) * gap;
            let a = 0.12;
            if (kn) a = i < Math.round(p * 9) ? 1 : 0.12;
            else { const k = order.indexOf(i); if (k >= 0) { const d = (head - k + 8) % 8; a = Math.max(0.12, 1 - d / 3.2); } }
            ctx.fillStyle = `rgba(20,20,20,${a})`;
            rrect(cx - s2 / 2, cy - s2 / 2, s2, s2, s2 * 0.2); ctx.fill();
          }
        },
        // Pen: a figure-of-eight traced with a fading tail
        (x, y, R, t, p, kn) => {
          const pt = (u) => { const sn = Math.sin(u), d = 1 + sn * sn; return [x + (R * 1.1 * Math.cos(u)) / d, y + (R * 1.1 * sn * Math.cos(u)) / d]; };
          const end = kn ? p * TAU : t * 3.2, len = kn ? end : 2.4, n = 40;
          for (let i = 0; i < n; i++) {
            const u0 = end - len + (len * i) / n, u1 = end - len + (len * (i + 1)) / n;
            const a = pt(u0), b = pt(u1);
            ctx.strokeStyle = `rgba(20,20,20,${kn ? 1 : (i / n) ** 1.4})`;
            ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
          }
          const h = pt(end); ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(h[0], h[1], R * 0.09, 0, TAU); ctx.fill();
        },
        // Flip: an hourglass square that turns over and drains
        (x, y, R, t, p, kn) => {
          const T = 1.5, k = Math.floor(t / T), f = (t % T) / T, flipF = sat((f - 0.72) / 0.28);
          const sx = kn ? 1 : Math.cos(E.io3(flipF) * Math.PI), sz = R * 1.25;
          const level = kn ? p : 1 - E.smooth(sat(f / 0.72));
          ctx.save(); ctx.translate(x, y); ctx.scale(Math.abs(sx) < 0.04 ? 0.04 : sx, 1);
          if (!kn && k % 2) ctx.scale(1, -1);
          ctx.strokeStyle = INK; ctx.strokeRect(-sz / 2, -sz / 2, sz, sz);
          ctx.fillStyle = INK;
          ctx.fillRect(-sz / 2 + 2, sz / 2 - 2 - (sz - 4) * level, sz - 4, (sz - 4) * level);
          ctx.restore();
        },
        // Wave text
        (x, y, R, t, p, kn) => {
          const fs = R * 0.5; ctx.font = `${fs}px ${FONT}`; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
          if (kn) { ctx.textAlign = 'center'; ctx.fillStyle = INK; ctx.font = `${R * 0.8}px ${FONT}`; ctx.fillText(Math.floor(p * 100) + '%', x, y); return; }
          const word = 'Loading', W = ctx.measureText(word).width; let cx = x - W / 2;
          for (let i = 0; i < word.length; i++) {
            const lift = Math.max(0, Math.sin(t * 5.5 - i * 0.55)), ch = word[i];
            ctx.fillStyle = lift > 0.6 ? INK : mixHex(MUTED, INK, lift);
            ctx.fillText(ch, cx, y - lift * R * 0.28);
            cx += ctx.measureText(ch).width;
          }
        },
        // Lathe: a small guilloche engraved line by line
        (x, y, R, t, p, kn) => {
          const lines = 6, cyc = 2.6, f = kn ? p : (t % cyc) / cyc;
          const head = kn ? p * TAU : f < 0.7 ? (f / 0.7) * TAU : TAU, tail = kn ? 0 : f < 0.7 ? 0 : ((f - 0.7) / 0.3) * TAU;
          ctx.strokeStyle = INK; ctx.lineWidth = 0.75;
          ctx.beginPath();
          for (let l = 0; l < lines; l++) {
            const ph = (l / lines) * TAU * 0.5;
            for (let u = tail, first = true; u <= head + 1e-6; u += 0.025, first = false) {
              const r = R * 1.1 * (0.6 + 0.38 * Math.sin(6 * u + ph));
              const px = x + Math.cos(u - Math.PI / 2) * r, py = y + Math.sin(u - Math.PI / 2) * r;
              first ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
            }
          }
          ctx.stroke();
        },
      ];
      function rrect(x, y, w, h, r) {
        r = Math.max(0, Math.min(r, w / 2, h / 2));
        ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
      }

      function result(x, y, R, c) {
        const ok = c.st === 'ok', t = c.t;
        const ring = E.out3(sat((t - 0.18) / 0.4)), glyph = E.out3(sat((t - 0.42) / 0.38));
        const pop = t < 0.75 ? E.back(sat((t - 0.18) / 0.5), 2.4) : 1;
        const shake = ok ? 0 : Math.sin(t * 38) * Math.exp(-t * 5) * R * 0.22 * sat((t - 0.55) * 8);
        ctx.save(); ctx.translate(x + shake, y); ctx.scale(pop, pop);
        ctx.strokeStyle = ok ? INK : ACCENT; ctx.lineWidth = Math.max(1.6, R * 0.07); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.beginPath(); ctx.arc(0, 0, R, -Math.PI / 2, -Math.PI / 2 + ring * TAU); ctx.stroke();
        if (ok) partialLine(ctx, [[-R * 0.4, R * 0.02], [-R * 0.12, R * 0.3], [R * 0.42, -R * 0.28]], glyph);
        else { partialLine(ctx, [[-R * 0.3, -R * 0.3], [R * 0.3, R * 0.3]], sat(glyph * 2)); partialLine(ctx, [[R * 0.3, -R * 0.3], [-R * 0.3, R * 0.3]], sat(glyph * 2 - 1)); }
        ctx.restore();
      }

      const L = loop((dt) => {
        const sp = P.speed;
        const autoOn = P.auto && idle.idle();
        cells.forEach((c, i) => {
          c.t += dt; c.lt += dt * sp;
          if (c.st === 'load') {
            // progress that moves in bursts, slows near the end and never goes back
            c.burst -= dt * sp;
            if (c.burst <= 0) { c.pt = Math.min(0.94, c.pt + (1 - c.pt) * rand(0.08, 0.32)); c.burst = rand(0.15, 0.7); }
            c.p += (c.pt - c.p) * Math.min(1, dt * 6);
            if (autoOn && !c.want && c.t > c.due / sp) c.want = Math.random() < 0.14 ? 'fail' : 'ok';
            if (c.want && c.t >= MIN_SHOW) {
              if (P.known && c.want === 'ok' && c.p < 0.985) { c.pt = 1; c.p += (1 - c.p) * Math.min(1, dt * 14); }
              else { c.st = c.want; c.want = null; c.t = 0; }
            }
          } else if (autoOn && c.t > 1.7) restart(i);
        });

        ctx.clearRect(0, 0, K.w, K.h);
        const g = geo();
        ctx.strokeStyle = LINE; ctx.lineWidth = 1; ctx.beginPath();
        for (let i = 1; i < 3; i++) {
          const x = Math.round(g.pad + g.cw * i) + 0.5, y = Math.round(g.pad + g.ch * i) + 0.5;
          ctx.moveTo(x, g.pad); ctx.lineTo(x, K.h - g.pad); ctx.moveTo(g.pad, y); ctx.lineTo(K.w - g.pad, y);
        }
        ctx.stroke();
        cells.forEach((c, i) => {
          const x = g.pad + g.cw * ((i % 3) + 0.5), y = g.pad + g.ch * (Math.floor(i / 3) + 0.45), R = g.R;
          if (hover === i) { ctx.fillStyle = 'rgba(20,20,20,.035)'; ctx.fillRect(g.pad + g.cw * (i % 3) + 1, g.pad + g.ch * Math.floor(i / 3) + 1, g.cw - 2, g.ch - 2); }
          ctx.save();
          ctx.lineWidth = Math.max(1.5, R * 0.07); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
          if (c.st === 'load') draw[i](x, y, R, c.lt, c.p, P.known);
          else {
            const out = E.in3(sat(c.t / 0.22));
            if (out < 1) { ctx.save(); ctx.globalAlpha = 1 - out; ctx.translate(x, y); ctx.scale(1 - out * 0.6, 1 - out * 0.6); ctx.translate(-x, -y); draw[i](x, y, R, c.lt, c.p, P.known); ctx.restore(); }
            result(x, y, R, c);
          }
          ctx.restore();
          ctx.font = `${Math.max(10, Math.min(12, g.cw * 0.09))}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
          const lbl = c.st === 'ok' ? 'Done' : c.st === 'fail' ? 'Failed · click to retry' : LD_NAMES[i];
          ctx.fillStyle = c.st === 'fail' ? ACCENT : c.st === 'ok' ? INK : MUTED;
          ctx.fillText(c.st === 'fail' && g.cw < 150 ? 'Failed' : lbl, x, g.pad + g.ch * (Math.floor(i / 3) + 1) - g.ch * 0.09);
        });
        const n = { load: 0, ok: 0, fail: 0 }; cells.forEach((c) => n[c.st]++);
        const say = `${n.load}|${n.ok}|${n.fail}|${P.known}`;
        if (say !== said) { said = say; api.read({ loading: String(n.load), done: String(n.ok), failed: String(n.fail), progress: P.known ? 'known' : 'unknown' }); }
      });

      K.c.addEventListener('pointermove', (e) => { const r = K.c.getBoundingClientRect(); hover = cellAt(e.clientX - r.left, e.clientY - r.top); K.c.style.cursor = hover >= 0 ? 'pointer' : 'default'; });
      K.c.addEventListener('pointerleave', () => (hover = -1));
      K.c.addEventListener('pointerdown', (e) => {
        const r = K.c.getBoundingClientRect(), i = cellAt(e.clientX - r.left, e.clientY - r.top);
        if (i < 0) return;
        const c = cells[i];
        if (c.st === 'load') finish(c, e.shiftKey || e.altKey ? 'fail' : 'ok'); else restart(i);
      });
      return {
        start() { idle.poke(); L.start(); },
        stop() { L.stop(); },
        update(k) { said = ''; if (k === 'known') cells.forEach((c) => { if (c.st === 'load') { c.p = 0; c.pt = 0; } }); },
        act(k) {
          idle.poke();
          if (k === 'ok' || k === 'fail') cells.forEach((c) => finish(c, k));
          if (k === 'reset') cells.forEach((c, i) => restart(i));
        },
      };
    },
  });

  /* ── Skeleton screen ── */
  const SK_ROWS = [
    ['Mira Okafor', 'Shared 3 photos from the coast', 'MO'],
    ['Jonah Reyes', 'Started a reading list', 'JR'],
    ['Ava Lindqvist', 'Posted a recipe: plum galette', 'AL'],
    ['Theo Marsh', 'Ran 12 km before breakfast', 'TM'],
  ];
  const SK_NET = {
    Fast: { data: [0.25, 0.7], img: [0.15, 0.6], fail: 0 },
    Slow: { data: [1.2, 2.6], img: [0.8, 2.4], fail: 0 },
    Flaky: { data: [0.5, 1.6], img: [0.4, 1.8], fail: 0.35 },
  };
  add({
    section: SEC,
    name: 'Skeleton screen',
    desc: 'A feed loads behind a skeleton of its own layout. Text arrives first and wipes in, photos develop from blurry to sharp, and on a flaky network a failed photo offers a retry. Nothing on the page moves when the content lands.',
    stack: 'Canvas 2D · simulated network',
    thought: [
      ['Idea', 'A spinner says “wait”; a skeleton says “this is what is coming”. Showing the exact shape of the page makes the wait feel shorter, because people start reading the layout before the words arrive.'],
      ['How', 'Each row loads like a real request: the text comes back first as one response, then the avatar and photo arrive on their own. Text wipes in from the left, and photos arrive as a coarse low-resolution version that sharpens, the way progressive images do. A network switch changes the timings, and Flaky makes some photos fail.'],
      ['Detail', 'Every skeleton block is exactly the size of what replaces it, so nothing jumps when content lands. The shimmer is one diagonal light shared by all the blocks rather than one per block, so they move together and read as one surface. A failed photo keeps its space and offers a retry instead of collapsing.'],
    ],
    controls: [
      { type: 'choice', key: 'net', label: 'Network', options: ['Fast', 'Slow', 'Flaky'], value: 'Slow' },
      { type: 'button', key: 'reload', label: 'Reload' },
      { type: 'toggle', key: 'shimmer', label: 'Shimmer', value: true },
      { type: 'toggle', key: 'auto', label: 'Reload on its own', value: true },
    ],
    build(s, P, api) {
      const K = IX.canvas(s), ctx = K.ctx;
      const idle = idler(s, 3000);
      let T = 0, rows = [], said = '', doneAt = -1, firstAt = -1, hover = null, imgCache = {};
      function scene(seed, w, h) {
        const key = seed + '|' + Math.round(w) + '|' + Math.round(h);
        if (imgCache[key]) return imgCache[key];
        const o = off(w, h), x = o.x;
        const hue = [[232, 214, 190], [208, 222, 226], [226, 210, 214], [214, 224, 204]][seed % 4];
        const g = x.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, `rgb(${hue.join(',')})`); g.addColorStop(1, '#f6f2ea'); x.fillStyle = g; x.fillRect(0, 0, w, h);
        x.fillStyle = 'rgba(232,70,43,.75)'; x.beginPath(); x.arc(w * (0.25 + (seed % 3) * 0.22), h * 0.38, h * 0.12, 0, TAU); x.fill();
        const hill = (y0, a, f, ph, col) => { x.fillStyle = col; x.beginPath(); x.moveTo(0, h); for (let i = 0; i <= 30; i++) { const u = i / 30; x.lineTo(u * w, h * y0 + Math.sin(u * f + ph + seed) * h * a); } x.lineTo(w, h); x.fill(); };
        hill(0.62, 0.08, 4, 0.5, 'rgba(20,20,20,.28)'); hill(0.74, 0.07, 6, 2, 'rgba(20,20,20,.55)'); hill(0.86, 0.05, 9, 4, '#141414');
        const lo = off(Math.max(2, Math.round(w / 9)), Math.max(2, Math.round(h / 9)), 1);
        lo.x.drawImage(o.c, 0, 0, lo.w, lo.h);
        return (imgCache[key] = { full: o.c, low: lo.c });
      }
      function load() {
        const net = SK_NET[P.net] || SK_NET.Slow;
        T = 0; doneAt = -1; firstAt = -1;
        rows = SK_ROWS.map((r, i) => {
          const tData = rand(...net.data) + i * 0.12;
          return {
            data: tData, av: tData + rand(...net.img) * 0.5, img: tData + rand(...net.img),
            fail: Math.random() < net.fail, retry: -1,
          };
        });
      }
      load();

      const geo = () => {
        const pad = Math.max(12, K.w * 0.05), rh = (K.h - pad * 2) / 4;
        const av = Math.min(rh * 0.42, 34), th = rh * 0.74, tw = th * 1.25;
        return { pad, rh, av, th, tw };
      };
      const imgBox = (i) => { const g = geo(); return { x: K.w - g.pad - g.tw, y: g.pad + g.rh * i + (g.rh - g.th) / 2, w: g.tw, h: g.th }; };
      function rr(x, y, w, h, r) {
        r = Math.min(r, w / 2, h / 2);
        ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
      }

      const L = loop((dt) => {
        T += dt;
        if (P.auto && idle.idle() && doneAt > 0 && T - doneAt > 2.6) load();
        ctx.clearRect(0, 0, K.w, K.h);
        const g = geo();
        const blocks = []; // skeleton shapes still showing: [x, y, w, h, r, alpha]
        let loaded = 0, failed = 0, total = rows.length * 3;
        rows.forEach((r, i) => {
          const y0 = g.pad + g.rh * i, cy = y0 + g.rh / 2;
          if (i) { ctx.strokeStyle = LINE; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(g.pad, Math.round(y0) + 0.5); ctx.lineTo(K.w - g.pad, Math.round(y0) + 0.5); ctx.stroke(); }
          const ax = g.pad + g.av / 2, tx = g.pad + g.av + g.pad * 0.7, tW = K.w - tx - g.pad * 1.6 - g.tw;
          // avatar
          const ua = sat((T - r.av) / 0.35);
          if (ua < 1) blocks.push(['c', ax, cy, g.av / 2, 1 - ua]);
          if (ua > 0) {
            ctx.globalAlpha = E.out3(ua); ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(ax, cy, g.av / 2, 0, TAU); ctx.fill();
            ctx.fillStyle = CARD; ctx.font = `${g.av * 0.36}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(SK_ROWS[i][2], ax, cy + 1);
            ctx.globalAlpha = 1; if (ua >= 1) loaded++;
          }
          // text: one response for both lines, wiping in from the left
          const ud = sat((T - r.data) / 0.45), l1 = cy - g.rh * 0.13, l2 = cy + g.rh * 0.13, lh = Math.max(7, g.rh * 0.1);
          if (ud < 1) { blocks.push(['r', tx, l1 - lh / 2, tW * 0.5, lh, 1 - ud]); blocks.push(['r', tx, l2 - lh / 2, tW * 0.86, lh, 1 - ud]); }
          if (ud > 0) {
            ctx.save(); ctx.beginPath(); ctx.rect(tx - 2, y0, (tW + 4) * E.out3(ud), g.rh); ctx.clip();
            ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
            ctx.fillStyle = INK; ctx.font = `${Math.max(11, Math.min(15, g.rh * 0.17))}px ${FONT}`; ctx.fillText(SK_ROWS[i][0], tx, l1 + (1 - E.out3(ud)) * 3);
            ctx.fillStyle = MUTED; ctx.font = `${Math.max(10, Math.min(13, g.rh * 0.14))}px ${FONT}`;
            let line = SK_ROWS[i][1]; while (line.length > 4 && ctx.measureText(line).width > tW) line = line.slice(0, -2);
            if (line !== SK_ROWS[i][1]) line = line.trim() + '…';
            ctx.fillText(line, tx, l2 + (1 - E.out3(ud)) * 3);
            ctx.restore(); if (ud >= 1) loaded++;
          }
          // photo: develops from low resolution, or fails and offers a retry
          const b = imgBox(i), tImg = r.retry >= 0 ? r.retry : r.img;
          const ui = sat((T - tImg) / 0.25);
          if (r.fail && T >= r.img && r.retry < 0) {
            failed++;
            ctx.fillStyle = PAPER2; rr(b.x, b.y, b.w, b.h, 6); ctx.fill();
            ctx.strokeStyle = hover === i ? INK : LINE; ctx.lineWidth = 1; rr(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1, 6); ctx.stroke();
            const cx = b.x + b.w / 2, cy2 = b.y + b.h / 2 - b.h * 0.08, R = Math.min(b.w, b.h) * 0.14;
            ctx.strokeStyle = INK; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
            ctx.beginPath(); ctx.arc(cx, cy2, R, -0.3, Math.PI * 1.55); ctx.stroke();
            const ea = Math.PI * 1.55, ex = cx + Math.cos(ea) * R, ey = cy2 + Math.sin(ea) * R;
            ctx.beginPath(); ctx.moveTo(ex + R * 0.45, ey - R * 0.05); ctx.lineTo(ex, ey); ctx.lineTo(ex + R * 0.1, ey + R * 0.45); ctx.stroke();
            ctx.fillStyle = MUTED; ctx.font = `${Math.max(9, Math.min(11, b.h * 0.13))}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText('Retry', cx, b.y + b.h * 0.8);
          } else {
            if (ui < 1) blocks.push(['r', b.x, b.y, b.w, b.h, 1 - ui, 6]);
            if (ui > 0) {
              const im = scene(i, b.w, b.h), sharp = sat((T - tImg - 0.25) / 0.5);
              ctx.save(); rr(b.x, b.y, b.w, b.h, 6); ctx.clip();
              ctx.globalAlpha = E.out3(ui);
              ctx.imageSmoothingEnabled = true; ctx.drawImage(im.low, b.x, b.y, b.w, b.h);
              if (sharp > 0) { ctx.globalAlpha = E.smooth(sharp); ctx.drawImage(im.full, b.x, b.y, b.w, b.h); }
              ctx.restore();
              if (sharp >= 1) loaded++;
            }
          }
        });
        // one shared shimmer for every skeleton block
        if (blocks.length) {
          blocks.forEach((q) => {
            ctx.globalAlpha = q[q[0] === 'c' ? 4 : 5];
            ctx.fillStyle = PAPER2;
            if (q[0] === 'c') { ctx.beginPath(); ctx.arc(q[1], q[2], q[3], 0, TAU); ctx.fill(); }
            else { rr(q[1], q[2], q[3], q[4], q[6] || q[4] / 2); ctx.fill(); }
          });
          if (P.shimmer) {
            const bw = K.w * 0.22, sx = ((T * 0.45) % 1.35) * (K.w + bw * 3) - bw * 1.5;
            const gr = ctx.createLinearGradient(sx - bw, 0, sx + bw, bw * 0.6);
            gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.fillStyle = gr;
            blocks.forEach((q) => {
              ctx.globalAlpha = q[q[0] === 'c' ? 4 : 5];
              if (q[0] === 'c') { ctx.beginPath(); ctx.arc(q[1], q[2], q[3], 0, TAU); ctx.fill(); }
              else { rr(q[1], q[2], q[3], q[4], q[6] || q[4] / 2); ctx.fill(); }
            });
          }
          ctx.globalAlpha = 1;
        }
        if (loaded >= 2 && firstAt < 0) firstAt = T;
        if (loaded + failed >= total && doneAt < 0) doneAt = T;
        const say = `${loaded}|${failed}|${doneAt > 0}|${P.net}`;
        if (say !== said) {
          said = say;
          api.read({ network: P.net, loaded: `${loaded} of ${total}`, failed: String(failed), 'first content': firstAt < 0 ? '…' : firstAt.toFixed(1) + ' s', 'all settled': doneAt < 0 ? '…' : doneAt.toFixed(1) + ' s' });
        }
      });
      const hit = (e) => { const r = K.c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; return rows.findIndex((q, i) => { const b = imgBox(i); return q.fail && q.retry < 0 && T >= q.img && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h; }); };
      K.c.addEventListener('pointermove', (e) => { const i = hit(e); hover = i >= 0 ? i : null; K.c.style.cursor = i >= 0 ? 'pointer' : 'default'; });
      K.c.addEventListener('pointerdown', (e) => {
        const i = hit(e);
        if (i >= 0) { rows[i].retry = T + rand(0.4, 1.1); rows[i].fail = false; doneAt = -1; }
      });
      K.onresize = () => { imgCache = {}; };
      return {
        start() { idle.poke(); load(); L.start(); },
        stop() { L.stop(); },
        update(k) { said = ''; if (k === 'net') load(); },
        act(k) { idle.poke(); if (k === 'reload') load(); },
      };
    },
  });

  /* ── Guilloche ── */
  add({
    section: SEC,
    name: 'Guilloche',
    desc: 'The engraved rosettes of banknotes and certificates, generated live. Move the cursor to look through a loupe, drag to turn the rings against each other, and click for a new design engraved line by line.',
    stack: 'Canvas 2D · polar wave bands',
    thought: [
      ['Idea', 'Guilloche is the fine woven line-work on banknotes, passports and old watch dials, first cut by a rose-engine lathe. It looks impossibly intricate, but every band is just a handful of identical waves shifted slightly against each other.'],
      ['How', 'Each band is a wave wrapped around a circle, drawn dozens of times with its phase shifted by a fraction of a wavelength; where the copies cross, the lattice of lozenges appears. A rosette stacks three bands at different radii and frequencies, and a slow drift moves their phases so the moiré shimmers.'],
      ['Detail', 'Dragging turns the inner and outer rings in opposite directions, which is exactly how a rose engine builds patterns. The cursor is a loupe: the rings are cached as engraved plates and simply turned each frame, so a second, magnified copy costs almost nothing. A new design is engraved like a lathe cut: every line advances together around the circle. Two inks fades the colour across the sheet, a nod to the split-ink printing on real notes, and the ring of tiny repeated text is microprint.'],
    ],
    controls: [
      { type: 'choice', key: 'style', label: 'Style', options: ['Rosette', 'Banknote', 'Seal'], value: 'Rosette' },
      { type: 'range', key: 'lines', label: 'Lines per band', min: 8, max: 48, step: 1, value: 26 },
      { type: 'range', key: 'petals', label: 'Petals', min: 3, max: 16, step: 1, value: 8 },
      { type: 'toggle', key: 'inks', label: 'Two inks', value: true },
      { type: 'toggle', key: 'drift', label: 'Drift', value: true },
      { type: 'button', key: 'new', label: 'New design' },
    ],
    build(s, P, api) {
      const K = IX.canvas(s), ctx = K.ctx;
      K.c.style.touchAction = 'none';
      const idle = idler(s, 5000);
      const SS = 2; // cache supersampling, so the loupe stays crisp
      let seed = { a: 0.7, b: 0.6, c: 0.5, h: 3 }, phase = 0, spinV = 0, spin = 0, engrave = 0, lens = IX.S(0), said = '';
      let ptr = { x: -1e4, y: -1e4, in: false }, drag = null, autoT = 0, layers = [], key = '', deco = null;
      function newDesign() {
        seed = { a: rand(0.3, 1), b: rand(0.3, 1), c: rand(0.3, 1), h: Math.floor(rand(2, 5)) };
        const v = Math.floor(rand(5, 13)); P.petals = v; api.set('petals', v);
      }

      /* one engraved ring, cached in its own canvas and turned as a whole */
      function bandLayer(cx, cy, r0, amp, freq, n, o) {
        const ext = r0 + amp * (1 + (o.h2 || 0)) + 3, D = Math.ceil(ext * 2);
        const dpr = Math.min(2, window.devicePixelRatio || 1) * SS;
        const cv = document.createElement('canvas'); cv.width = Math.ceil(D * dpr); cv.height = Math.ceil(D * dpr);
        const x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0);
        x.lineWidth = 1.25 / dpr; x.strokeStyle = INK; x.lineJoin = 'round';
        const L = { kind: 'band', cx, cy, r0, amp, freq, n, o, D, cv, x, done: 0, rate: o.rate, r: (th, l) => {
          const ph = (l / n) * TAU * (o.spread || 1);
          if (o.scallop) return r0 + amp * (Math.abs(Math.sin((freq * th) / 2 + ph / 2)) * 2 - 1);
          let r = r0 + amp * Math.sin(freq * th + ph);
          if (o.h2) r += amp * o.h2 * Math.sin(freq * o.hk * th + ph * 0.5);
          return r;
        } };
        L.seg = (t0, t1) => {
          const step = 2 / ext, c = D / 2;
          for (let l = 0; l < n; l++) {
            x.beginPath();
            for (let th = t0, first = true; ; th += step, first = false) {
              const t = Math.min(th, t1), r = L.r(t, l), px = c + Math.cos(t) * r, py = c + Math.sin(t) * r;
              first ? x.moveTo(px, py) : x.lineTo(px, py);
              if (th >= t1) break;
            }
            x.stroke();
          }
        };
        L.full = TAU;
        return L;
      }
      /* the banknote border: four straight wave bands, cached once */
      function stripLayer(defs) {
        const dpr = Math.min(2, window.devicePixelRatio || 1) * SS;
        const cv = document.createElement('canvas'); cv.width = Math.ceil(K.w * dpr); cv.height = Math.ceil(K.h * dpr);
        const x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0);
        x.lineWidth = 1.25 / dpr; x.strokeStyle = INK;
        const L = { kind: 'strip', cv, x, done: 0, full: 1, D: 0 };
        L.seg = (u0, u1) => {
          defs.forEach(([a0, a1, y0, amp, freq, n, vert]) => {
            const len = a1 - a0, step = 2 / len;
            for (let l = 0; l < n; l++) {
              const ph = (l / n) * TAU;
              x.beginPath();
              for (let t = u0, first = true; ; t += step, first = false) {
                const tt = Math.min(t, u1), a = a0 + tt * len, wv = amp * Math.sin(freq * tt * TAU + ph) * Math.sin((tt * TAU * freq) / 3 + ph * 0.3);
                const px = vert ? y0 + wv : a, py = vert ? a : y0 + wv;
                first ? x.moveTo(px, py) : x.lineTo(px, py);
                if (t >= u1) break;
              }
              x.stroke();
            }
          });
        };
        return L;
      }

      function build() {
        const cx = K.w / 2, cy = K.h / 2, R = Math.min(K.w, K.h) * 0.46, n = Math.round(P.lines), pk = Math.round(P.petals), st = P.style;
        layers = []; deco = { st, cx, cy, R, pk };
        if (st === 'Banknote') {
          const m = Math.min(K.w, K.h) * 0.06, bh = Math.min(K.w, K.h) * 0.05, rr2 = Math.min(K.w, K.h) * 0.3;
          layers.push(stripLayer([
            [m, K.w - m, m + bh, bh * 0.8, 9 + pk, Math.round(n * 0.45), false],
            [m, K.w - m, K.h - m - bh, bh * 0.8, 9 + pk, Math.round(n * 0.45), false],
            [m + bh * 2.4, K.h - m - bh * 2.4, m + bh, bh * 0.8, 5 + Math.round(pk / 2), Math.round(n * 0.35), true],
            [m + bh * 2.4, K.h - m - bh * 2.4, K.w - m - bh, bh * 0.8, 5 + Math.round(pk / 2), Math.round(n * 0.35), true],
          ]));
          layers.push(bandLayer(cx, cy, rr2 * 0.82, rr2 * 0.12, pk * 2, Math.round(n * 0.7), { rate: 1 }));
          layers.push(bandLayer(cx, cy, rr2 * 0.45, rr2 * 0.22, pk, n, { spread: seed.a, h2: 0.3 * seed.b, hk: seed.h, rate: -1.6 }));
          Object.assign(deco, { m, bh, rr2, tip: rr2 * 0.82 });
        } else if (st === 'Seal') {
          layers.push(bandLayer(cx, cy, R * 0.87, R * 0.09, pk * 2, Math.round(n * 0.7), { scallop: true, rate: 1 }));
          layers.push(bandLayer(cx, cy, R * 0.55, R * 0.1, pk * 3, n, { spread: 0.5 + seed.a * 0.5, h2: 0.4, hk: seed.h, rate: -1.4 }));
          layers.push(bandLayer(cx, cy, R * 0.3, R * 0.24, pk, Math.round(n * 1.2), { spread: seed.b, scallop: true, rate: 2 }));
          deco.tip = R * 0.86;
        } else {
          layers.push(bandLayer(cx, cy, R * 0.87, R * 0.08, pk * 2, Math.round(n * 0.6), { rate: 1 }));
          layers.push(bandLayer(cx, cy, R * 0.56, R * 0.12, pk * 2, Math.round(n * 1.1), { spread: 0.6 + seed.a * 0.4, h2: 0.25 * seed.c, hk: seed.h, rate: -1.5 }));
          layers.push(bandLayer(cx, cy, R * 0.27, R * 0.21, pk, Math.round(n * 1.3), { spread: seed.b, h2: 0.2, hk: 2, rate: 2.1 }));
          deco.tip = R * 0.86;
        }
        engrave = 0;
      }

      function micro(cx, cy, r, txt, u) {
        const fs = Math.max(4.5, r * 0.045);
        ctx.font = `${fs}px ${FONT}`; ctx.fillStyle = MUTED; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const n = Math.max(txt.length, Math.floor((TAU * r) / (fs * 0.62) / txt.length) * txt.length), str = txt.repeat(n / txt.length);
        for (let i = 0; i < n * u; i++) {
          const a = (i / n) * TAU - Math.PI / 2;
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          const dpr = K.c.width / K.w; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.translate(cx + Math.cos(a) * r, cy + Math.sin(a) * r); ctx.rotate(a + Math.PI / 2); ctx.fillText(str[i], 0, 0);
        }
        const dpr = K.c.width / K.w; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      const angle = (L) => (L.kind === 'band' ? (phase * 0.35 + spin) * L.rate : 0);
      function paintLayers() {
        layers.forEach((L) => {
          if (L.kind === 'strip') { ctx.drawImage(L.cv, 0, 0, K.w, K.h); return; }
          ctx.save(); ctx.translate(L.cx, L.cy); ctx.rotate(angle(L)); ctx.drawImage(L.cv, -L.D / 2, -L.D / 2, L.D, L.D); ctx.restore();
        });
      }
      function tint() {
        if (!P.inks) return;
        const g = ctx.createLinearGradient(0, 0, K.w, K.h);
        g.addColorStop(0, '#141414'); g.addColorStop(0.5, '#3a2f2a'); g.addColorStop(1, ACCENT);
        ctx.save(); ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = g; ctx.fillRect(0, 0, K.w, K.h); ctx.restore();
      }
      const ring = (cx, cy, r) => { ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.stroke(); };

      const L = loop((dt) => {
        const k = `${P.style}|${Math.round(P.lines)}|${Math.round(P.petals)}|${seed.a}|${K.w}|${K.h}`;
        if (k !== key) { key = k; build(); }
        if (P.drift && !drag) phase += dt * 0.12;
        if (!drag) { spin += spinV * dt; spinV *= Math.exp(-dt * 1.4); }
        IX.spring(lens, 70, 15, dt); lens.t = ptr.in && !drag ? 1 : 0;
        if (idle.idle()) { autoT += dt; if (autoT > 10) { autoT = 0; newDesign(); } } else autoT = 0;
        // engrave: every line advances together, like a lathe cut
        engrave = Math.min(1, engrave + dt / 2.6);
        const u = E.io3(engrave);
        layers.forEach((Lr) => { const tgt = u * Lr.full; if (tgt > Lr.done + 1e-4) { Lr.seg(Lr.done, tgt); Lr.done = tgt; } });

        ctx.clearRect(0, 0, K.w, K.h);
        paintLayers();
        tint();
        // the loupe: the same layers again, magnified under the cursor
        if (lens.x > 0.02) {
          const Rl = Math.min(K.w, K.h) * 0.17 * lens.x, z = 2;
          ctx.save(); ctx.beginPath(); ctx.arc(ptr.x, ptr.y, Rl, 0, TAU); ctx.clip();
          ctx.clearRect(ptr.x - Rl, ptr.y - Rl, Rl * 2, Rl * 2);
          ctx.save(); ctx.translate(ptr.x, ptr.y); ctx.scale(z, z); ctx.translate(-ptr.x, -ptr.y); paintLayers(); ctx.restore();
          tint();
          ctx.restore();
          ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = 1.2; ring(ptr.x, ptr.y, Rl);
          ctx.strokeStyle = 'rgba(20,20,20,.12)'; ctx.lineWidth = 4; ring(ptr.x, ptr.y, Rl + 2.5); ctx.restore();
        }
        // furniture: rules, microprint, denomination, cutter
        const d = deco; ctx.save(); ctx.strokeStyle = LINE; ctx.lineWidth = 1;
        if (d.st === 'Banknote') {
          ctx.strokeRect(d.m * 0.5, d.m * 0.5, K.w - d.m, K.h - d.m); ring(d.cx, d.cy, d.rr2 * 1.02); ctx.restore();
          micro(d.cx, d.cy, d.rr2 * 1.1, 'GUILLOCHE · INTERACTIONS · ', u);
          ctx.fillStyle = INK; ctx.font = `${Math.max(14, d.rr2 * 0.32)}px ${FONT}`; ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic';
          ctx.globalAlpha = sat((engrave - 0.7) / 0.3); ctx.fillText(String(d.pk * 10), K.w - d.m - d.bh * 2.6, K.h - d.m - d.bh * 2.6); ctx.globalAlpha = 1;
        } else if (d.st === 'Seal') {
          ring(d.cx, d.cy, d.R * 0.98); ring(d.cx, d.cy, d.R * 0.77); ctx.restore();
          micro(d.cx, d.cy, d.R * 0.735, 'SEALED · ', u);
        } else {
          ring(d.cx, d.cy, d.R * 0.99); ring(d.cx, d.cy, d.R * 0.765); ctx.restore();
          micro(d.cx, d.cy, d.R * 0.735, 'INTERACTIONS · ', u);
        }
        if (engrave < 1) {
          const a = u * TAU + (layers[d.st === 'Banknote' ? 1 : 0] ? angle(layers[d.st === 'Banknote' ? 1 : 0]) : 0);
          ctx.fillStyle = ACCENT; ctx.beginPath(); ctx.arc(d.cx + Math.cos(a) * d.tip, d.cy + Math.sin(a) * d.tip, 3, 0, TAU); ctx.fill();
        }
        const lines = layers.reduce((q, Lr) => q + (Lr.n || 0), 0);
        const say = `${d.st}|${lines}|${d.pk}|${engrave >= 1 ? 'done' : Math.round(engrave * 10)}`;
        if (say !== said) { said = say; api.read({ style: d.st, petals: String(d.pk), 'engraved lines': String(lines), engraving: engrave >= 1 ? 'done' : Math.round(engrave * 100) + '%' }); }
      });

      const pos = (e) => { const r = K.c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
      K.c.addEventListener('pointermove', (e) => {
        const [x, y] = pos(e); ptr.x = x; ptr.y = y; ptr.in = true;
        if (drag) {
          const a = Math.atan2(y - K.h / 2, x - K.w / 2), d = ((a - drag.a + Math.PI * 3) % TAU) - Math.PI, now = performance.now();
          spin += d * 0.4; drag.moved += Math.abs(d);
          spinV = (d * 0.4) / Math.max(0.008, (now - drag.t) / 1000); drag.a = a; drag.t = now;
        }
      });
      K.c.addEventListener('pointerleave', () => { ptr.in = false; });
      K.c.addEventListener('pointerdown', (e) => {
        const [x, y] = pos(e); ptr.x = x; ptr.y = y; ptr.in = true;
        drag = { a: Math.atan2(y - K.h / 2, x - K.w / 2), moved: 0, t: performance.now() };
        K.c.setPointerCapture(e.pointerId);
      });
      const up = (e) => {
        if (!drag) return;
        if (drag.moved < 0.04) { spinV = 0; newDesign(); }
        drag = null;
        if (e && e.pointerType !== 'mouse') ptr.in = false;
      };
      K.c.addEventListener('pointerup', up);
      K.c.addEventListener('pointercancel', up);
      return {
        start() { idle.poke(); key = ''; L.start(); },
        stop() { L.stop(); },
        update() { said = ''; },
        act(k) { idle.poke(); if (k === 'new') newDesign(); },
      };
    },
  });
  /* ── Soap bubble ──
     Studied on loumi.tech (teardowns/04-loumi.md) and rebuilt from scratch with original copy and film colours.
     Raw WebGL2: a displaced sphere for the film, one pass for the words behind it, one for the puff of the pop. */
  const SB_FILMS = {
    Morning: { base: '#34304F', oil: ['#A6DDF2', '#EDB9DA', '#AE9FF2', '#E6DEC2', '#74AEEA'] },
    Soap: { base: '#2B2540', oil: ['#E27CC4', '#F2D27A', '#74D6E6', '#96E2A6', '#7A92F0'] },
    Petrol: { base: '#1F2A2C', oil: ['#F0A866', '#A86AE2', '#4CC4C2', '#E2E276', '#6A86F0'] },
  };
  const SB_HITS = 8;
  // 3D simplex noise: webgl-noise by Ian McEwan and Ashima Arts (MIT licence)
  const SB_NOISE = `
vec3 m289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 m289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 perm(vec4 x){return m289(((x*34.0)+10.0)*x);}
vec4 tis(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0); const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy)); vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.0-g; vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx; vec3 x2=x0-i2+C.yyy; vec3 x3=x0-D.yyy;
  i=m289(i);
  vec4 p=perm(perm(perm(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  vec3 ns=0.142857142857*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z); vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy; vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0; vec4 s1=floor(b1)*2.0+1.0; vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w);
  vec4 nr=tis(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3))); p0*=nr.x; p1*=nr.y; p2*=nr.z; p3*=nr.w;
  vec4 m=max(0.5-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0); m=m*m;
  return 105.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}
`;
  // the oil-film palette: five colours that loop, so a band never ends abruptly
  const SB_FILM = `
uniform vec3 uOil[5];
float fbm(vec3 p){ float v=0.0, a=0.5; for(int i=0;i<4;i++){ v+=a*snoise(p); p*=2.03; a*=0.5; } return v; }
vec3 film(float t){ float x=fract(t)*5.0; int i=int(floor(x)); return mix(uOil[i], uOil[(i+1)%5], smoothstep(0.0,1.0,fract(x))); }
`;
  const SB_VS = `#version 300 es
precision highp float;
in vec3 aPos;
uniform mat4 uProj, uView;
uniform vec3 uCenter;
uniform float uRadius, uTime;
uniform vec4 uHits[${SB_HITS}];
uniform float uWaveH, uWobH, uTear;
uniform vec3 uOrigin;
out vec3 vN, vV, vDir;
out float vRipple, vGlow;
${SB_NOISE}
// surface height along a direction: a slow idle wobble plus a ring travelling out from every touch
float height(vec3 d){
  float h = snoise(d*1.5 + uTime*0.3)*uWobH;
  for(int i=0;i<${SB_HITS};i++){
    float age = uTime - uHits[i].w;
    if(age < 0.0 || age > 6.0) continue;
    float off = acos(clamp(dot(d, uHits[i].xyz), -1.0, 1.0)) - age*0.5;
    h += sin(off*9.0)*exp(-off*off*12.0)*exp(-age*0.9)*uWaveH;
  }
  return h;
}
// while it pops, the film just ahead of the tear crumples and the whole bubble shudders
float popH(vec3 d){
  if(uTear <= 0.0) return 0.0;
  float ahead = acos(clamp(dot(d, uOrigin), -1.0, 1.0))/3.14159265 - uTear*1.15;
  float near = ahead > 0.0 ? exp(-ahead*ahead*120.0) : 0.0;
  return snoise(d*9.0 + uTime*3.0)*0.06*near + snoise(d*2.0 + uTime*2.0)*0.05*sin(uTear*3.14159265);
}
vec3 disp(vec3 d){ return d*uRadius*(1.0 + height(d) + popH(d)); }
void main(){
  vec3 d = normalize(aPos);
  vec3 t = normalize(abs(d.y) < 0.99 ? cross(d, vec3(0.0,1.0,0.0)) : cross(d, vec3(1.0,0.0,0.0)));
  vec3 b = cross(d, t);
  float h0 = height(d);
  vec3 p = d*uRadius*(1.0 + h0 + popH(d));
  // the bent normal: step a little along the surface both ways and see how it tilts
  vec3 n = normalize(cross(disp(normalize(d + t*0.01)) - p, disp(normalize(d + b*0.01)) - p));
  float glow = 0.0;
  for(int i=0;i<${SB_HITS};i++){
    float age = uTime - uHits[i].w;
    if(age < 0.0 || age > 6.0) continue;
    glow += exp(-acos(clamp(dot(d, uHits[i].xyz), -1.0, 1.0))*4.0)*exp(-age*1.2);
  }
  vec4 mv = uView*vec4(uCenter + p, 1.0);
  vN = normalize(mat3(uView)*n);
  vV = normalize(-mv.xyz);
  vDir = d; vRipple = h0; vGlow = glow;
  gl_Position = uProj*mv;
}`;
  const SB_FS = `#version 300 es
precision highp float;
in vec3 vN, vV, vDir;
in float vRipple, vGlow;
out vec4 o;
uniform sampler2D uText;
uniform vec2 uRes;
uniform vec3 uInk, uBase, uOrigin;
uniform float uRefr, uTextA, uTime, uTear, uShine;
${SB_NOISE}
${SB_FILM}
void main(){
  // the pop: a tear opens from one side, its edge torn into fingers, the film gathering into a bright rim
  float from0 = acos(clamp(dot(normalize(vDir), uOrigin), -1.0, 1.0))/3.14159265;
  float rim = 0.0, core = 0.0, nearRim = 0.0;
  if(uTear > 0.0){
    float fingers = snoise(vDir*3.0 + uTime*0.5) + snoise(vDir*vec3(4.0,14.0,4.0))*0.6*uTear;
    float edge = from0 + fingers*0.1 - uTear*1.15;
    if(edge < 0.0) discard;
    float w = 0.05*(1.0 + uTear);
    rim = 1.0 - smoothstep(0.0, w, edge);
    core = 1.0 - smoothstep(0.0, w*0.3, edge);
    nearRim = 1.0 - smoothstep(0.0, w*5.0, edge);
  }
  vec3 n = normalize(vN); if(!gl_FrontFacing) n = -n;
  vec3 v = normalize(vV);
  float facing = clamp(dot(n, v), 0.0, 1.0);
  float fres = pow(1.0 - facing, 3.0);
  // film thickness drifts like oil on water: noise warped by more noise
  vec3 p = vDir*0.65;
  vec3 flow = vec3(0.015, 0.01, -0.012)*uTime*15.0;
  float thick = fbm(p + flow + fbm(p*0.8 - flow)*0.8);
  float stain = smoothstep(-0.1, 0.35, fbm(p*0.7 + 10.0 + flow*0.5) + 1.5);
  // like real interference, the colour shifts with thickness, viewing angle and the ripples
  vec3 f = film(thick*0.05 + (1.0 - facing)*2.0 + vRipple*1.15);
  vec3 col = mix(uBase, f, stain);
  float spec = pow(max(dot(n, normalize(normalize(vec3(-0.4, 0.6, 0.7)) + v)), 0.0), 140.0);
  col += fres*0.78 + spec*uShine + vGlow*f*0.35;
  float a = clamp(fres*0.3 + stain*0.15 + spec*0.3*uShine + vGlow*0.12, 0.0, 1.0);
  vec3 streak = film(from0*4.0 + vDir.y*2.0 + uTime*0.3);
  col = mix(col, streak, nearRim*0.6); a = max(a, nearRim*0.4);
  col = mix(col, streak*1.2 + 0.15, rim); col += core*0.5; a = max(a, rim);
  // glass: the words behind, bent by the curved film; the film is laid over them
  float cov = texture(uText, gl_FragCoord.xy/uRes - n.xy*uRefr).a*uTextA;
  o = vec4(min(col, vec3(1.0))*a + uInk*cov*(1.0 - a), a + cov*(1.0 - a));
}`;
  const SB_QUAD_VS = `#version 300 es
in vec2 aPos; out vec2 vUv;
void main(){ vUv = aPos*0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;
  const SB_WORDS_FS = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uText; uniform vec3 uInk; uniform float uTextA;
void main(){ float c = texture(uText, vUv).a*uTextA; if(c < 0.002) discard; o = vec4(uInk*c, c); }`;
  const SB_PUFF_FS = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform float uPop; uniform vec2 uRes;
${SB_NOISE}
${SB_FILM}
// the puff of the pop: a flash and a soft ring of air spreading over the view, tinted with the film
void main(){
  if(uPop <= 0.0) discard;
  vec2 p = (vUv - 0.5)*vec2(uRes.x/uRes.y, 1.0);
  float r = length(p), t = clamp(uPop/0.7, 0.0, 1.0);
  float ring = exp(-pow((r - t*1.3)*7.0, 2.0))*(1.0 - t);
  float flash = exp(-uPop*12.0)*(1.0 - smoothstep(0.0, 0.9, r));
  float a = (ring*0.7 + flash*0.5)*0.18;
  if(a < 0.002) discard;
  o = vec4(mix(vec3(1.0), film(r*1.5 + t), 0.6)*a, a);
}`;

  function sbGL(stage) {
    const c = document.createElement('canvas'); c.className = 'ix-cv';
    let gl = null; try { gl = c.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true, depth: true }); } catch (e) { gl = null; }
    if (!gl) return null;
    const sh = (t, src) => { const o = gl.createShader(t); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(o)); return null; } return o; };
    const prog = (vs, fs) => {
      const a = sh(gl.VERTEX_SHADER, vs), b = sh(gl.FRAGMENT_SHADER, fs); if (!a || !b) return null;
      const p = gl.createProgram(); gl.attachShader(p, a); gl.attachShader(p, b); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.warn(gl.getProgramInfoLog(p)); return null; }
      const U = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) { const u = gl.getActiveUniform(p, i), k = u.name.replace(/\[0\]$/, ''); U[k] = gl.getUniformLocation(p, u.name); }
      return { p, U, a: gl.getAttribLocation(p, 'aPos') };
    };
    const bub = prog(SB_VS, SB_FS), words = prog(SB_QUAD_VS, SB_WORDS_FS), puff = prog(SB_QUAD_VS, SB_PUFF_FS);
    if (!bub || !words || !puff) return null;
    // a unit sphere, wound counter-clockwise seen from outside
    const SEG = 112, RING = 72, pos = [], idx = [];
    for (let r = 0; r <= RING; r++) for (let s = 0; s <= SEG; s++) {
      const th = (r / RING) * Math.PI, ph = (s / SEG) * TAU;
      pos.push(Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph));
    }
    for (let r = 0; r < RING; r++) for (let s = 0; s < SEG; s++) {
      const a = r * (SEG + 1) + s, b = a + SEG + 1, c2 = a + 1, d = b + 1;
      idx.push(a, c2, b, c2, d, b);
    }
    const vao = (prog, data, index) => {
      const v = gl.createVertexArray(); gl.bindVertexArray(v);
      const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(prog.a); gl.vertexAttribPointer(prog.a, data.length === 6 ? 2 : 3, gl.FLOAT, false, 0, 0);
      if (index) { const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW); }
      gl.bindVertexArray(null); return v;
    };
    const sphere = vao(bub, new Float32Array(pos), new Uint16Array(idx)), nIdx = idx.length;
    const tri = new Float32Array([-1, -1, 3, -1, -1, 3]);
    const qWords = vao(words, tri), qPuff = vao(puff, tri);
    const tex = gl.createTexture();
    stage.appendChild(c);
    const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
    return {
      c,
      upload(canvas) {
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      },
      draw(S) {
        gl.viewport(0, 0, c.width, c.height);
        gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
        const ink = hex(INK), F = SB_FILMS[S.film] || SB_FILMS.Morning, oil = new Float32Array(F.oil.flatMap(hex));
        // 1 · the words outside the bubble
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.DEPTH_TEST);
        gl.useProgram(words.p); gl.uniform1i(words.U.uText, 0); gl.uniform3fv(words.U.uInk, ink); gl.uniform1f(words.U.uTextA, S.textA);
        gl.bindVertexArray(qWords); gl.drawArrays(gl.TRIANGLES, 0, 3);
        // 2 · the bubble replaces what is under it: it draws the bent words itself
        if (S.radius > 0.01) {
          gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.enable(gl.CULL_FACE);
          const U = bub.U; gl.useProgram(bub.p);
          gl.uniformMatrix4fv(U.uProj, false, S.proj); gl.uniformMatrix4fv(U.uView, false, S.view);
          gl.uniform3fv(U.uCenter, S.center); gl.uniform1f(U.uRadius, S.radius); gl.uniform1f(U.uTime, S.time);
          gl.uniform4fv(U.uHits, S.hits); gl.uniform1f(U.uWaveH, S.waveH); gl.uniform1f(U.uWobH, S.wobH);
          gl.uniform1f(U.uTear, S.tear); gl.uniform3fv(U.uOrigin, S.origin);
          gl.uniform1i(U.uText, 0); gl.uniform2f(U.uRes, c.width, c.height); gl.uniform3fv(U.uInk, ink); gl.uniform3fv(U.uBase, hex(F.base));
          gl.uniform3fv(U.uOil, oil); gl.uniform1f(U.uRefr, S.refr); gl.uniform1f(U.uTextA, S.textA); gl.uniform1f(U.uShine, 0.35);
          gl.bindVertexArray(sphere);
          // the inside of the far wall only shows once the film has torn open
          if (S.tear > 0) { gl.cullFace(gl.FRONT); gl.drawElements(gl.TRIANGLES, nIdx, gl.UNSIGNED_SHORT, 0); }
          gl.cullFace(gl.BACK); gl.drawElements(gl.TRIANGLES, nIdx, gl.UNSIGNED_SHORT, 0);
          gl.disable(gl.CULL_FACE); gl.disable(gl.DEPTH_TEST);
        }
        // 3 · the puff of air
        if (S.pop > 0) {
          gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
          gl.useProgram(puff.p); gl.uniform1f(puff.U.uPop, S.pop); gl.uniform2f(puff.U.uRes, c.width, c.height); gl.uniform3fv(puff.U.uOil, oil);
          gl.bindVertexArray(qPuff); gl.drawArrays(gl.TRIANGLES, 0, 3);
        }
        gl.bindVertexArray(null);
      },
    };
  }

  css(`
  .sb-after{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;pointer-events:none;opacity:0;text-align:center;padding:0 12%}
  .sb-after b{font-weight:400;font-size:clamp(30px,11cqw,52px);letter-spacing:-.04em;color:var(--ink);line-height:1}
  .sb-after span{font-size:12px;color:var(--muted);max-width:26ch;line-height:1.4}
  .stage:has(.sb-after){container-type:inline-size}
  `);
  add({
    section: SEC,
    name: 'Soap bubble',
    desc: 'A soap bubble floats under the headline. Its film swirls with oil colours and bends the words behind it. Touch it and rings run across the surface; scroll or drag and it drifts towards you until it fills the view, then pops, tearing open from one side.',
    stack: 'WebGL2 · displaced sphere · simplex noise',
    thought: [
      ['Idea', 'A bubble is almost nothing: a film thinner than light’s wavelength. All you ever see is what it does to everything else. So this one is built mostly from the page behind it, bent and tinted, and it only exists for as long as you leave it alone.'],
      ['How', 'The bubble is a sphere whose surface is pushed in and out on the graphics card: a slow noise wobble, plus a ring wave that starts wherever you touch it and spreads along the surface like a drop in water. The colour is interference, faked: a film thickness made of warped noise picks a colour from a looping five-colour palette, shifted by the viewing angle and the ripples, which is why the bands slide as it turns. The headline is drawn into a texture, and the bubble samples it slightly offset by its own normals, so the words behind it bend like they would through glass.'],
      ['Detail', 'Scrolling moves it closer along a curve where every step feels the same size, and at 85% it pops: it swells for a tenth of a second, then a tear sweeps across from the lower side, its edge broken into fingers by noise, with the film bunching into a bright rim and colours racing beside it. A ring of air puffs out over the view. Scroll back and the film heals. The camera drifts slowly and leans towards the cursor, so even a still bubble never looks printed.'],
    ],
    controls: [
      { type: 'range', key: 'p', label: 'Approach', min: 0, max: 1, step: 0.01, value: 0, hint: 'The same as scrolling over the bubble. It pops at 85%.' },
      { type: 'choice', key: 'film', label: 'Film', options: Object.keys(SB_FILMS), value: 'Morning' },
      { type: 'range', key: 'ripple', label: 'Ripple height', min: 0, max: 0.25, step: 0.01, value: 0.1 },
      { type: 'range', key: 'wobble', label: 'Wobble', min: 0, max: 0.15, step: 0.01, value: 0.05 },
      { type: 'range', key: 'refr', label: 'Refraction', min: 0, max: 0.12, step: 0.005, value: 0.04 },
      { type: 'button', key: 'pop', label: 'Pop it' },
      { type: 'button', key: 'blow', label: 'New bubble' },
      { type: 'toggle', key: 'auto', label: 'Play on its own', value: true },
    ],
    build(s, P, api) {
      const G = sbGL(s);
      const K = G ? null : IX.canvas(s); // canvas fallback when WebGL2 is missing
      const cv = G ? G.c : K.c;
      cv.style.touchAction = 'none';
      const idle = idler(s, 3000);
      const txt = document.createElement('canvas'), tctx = txt.getContext('2d');
      // what the pop leaves behind, like the next section of a page
      const after = document.createElement('div'); after.className = 'sb-after';
      after.innerHTML = '<b>Gone.</b><span>It lasted as long as you left it alone. Click to blow another.</span>';
      s.appendChild(after);
      const R = 12, BURST = 0.85, SWEEP = 0.8, START = 55, END = 16;
      let W = 1, H = 1, dpr = 1, textKey = '', time = 0, p = 0, pT = 0, burst = 0, blowT = 9, said = '';
      let lastHit = -9, slot = 0, cam = [0, 0, 10], ptr = { x: 0, y: 0, in: false }, drag = null, auto = { ph: 'touch', t: 0 };
      const hits = new Float32Array(SB_HITS * 4); for (let i = 0; i < SB_HITS; i++) hits[i * 4 + 3] = -100;
      const fit = () => {
        const r = s.getBoundingClientRect(); if (!r.width) return;
        dpr = Math.min(1.5, window.devicePixelRatio || 1); W = r.width; H = r.height;
        cv.width = txt.width = Math.round(W * dpr); cv.height = txt.height = Math.round(H * dpr); textKey = '';
      };
      if (G) { new ResizeObserver(fit).observe(s); fit(); }
      // the words: drawn once into a texture the bubble can bend
      function words() {
        const key = `${txt.width}x${txt.height}|${document.fonts ? document.fonts.status : ''}`;
        if (key === textKey) return false; textKey = key;
        const w = txt.width, h = txt.height, fs = Math.min(w * 0.135, h * 0.2);
        tctx.clearRect(0, 0, w, h); tctx.textAlign = 'center'; tctx.textBaseline = 'middle';
        tctx.fillStyle = '#000'; tctx.font = `400 ${fs}px ${FONT}`;
        if ('letterSpacing' in tctx) tctx.letterSpacing = `${-fs * 0.045}px`;
        tctx.fillText('Barely there.', w / 2, h * 0.27);
        if ('letterSpacing' in tctx) tctx.letterSpacing = `${dpr * 1.2}px`;
        const ss = Math.max(8.5 * dpr, w * 0.022);
        tctx.font = `400 ${ss}px ${FONT}`; tctx.fillStyle = 'rgba(0,0,0,.6)';
        tctx.textAlign = 'left'; tctx.fillText('A FILM THINNER', w * 0.06, h * 0.55); tctx.fillText('THAN A HAIR', w * 0.06, h * 0.55 + ss * 1.5);
        tctx.textAlign = 'right'; tctx.fillText('TOUCH IT AND', w * 0.94, h * 0.55); tctx.fillText('IT RIPPLES', w * 0.94, h * 0.55 + ss * 1.5);
        tctx.textAlign = 'center'; tctx.fillStyle = 'rgba(0,0,0,.45)'; tctx.fillText('SCROLL OR DRAG TO POP IT', w / 2, h * 0.92);
        return true;
      }
      // camera, projection and the ray under a point on screen
      const FOV = 45 * Math.PI / 180, TH = Math.tan(FOV / 2);
      const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
      const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
      const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      const target = () => [0, 0, cam[2] - 30];
      function matrices() {
        const asp = W / H, n = 0.1, f = 1000, fy = 1 / TH;
        const proj = new Float32Array([fy / asp, 0, 0, 0, 0, fy, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, (2 * f * n) / (n - f), 0]);
        const z = norm(cam.map((v, i) => v - target()[i])), x = norm(cross([0, 1, 0], z)), y = cross(z, x);
        const view = new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, cam), -dot(y, cam), -dot(z, cam), 1]);
        return { proj, view };
      }
      const geo = () => {
        const k = clamp(p, 0, 1), dist = START * Math.pow(END / START, k);
        const swell = Math.sin(clamp(burst / 0.12, 0, 1) * Math.PI);
        const blow = blowT < 0.9 ? E.back(sat(blowT / 0.9)) : 1;
        return { center: [0, -1.6, cam[2] - dist], radius: R * (1 + 0.035 * swell) * Math.max(0, blow), dist };
      };
      function rayHit(nx, ny) {
        const g = geo(), f = norm(target().map((v, i) => v - cam[i])), x = norm(cross(f, [0, 1, 0])), u = cross(x, f);
        const d = norm([0, 1, 2].map((i) => f[i] + x[i] * nx * TH * (W / H) + u[i] * ny * TH));
        const oc = cam.map((v, i) => v - g.center[i]), b = dot(oc, d), c = dot(oc, oc) - g.radius * g.radius, disc = b * b - c;
        if (disc < 0 || g.radius < 0.5) return null;
        const t = -b - Math.sqrt(disc); if (t < 0) return null;
        return norm([0, 1, 2].map((i) => cam[i] + d[i] * t - g.center[i]));
      }
      const touch = (dir) => { hits.set([dir[0], dir[1], dir[2], time], slot * 4); slot = (slot + 1) % SB_HITS; lastHit = time; };
      const tryTouch = (nx, ny, force) => { if (!force && time - lastHit < 0.25) return; const d = rayHit(nx, ny); if (d) touch(d); };
      const blow = () => { p = pT = 0; burst = 0; blowT = 0; api.set('p', 0); setTimeout(() => touch([0, 0.2, 1]), 0); };
      const local = (e) => { const r = cv.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1)]; };
      cv.addEventListener('pointermove', (e) => {
        const [x, y] = local(e); ptr = { x, y, in: true };
        if (drag) { pT = clamp(drag.p + (drag.y - e.clientY) / (H * 1.2), 0, 1); api.set('p', Math.round(pT * 100) / 100); }
        tryTouch(x, y, false);
      });
      cv.addEventListener('pointerdown', (e) => {
        const [x, y] = local(e);
        if (burst > 0.12 + SWEEP) { blow(); return; } // popped: a click blows a new one
        drag = { y: e.clientY, p: pT }; cv.setPointerCapture(e.pointerId); tryTouch(x, y, true);
      });
      const end = () => { drag = null; };
      cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
      cv.addEventListener('pointerleave', () => (ptr.in = false));
      cv.addEventListener('wheel', (e) => {
        if ((pT >= 1 && e.deltaY > 0) || (pT <= 0 && e.deltaY < 0)) return; // hand the scroll back to the page
        e.preventDefault(); pT = clamp(pT + e.deltaY / 1400, 0, 1); api.set('p', Math.round(pT * 100) / 100);
      }, { passive: false });

      function fallback(st) {
        const ctx = K.ctx, w = K.w, h = K.h, g = geo(), r = (g.radius / g.dist) / TH * h * 0.5;
        ctx.clearRect(0, 0, w, h); ctx.globalAlpha = st.textA; ctx.fillStyle = INK; ctx.textAlign = 'center';
        ctx.font = `400 ${Math.min(w * 0.135, h * 0.2)}px ${FONT}`; ctx.fillText('Barely there.', w / 2, h * 0.3); ctx.globalAlpha = 1;
        if (st.tear >= 1 || r < 1) return;
        const cx = w / 2, cy = h / 2 + h * 0.03, gr = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.05, cx, cy, r);
        gr.addColorStop(0, 'rgba(255,255,255,.5)'); gr.addColorStop(0.7, 'rgba(190,200,240,.18)'); gr.addColorStop(1, 'rgba(184,160,235,.5)');
        ctx.globalAlpha = 1 - st.tear; ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
      }

      const L = loop((dt) => {
        time += dt; blowT += dt;
        // the automatic visit: a ghost finger strokes the film, then it drifts in and pops, then a new one is blown
        if (P.auto && idle.idle() && !drag) {
          auto.t += dt;
          if (auto.ph === 'touch') {
            const a = auto.t * 1.7; tryTouch(Math.cos(a) * 0.32, -0.06 + Math.sin(a * 1.3) * 0.28, false);
            ptr = { x: Math.cos(a) * 0.3, y: Math.sin(a * 1.3) * 0.25, in: true };
            if (auto.t > 3.2) { auto = { ph: 'near', t: 0 }; ptr.in = false; }
          } else if (auto.ph === 'near') {
            pT = Math.min(1, pT + dt * 0.3); if (Math.abs(P.p - pT) > 0.04) api.set('p', Math.round(pT * 100) / 100);
            if (burst > 0.12 + SWEEP + 1.2) auto = { ph: 'rest', t: 0 };
          } else if (auto.ph === 'rest' && auto.t > 0.6) { blow(); auto = { ph: 'touch', t: 0 }; }
        } else if (auto.ph !== 'touch' || auto.t) auto = { ph: 'touch', t: 0 };
        p += (pT - p) * (1 - Math.exp(-6 * dt));
        // past the burst point the pop runs forwards; scroll back and it runs backwards, healing the film
        burst = p >= BURST ? Math.min(burst + dt, 0.12 + SWEEP + 2) : Math.max(burst - dt, 0);
        if (burst > 0 && burst - dt <= 0) touch(norm([0, -1, 0.6]));
        // the camera drifts on its own and leans towards the cursor
        const lx = Math.sin(time * 0.23) * 0.5 + (ptr.in ? ptr.x : 0) * 0.8, ly = Math.cos(time * 0.17) * 0.3 + (ptr.in ? ptr.y : 0) * 0.48;
        cam[0] += (lx - cam[0]) * (1 - Math.exp(-5 * dt)); cam[1] += (ly - cam[1]) * (1 - Math.exp(-5 * dt));
        const g = geo(), tearRaw = Math.max(burst - 0.12, 0) / SWEEP, tear = tearRaw >= 1 ? 1 : tearRaw * tearRaw * (3 - 2 * tearRaw);
        const toCam = norm(cam.map((v, i) => v - g.center[i]));
        const st = {
          time, hits, center: g.center, radius: g.radius, tear, pop: Math.max(burst - 0.12, 0),
          origin: norm([toCam[0] * 0.55, toCam[1] * 0.55 - 1, toCam[2] * 0.55]),
          textA: (1 - tear) * sat(blowT / 0.5), waveH: P.ripple, wobH: P.wobble, refr: P.refr, film: P.film,
        };
        after.style.opacity = String(sat((burst - 0.12 - SWEEP * 0.6) / 0.6));
        after.style.transform = `translateY(${(1 - sat((burst - 0.12 - SWEEP * 0.6) / 0.8)) * 14}px)`;
        if (G) { if (words()) G.upload(txt); Object.assign(st, matrices()); G.draw(st); } else fallback(st);
        const live = Array.from({ length: SB_HITS }, (_, i) => time - hits[i * 4 + 3]).filter((a) => a >= 0 && a < 6).length;
        const state = tear >= 1 ? 'popped' : tear > 0 ? 'popping' : p > 0.02 ? 'drifting in' : 'floating';
        const say = `${state}|${Math.round(g.dist)}|${live}|${P.film}`;
        if (say !== said) { said = say; api.read({ bubble: state, distance: `${Math.round(g.dist)} (pops at ${Math.round(START * Math.pow(END / START, BURST))})`, ripples: String(live), renderer: G ? 'WebGL2 shader' : 'canvas fallback' }); }
      });
      return {
        start() { idle.poke(); textKey = ''; L.start(); },
        stop() { L.stop(); },
        update(k) { said = ''; if (k === 'p') { idle.poke(); pT = P.p; } },
        act(k) { idle.poke(); if (k === 'pop') { pT = 1; api.set('p', 1); } if (k === 'blow') blow(); },
      };
    },
  });
})();
