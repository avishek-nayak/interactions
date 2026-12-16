/* ─────────────────────────────────────────────────────────────
   Data stories · rebuilt from the sumslab.com teardown (teardowns/03-sumslab.md)
   Eight mechanics from a site about tracing money, rebuilt from scratch in
   this library's own look: original copy, data and drawings. Canvas 2D for
   the cube scenes (a small isometric renderer below), plain DOM for the rest.
   Each build carries a `thought` (idea, how, detail) for the right panel.
   ───────────────────────────────────────────────────────────── */
(function () {
  const { add, css, loop, clamp, lerp, rand } = IX;
  const INK = '#141414', CARD = '#FBFAF7', PAPER = '#F3F2EE', PAPER2 = '#E9E7E1', LINE = '#D9D6CE', MUTED = '#8a867d', ACCENT = '#E8462B';
  const SEC = 'stories';
  const FONT = "'Karla', sans-serif";
  const MONO = "ui-monospace, 'SF Mono', Menlo, Consolas, monospace";
  const TAU = Math.PI * 2;

  IX.sections[SEC] = {
    title: 'Data stories',
    intro: 'Mechanics studied on sumslab.com, a site about tracing every dollar to its source, and rebuilt from scratch with original copy and data: headlines that decode from maths, a red thread that inks the text it passes, cubes that burst into a cash flow, layers that assemble into a trace, and numbers that open down to the row they came from.',
    tags: ['Canvas 2D', 'Isometric cubes', 'Scroll scrubbing', 'Text decode', 'Provenance UI'],
  };

  const sat = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
  const eout = (t) => 1 - Math.pow(1 - sat(t), 3);
  const eio = (t) => { t = sat(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  const seg = (v, a, b) => sat((v - a) / (b - a));
  const money = (v) => '$' + Math.round(v).toLocaleString('en-US');
  const GLYPHS = '=÷×~:-+/<>';
  const pick = (s) => s[(Math.random() * s.length) | 0];
  const pulseAt = (t) => { const e = eout((t % 1.8) / 1.8); return { s: 1 + 2.4 * e, o: 0.8 * (1 - e) }; };

  function idler(s, ms = 2600) {
    let last = -1e9;
    const poke = () => (last = performance.now());
    ['pointerdown', 'pointermove', 'wheel', 'keydown', 'touchstart'].forEach((ev) => s.addEventListener(ev, poke, { passive: true }));
    return { poke, idle: (t = ms) => performance.now() - last > t };
  }

  /* text split into letters that can show a maths glyph in their own place (nothing reflows) */
  function splitChars(el, text) {
    // letters grouped in unbreakable words, so lines only wrap between words
    el.innerHTML = text.split(' ').map((w) => `<span class="ds-w">${[...w].map((c) => `<span class="ds-ch">${c}</span>`).join('')}</span>`).join('<span class="ds-ch sp"> </span>');
    return [...el.querySelectorAll('.ds-ch')];
  }
  /* a decode run: letters lock one by one in reading order; glyphs change ~14×/s */
  function decoder(chars, step = 60, delay = 0) {
    const items = chars.filter((c) => !c.classList.contains('sp')).map((ch, i) => ({ ch, lock: 150 + delay + i * step, done: false }));
    items.forEach((it) => { it.ch.dataset.g = pick(GLYPHS); it.ch.classList.add('enc'); });
    let t = 0, acc = 0;
    return {
      tick(dt) {
        t += dt * 1000; acc += dt;
        const flip = acc > 0.07; if (flip) acc = 0;
        let left = 0;
        for (const it of items) {
          if (it.done) continue;
          if (t >= it.lock) { it.done = true; it.ch.classList.remove('enc'); continue; }
          left++; if (flip) it.ch.dataset.g = pick(GLYPHS);
        }
        return left;
      },
      get total() { return items.length; },
      get locked() { return items.filter((i) => i.done).length; },
    };
  }

  css(`
  .ds-w{display:inline-block;white-space:nowrap}
  .ds-ch{display:inline-block;position:relative;white-space:pre}
  .ds-ch.enc{color:transparent}
  .ds-ch.enc::after{content:attr(data-g);position:absolute;left:0;right:0;top:0;text-align:center;color:var(--ink)}
  @keyframes ds-pulse{0%{transform:scale(1);opacity:.8}100%{transform:scale(3.4);opacity:0}}
  .ds-dot{position:relative;display:inline-block;width:.2em;height:.2em;border-radius:50%;background:${ACCENT};margin-left:.06em;vertical-align:.05em}
  .ds-dot::after{content:'';position:absolute;inset:-1px;border-radius:50%;border:1px solid ${ACCENT};opacity:0}
  .ds-dot.calm::after{animation:ds-pulse 1.8s cubic-bezier(.2,.6,.3,1) infinite}
  `);

  /* ── a tiny isometric cube renderer (x → right-down, y → left-down, z → up) ── */
  const CUBE = { top: '#F8F6F1', left: '#DDD7CC', right: '#C9C2B5', edge: 'rgba(20,20,20,.16)' };
  const RED = { top: '#F27458', left: '#E8462B', right: '#C53B22', edge: 'rgba(80,20,10,.35)' };
  function isoCube(ctx, sx, sy, u, col, a = 1) {
    // (sx, sy): screen point of the cube's top-back corner; u: edge length in px
    const cx = u * 0.866, cy = u * 0.5;
    const T = [sx, sy], R = [sx + cx, sy + cy], B = [sx, sy + 2 * cy], L = [sx - cx, sy + cy];
    ctx.globalAlpha = a;
    ctx.lineWidth = 0.6; ctx.strokeStyle = col.edge; ctx.lineJoin = 'round';
    const quad = (p, fill) => { ctx.beginPath(); ctx.moveTo(p[0][0], p[0][1]); for (let i = 1; i < 4; i++) ctx.lineTo(p[i][0], p[i][1]); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); ctx.stroke(); };
    quad([T, R, B, L], col.top);
    quad([L, B, [B[0], B[1] + u], [L[0], L[1] + u]], col.left);
    quad([B, R, [R[0], R[1] + u], [B[0], B[1] + u]], col.right);
    ctx.globalAlpha = 1;
  }
  const iso = (ox, oy, u) => (x, y, z) => [ox + (x - y) * u * 0.866, oy + (x + y) * u * 0.5 - z * u];

  /* ── 1 · Decode headline ── */
  add({
    section: SEC,
    name: 'Decode headline',
    desc: 'The headline arrives as maths: every letter is an operator that flickers until it locks into place, left to right. Scroll or drag over it and the letters scatter like paper in the wind; stop and the red full stop starts to pulse.',
    stack: 'DOM letters · CSS attr() glyphs',
    thought: [
      ['Idea', 'A headline about making numbers readable can show that change instead of only saying it: it starts as a line of maths symbols and resolves into words.'],
      ['How', 'Each letter is its own span, and while it is still encoded its real letter turns transparent while a maths symbol is painted over it with CSS. So every letter already sits in its final place and nothing reflows as they lock, one every few milliseconds in reading order. Scrolling drives one value, and every letter flies along its own random direction and spin, scaled by that value to the power of 1.5, so the scatter starts gently and then speeds up.'],
      ['Detail', 'The symbols change about 14 times a second, not every frame, which reads as flicker rather than noise. The red full stop only pulses once you stop scrolling, so it feels alive when you are reading and stays quiet when you are moving.'],
    ],
    controls: [
      { type: 'button', key: 'replay', label: 'Replay decode' },
      { type: 'range', key: 'step', label: 'Lock interval', min: 10, max: 120, step: 5, value: 45, unit: 'ms' },
      { type: 'range', key: 'scatter', label: 'Scatter', min: 0, max: 1, step: 0.01, value: 0 },
      { type: 'toggle', key: 'auto', label: 'Play on its own', value: true },
    ],
    build(s, P, api) {
      s.innerHTML = `<div class="ds-hero"><div class="ds-h1"><div></div><div></div><div class="r"></div></div><p class="ds-lead"></p><span class="ds-io a">IN / 12 sources</span><span class="ds-io b">OUT / one ledger</span></div>`;
      const root = s.firstChild, h1 = root.querySelector('.ds-h1'), lead = root.querySelector('.ds-lead');
      const lines = ['Make tangled', 'numbers', 'easy to read'];
      let chars = [];
      lines.forEach((t, i) => { chars = chars.concat(splitChars(h1.children[i], t)); });
      const dot = document.createElement('span'); dot.className = 'ds-dot'; h1.children[2].appendChild(dot);
      const leadChars = splitChars(lead, 'Every figure keeps the trail of where it came from.');
      const ios = [...root.querySelectorAll('.ds-io')];
      const flyers = chars.concat(leadChars).concat(ios).concat([dot]);
      flyers.forEach((el) => { el._v = { x: rand(-90, 90), y: rand(-240, 50), r: rand(-30, 30) }; });
      const idle = idler(s, 2500);
      let run = null, last = 0, autoT = 0, phase = 'decode', said = '';
      const replay = () => { run = decoder(chars, P.step); phase = 'decode'; autoT = 0; };
      const fit = () => { const w = s.clientWidth; h1.style.fontSize = Math.max(26, w * 0.105) + 'px'; lead.style.fontSize = Math.max(11, Math.min(14, w * 0.034)) + 'px'; };
      new ResizeObserver(fit).observe(s); fit();
      const setScatter = (v) => { P.scatter = clamp(v, 0, 1); api.set('scatter', Math.round(P.scatter * 100) / 100); last = performance.now(); };
      s.addEventListener('wheel', (e) => {
        const v = P.scatter + e.deltaY / 900;
        if ((P.scatter <= 0 && e.deltaY < 0) || (P.scatter >= 1 && e.deltaY > 0)) return;
        e.preventDefault(); setScatter(v);
      }, { passive: false });
      let drag = null;
      s.addEventListener('pointerdown', (e) => { drag = { y: e.clientY, v: P.scatter }; s.setPointerCapture(e.pointerId); });
      s.addEventListener('pointermove', (e) => { if (drag) setScatter(drag.v + (drag.y - e.clientY) / 260); });
      s.addEventListener('pointerup', () => (drag = null));
      const L = loop((dt) => {
        if (run) run.tick(dt);
        // the automatic story: decode, rest, scatter away, come back, decode again
        if (P.auto && idle.idle() && !drag) {
          autoT += dt;
          if (phase === 'decode' && run && run.locked === run.total && autoT > 2.4) { phase = 'out'; autoT = 0; }
          else if (phase === 'out') { P.scatter = Math.min(1, P.scatter + dt * 0.7); last = performance.now(); if (P.scatter >= 1 && autoT > 2.2) { phase = 'back'; autoT = 0; } }
          else if (phase === 'back') { P.scatter = Math.max(0, P.scatter - dt * 1.4); last = performance.now(); if (P.scatter <= 0) replay(); }
        } else autoT = 0;
        const t = Math.pow(P.scatter / 0.8, 1.5);
        flyers.forEach((el) => { const v = el._v; el.style.transform = t > 0.001 ? `translate(${v.x * t}px,${v.y * t}px) rotate(${v.r * t}deg)` : ''; });
        dot.classList.toggle('calm', performance.now() - last > 300 && P.scatter < 0.02);
        const say = `${run ? run.locked : 0}|${Math.round(P.scatter * 100)}`;
        if (say !== said) { said = say; api.read({ locked: `${run ? run.locked : 0} of ${chars.filter((c) => !c.classList.contains('sp')).length}`, scatter: Math.round(P.scatter * 100) + '%' }); }
      });
      return {
        start() { idle.poke(); P.scatter = 0; replay(); L.start(); },
        stop() { L.stop(); },
        update(k) { if (k === 'scatter') last = performance.now(); if (k === 'step') replay(); },
        act(k) { if (k === 'replay') { P.scatter = 0; api.set('scatter', 0); replay(); } },
      };
    },
  });
  css(`
  .ds-hero{position:absolute;inset:0;padding:7% 7%;overflow:hidden;user-select:none;cursor:ns-resize;touch-action:none}
  .ds-h1{line-height:.98;letter-spacing:-.02em;color:var(--ink)}
  .ds-h1 > div:nth-child(2){padding-left:18%}
  .ds-h1 > .r{padding-left:6%}
  .ds-lead{position:absolute;left:7%;bottom:16%;max-width:62%;color:var(--muted);line-height:1.35;margin:0;border-left:1px solid ${ACCENT};padding-left:10px}
  .ds-io{position:absolute;bottom:6%;font-size:10px;letter-spacing:.08em;color:var(--muted);display:inline-block}
  .ds-io.a{left:7%}.ds-io.b{right:7%}
  `);

  /* ── 2 · Reading thread ── */
  add({
    section: SEC,
    name: 'Reading thread',
    desc: 'A red dot runs down a thread beside a paragraph, and each line turns from grey to ink as the dot passes it. While you scroll it leaves a trail; when you stop, the trail winds back into the dot and it starts to pulse. At the end the dot opens into a node and branches out.',
    stack: 'Canvas 2D · scroll-scrubbed',
    thought: [
      ['Idea', 'A long statement is easier to read when something reads along with you. The dot works like a finger tracing the lines: the line it has passed is done, the line ahead is still waiting in grey.'],
      ['How', 'One scroll value drives everything. The paragraph drifts up while the dot comes down, and each line is lit by how far the dot has gone past that line’s top edge, so a line inks in gradually as the dot crosses it. The highlighted words fade from grey to red at the same moment.'],
      ['Detail', 'The trail behaves like a comet: it stays on screen while the dot is moving, even if you pause mid-way, and only when you stop for a moment does it slide down into the dot, which then begins to pulse. Scrolling past either end hands the scroll back to the page, so the card never traps you.'],
    ],
    controls: [
      { type: 'range', key: 'p', label: 'Scroll', min: 0, max: 1, step: 0.01, value: 0 },
      { type: 'toggle', key: 'auto', label: 'Scroll on its own', value: true },
    ],
    build(s, P, api) {
      const K = IX.canvas(s), ctx = K.ctx;
      K.c.style.touchAction = 'none'; K.c.style.cursor = 'ns-resize';
      const idle = idler(s, 2400);
      const TEXT = [[['We are building']], [['the '], ['quiet layer', 1]], [['that shows growing']], [['companies where their']], [['money moves, and why.']]];
      let p = 0, lastMove = -1e9, trailY = null, autoDir = 1, hold = 0, said = '', T = 0;
      const set = (v) => { const n = clamp(v, 0, 1); if (Math.abs(n - p) > 1e-4) { if (trailY === null) trailY = dotY(); p = n; lastMove = performance.now(); } };
      function dotY() { return lerp(K.h * 0.06, K.h * 0.8, eio(seg(p, 0.02, 0.88))); }
      K.c.addEventListener('wheel', (e) => {
        if ((p <= 0 && e.deltaY < 0) || (p >= 1 && e.deltaY > 0)) return;
        e.preventDefault(); set(p + e.deltaY / 1500); api.set('p', Math.round(p * 100) / 100);
      }, { passive: false });
      let drag = null;
      K.c.addEventListener('pointerdown', (e) => { drag = { y: e.clientY, p }; K.c.setPointerCapture(e.pointerId); });
      K.c.addEventListener('pointermove', (e) => { if (drag) { set(drag.p + (drag.y - e.clientY) / (K.h * 1.4)); api.set('p', Math.round(p * 100) / 100); } });
      K.c.addEventListener('pointerup', () => (drag = null));
      const L = loop((dt) => {
        T += dt;
        if (P.auto && idle.idle() && !drag) {
          if (hold > 0) hold -= dt;
          else {
            const before = p;
            set(p + autoDir * dt * (autoDir > 0 ? 0.11 : 0.5));
            // a few natural pauses on the way down, like a reader
            if (autoDir > 0 && [0.25, 0.5, 0.7].some((q) => before < q && p >= q)) hold = 0.9;
            if (p >= 1) { autoDir = -1; hold = 2.6; }
            if (p <= 0) { autoDir = 1; hold = 1.2; }
          }
        }
        const now = performance.now(), calm = now - lastMove > 260;
        const dy = dotY(), x0 = K.w * 0.14;
        if (trailY !== null && calm) { trailY += (dy - trailY) * Math.min(1, dt * 7); if (Math.abs(trailY - dy) < 0.5) trailY = null; }
        ctx.clearRect(0, 0, K.w, K.h);
        // the paragraph drifts up; each line inks in as the dot passes it
        const fs = clamp(K.w * 0.058, 14, 26), lh = fs * 1.22, tx = K.w * 0.26;
        const ty = lerp(K.h * 0.55, K.h * 0.14, eio(seg(p, 0, 0.7)));
        ctx.font = `${fs}px ${FONT}`; ctx.textBaseline = 'top'; ctx.textAlign = 'left';
        let lit = 0;
        TEXT.forEach((ln, i) => {
          const top = ty + i * lh, t = sat((dy - top - fs * 0.15) / (lh * 0.85));
          if (t > 0.98) lit++;
          let x = tx;
          ln.forEach(([w, acc]) => {
            ctx.fillStyle = acc ? `rgb(${Math.round(lerp(138, 232, t))},${Math.round(lerp(134, 70, t))},${Math.round(lerp(125, 43, t))})` : `rgba(20,20,20,${0.32 + 0.68 * t})`;
            ctx.fillText(w, x, top); x += ctx.measureText(w).width;
          });
        });
        // the thread, the comet trail and the dot
        ctx.strokeStyle = LINE; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(Math.round(x0) + 0.5, 0); ctx.lineTo(Math.round(x0) + 0.5, K.h); ctx.stroke();
        const y0 = trailY === null ? dy : Math.min(trailY, dy);
        if (dy - y0 > 1) {
          const g = ctx.createLinearGradient(0, y0, 0, dy); g.addColorStop(0, 'rgba(232,70,43,0)'); g.addColorStop(1, ACCENT);
          ctx.strokeStyle = g; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0, dy); ctx.stroke();
        }
        // the node at the end opens, and two branches run out of it
        const nodeT = seg(p, 0.86, 1);
        if (nodeT > 0) {
          const ny = K.h * 0.8, bw = eout(seg(nodeT, 0.15, 0.85));
          ctx.strokeStyle = 'rgba(232,70,43,.55)'; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.arc(x0, ny, 13 * (0.4 + 0.6 * eout(nodeT)), 0, TAU); ctx.stroke();
          ctx.strokeStyle = ACCENT; ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.moveTo(x0, ny); ctx.lineTo(lerp(x0, K.w * 0.9, bw), ny); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(x0, ny); ctx.lineTo(lerp(x0, K.w * 0.58, bw), lerp(ny, K.h * 1.05, bw)); ctx.stroke();
          if (bw > 0.98) { ctx.fillStyle = ACCENT; ctx.beginPath(); ctx.arc(K.w * 0.9, ny, 3.5, 0, TAU); ctx.fill(); }
        }
        if (calm) { const q = pulseAt(T); ctx.strokeStyle = `rgba(232,70,43,${q.o})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x0, dy, 5 * q.s, 0, TAU); ctx.stroke(); }
        ctx.fillStyle = ACCENT; ctx.beginPath(); ctx.arc(x0, dy, 5, 0, TAU); ctx.fill();
        const say = `${Math.round(p * 100)}|${lit}`;
        if (say !== said) { said = say; api.read({ scroll: Math.round(p * 100) + '%', 'lines read': `${lit} of ${TEXT.length}`, node: nodeT > 0.5 ? 'open' : 'closed' }); }
      });
      return {
        start() { idle.poke(); L.start(); },
        stop() { L.stop(); },
        update(k) { if (k === 'p') { idle.poke(); set(P.p); } },
      };
    },
  });

  /* ── 3 · Cash burst ── */
  const BURST = {
    'Money out': { total: 3800000, items: [['Suppliers', 0.34], ['Payroll', 0.26], ['Rent & ops', 0.14], ['Tax', 0.11], ['Software', 0.09], ['Capital', 0.06]] },
    'Money in': { total: 4600000, items: [['Customers', 0.58], ['Subscriptions', 0.21], ['Services', 0.11], ['Interest', 0.04], ['Grants', 0.03], ['Other', 0.03]] },
  };
  add({
    section: SEC,
    name: 'Cash burst',
    desc: 'A red dot drops onto a solid cube of money, and on impact the cube bursts into six hanging clusters, one per category, each sized by its share. Hover a cluster to follow its line; click to gather it all back into the cube.',
    stack: 'Canvas 2D · isometric voxels',
    thought: [
      ['Idea', 'A total is a solid block; what people want to know is what it is made of. Breaking the block into pieces you can count makes a share feel physical: a quarter of the money is a quarter of the cubes.'],
      ['How', 'The cube is 125 small cubes. Each category takes a number of them in proportion to its share, and each piece flies from its slot in the cube to its slot in a cluster on an arc, with a small stagger and a lift so the burst has depth. Clusters hang from the red node on thin lines, like a mobile, and sway slightly.'],
      ['Detail', 'All the pieces are drawn back to front by their isometric depth, even mid-flight, so they never overlap the wrong way. Hovering a cluster lifts it, turns its line red and fades the others, and the amounts count up as the lines arrive.'],
    ],
    controls: [
      { type: 'choice', key: 'set', label: 'Flow', options: ['Money out', 'Money in'], value: 'Money out' },
      { type: 'button', key: 'toggle', label: 'Burst / gather' },
      { type: 'toggle', key: 'auto', label: 'Play on its own', value: true },
    ],
    build(s, P, api) {
      const K = IX.canvas(s), ctx = K.ctx;
      const idle = idler(s, 3000);
      const N = 5, vox = [];
      for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) vox.push({ x, y, z });
      let state = 'drop', t = 0, hover = -1, said = '', clusters = [], T = 0;
      const lift = new Array(6).fill(0);
      function plan() {
        const d = BURST[P.set], n = vox.length;
        let left = n; const counts = d.items.map(([, f], i) => { const c = i === d.items.length - 1 ? left : Math.max(3, Math.round(f * n)); left -= c; return c; });
        clusters = d.items.map(([name, f], i) => ({ name, f, n: counts[i], amt: d.total * f }));
        // each piece: its cube slot and a slot in its cluster (filled bottom up, irregular footprint)
        const order = vox.map((v, i) => i).sort((a, b) => (vox[a].x + vox[a].y * 0.9 + vox[a].z * 1.1 + rand(0, 2)) - (vox[b].x + vox[b].y * 0.9 + vox[b].z * 1.1 + rand(0, 2)));
        let k = 0;
        clusters.forEach((c, ci) => {
          const fw = c.n > 20 ? 3 : 2, fd = c.n > 30 ? 3 : 2, per = fw * fd;
          for (let j = 0; j < c.n; j++, k++) {
            const v = vox[order[k]];
            v.c = ci; v.lx = j % fw; v.ly = Math.floor(j / fw) % fd; v.lz = Math.floor(j / per);
            v.delay = rand(0, 0.32) + v.z * 0.03;
          }
        });
      }
      plan();
      const layout = () => {
        const u = Math.min(K.w, K.h) * 0.028, node = [K.w / 2, K.h * 0.09], cube = [K.w / 2, K.h * 0.36];
        // six clusters on two staggered rows, so neighbours never touch
        const anchors = clusters.map((c, i) => [K.w * (0.12 + (0.76 * i) / (clusters.length - 1)), K.h * (i % 2 ? 0.66 : 0.48)]);
        return { u, node, cube, anchors };
      };
      const go = (to) => { state = to; t = 0; };

      const L = loop((dt) => {
        T += dt; t += dt;
        if (state === 'drop' && t > 1.0) go('burst');
        if (state === 'burst' && t > 1.4) go('hang');
        if (state === 'gather' && t > 1.3) go('drop');
        if (state === 'hang' && P.auto && idle.idle() && t > 4.5) go('gather');
        const g = layout(), { u } = g;
        for (let i = 0; i < 6; i++) lift[i] += ((state === 'hang' && hover === i ? 1 : 0) - lift[i]) * Math.min(1, dt * 10);
        ctx.clearRect(0, 0, K.w, K.h);
        // where each piece is: 0 = in the cube, 1 = in its cluster
        const burstT = (v) => (state === 'burst' ? eio(sat((t - v.delay) / 0.85)) : state === 'hang' ? 1 : state === 'gather' ? 1 - eio(sat((t - v.delay * 0.6) / 0.8)) : 0);
        const cubeIso = iso(g.cube[0], g.cube[1] - N * u * 0.5, u);
        const items = vox.map((v) => {
          const b = burstT(v), a = g.anchors[v.c], sway = Math.sin(T * 1.3 + v.c * 1.7) * u * 0.12;
          const p0 = cubeIso(v.x - N / 2, v.y - N / 2, v.z);
          const ci = iso(a[0] + sway, a[1], u)(v.lx - 1, v.ly - 1, v.lz + lift[v.c] * 0.6);
          const arc = Math.sin(b * Math.PI) * u * 3;
          const z = lerp(v.z, v.lz, b);
          return { v, x: lerp(p0[0], ci[0], b), y: lerp(p0[1], ci[1], b) - arc, key: lerp(v.x + v.y, v.lx + v.ly + v.c * 40, b) + z, b };
        });
        // threads from the node: to the cube while whole, to each cluster once hung
        const rise = state === 'drop' ? eout(t / 0.5) : 1;
        ctx.lineWidth = 1;
        if (state === 'drop' || state === 'gather') {
          const top = [g.cube[0], g.cube[1] - N * u * 0.5];
          ctx.strokeStyle = 'rgba(232,70,43,.6)'; ctx.beginPath(); ctx.moveTo(g.node[0], g.node[1]); ctx.lineTo(top[0], top[1]); ctx.stroke();
          if (state === 'drop') { const f = eio(seg(t, 0.25, 0.95)); ctx.fillStyle = ACCENT; ctx.beginPath(); ctx.arc(lerp(g.node[0], top[0], f), lerp(g.node[1], top[1], f), 4, 0, TAU); ctx.fill(); }
        }
        const lineT = state === 'hang' ? 1 : state === 'burst' ? seg(t, 0.6, 1.3) : 0;
        if (lineT > 0) clusters.forEach((c, i) => {
          const a = g.anchors[i], sway = Math.sin(T * 1.3 + i * 1.7) * u * 0.12, top = [a[0] + sway, a[1] - u * (1.2 + lift[i] * 0.6)];
          const on = hover === i;
          ctx.strokeStyle = on ? ACCENT : hover >= 0 ? 'rgba(232,70,43,.18)' : 'rgba(232,70,43,.5)'; ctx.lineWidth = on ? 1.6 : 1;
          ctx.beginPath(); ctx.moveTo(g.node[0], g.node[1]); ctx.lineTo(lerp(g.node[0], top[0], eout(lineT)), lerp(g.node[1], top[1], eout(lineT))); ctx.stroke();
          ctx.fillStyle = ACCENT; ctx.beginPath(); ctx.arc(lerp(g.node[0], top[0], 0.5), lerp(g.node[1], top[1], 0.5), on ? 2.6 : 1.8, 0, TAU); ctx.fill();
        });
        items.sort((a, b) => a.key - b.key);
        items.forEach((it) => isoCube(ctx, it.x, it.y + (1 - rise) * u * 4, u, CUBE, (state === 'drop' ? rise : 1) * (hover >= 0 && it.b > 0.9 && it.v.c !== hover ? 0.4 : 1)));
        // the node and its pulse
        const q = pulseAt(T);
        ctx.strokeStyle = `rgba(232,70,43,${q.o})`; ctx.beginPath(); ctx.arc(g.node[0], g.node[1], 5 * q.s, 0, TAU); ctx.stroke();
        ctx.fillStyle = ACCENT; ctx.beginPath(); ctx.arc(g.node[0], g.node[1], 5, 0, TAU); ctx.fill();
        if (state === 'burst' && t < 0.5) { const f = t / 0.5; ctx.strokeStyle = `rgba(232,70,43,${1 - f})`; ctx.beginPath(); ctx.arc(g.cube[0], g.cube[1] - N * u * 0.5, 10 + f * u * 9, 0, TAU); ctx.stroke(); }
        // labels count up as the lines arrive
        if (lineT > 0) {
          ctx.textAlign = 'center'; ctx.textBaseline = 'top';
          clusters.forEach((c, i) => {
            const a = g.anchors[i], on = hover === i, y = a[1] + u * 3.4;
            ctx.globalAlpha = eout(lineT) * (hover >= 0 && !on ? 0.45 : 1);
            ctx.font = `${Math.max(9, Math.min(11, K.w * 0.026))}px ${FONT}`; ctx.fillStyle = on ? ACCENT : MUTED;
            ctx.fillText(c.name.toUpperCase(), a[0], y);
            ctx.font = `${Math.max(10, Math.min(12, K.w * 0.03))}px ${FONT}`; ctx.fillStyle = INK;
            ctx.fillText(money(c.amt * eout(lineT)), a[0], y + 13);
            ctx.globalAlpha = 1;
          });
        }
        ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = MUTED; ctx.font = `11px ${FONT}`;
        ctx.fillText(`${P.set} · ${money(BURST[P.set].total)}`, 12, K.h - 12);
        const say = `${state}|${hover}|${P.set}`;
        if (say !== said) { said = say; const c = clusters[hover]; api.read({ flow: P.set, state: state === 'hang' ? 'burst' : state, cluster: c ? `${c.name} · ${Math.round(c.f * 100)}% · ${c.n} cubes` : '—' }); }
      });
      K.c.addEventListener('pointermove', (e) => {
        const r = K.c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, g = layout();
        hover = state === 'hang' ? g.anchors.findIndex((a) => Math.hypot(x - a[0], y - a[1]) < g.u * 3.4) : -1;
        K.c.style.cursor = hover >= 0 ? 'pointer' : 'default';
      });
      K.c.addEventListener('pointerleave', () => (hover = -1));
      K.c.addEventListener('pointerdown', () => { if (state === 'hang') go('gather'); else if (state === 'drop') go('burst'); });
      return {
        start() { idle.poke(); go('drop'); L.start(); },
        stop() { L.stop(); },
        update(k) { if (k === 'set') { plan(); go('drop'); } said = ''; },
        act() { idle.poke(); if (state === 'hang') go('gather'); else if (state === 'drop') go('burst'); },
      };
    },
  });

  /* ── 4 · Trace to source ── */
  const TRACE = [
    { name: 'Product revenue', kind: 'Entity', v: 2840000, fmt: money, meta: [['Counterparties', '184'], ['Change', '+6% QoQ'], ['Sources', '4 systems']], head: 'Top counterparties',
      rows: [['Calder Ltd', '31 payments', '$386,200'], ['Brightline Co', '22 payments', '$241,900'], ['Oakum Tools', '17 payments', '$198,400'], ['181 more', '', '$2,013,500']] },
    { name: 'Calder Ltd', kind: 'Counterparty', v: 386200, fmt: money, meta: [['Payments', '31'], ['Terms', 'Net 30'], ['Since', '2023']], head: 'Payments',
      rows: [['Wire · Harbor 2210', '14 Aug', '$36,400'], ['ACH · Harbor 2210', '29 Jul', '$22,100'], ['Wire · Harbor 2210', '12 Jul', '$41,800'], ['28 more', '', '$285,900']] },
    { name: 'Wire, Harbor 2210', kind: 'Payment', v: 36400, fmt: money, meta: [['Date', '2026-08-14'], ['Reference', '7731'], ['Match', '99.7%']], head: 'Matched to',
      rows: [['Invoice', 'INV-5507', '$36,400'], ['Bank row', 'bank_aug.csv:604', '$36,400'], ['Difference', '', '$0.00']] },
    { name: 'INV-5507', kind: 'Document', v: 36400, fmt: money, meta: [['Issued', '2026-07-15'], ['Due', '2026-08-14'], ['Lines', '3']], head: 'Lines',
      rows: [['Annual licence', '1 ×', '$30,000'], ['Onboarding', '1 ×', '$4,800'], ['Support hours', '8 ×', '$1,600'], ['Total', '', '$36,400']] },
    { name: 'bank_aug.csv', kind: 'Source · row 604', v: 36400, fmt: (v) => Math.round(v).toLocaleString('en-US') + '.00', meta: [['Imported', '15 Aug'], ['Account', 'Harbor 2210'], ['Edited', 'Never']], head: 'bank_aug.csv',
      rows: [['603', 'OFFICE LEASE SEPT', '-12,500.00'], ['604', 'CALDER LTD WIRE 7731', '36,400.00'], ['605', 'PAYROLL RUN 17', '-84,210.40'], ['606', 'CARD SETTLEMENT', '2,918.55']] },
  ];
  const HL_ROW = [0, 0, 0, 3, 1];
  add({
    section: SEC,
    name: 'Trace to source',
    desc: 'Five tilted layers float apart: a revenue line, a customer, a payment, an invoice, a bank file. They settle into one window where you can drill from the total down to the exact bank row that produced it, one click per level.',
    stack: 'DOM · CSS 3D transforms',
    thought: [
      ['Idea', 'Every number in a report sits on top of a stack of other records. Showing that stack exploded in 3D first, then collapsing it into a normal window, tells you the layers are still there behind the screen you click through.'],
      ['How', 'The five layers are flat panels in one CSS 3D scene. One value tilts the scene, spreads the panels apart in depth and fades them, and at the end of the same value the real window fades in on top. In the window the left column is the path you took and the right side is the record you are on; each click adds a crumb and opens the next layer.'],
      ['Detail', 'The figure counts to its new value and the row that leads one level deeper is always highlighted, so you can see the path before you click it. At the bottom you land on a row of a bank file, which is the point: the total is not a claim, it is 184 rows you can open.'],
    ],
    controls: [
      { type: 'range', key: 'e', label: 'Assemble', min: 0, max: 1, step: 0.01, value: 1 },
      { type: 'button', key: 'explode', label: 'Explode / assemble' },
      { type: 'button', key: 'walk', label: 'Walk to source' },
      { type: 'toggle', key: 'auto', label: 'Play on its own', value: true },
    ],
    build(s, P, api) {
      s.innerHTML = `<div class="ds-tr"><div class="ds-tr-sc"><div class="ds-tr-st">${TRACE.map((l, i) => `<div class="ds-sh" style="--i:${i}"><b>${i + 1}</b><span>${l.kind.split(' ')[0]}</span><i></i><i></i><i class="h"></i><i></i></div>`).join('')}</div></div>
        <div class="ds-win"><div class="ds-crumbs"></div><div class="ds-body"><ol class="ds-path">${TRACE.map((l, i) => `<li data-i="${i}"><span class="n">${i + 1}</span><span class="nm">${l.name}<small>${l.kind}</small></span><span class="v">${l.fmt(l.v)}</span></li>`).join('')}</ol><div class="ds-det"></div></div></div></div>`;
      const root = s.firstChild, st = root.querySelector('.ds-tr-st'), win = root.querySelector('.ds-win');
      const crumbs = root.querySelector('.ds-crumbs'), det = root.querySelector('.ds-det'), rows = [...root.querySelectorAll('.ds-path li')];
      const idle = idler(s, 3500);
      let e = P.e, eT = P.e, level = -1, shown = 0, from = 0, ft = 1, walk = null, auto = 0, said = '';
      function open(i) {
        if (i === level) return;
        const prev = level; level = i;
        rows.forEach((r, j) => { r.classList.toggle('on', j === i); r.classList.toggle('past', j < i); });
        crumbs.innerHTML = TRACE.slice(0, i + 1).map((l, j) => `<span class="${j === i && j > prev ? 'new' : ''}">${l.name}</span>`).join('<em>/</em>');
        const L = TRACE[i];
        det.innerHTML = `<div class="k">${L.kind}</div><div class="big"></div><dl>${L.meta.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl><div class="k">${L.head}</div><table>${L.rows.map((r, j) => `<tr class="${j === HL_ROW[i] ? 'hl' : ''}"><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join('')}</table>`;
        det.classList.remove('in'); void det.offsetWidth; det.classList.add('in');
        from = prev >= 0 ? TRACE[prev].v : 0; ft = 0;
      }
      rows.forEach((r, i) => r.addEventListener('click', () => { idle.poke(); walk = null; open(i); }));
      open(0);
      const L = loop((dt) => {
        if (P.auto && idle.idle()) {
          auto += dt;
          if (eT < 0.5 && auto > 1.4) { eT = 1; auto = 0; }
          else if (eT > 0.5 && !walk && auto > 1.6 && level === 0) { walk = { t: 0 }; }
          else if (eT > 0.5 && !walk && level === 4 && auto > 2.8) { eT = 0; auto = 0; open(0); }
        } else auto = 0;
        if (walk) { walk.t += dt; const want = Math.min(4, Math.floor(walk.t / 1.15) + 1); if (want !== level) open(want); if (level === 4) { walk = null; auto = 0; } }
        e += (eT - e) * Math.min(1, dt * 3.2);
        if (Math.abs(P.e - e) > 0.01) { P.e = Math.round(e * 100) / 100; api.set('e', P.e); }
        const k = eio(e), a = lerp(58, 0, k), b = lerp(-42, 0, k), gap = lerp(34, 0, k);
        st.style.transform = `translate(${-6 * (1 - k)}%, ${-14 * (1 - k)}%) rotateX(${a}deg) rotateZ(${b}deg)`;
        [...st.children].forEach((el, i) => { el.style.transform = `translateZ(${(i - 2) * -gap}px)`; el.style.opacity = String(1 - seg(k, 0.75, 0.95)); });
        win.style.opacity = String(seg(k, 0.8, 1)); win.style.pointerEvents = k > 0.9 ? 'auto' : 'none';
        ft = Math.min(1, ft + dt / 0.6);
        const big = det.querySelector('.big'), Lv = TRACE[level];
        if (big) big.textContent = Lv.fmt(lerp(from, Lv.v, eout(ft)));
        const say = `${level}|${Math.round(e * 10)}`;
        if (say !== said) { said = say; api.read({ view: e > 0.9 ? 'window' : e < 0.1 ? 'exploded' : 'assembling', level: `${level + 1} of 5 · ${Lv.kind.split(' ')[0]}`, record: Lv.name }); }
      });
      return {
        start() { idle.poke(); eT = 0; e = 0; auto = 0; open(0); L.start(); },
        stop() { L.stop(); },
        update(k) { if (k === 'e') { idle.poke(); eT = e = P.e; } },
        act(k) { idle.poke(); if (k === 'explode') { eT = eT > 0.5 ? 0 : 1; } if (k === 'walk') { eT = 1; open(0); walk = { t: 0 }; } },
      };
    },
  });
  css(`
  .ds-tr{position:absolute;inset:0;overflow:hidden;font-size:11px}
  .ds-tr-sc{position:absolute;inset:0;perspective:900px;display:grid;place-items:center;pointer-events:none}
  .ds-tr-st{position:relative;width:62%;height:56%;transform-style:preserve-3d}
  .ds-sh{position:absolute;inset:0;background:rgba(251,250,247,.86);border:1px solid var(--line);box-shadow:0 10px 26px rgba(20,20,20,.06);padding:8px 10px;display:flex;flex-direction:column;gap:6px}
  .ds-sh b{font-weight:400;color:${ACCENT};font-size:10px}
  .ds-sh span{font-size:12px;color:var(--ink)}
  .ds-sh i{display:block;height:5px;background:var(--paper2);width:80%}
  .ds-sh i.h{background:rgba(232,70,43,.25);width:64%}
  .ds-win{position:absolute;inset:5% 4%;background:var(--card);border:1px solid var(--line);display:flex;flex-direction:column;opacity:0;box-shadow:0 12px 30px rgba(20,20,20,.07)}
  .ds-crumbs{display:flex;gap:5px;align-items:center;padding:7px 9px;border-bottom:1px solid var(--line);color:var(--muted);font-size:10px;white-space:nowrap;overflow:hidden}
  .ds-crumbs span:last-child{color:var(--ink)}
  .ds-crumbs em{font-style:normal;color:var(--line)}
  .ds-crumbs .new{animation:ds-crumb .45s cubic-bezier(.25,1,.5,1)}
  @keyframes ds-crumb{from{opacity:0;transform:translateX(-8px)}}
  .ds-body{flex:1;display:grid;grid-template-columns:42% 58%;min-height:0}
  .ds-path{list-style:none;margin:0;padding:0;border-right:1px solid var(--line)}
  .ds-path li{display:grid;grid-template-columns:14px 1fr auto;gap:4px;align-items:center;padding:6px 7px;border-bottom:1px solid var(--line);cursor:pointer;position:relative;transition:background .25s}
  .ds-path li:hover{background:var(--paper)}
  .ds-path li.on{background:rgba(232,70,43,.08)}
  .ds-path li.on::before{content:'';position:absolute;left:0;top:0;bottom:0;width:2px;background:${ACCENT}}
  .ds-path .n{color:var(--muted);font-size:9px}
  .ds-path .nm{display:flex;flex-direction:column;line-height:1.15;color:var(--ink);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:10.5px}
  .ds-path small{color:var(--muted);font-size:9px}
  .ds-path .v{font-size:9.5px;color:var(--ink);font-variant-numeric:tabular-nums}
  .ds-path li.on .v{color:${ACCENT}}
  .ds-det{padding:8px 10px;overflow:hidden}
  .ds-det.in{animation:ds-det .5s cubic-bezier(.25,1,.5,1)}
  @keyframes ds-det{from{opacity:0;transform:translateY(6px)}}
  .ds-det .k{font-size:9px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
  .ds-det .big{font-size:24px;letter-spacing:-.02em;margin:2px 0 6px;font-variant-numeric:tabular-nums;color:var(--ink)}
  .ds-det dl{display:grid;grid-template-columns:repeat(3,1fr);gap:4px;margin:0 0 8px}
  .ds-det dt{font-size:8.5px;color:var(--muted);text-transform:uppercase;letter-spacing:.06em}
  .ds-det dd{margin:0;font-size:10px;color:var(--ink)}
  .ds-det table{width:100%;border-collapse:collapse;margin-top:3px;font-size:9.5px}
  .ds-det td{padding:3px 4px;border-top:1px solid var(--line);color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:80px}
  .ds-det td:last-child{text-align:right;font-variant-numeric:tabular-nums}
  .ds-det tr.hl td{background:rgba(232,70,43,.1)}
  .ds-det tr.hl td:first-child{box-shadow:inset 2px 0 ${ACCENT}}
  `);

  /* ── 5 · Ask the graph ── */
  const GN = [
    ['gm', 'Gross margin', 0], ['rw', 'Runway', 0], ['rv', 'Revenue', 0],
    ['cogs', 'Freight costs', 1], ['cash', 'Cash', 1], ['pay', 'Payroll', 1], ['sales', 'Sales', 1],
    ['bl', 'Brightline', 2], ['cal', 'Calder Ltd', 2], ['oak', 'Oakum Tools', 2], ['team', 'Team', 2],
    ['inv', 'Invoices', 3], ['bank', 'Bank feed', 3], ['ctr', 'Contracts', 3], ['ts', 'Timesheets', 3], ['led', 'Ledger', 3],
  ];
  const GE = [['gm', 'cogs'], ['gm', 'sales'], ['rv', 'sales'], ['rw', 'cash'], ['rw', 'pay'], ['cogs', 'bl'], ['sales', 'cal'], ['sales', 'oak'], ['cash', 'bank'], ['pay', 'team'],
    ['bl', 'inv'], ['bl', 'bank'], ['cal', 'inv'], ['cal', 'ctr'], ['oak', 'ctr'], ['team', 'ts'], ['cash', 'led'], ['cogs', 'led']];
  const QS = [
    { q: 'Why did gross margin fall in Q3?', path: ['gm', 'cogs', 'bl', 'inv', 'bank'],
      a: [['Freight costs rose $128K in Q3, up 38% on Q2.', 'cogs'], ['71% of that is one carrier, Brightline,', 'bl'], ['billing a new rate card since July.', 'inv'], ['Volumes did not change.', 'bank']] },
    { q: 'How long is our runway?', path: ['rw', 'cash', 'bank', 'pay', 'team', 'ts'],
      a: [['About 19 months at the current burn.', 'cash'], ['Cash is $4.6M across two accounts,', 'bank'], ['and payroll is 61% of monthly spend.', 'pay']] },
    { q: 'Who are our biggest customers?', path: ['rv', 'sales', 'cal', 'oak', 'ctr'],
      a: [['Calder Ltd leads with $386K this year,', 'cal'], ['then Oakum Tools with $198K.', 'oak'], ['Both renew on annual contracts.', 'ctr']] },
  ];
  add({
    section: SEC,
    name: 'Ask the graph',
    desc: 'Ask a question in plain English and watch the answer walk the graph: from the metric, through accounts and companies, down to the files it came from. Every sentence in the answer cites the node it rests on; hover a citation to find it.',
    stack: 'Canvas 2D graph · DOM chat',
    thought: [
      ['Idea', 'An AI answer about money is only useful if you can check it. Instead of a paragraph appearing from nowhere, the answer is drawn as a walk through the records, and the walk is the proof.'],
      ['How', 'The graph has four tiers: metrics, accounts, companies and sources, joined by edges. A question has a path through it; a red head travels that path edge by edge, lighting each node it reaches, and each sentence of the answer appears once the node it relies on has been reached.'],
      ['Detail', 'Citations are small numbered tags; hovering one rings its node in the graph. The status line counts nodes and edges walked, and unrelated parts of the graph stay grey, so the path reads at a glance even though the whole structure is visible.'],
    ],
    controls: [
      { type: 'choice', key: 'q', label: 'Question', options: ['Margin', 'Runway', 'Customers'], value: 'Margin' },
      { type: 'button', key: 'ask', label: 'Ask again' },
      { type: 'toggle', key: 'auto', label: 'Ask on its own', value: true },
    ],
    build(s, P, api) {
      s.innerHTML = `<div class="ds-ask"><canvas class="ix-cv"></canvas><div class="ds-chat"><div class="ds-chips">${QS.map((q, i) => `<button data-i="${i}">${q.q}</button>`).join('')}</div><div class="ds-q"></div><div class="ds-st"></div><p class="ds-a"></p></div></div>`;
      const root = s.firstChild, cv = root.querySelector('canvas'), ctx = cv.getContext('2d');
      const chips = [...root.querySelectorAll('.ds-chips button')], qEl = root.querySelector('.ds-q'), stEl = root.querySelector('.ds-st'), aEl = root.querySelector('.ds-a');
      const idle = idler(s, 4000);
      let W = 1, H = 1, pos = {}, run = null, ringOn = null, said = '', T = 0, autoT = 0;
      const fit = () => {
        const r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1); W = r.width; H = r.height;
        cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const tiers = [0, 1, 2, 3].map((t) => GN.filter((n) => n[2] === t));
        tiers.forEach((ns, t) => ns.forEach((n, i) => { pos[n[0]] = [W * (0.1 + (0.8 * (i + 0.5)) / ns.length), H * (0.12 + t * 0.255)]; }));
      };
      new ResizeObserver(fit).observe(cv);
      function ask(i) {
        const Q = QS[i]; P.q = ['Margin', 'Runway', 'Customers'][i]; api.set('q', P.q);
        chips.forEach((c, j) => c.classList.toggle('on', j === i));
        qEl.textContent = Q.q; qEl.classList.remove('in'); void qEl.offsetWidth; qEl.classList.add('in');
        aEl.innerHTML = Q.a.map(([txt, id], j) => `<span class="sn" data-n="${id}">${txt.split(' ').map((w) => `<span class="w">${w} </span>`).join('')}<sup data-n="${id}">${j + 1}</sup></span> `).join('');
        aEl.querySelectorAll('sup').forEach((el) => { el.onmouseenter = () => (ringOn = el.dataset.n); el.onmouseleave = () => (ringOn = null); });
        // the walk: a list of edges along the path (each step from the nearest visited node)
        const steps = [], seen = [Q.path[0]];
        for (let k = 1; k < Q.path.length; k++) {
          const to = Q.path[k], fromN = seen.slice().reverse().find((f) => GE.some(([a, b]) => (a === f && b === to) || (b === f && a === to))) || seen[seen.length - 1];
          steps.push([fromN, to]); seen.push(to);
        }
        run = { Q, steps, t: 0, visited: new Set([Q.path[0]]) };
      }
      chips.forEach((c, i) => c.addEventListener('click', () => { idle.poke(); ask(i); }));
      const L = loop((dt) => {
        T += dt;
        if (P.auto && idle.idle() && run && run.t > run.steps.length * 0.55 + 4.5) { autoT = 0; ask((QS.indexOf(run.Q) + 1) % QS.length); }
        ctx.clearRect(0, 0, W, H);
        const STEP = 0.55;
        let walked = 0, headP = null;
        if (run) {
          run.t += dt;
          walked = clamp(run.t / STEP, 0, run.steps.length);
          run.steps.forEach(([a, b], k) => { if (walked >= k + 1) run.visited.add(b); });
        }
        const onPath = (a, b) => run && run.steps.some(([x, y], k) => walked > k && ((x === a && y === b) || (x === b && y === a)));
        // edges as soft vertical curves
        GE.forEach(([a, b]) => {
          const A = pos[a], B = pos[b]; if (!A || !B) return;
          ctx.strokeStyle = onPath(a, b) ? 'rgba(232,70,43,.9)' : LINE; ctx.lineWidth = onPath(a, b) ? 1.4 : 1;
          ctx.setLineDash(onPath(a, b) ? [] : [2, 3]);
          ctx.beginPath(); ctx.moveTo(A[0], A[1]); const my = (A[1] + B[1]) / 2; ctx.bezierCurveTo(A[0], my, B[0], my, B[0], B[1]); ctx.stroke();
        });
        ctx.setLineDash([]);
        if (run && walked < run.steps.length) {
          const k = Math.floor(walked), f = walked - k, [a, b] = run.steps[k], A = pos[a], B = pos[b], my = (A[1] + B[1]) / 2, u = eio(f);
          const bz = (p0, p1, p2, p3) => (1 - u) ** 3 * p0 + 3 * (1 - u) ** 2 * u * p1 + 3 * (1 - u) * u * u * p2 + u ** 3 * p3;
          headP = [bz(A[0], A[0], B[0], B[0]), bz(A[1], my, my, B[1])];
          // the part of this edge already walked
          ctx.strokeStyle = ACCENT; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(A[0], A[1]);
          for (let i = 1; i <= 16; i++) { const uu = (i / 16) * u, x = (1 - uu) ** 3 * A[0] + 3 * (1 - uu) ** 2 * uu * A[0] + 3 * (1 - uu) * uu * uu * B[0] + uu ** 3 * B[0], y = (1 - uu) ** 3 * A[1] + 3 * (1 - uu) ** 2 * uu * my + 3 * (1 - uu) * uu * uu * my + uu ** 3 * B[1]; ctx.lineTo(x, y); }
          ctx.stroke();
        }
        const fs = Math.max(8.5, Math.min(10.5, W * 0.024));
        ctx.font = `${fs}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
        GN.forEach(([id, name, tier]) => {
          const p = pos[id]; if (!p) return;
          const v = run && run.visited.has(id), sz = tier === 0 ? 7 : 5.5;
          ctx.fillStyle = v ? ACCENT : CARD; ctx.strokeStyle = v ? ACCENT : MUTED; ctx.lineWidth = 1;
          ctx.fillRect(p[0] - sz / 2, p[1] - sz / 2, sz, sz); ctx.strokeRect(p[0] - sz / 2 + 0.5, p[1] - sz / 2 + 0.5, sz - 1, sz - 1);
          ctx.fillStyle = v ? INK : MUTED; ctx.fillText(name, p[0], p[1] + sz);
          if (ringOn === id || (v && run && run.steps.length && run.steps[Math.min(run.steps.length - 1, Math.floor(walked) - 1)] && run.steps[Math.floor(walked) - 1]?.[1] === id)) {
            const q = pulseAt(T); ctx.strokeStyle = `rgba(232,70,43,${ringOn === id ? 0.9 : q.o})`; ctx.beginPath(); ctx.arc(p[0], p[1], ringOn === id ? 11 : 5 * q.s, 0, TAU); ctx.stroke();
          }
        });
        if (headP) { ctx.fillStyle = ACCENT; ctx.beginPath(); ctx.arc(headP[0], headP[1], 3.5, 0, TAU); ctx.fill(); }
        ctx.textAlign = 'right'; ctx.fillStyle = MUTED; ctx.font = `${fs - 0.5}px ${FONT}`;
        ['METRICS', 'ACCOUNTS', 'COMPANIES', 'SOURCES'].forEach((t, i) => ctx.fillText(t, W - 4, H * (0.12 + i * 0.255) - fs * 1.7));
        // the answer appears sentence by sentence as its node is reached
        if (run) {
          const n = run.Q.path.length;
          stEl.textContent = walked < run.steps.length ? `walking the graph · ${Math.floor(walked) + 1} of ${n} nodes` : `answered · ${n} nodes · ${run.steps.length} edges · every line cited`;
          aEl.querySelectorAll('.sn').forEach((sn) => {
            if (!run.visited.has(sn.dataset.n)) return;
            if (!sn._t) sn._t = run.t;
            sn.querySelectorAll('.w').forEach((w, j) => w.classList.toggle('on', run.t - sn._t > j * 0.045));
            sn.querySelector('sup').classList.toggle('on', run.t - sn._t > 0.2);
          });
        }
        const say = `${run ? run.Q.q : ''}|${Math.floor(walked)}`;
        if (say !== said) { said = say; api.read({ question: run ? run.Q.q : '—', walked: run ? `${Math.floor(walked)} of ${run.steps.length} edges` : '—', citations: run ? String(run.Q.a.length) : '—' }); }
      });
      return {
        start() { idle.poke(); fit(); ask(['Margin', 'Runway', 'Customers'].indexOf(P.q)); L.start(); },
        stop() { L.stop(); },
        update(k) { if (k === 'q') { idle.poke(); ask(['Margin', 'Runway', 'Customers'].indexOf(P.q)); } },
        act(k) { if (k === 'ask') { idle.poke(); ask(['Margin', 'Runway', 'Customers'].indexOf(P.q)); } },
      };
    },
  });
  css(`
  .ds-ask{position:absolute;inset:0;display:grid;grid-template-rows:56% 44%}
  .ds-ask canvas{position:relative !important;width:100%;height:100%}
  .ds-chat{border-top:1px solid var(--line);padding:7px 10px;display:flex;flex-direction:column;gap:4px;overflow:hidden;font-size:11.5px}
  .ds-chips{display:flex;gap:4px;flex-wrap:nowrap;overflow:hidden}
  .ds-chips button{font:inherit;font-size:9.5px;border:1px solid var(--line);background:var(--card);color:var(--muted);padding:2px 6px;border-radius:10px;white-space:nowrap;cursor:pointer;flex:0 1 auto;overflow:hidden;text-overflow:ellipsis;min-width:0}
  .ds-chips button.on{border-color:var(--ink);color:var(--ink)}
  .ds-q{align-self:flex-end;background:var(--ink);color:var(--paper);padding:3px 8px;font-size:10.5px;max-width:90%}
  .ds-q.in{animation:ds-det .4s cubic-bezier(.25,1,.5,1)}
  .ds-st{font-size:9.5px;color:var(--muted);padding-left:10px;position:relative}
  .ds-st::before{content:'';position:absolute;left:0;top:50%;width:5px;height:5px;margin-top:-2.5px;border-radius:50%;background:${ACCENT}}
  .ds-a{margin:0;line-height:1.35;color:var(--ink);font-size:11px}
  .ds-a .w{opacity:0;transition:opacity .25s}
  .ds-a .w.on{opacity:1}
  .ds-a sup{display:inline-block;font-size:8px;line-height:1;border:1px solid ${ACCENT};color:${ACCENT};padding:1px 3px;margin:0 3px 0 -1px;vertical-align:2px;cursor:help;opacity:0;transition:opacity .25s}
  .ds-a sup.on{opacity:1}
  `);

  /* ── 6 · Four primitives ── */
  const PRIM = ['Node', 'Edge', 'Time', 'Source'];
  add({
    section: SEC,
    name: 'Four primitives',
    desc: 'Thirty-six cubes rebuild themselves to explain a data model in four words. Node: scattered records gather into one block. Edge: money flows between two blocks. Time: every version is kept, and you can scrub through them. Source: one red cube is pinned to the cell it came from.',
    stack: 'Canvas 2D · isometric · springs',
    thought: [
      ['Idea', 'Architecture diagrams are usually boxes and arrows that nobody remembers. Using the same set of cubes for every idea, and letting them physically rearrange, makes four abstract words feel like one system seen from four sides.'],
      ['How', 'Every cube has a target position in each of the four layouts and follows it with a spring, staggered by its index so the change ripples through the set. Depth is sorted every frame from the cubes’ current positions, so they pass in front of and behind each other correctly while they move.'],
      ['Detail', 'Each layout has its own small interaction: Node replays the gathering, Edge sends red dots along the arrow, Time lets you drag across the versions, and Source moves the red cube to whichever cell you hover, with a pin down to it. Click empty space to go to the next idea.'],
    ],
    controls: [
      { type: 'choice', key: 'mode', label: 'Primitive', options: PRIM, value: 'Node' },
      { type: 'toggle', key: 'auto', label: 'Cycle on its own', value: true },
    ],
    build(s, P, api) {
      const K = IX.canvas(s), ctx = K.ctx;
      const idle = idler(s, 3500);
      const TS = 3; // spacing between the four Time versions
      const C = Array.from({ length: 36 }, (_, i) => ({ i, x: rand(-6, 6), y: rand(-6, 6), z: rand(0, 5), vx: 0, vy: 0, vz: 0, a: 1 }));
      let mode = P.mode, mt = 0, ver = 3, verT = 3, src = [2, 3], said = '', T = 0, autoT = 0;
      const scatter = C.map(() => [rand(-6.5, 5.5), rand(-6.5, 5.5), rand(0, 4.5)]);
      function target(c) {
        const i = c.i;
        if (mode === 'Node') {
          if (mt < 0.7) return [...scatter[i], 1];
          return [(i % 4) - 2, (Math.floor(i / 4) % 3) - 1.5, Math.floor(i / 12), 1];
        }
        if (mode === 'Edge') {
          const b = i < 18 ? 0 : 1, j = i % 18;
          return [(j % 3) + (b ? 2.5 : -5.5), (Math.floor(j / 3) % 3) - 1.5 + (b ? -2.5 : 2.5), Math.floor(j / 9), 1];
        }
        if (mode === 'Time') {
          const v = Math.floor(i / 9), j = i % 9, sel = Math.round(ver);
          return [(j % 3) - 1.5 + (v - 1.5) * TS, (Math.floor(j / 3)) - 1.5 - (v - 1.5) * TS, v === sel ? 0.6 : 0, v === sel ? 1 : 0.38];
        }
        const gx = i % 6, gy = Math.floor(i / 6);
        const raised = gx === src[0] && gy === src[1];
        return [gx - 3, gy - 3, raised ? 1.6 : 0, 1];
      }
      const layout = () => {
        const u = Math.min(K.w, K.h) * 0.05, oy = K.h * 0.66 - u * 1.5;
        return { u, oy, P: iso(K.w / 2, oy, u) };
      };
      const setMode = (m) => { mode = m; mt = 0; P.mode = m; api.set('mode', m); if (m === 'Node') C.forEach((c, i) => { [c.x, c.y, c.z] = scatter[i]; }); };
      let flows = [];
      const L = loop((dt) => {
        T += dt; mt += dt;
        if (P.auto && idle.idle()) { autoT += dt; if (autoT > 4.2) { autoT = 0; setMode(PRIM[(PRIM.indexOf(mode) + 1) % 4]); } if (mode === 'Time') verT = 1.5 + Math.sin(T * 0.9) * 1.6; if (mode === 'Source' && mt > 1 && Math.floor(mt / 0.9) !== Math.floor((mt - dt) / 0.9)) src = [(src[0] + (Math.random() < 0.5 ? 5 : 1)) % 6, (src[1] + (Math.random() < 0.5 ? 1 : 0)) % 6]; } else autoT = 0;
        ver += (clamp(verT, 0, 3) - ver) * Math.min(1, dt * 6);
        C.forEach((c, i) => {
          const tg = target(c), dl = mt < i * 0.012 ? 0 : 1, k = 90 * dl, d = 2 * Math.sqrt(90) * 0.8;
          ['x', 'y', 'z'].forEach((ax, j) => { const v = 'v' + ax; c[v] += (-(c[ax] - tg[j]) * k - c[v] * d) * dt; c[ax] += c[v] * dt; });
          c.a += (tg[3] - c.a) * Math.min(1, dt * 6);
        });
        const g = layout(), { u } = g;
        ctx.clearRect(0, 0, K.w, K.h);
        // floor hints
        if (mode === 'Source') {
          const p = g.P(src[0] - 3, src[1] - 3, 0);
          ctx.strokeStyle = ACCENT; ctx.lineWidth = 1.2; ctx.beginPath();
          ctx.moveTo(p[0], p[1] + u); ctx.lineTo(p[0] + u * 0.866, p[1] + u * 1.5); ctx.lineTo(p[0], p[1] + u * 2); ctx.lineTo(p[0] - u * 0.866, p[1] + u * 1.5); ctx.closePath(); ctx.stroke();
        }
        const order = C.slice().sort((a, b) => a.x + a.y + a.z - (b.x + b.y + b.z));
        order.forEach((c) => {
          const p = g.P(c.x, c.y, c.z + 1);
          const red = mode === 'Source' && c.i % 6 === src[0] && Math.floor(c.i / 6) === src[1];
          isoCube(ctx, p[0], p[1], u, red ? RED : CUBE, c.a);
          if (red) {
            ctx.strokeStyle = ACCENT; ctx.lineWidth = 1; ctx.setLineDash([2, 2]);
            const top = g.P(c.x + 0.5, c.y + 0.5, c.z), bot = g.P(src[0] - 3 + 0.5, src[1] - 3 + 0.5, 1);
            ctx.beginPath(); ctx.moveTo(top[0], top[1]); ctx.lineTo(bot[0], bot[1]); ctx.stroke(); ctx.setLineDash([]);
          }
        });
        // edge: red dots flowing from one block to the other
        if (mode === 'Edge' && mt > 0.8) {
          const A = g.P(-4, 2, 1), B = g.P(3.5, -2, 1);
          ctx.strokeStyle = 'rgba(232,70,43,.7)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke();
          const ang = Math.atan2(B[1] - A[1], B[0] - A[0]);
          ctx.fillStyle = ACCENT; ctx.beginPath(); ctx.moveTo(B[0], B[1]); ctx.lineTo(B[0] - Math.cos(ang - 0.4) * 8, B[1] - Math.sin(ang - 0.4) * 8); ctx.lineTo(B[0] - Math.cos(ang + 0.4) * 8, B[1] - Math.sin(ang + 0.4) * 8); ctx.fill();
          for (let k = 0; k < 4; k++) { const f = ((T * 0.45 + k / 4) % 1); ctx.beginPath(); ctx.arc(lerp(A[0], B[0], f), lerp(A[1], B[1], f), 2.4, 0, TAU); ctx.fill(); }
          ctx.fillStyle = INK; ctx.font = `11px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText('$36,400 · 14 Aug', (A[0] + B[0]) / 2, (A[1] + B[1]) / 2 - 12);
        }
        // labels
        ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = ACCENT; ctx.font = `${Math.max(14, K.w * 0.045)}px ${FONT}`; ctx.fillText(mode, 14, 30);
        const sub = { Node: 'Every customer, supplier and account becomes one block.', Edge: 'Money moves: each payment is a directed edge.', Time: 'Every version is kept. Drag to rewind.', Source: 'Every edge is pinned to the row it came from.' }[mode];
        ctx.fillStyle = MUTED; ctx.font = `${Math.max(10, Math.min(12, K.w * 0.03))}px ${FONT}`; ctx.fillText(sub, 14, 48);
        if (mode === 'Time') {
          ctx.textAlign = 'center';
          ['Jun', 'Jul', 'Aug', 'Sep'].forEach((m, v) => { const p = g.P((v - 1.5) * TS + 1.5, -(v - 1.5) * TS + 1.5, 0); ctx.fillStyle = Math.round(ver) === v ? ACCENT : MUTED; ctx.fillText(m + ' close', p[0], p[1] + u * 2.2); });
        }
        if (mode === 'Source') { ctx.textAlign = 'right'; ctx.fillStyle = INK; ctx.font = `11px ${MONO}`; ctx.fillText(`bank_aug.csv · row ${600 + src[1] * 6 + src[0]}`, K.w - 14, K.h - 14); }
        const say = `${mode}|${Math.round(ver)}|${src}`;
        if (say !== said) { said = say; api.read({ primitive: mode, version: mode === 'Time' ? ['Jun', 'Jul', 'Aug', 'Sep'][Math.round(ver)] + ' close' : '—', pinned: mode === 'Source' ? `row ${600 + src[1] * 6 + src[0]}` : '—' }); }
      });
      const local = (e) => { const r = K.c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
      K.c.addEventListener('pointermove', (e) => {
        const [x, y] = local(e), g = layout();
        if (mode === 'Time' && (e.buttons || e.pointerType === 'mouse')) verT = clamp(((x / K.w) - 0.2) / 0.6 * 3, 0, 3);
        if (mode === 'Source') {
          // invert the isometric projection on the floor plane
          const ox = K.w / 2, oy = g.oy - g.u, X = (x - ox) / (g.u * 0.866), Y = (y - oy) / (g.u * 0.5);
          const wx = Math.floor((X + Y) / 2 + 3), wy = Math.floor((Y - X) / 2 + 3);
          if (wx >= 0 && wx < 6 && wy >= 0 && wy < 6) src = [wx, wy];
        }
      });
      K.c.addEventListener('pointerdown', () => { if (mode === 'Node') setMode('Node'); else if (mode === 'Edge') setMode('Time'); else if (mode === 'Source') setMode('Node'); });
      return {
        start() { idle.poke(); setMode(P.mode); L.start(); },
        stop() { L.stop(); },
        update(k) { if (k === 'mode') { idle.poke(); setMode(P.mode); } },
      };
    },
  });

  /* ── 7 · Numbers with a source ── */
  const STATS = [
    { big: '4 days', cap: 'to close the month', link: 'Close plan · Q3', viz: 'cal', prov: [['Metric', 'Close, September: 4 days'], ['Record', 'CL-0930 · 38 of 38 tasks done, 6 Oct'], ['Source', 'close_plan.xlsx · row 38']], foot: ['Before · 12 working days', 'After · 4'] },
    { big: '97%', cap: 'of payments matched without a person', link: 'Match log · 9,502 payments', viz: 'grid', prov: [['Metric', 'Auto-matched: 9,214 of 9,502'], ['Record', 'PAY-0388 → Calder Ltd · rule M-12'], ['Source', 'bank_aug.csv · line 604']], foot: ['Every 100 payments', '3 go to the review queue'] },
    { big: '26 h', cap: 'a month back from reconciliation', link: 'Timesheets · finance', viz: 'bars', prov: [['Metric', 'Reconciliation: 30 h → 4 h a month'], ['Record', 'TS-Q3 · tag “recon” · 3 people'], ['Source', 'timesheets_q3.csv · rows 12–88']], foot: ['By hand · 30 h', 'Now · 4 h'] },
  ];
  add({
    section: SEC,
    name: 'Numbers with a source',
    desc: 'Big figures that you can open. Each one decodes into place over a small chart, and clicking the figure unfolds the record behind it: the metric, the record it was computed from, and the file and row that record came from.',
    stack: 'DOM · text decode · counters',
    thought: [
      ['Idea', 'Marketing numbers are usually just asserted. Making every figure clickable, and opening it the way a cell opens in a finance tool, turns a claim into something you can check, and that is more persuasive than a bigger font.'],
      ['How', 'The figure decodes from maths symbols each time it appears, and a small chart builds under it: a row of working days that shrinks, a grid of 100 payments that fills, two rows of hours. Clicking the figure underlines it in red and opens a three-line card that climbs from metric to record to source, with the source line in red.'],
      ['Detail', 'The card always has the same three rows in the same order, so after one click you know how to read every other figure. Arrows or the dots switch figures; Esc or a click outside closes the card.'],
    ],
    controls: [
      { type: 'button', key: 'prev', label: '‹ Previous' },
      { type: 'button', key: 'next', label: 'Next ›' },
      { type: 'button', key: 'open', label: 'Open the source' },
      { type: 'toggle', key: 'auto', label: 'Play on its own', value: true },
    ],
    build(s, P, api) {
      s.innerHTML = `<div class="ds-num"><div class="ds-nhead"><span class="lbl"></span><span class="dots">${STATS.map((_, i) => `<i data-i="${i}"></i>`).join('')}</span></div><button class="ds-big" aria-label="Open the source"></button><div class="ds-cap"></div><div class="ds-viz"></div><div class="ds-foot"><span></span><span></span></div><div class="ds-link"></div><div class="ds-prov"></div></div>`;
      const root = s.firstChild, big = root.querySelector('.ds-big'), cap = root.querySelector('.ds-cap'), viz = root.querySelector('.ds-viz');
      const foot = root.querySelectorAll('.ds-foot span'), link = root.querySelector('.ds-link'), prov = root.querySelector('.ds-prov'), lbl = root.querySelector('.lbl');
      const dots = [...root.querySelectorAll('.dots i')];
      const idle = idler(s, 3500);
      let k = -1, run = null, vt = 0, isOpen = false, autoT = 0, said = '';
      function show(i) {
        k = (i + STATS.length) % STATS.length; const S = STATS[k];
        close();
        lbl.textContent = `Figure ${k + 1} of ${STATS.length}`;
        dots.forEach((d, j) => d.classList.toggle('on', j === k));
        run = decoder(splitChars(big, S.big), 70);
        cap.textContent = S.cap; link.textContent = S.link + ' →'; foot[0].textContent = S.foot[0]; foot[1].textContent = S.foot[1];
        viz.className = 'ds-viz ' + S.viz;
        viz.innerHTML = S.viz === 'cal' ? Array.from({ length: 12 }, () => '<i></i>').join('') : S.viz === 'grid' ? Array.from({ length: 100 }, () => '<i></i>').join('') : `<div>${Array.from({ length: 30 }, () => '<i></i>').join('')}</div><div>${Array.from({ length: 30 }, () => '<i></i>').join('')}</div>`;
        vt = 0;
      }
      function openProv() {
        const S = STATS[k]; isOpen = true;
        prov.innerHTML = S.prov.map(([a, b], j) => `<div style="--d:${j * 0.09}s"><span>${a}</span><b>${b}</b></div>`).join('');
        prov.classList.add('on'); big.classList.add('open');
      }
      function close() { isOpen = false; prov.classList.remove('on'); big.classList.remove('open'); }
      big.addEventListener('click', (e) => { e.stopPropagation(); idle.poke(); isOpen ? close() : openProv(); });
      root.addEventListener('click', (e) => { if (isOpen && !prov.contains(e.target)) close(); });
      dots.forEach((d) => d.addEventListener('click', (e) => { e.stopPropagation(); idle.poke(); show(+d.dataset.i); }));
      s.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
      const L = loop((dt) => {
        if (run) run.tick(dt);
        vt += dt;
        const S = STATS[k], cells = viz.querySelectorAll('i');
        if (S.viz === 'cal') cells.forEach((c, j) => { c.className = j < 4 ? 'on' : vt > 0.6 + j * 0.06 ? 'gone' : 'on'; });
        if (S.viz === 'grid') cells.forEach((c, j) => { c.className = vt > 0.3 + j * 0.012 ? (j >= 97 ? 'q' : 'on') : ''; });
        if (S.viz === 'bars') { const rows = viz.children; [...rows[0].children].forEach((c, j) => (c.className = vt > 0.3 + j * 0.02 ? 'on' : '')); [...rows[1].children].forEach((c, j) => (c.className = j < 4 && vt > 1 + j * 0.08 ? 'acc' : '')); }
        if (P.auto && idle.idle()) {
          autoT += dt;
          if (!isOpen && autoT > 2.6) { openProv(); autoT = 0; }
          else if (isOpen && autoT > 3.2) { show(k + 1); autoT = 0; }
        } else autoT = 0;
        const say = `${k}|${isOpen}`;
        if (say !== said) { said = say; api.read({ figure: S.big, card: isOpen ? 'open' : 'closed', source: isOpen ? S.prov[2][1] : '—' }); }
      });
      return {
        start() { idle.poke(); show(0); L.start(); },
        stop() { L.stop(); },
        act(key) { idle.poke(); if (key === 'prev') show(k - 1); if (key === 'next') show(k + 1); if (key === 'open') (isOpen ? close() : openProv()); },
      };
    },
  });
  css(`
  .ds-num{position:absolute;inset:0;padding:6% 7%;display:flex;flex-direction:column;gap:6px;overflow:hidden}
  .ds-nhead{display:flex;justify-content:space-between;align-items:center;font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
  .ds-nhead .dots{display:flex;gap:6px}
  .ds-nhead .dots i{width:7px;height:7px;border:1px solid var(--muted);border-radius:50%;cursor:pointer}
  .ds-nhead .dots i.on{background:var(--ink);border-color:var(--ink)}
  .ds-big{all:unset;cursor:pointer;font-size:clamp(44px,15cqw,72px);line-height:1;letter-spacing:-.03em;color:var(--ink);align-self:flex-start;position:relative;margin-top:4%}
  .ds-num{container-type:inline-size}
  .ds-big::after{content:'';position:absolute;left:0;right:0;bottom:-4px;height:1px;background:${ACCENT};transform:scaleX(0);transform-origin:left;transition:transform .5s cubic-bezier(.25,1,.5,1)}
  .ds-big:hover::after,.ds-big.open::after{transform:scaleX(1)}
  .ds-cap{font-size:12px;color:var(--ink)}
  .ds-viz{margin-top:6px;display:flex;gap:3px;flex-wrap:wrap}
  .ds-viz.cal i{width:calc((100% - 33px)/12);aspect-ratio:.7;border:1px solid var(--ink);background:var(--ink);transition:background .4s,border-color .4s,opacity .4s}
  .ds-viz.cal i.gone{background:transparent;border-color:var(--line)}
  .ds-viz.grid{display:grid;grid-template-columns:repeat(25,1fr);gap:2px}
  .ds-viz.grid i{aspect-ratio:1;border:1px solid var(--line);transition:background .3s,border-color .3s}
  .ds-viz.grid i.on{background:${ACCENT};border-color:${ACCENT}}
  .ds-viz.grid i.q{border-color:var(--ink);background:var(--card)}
  .ds-viz.bars{flex-direction:column;gap:5px}
  .ds-viz.bars div{display:grid;grid-template-columns:repeat(30,1fr);gap:2px}
  .ds-viz.bars i{height:12px;border:1px solid var(--line);transition:background .3s}
  .ds-viz.bars i.on{background:var(--paper2);border-color:var(--muted)}
  .ds-viz.bars i.acc{background:${ACCENT};border-color:${ACCENT}}
  .ds-foot{display:flex;justify-content:space-between;font-size:10px;color:var(--muted)}
  .ds-link{font-size:10px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);margin-top:auto}
  .ds-prov{position:absolute;left:7%;right:7%;bottom:6%;background:var(--card);border:1px solid var(--ink);padding:8px 10px;display:flex;flex-direction:column;gap:5px;transform:translateY(12px);opacity:0;pointer-events:none;transition:opacity .3s,transform .45s cubic-bezier(.25,1,.5,1);box-shadow:0 10px 30px rgba(20,20,20,.1)}
  .ds-prov.on{opacity:1;transform:none;pointer-events:auto}
  .ds-prov div{display:grid;grid-template-columns:52px 1fr;gap:6px;font-size:10.5px;opacity:0;transform:translateY(5px);transition:opacity .35s var(--d),transform .45s cubic-bezier(.25,1,.5,1) var(--d)}
  .ds-prov.on div{opacity:1;transform:none}
  .ds-prov span{font-size:9px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);padding-top:1px}
  .ds-prov b{font-weight:400;font-family:${MONO};font-size:10px;color:var(--ink)}
  .ds-prov div:last-child b{color:${ACCENT}}
  .ds-prov div:last-child{border-top:1px solid var(--line);padding-top:5px}
  `);

  /* ── 8 · Split preloader ── */
  add({
    section: SEC,
    name: 'Split preloader',
    desc: 'A loading screen in one colour: a white line grows down the middle with the percentage riding on its dot, stalling and jumping like real loading. At 100% the colour parts along the line and the page underneath decodes into view.',
    stack: 'DOM · CSS transforms',
    thought: [
      ['Idea', 'A preloader can be the first piece of the page instead of a wait in front of it. The line it draws becomes the seam the page opens along, so the loading and the reveal are one movement.'],
      ['How', 'One clock drives a progress curve with built-in plateaus, so the count holds, then jumps, then crawls, as real loading does. The line’s height and the dot both read that value. At the end the two coloured halves slide apart from the seam while the headline below decodes from maths symbols.'],
      ['Detail', 'The number sits beside the dot and rides down with it, so your eye never has to look in two places. A switch turns the plateaus off to compare: the steady count looks fake by comparison.'],
    ],
    controls: [
      { type: 'button', key: 'replay', label: 'Replay' },
      { type: 'range', key: 'dur', label: 'Duration', min: 1.5, max: 6, step: 0.5, value: 3, unit: 's' },
      { type: 'toggle', key: 'stall', label: 'Realistic stalls', value: true },
      { type: 'toggle', key: 'auto', label: 'Replay on its own', value: true },
    ],
    build(s, P, api) {
      s.innerHTML = `<div class="ds-pre"><div class="ds-page"><span class="k">Early access</span><h4></h4><p>Read-only access · first graph in two weeks</p></div><div class="ds-half l"></div><div class="ds-half r"></div><div class="ds-seam"><i></i><b></b></div></div>`;
      const root = s.firstChild, h4 = root.querySelector('h4'), halves = root.querySelectorAll('.ds-half'), seam = root.querySelector('.ds-seam'), line = seam.querySelector('i'), num = seam.querySelector('b');
      const idle = idler(s, 2500);
      let t = 0, run = null, phase = 'load', said = '';
      // a curve with plateaus: holds, jumps and a slow crawl at the end
      const curve = (u) => {
        if (!P.stall) return u;
        const K = [[0, 0], [0.12, 0.08], [0.22, 0.09], [0.34, 0.41], [0.5, 0.44], [0.62, 0.7], [0.74, 0.72], [0.86, 0.93], [1, 1]];
        for (let i = 1; i < K.length; i++) if (u <= K[i][0]) { const f = (u - K[i - 1][0]) / (K[i][0] - K[i - 1][0]); return lerp(K[i - 1][1], K[i][1], eio(f)); }
        return 1;
      };
      const replay = () => { t = 0; phase = 'load'; run = null; h4.innerHTML = ''; root.classList.remove('open'); };
      const L = loop((dt) => {
        t += dt;
        const D = P.dur;
        if (phase === 'load') {
          const v = curve(Math.min(1, t / D));
          line.style.height = v * 100 + '%'; num.style.top = v * 100 + '%'; num.textContent = Math.floor(v * 100) + '%';
          if (t >= D + 0.25) { phase = 'open'; t = 0; root.classList.add('open'); run = decoder(splitChars(h4, 'Follow every number.'), 40, 250); }
        } else {
          if (run) run.tick(dt);
          if (P.auto && idle.idle() && t > 3.6) replay();
        }
        const say = `${phase}|${phase === 'load' ? Math.floor(curve(Math.min(1, t / D)) * 10) : 'x'}`;
        if (say !== said) { said = say; api.read({ phase: phase === 'load' ? 'loading' : 'opened', progress: phase === 'load' ? Math.floor(curve(Math.min(1, t / D)) * 100) + '%' : '100%', curve: P.stall ? 'with stalls' : 'linear' }); }
      });
      s.addEventListener('pointerdown', () => { if (phase === 'open') replay(); });
      return {
        start() { idle.poke(); replay(); L.start(); },
        stop() { L.stop(); },
        update(k) { if (k === 'stall' || k === 'dur') replay(); },
        act() { idle.poke(); replay(); },
      };
    },
  });
  css(`
  .ds-pre{position:absolute;inset:0;overflow:hidden;cursor:pointer}
  .ds-page{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;text-align:center;background:var(--card)}
  .ds-page .k{font-size:10px;letter-spacing:.1em;text-transform:uppercase;color:${ACCENT}}
  .ds-page h4{margin:0;font-weight:400;font-size:clamp(22px,7.4cqw,34px);letter-spacing:-.02em;line-height:1;min-height:1em;color:var(--ink)}
  .ds-pre{container-type:inline-size}
  .ds-page p{margin:0;font-size:11px;color:var(--muted)}
  .ds-half{position:absolute;top:0;bottom:0;width:50.5%;background:${ACCENT};transition:transform .9s cubic-bezier(.65,0,.35,1)}
  .ds-half.l{left:0}.ds-half.r{right:0}
  .ds-pre.open .ds-half.l{transform:translateX(-101%)}
  .ds-pre.open .ds-half.r{transform:translateX(101%)}
  .ds-seam{position:absolute;left:50%;top:0;bottom:0;width:0;transition:opacity .4s .2s}
  .ds-pre.open .ds-seam{opacity:0}
  .ds-seam i{position:absolute;left:-.5px;top:0;width:1px;height:0;background:#fff}
  .ds-seam b{position:absolute;left:10px;top:0;transform:translateY(-50%);font-weight:400;font-size:12px;color:#fff;font-variant-numeric:tabular-nums}
  .ds-seam b::before{content:'';position:absolute;left:-14px;top:50%;width:7px;height:7px;margin-top:-3.5px;border-radius:50%;background:#fff}
  `);
})();
