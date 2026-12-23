/* ─────────────────────────────────────────────────────────────
   Glyph works · rebuilt from the contentarchitecture.dev teardown (teardowns/05-contentarchitecture.md)
   Eight mechanics from a site that is drawn almost entirely in characters, rebuilt from scratch in
   this library's own look with original phrases, figures and pictures. Canvas 2D for the glyph
   scenes, plain DOM for the interface pieces.
   ───────────────────────────────────────────────────────────── */
(function () {
  const { add, css, loop, clamp, lerp, rand } = IX;
  const INK = '#141414', CARD = '#FBFAF7', PAPER = '#EEEBE4', LINE = '#D9D6CE', MUTED = '#8a867d', ACCENT = '#FF0909', NIGHT = '#161616';
  const SEC = 'glyphs';
  const FONT = "'Karla', sans-serif";
  const MONO = "ui-monospace, 'SF Mono', Menlo, Consolas, monospace";
  const TAU = Math.PI * 2;
  const RAMP = ' .:-=+*#%@';

  IX.sections[SEC] = {
    title: 'Glyph works',
    intro: 'Mechanics studied on contentarchitecture.dev, a site drawn almost entirely in characters, rebuilt from scratch with original phrases, figures and pictures: a vortex of letters you charge by holding, a seam of glyphs between two sections, a receipt that adds up the hours, a 3D shape written in words, a picture made of characters, a code window, a page minimap and a price card.',
    tags: ['Canvas 2D', 'Glyph atlases', 'Text mode', 'Scroll scrubbing', 'Interface details'],
  };

  const sat = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
  const ss = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const hash = (n) => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); };
  const ease = (v, to, k, dt) => v + (to - v) * (1 - Math.exp(-k * dt));

  function idler(s, ms = 2600) {
    let last = -1e9;
    const poke = () => (last = performance.now());
    ['pointerdown', 'pointermove', 'wheel', 'keydown', 'touchstart'].forEach((ev) => s.addEventListener(ev, poke, { passive: true }));
    return { poke, idle: (t = ms) => performance.now() - last > t };
  }
  // a small white tag that follows the cursor (canvas version)
  function cursorTag(ctx, x, y, text, a = 1) {
    if (a <= 0.01) return;
    ctx.save(); ctx.globalAlpha = a; ctx.font = `500 9.5px ${MONO}`; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    const w = ctx.measureText(text).width + 8;
    ctx.fillStyle = '#fff'; ctx.fillRect(x + 14, y + 14, w, 15); ctx.fillStyle = '#000'; ctx.fillText(text, x + 18, y + 22);
    ctx.restore();
  }

  /* ── 1 · Letter vortex ── */
  const VX_PHRASE = 'MADE ONCE · KEPT FOREVER · ';
  add({
    section: SEC,
    name: 'Letter vortex',
    desc: 'Thirty rings of letters turn around a centre, each at its own speed. Letters near the cursor crumble into dots. Click and hold to charge it: the rings stall, pull in and start to tremble. Let go and a wave runs out, swelling the letters and flinging the rings round. Scroll to open a circle of light in the middle.',
    stack: 'Canvas 2D · glyph atlas',
    thought: [
      ['Idea', 'A name repeated in rings is a pattern you stop seeing. Making it fragile, so letters fall apart near your cursor, and making it something you can wind up and release, turns a logo into a toy people play with before they read anything.'],
      ['How', 'Every letter is drawn from a small atlas of pre-rendered glyphs, rotated to lie along its ring, so a few thousand letters cost a few thousand image copies a frame. Each letter has its own fixed random threshold: hover, a passing wave or the light each produce a strength, and a letter becomes a dot when the strength passes its threshold, so the crumbling is a smooth gradient rather than a hard circle.'],
      ['Detail', 'Holding builds a charge over about a second: the rings stop turning, shrink inwards by about 12%, a few letters blink to dots on a fast tick and some shiver. Only a full charge earns the release; the wave then hits each ring as it passes and kicks it round in its own direction, and the charge drains ring by ring behind the wavefront. Scroll speed also spins the rings, and the light crumbles letters into dots just ahead of its edge.'],
    ],
    controls: [
      { type: 'range', key: 'light', label: 'Light', min: 0, max: 1.3, step: 0.01, value: 0, hint: 'The same as scrolling over the vortex.' },
      { type: 'range', key: 'hover', label: 'Hover radius', min: 0.05, max: 0.5, step: 0.01, value: 0.22 },
      { type: 'button', key: 'pulse', label: 'Send a wave' },
      { type: 'toggle', key: 'auto', label: 'Play on its own', value: true },
    ],
    build(s, P, api) {
      const K = IX.canvas(s), ctx = K.ctx;
      K.c.style.touchAction = 'none'; K.c.style.cursor = 'pointer';
      const idle = idler(s, 3200);
      // the atlas: every distinct letter once, white, 64px cells
      const chars = [...new Set(VX_PHRASE.replace(/ /g, ''))];
      const CELL = 64, atlas = document.createElement('canvas'), A = atlas.getContext('2d');
      atlas.width = CELL * (chars.length + 1); atlas.height = CELL;
      let atlasKey = '';
      const paintAtlas = () => {
        const k = document.fonts ? document.fonts.status : 'x'; if (k === atlasKey) return; atlasKey = k;
        A.clearRect(0, 0, atlas.width, atlas.height); A.fillStyle = '#fff'; A.textAlign = 'center'; A.textBaseline = 'middle'; A.font = `600 46px ${FONT}`;
        chars.forEach((c, i) => { if (c === '·') { A.beginPath(); A.arc((i + 0.5) * CELL, CELL * 0.52, 6, 0, TAU); A.fill(); } else A.fillText(c, (i + 0.5) * CELL, CELL * 0.55); });
        A.beginPath(); A.arc((chars.length + 0.5) * CELL, CELL / 2, 7, 0, TAU); A.fill(); // the dot every letter crumbles into
      };
      const DOT = chars.length;
      // rings: radius in units of the half-diagonal, letters spaced by their own size
      const RINGS = [], glyphs = [];
      for (let r = 0; r < 30; r++) {
        const radius = 0.045 + r * 0.043, size = 0.022 + radius * 0.05;
        const n = Math.max(6, Math.floor((TAU * radius) / (size * 0.78)));
        const dir = r % 2 ? -1 : 1;
        RINGS.push({ radius, speed: dir * (0.05 + hash(r + 3) * 0.08) / (0.45 + radius), charge: 0, gather: 0, kick: 0, kickS: 0, freeze: 0, off: hash(r) * TAU });
        const start = Math.floor(hash(r * 7.7) * VX_PHRASE.length);
        for (let k = 0; k < n; k++) {
          let ch = VX_PHRASE[(start + k) % VX_PHRASE.length];
          if (ch === ' ') continue;
          const th = (k / n) * TAU, seed = th * 7.13 + radius * 13.97;
          glyphs.push({ ring: r, th, idx: chars.indexOf(ch), size, thr: hash(seed), seed, shake: hash(th * 91.17 + radius * 47.91) });
        }
      }
      let T = 0, mouse = { x: 0, y: 0, in: false, sx: 0, sy: 0 }, mInf = 0, holding = false, charge = 0, creep = 0, charged = false;
      let ripples = [{ start: 0, strength: 1 }], releaseAt = -9, spinV = 0, spinS = 0, light = 0, said = '', ghost = { t: 0, ph: 'wander' };
      const U = () => Math.hypot(K.w, K.h) / 2;
      const toUnits = (px, py) => [(px - K.w / 2) / U(), (py - K.h / 2) / U()];
      const local = (e) => { const r = K.c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
      K.c.addEventListener('pointermove', (e) => { const [x, y] = local(e); mouse.x = x; mouse.y = y; if (!mouse.in) { mouse.sx = x; mouse.sy = y; } mouse.in = true; });
      K.c.addEventListener('pointerleave', () => { mouse.in = false; holding = false; charged = false; });
      K.c.addEventListener('pointerdown', (e) => { K.c.setPointerCapture(e.pointerId); holding = true; charged = false; });
      const release = () => {
        if (!holding) return; holding = false;
        if (charged) { ripples.push({ start: T, strength: 0.7 + 0.6 * creep }); releaseAt = T; if (ripples.length > 16) ripples.shift(); }
        charged = false;
      };
      K.c.addEventListener('pointerup', release); K.c.addEventListener('pointercancel', release);
      K.c.addEventListener('wheel', (e) => {
        const next = clamp(P.light + e.deltaY / 1600, 0, 1.3);
        if (next === P.light) return; // hand the scroll back to the page at either end
        e.preventDefault(); P.light = next; api.set('light', Math.round(next * 100) / 100); spinV += e.deltaY * 0.02;
      }, { passive: false });

      const L = loop((dt) => {
        T += dt; paintAtlas();
        const w = K.w, h = K.h, u = U();
        // the ghost: wanders, sometimes holds until charged and lets go
        if (P.auto && idle.idle()) {
          ghost.t += dt;
          const gx = w / 2 + Math.cos(T * 0.5) * w * 0.28, gy = h / 2 + Math.sin(T * 0.7) * h * 0.24;
          mouse.x = gx; mouse.y = gy; mouse.in = true;
          if (ghost.ph === 'wander' && ghost.t > 3.5) { ghost = { t: 0, ph: 'hold' }; holding = true; charged = false; }
          else if (ghost.ph === 'hold' && ghost.t > 1.4) { release(); ghost = { t: 0, ph: 'wander' }; }
        } else if (ghost.ph === 'hold') { holding = false; ghost = { t: 0, ph: 'wander' }; }
        mInf = ease(mInf, mouse.in ? 1 : 0, 6, dt);
        mouse.sx = ease(mouse.sx, mouse.x, 14, dt); mouse.sy = ease(mouse.sy, mouse.y, 14, dt);
        // charge: fast tension and a slow creep inwards; full tension earns the release
        if (holding) { charge = Math.min(1, charge + dt / 0.9); creep = 1 - (1 - creep) * Math.exp(-dt / 4); if (charge >= 1) charged = true; }
        else { charge *= Math.exp(-10 * dt); creep *= Math.exp(-10 * dt); }
        ripples = ripples.filter((r) => T - r.start < 1.8);
        const relAge = T - releaseAt, relR = relAge >= 0 && relAge < 1.8 ? 1.6 * ss(0, 1, relAge / 1.8) + 0.425 : Infinity;
        spinV *= Math.exp(-5 * dt); spinS = ease(spinS, Math.min(40, Math.abs(spinV)), 4, dt);
        light = ease(light, P.light, 6, dt);
        RINGS.forEach((R) => {
          if (holding) { R.charge = ease(R.charge, charge, 14, dt); R.gather = ease(R.gather, ss(0, 1, charge) * creep, 14, dt); }
          else if (relR >= R.radius) { R.charge *= Math.exp(-10 * dt); R.gather *= Math.exp(-10 * dt); } // drains once the wave has passed it
          R.freeze -= ss(0, 1, R.charge) * R.speed * dt; // holding stalls the ring
          let push = 0;
          for (const rp of ripples) {
            const a = (T - rp.start) / 1.8, wr = 1.6 * ss(0, 1, a);
            push = Math.max(push, (1 - ss(0, 0.425, Math.abs(R.radius - wr))) * ss(0, 0.22, a) * (1 - ss(0.78, 1, a)) * rp.strength);
          }
          R.kick += (0.55 * push * Math.sign(R.speed) + R.speed * spinS * 0.02) * dt;
          R.kickS = ease(R.kickS, R.kick, 3, dt);
        });
        // draw
        ctx.fillStyle = NIGHT; ctx.fillRect(0, 0, w, h);
        if (light > 0.005) { // the light: a disc of paper with a line of type in it
          const lr = light * u;
          ctx.save(); ctx.fillStyle = PAPER; ctx.beginPath(); ctx.arc(w / 2, h / 2, lr, 0, TAU); ctx.fill(); ctx.clip();
          ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `400 ${Math.min(w * 0.075, 30)}px ${FONT}`;
          ctx.fillText('Made once.', w / 2, h / 2 - Math.min(w * 0.045, 18)); ctx.fillText('Kept forever.', w / 2, h / 2 + Math.min(w * 0.045, 18));
          ctx.restore();
        }
        const [mx, my] = toUnits(mouse.sx, mouse.sy), hr = P.hover, tick = Math.floor(T * 9), scale = u / 1;
        const rInf = (rad) => { let v = 0; for (const rp of ripples) { const a = (T - rp.start) / 1.8; v = Math.max(v, (1 - ss(0, 0.425, Math.abs(rad - ss(0, 1, a) * 1.6))) * ss(0, 0.22, a) * (1 - ss(0.78, 1, a))); } return v; };
        const ringInf = RINGS.map((R) => rInf(R.radius));
        for (const g of glyphs) {
          const R = RINGS[g.ring], rip = ringInf[g.ring];
          const rad = R.radius * (1 - R.gather * 0.12) + rip * 0.045;
          const th = g.th + T * R.speed + R.off + R.freeze + R.kickS;
          const c = Math.cos(th), sn = Math.sin(th), px = c * rad, py = sn * rad;
          const md = Math.hypot(px - mx, py - my), hov = (1 - ss(0, hr, md)) * mInf;
          const lightReach = light > 0 ? 1 - ss(light, light * 1.45 + 1e-5, rad) : 0;
          const fade = light > 0 ? ss(light, light * 1.1 + 1e-5, rad) : 1;
          if (fade <= 0.01) continue;
          let dot = g.thr < Math.max(hov * 2.5, rip, lightReach);
          if (!dot && R.charge > 0) dot = hash(g.seed * 91.7 + tick * 7.31) < R.charge * 0.15;
          const size = (dot ? 0.0075 : g.size) * (1 + rip * 0.5) * scale;
          let x = w / 2 + px * scale, y = h / 2 + py * scale;
          if (g.shake < 0.18 && R.charge > 0) { x += Math.sin(T * (38 + g.shake * 80)) * R.charge * 1.6; y += Math.cos(T * (34 + g.shake * 90)) * R.charge * 1.6; }
          ctx.globalAlpha = fade * (0.55 + 0.45 * Math.min(1, rad * 1.6));
          ctx.setTransform(-sn * K.dpr, c * K.dpr, -c * K.dpr, -sn * K.dpr, x * K.dpr, y * K.dpr);
          ctx.drawImage(atlas, (dot ? DOT : g.idx) * CELL, 0, CELL, CELL, -size / 2, -size / 2, size, size);
        }
        ctx.setTransform(K.dpr, 0, 0, K.dpr, 0, 0); ctx.globalAlpha = 1;
        if (mouse.in) cursorTag(ctx, mouse.sx, mouse.sy, charged ? 'RELEASE' : holding ? 'KEEP HOLDING' : 'CLICK & HOLD', mInf);
        const state = charged ? 'charged · let go' : holding ? `charging ${Math.round(charge * 100)}%` : ripples.length ? 'wave running' : 'turning';
        const say = `${state}|${Math.round(light * 10)}`;
        if (say !== said) { said = say; api.read({ vortex: state, letters: String(glyphs.length), light: light > 0.02 ? `${Math.round(light * 100)}%` : 'closed' }); }
      });
      K.dpr = Math.min(2, window.devicePixelRatio || 1); K.onresize = () => (K.dpr = Math.min(2, window.devicePixelRatio || 1));
      return {
        start() { idle.poke(); T = 0; ripples = [{ start: 0, strength: 1 }]; L.start(); },
        stop() { L.stop(); },
        update() { idle.poke(); said = ''; },
        act(k) { idle.poke(); if (k === 'pulse') { ripples.push({ start: T, strength: 1 }); releaseAt = T; } },
      };
    },
  });

  /* ── 2 · Glyph seam ── */
  const SEAM_SETS = { Density: ' .:-=+*#%@', Letters: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', Binary: '01', Marks: '/\\|_-+<>' };
  add({
    section: SEC,
    name: 'Glyph seam',
    desc: 'Two sections meet along a seam made of characters instead of a straight edge. Scroll or drag and the dark section eats into the light one column by column, each cell turning from a faint mark to a dense glyph to solid ink, while a few cells keep flickering.',
    stack: 'Canvas 2D · text-mode cells',
    thought: [
      ['Idea', 'Most section breaks are a hard line or a fade. A site built from type can break in type: the boundary becomes a band of characters getting denser, like ink soaking into paper.'],
      ['How', 'The stage is a grid of monospaced cells. Every column has its own height offset from smoothed noise, so the edge is ragged but stable. A cell’s depth past the seam picks what it shows: blank paper, then marks of rising density from the glyph set, then solid ink with a pale glyph knocked out, then plain ink.'],
      ['Detail', 'Only cells whose state changes are worth re-rolling, but twelve random cells near the edge re-pick their glyph every 120ms, so the seam stays alive while you are not scrolling. Text on the dark side is clipped to the ink, so the headline is printed on the cells, not floating over them.'],
    ],
    controls: [
      { type: 'range', key: 'p', label: 'Seam', min: 0, max: 1, step: 0.01, value: 0.42, hint: 'The same as scrolling over it.' },
      { type: 'choice', key: 'set', label: 'Glyphs', options: Object.keys(SEAM_SETS), value: 'Density' },
      { type: 'range', key: 'band', label: 'Band depth', min: 2, max: 14, step: 1, value: 7, unit: ' rows' },
      { type: 'toggle', key: 'flicker', label: 'Flicker', value: true },
      { type: 'toggle', key: 'auto', label: 'Move on its own', value: true },
    ],
    build(s, P, api) {
      const K = IX.canvas(s), ctx = K.ctx;
      K.c.style.touchAction = 'none'; K.c.style.cursor = 'ns-resize';
      const idle = idler(s, 3000);
      const ink = document.createElement('canvas'), ix = ink.getContext('2d');
      let p = P.p, T = 0, phase = 0, said = '', pick = new Uint8Array(0), cols = 0, rows = 0, cw = 7.7, chh = 14, flickT = 0;
      const colNoise = (c) => { // smooth noise per column: a few octaves of interpolated hashes
        let v = 0, amp = 1, f = 0.08;
        for (let o = 0; o < 3; o++) { const x = c * f, i = Math.floor(x), t = x - i, a = hash(i * 17.3 + o * 91), b = hash((i + 1) * 17.3 + o * 91); v += (a + (b - a) * t * t * (3 - 2 * t)) * amp; amp *= 0.5; f *= 2.3; }
        return v / 1.75;
      };
      const layout = () => {
        cols = Math.max(8, Math.round(K.w / cw)); rows = Math.ceil(K.h / chh) + 1;
        pick = new Uint8Array(cols * rows); for (let i = 0; i < pick.length; i++) pick[i] = (hash(i * 3.1) * 255) | 0;
        const d = Math.min(2, window.devicePixelRatio || 1); ink.width = Math.round(K.w * d); ink.height = Math.round(K.h * d); ix.setTransform(d, 0, 0, d, 0, 0);
      };
      K.onresize = layout; layout();
      K.c.addEventListener('wheel', (e) => {
        const n = clamp(P.p + e.deltaY / 1500, 0, 1); if (n === P.p) return;
        e.preventDefault(); P.p = n; api.set('p', Math.round(n * 100) / 100);
      }, { passive: false });
      let drag = null;
      K.c.addEventListener('pointerdown', (e) => { drag = { y: e.clientY, p: P.p }; K.c.setPointerCapture(e.pointerId); });
      K.c.addEventListener('pointermove', (e) => { if (!drag) return; P.p = clamp(drag.p + (drag.y - e.clientY) / K.h, 0, 1); api.set('p', Math.round(P.p * 100) / 100); });
      K.c.addEventListener('pointerup', () => (drag = null));
      const L = loop((dt) => {
        T += dt;
        if (P.auto && idle.idle() && !drag) { phase += dt * 0.32; P.p = 0.5 + Math.sin(phase) * 0.42; if (Math.round(T * 4) % 2) api.set('p', Math.round(P.p * 100) / 100); }
        p = ease(p, P.p, 7, dt);
        const set = SEAM_SETS[P.set] || SEAM_SETS.Density, band = P.band, w = K.w, h = K.h;
        // twelve cells near the edge re-roll every 120ms
        flickT += dt;
        if (P.flicker && flickT > 0.12) { flickT = 0; for (let k = 0; k < 12; k++) { const c = (Math.random() * cols) | 0, r = (Math.random() * rows) | 0; pick[r * cols + c] = (pick[r * cols + c] + 1 + Math.random() * 40) % 251; } }
        // the light page underneath
        ctx.fillStyle = PAPER; ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = INK; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
        ctx.font = `400 ${Math.min(w * 0.085, 34)}px ${FONT}`; ctx.fillText('Read by day.', w * 0.07, h * 0.2);
        ctx.font = `400 ${Math.min(w * 0.03, 12)}px ${FONT}`; ctx.fillStyle = MUTED;
        ctx.fillText('A light section, set in plain paper and ink.', w * 0.07, h * 0.2 + 22);
        // the ink layer: cells past the seam
        ix.clearRect(0, 0, w, h);
        const seamRow = lerp(rows + band, -band * 1.5, p);
        ix.font = `500 10.4px ${MONO}`; ix.textAlign = 'center'; ix.textBaseline = 'middle';
        let edgeCells = 0;
        for (let c = 0; c < cols; c++) {
          const x0 = Math.floor(c * cw), cwi = Math.floor((c + 1) * cw) - x0, edge = seamRow + (colNoise(c) - 0.5) * band * 2.2;
          let solidFrom = rows;
          for (let r = 0; r < rows; r++) {
            const depth = r - edge; // < 0 paper, 0..band marks, band..band*1.6 knocked-out glyphs, beyond solid
            if (depth < 0) continue;
            if (depth > band * 1.6) { solidFrom = r; break; }
            const y0 = r * chh, k = pick[r * cols + c];
            if (depth < band) {
              const lvl = depth / band, gi = set === SEAM_SETS.Density ? Math.max(1, Math.min(set.length - 1, Math.round(lvl * (set.length - 1)))) : k % set.length;
              if (set !== SEAM_SETS.Density && hash(k + c) > 0.25 + lvl * 0.75) continue;
              ix.globalAlpha = set === SEAM_SETS.Density ? 1 : 0.4 + lvl * 0.6; ix.fillStyle = NIGHT; ix.fillText(set[gi], x0 + cw / 2, y0 + chh * 0.58); edgeCells++;
            } else {
              ix.globalAlpha = 1; ix.fillStyle = NIGHT; ix.fillRect(x0, y0, cwi, chh);
              ix.globalCompositeOperation = 'destination-out'; ix.globalAlpha = 0.85 - (depth - band) / (band * 0.6) * 0.6;
              ix.fillText(set[(k % (set.length - 1)) + 1] || '#', x0 + cw / 2, y0 + chh * 0.58); ix.globalCompositeOperation = 'source-over'; edgeCells++;
            }
          }
          if (solidFrom < rows) { ix.globalAlpha = 1; ix.fillStyle = NIGHT; ix.fillRect(x0, solidFrom * chh, cwi, h - solidFrom * chh + 1); }
        }
        // the dark section's type, printed only on the ink
        ix.globalAlpha = 1; ix.globalCompositeOperation = 'source-atop'; ix.fillStyle = '#F2EFE8'; ix.textAlign = 'left'; ix.textBaseline = 'alphabetic';
        ix.font = `400 ${Math.min(w * 0.085, 34)}px ${FONT}`; ix.fillText('Built by night.', w * 0.07, h * 0.78);
        ix.font = `400 ${Math.min(w * 0.03, 12)}px ${FONT}`; ix.fillStyle = '#9a968c'; ix.fillText('The dark section arrives one column at a time.', w * 0.07, h * 0.78 + 22);
        ix.globalCompositeOperation = 'source-over';
        ctx.drawImage(ink, 0, 0, w, h);
        const say = `${Math.round(p * 100)}|${P.set}`;
        if (say !== said) { said = say; api.read({ seam: `${Math.round(p * 100)}%`, grid: `${cols} × ${rows} cells`, glyphs: P.set, 'edge cells': String(edgeCells) }); }
      });
      return {
        start() { idle.poke(); L.start(); },
        stop() { L.stop(); },
        update(k) { said = ''; if (k === 'p') idle.poke(); },
      };
    },
  });

  /* ── 3 · Hours receipt ── */
  const RC_DAYS = [
    ['Day 01', [['Cookie banner legal will sign', 3], ['404 and error pages', 2], ['Favicons, every size', 1], ['Spam filter on the contact form', 2]]],
    ['Day 02', [['Password reset emails', 3], ['Image crops for every ratio', 3], ['Staging behind a password', 2]]],
    ['Day 03', [['Sitemap, robots, canonicals', 2], ['Share images per page', 3], ['Analytics events, again', 2], ['Redirects from the old site', 1]]],
    ['Day 04', [['Dates and money per locale', 3], ['Dark mode nobody asked for', 2], ['Print styles', 1], ['Accessibility pass', 2]]],
    ['Day 05', [['Preview for the editors', 4], ['The “tiny” last-minute change', 4]]],
  ];
  add({
    section: SEC,
    name: 'Hours receipt',
    desc: 'A big number counts the hours a build loses to the small stuff, while a receipt prints the line items one by one: five days of jobs nobody puts in a quote. Scroll or drag to print, and the current line is inverted like a till’s cursor.',
    stack: 'DOM · scroll-scrubbed counter',
    thought: [
      ['Idea', 'Saying “this saves you time” is forgettable. Itemising the time, line by line, in the format everyone associates with money changing hands, makes the cost feel like a bill you already paid.'],
      ['How', 'Scroll progress picks how many of the seventeen lines have printed. Each line slides open from zero height, the newest is shown inverted, and the receipt is anchored at the bottom, so it grows upwards and older lines roll off the top like paper feeding out. The total eases towards the sum of the printed hours and counts in whole numbers.'],
      ['Detail', 'Day headers only appear with their first line, the hours are right-aligned in a monospaced face so the column reads like a till roll, and the tag under the number converts the hours into full working days as they add up.'],
    ],
    controls: [
      { type: 'range', key: 'p', label: 'Printed', min: 0, max: 1, step: 0.01, value: 0, hint: 'The same as scrolling over the card.' },
      { type: 'button', key: 'again', label: 'Print again' },
      { type: 'toggle', key: 'auto', label: 'Print on its own', value: true },
    ],
    build(s, P, api) {
      const lines = []; RC_DAYS.forEach(([d, items], di) => items.forEach(([t, h], k) => lines.push({ d, di, first: k === 0, t, h })));
      s.innerHTML = `<div class="rc"><div class="rc-l"><h4>The small stuff<br>eats the week.</h4><p>The part nobody quotes for and everybody rebuilds.</p>
        <div class="rc-num"><span class="big"></span><span class="lbl">HOURS LOST PER BUILD <i class="tag"></i></span></div></div>
        <div class="rc-r"><div class="rc-paper"><div class="rc-head"><span>ESTIMATE</span><span>NEVER QUOTED</span></div><div class="rc-list">${lines.map((l, i) => `${l.first ? `<div class="rc-day" data-i="${i}"><span>${l.d.toUpperCase()}</span><span>~8 HRS</span></div>` : ''}<div class="rc-line" data-i="${i}"><span>${l.t.toUpperCase()}</span><span>-${l.h}</span></div>`).join('')}</div></div><div class="rc-slot"><i></i></div></div></div>`;
      const root = s.firstChild, big = root.querySelector('.big'), tag = root.querySelector('.tag'), slot = root.querySelector('.rc-slot i'), paper = root.querySelector('.rc-paper');
      const rows = [...root.querySelectorAll('.rc-line')], days = [...root.querySelectorAll('.rc-day')];
      const idle = idler(s, 3000);
      let shown = -1, total = 0, tear = 0, said = '', autoT = 0;
      s.addEventListener('wheel', (e) => { const n = clamp(P.p + e.deltaY / 1800, 0, 1); if (n === P.p) return; e.preventDefault(); P.p = n; api.set('p', Math.round(n * 100) / 100); }, { passive: false });
      let drag = null;
      s.addEventListener('pointerdown', (e) => { drag = { y: e.clientY, p: P.p }; });
      window.addEventListener('pointermove', (e) => { if (drag) { P.p = clamp(drag.p + (drag.y - e.clientY) / (s.clientHeight * 1.2), 0, 1); api.set('p', Math.round(P.p * 100) / 100); } });
      window.addEventListener('pointerup', () => (drag = null));
      const L = loop((dt) => {
        if (P.auto && idle.idle() && !drag) {
          autoT += dt;
          if (P.p < 1) { P.p = Math.min(1, P.p + dt * 0.075); if (autoT > 0.3) { autoT = 0; api.set('p', Math.round(P.p * 100) / 100); } }
          else if (autoT > 2.6) { tear = 1; autoT = 0; }
        }
        if (tear > 0) { tear += dt * 2.2; paper.style.transform = `translateY(${(tear - 1) * 120}%)`; paper.style.opacity = String(Math.max(0, 2 - tear)); if (tear > 2) { tear = 0; P.p = 0; api.set('p', 0); paper.style.transform = ''; paper.style.opacity = ''; } }
        const n = Math.round(P.p * lines.length);
        if (n !== shown) {
          shown = n;
          rows.forEach((r, i) => { r.classList.toggle('on', i < n); r.classList.toggle('cur', i === n - 1); });
          days.forEach((d) => d.classList.toggle('on', +d.dataset.i < n));
        }
        const want = lines.slice(0, n).reduce((a, l) => a + l.h, 0);
        total = ease(total, want, 5, dt);
        big.textContent = '~' + String(Math.round(total)).padStart(2, '0');
        const fd = Math.floor(Math.round(total) / 8); tag.textContent = fd < 1 ? '<1 DAY' : fd === 1 ? '1 DAY' : `${fd} DAYS`;
        slot.style.left = `${(n / lines.length) * 100}%`;
        const say = `${n}|${Math.round(total)}`;
        if (say !== said) { said = say; api.read({ printed: `${n} of ${lines.length} lines`, hours: String(Math.round(total)), current: n ? lines[n - 1].t : '—' }); }
      });
      return {
        start() { shown = -1; L.start(); },
        stop() { L.stop(); },
        update() { idle.poke(); said = ''; },
        act() { idle.poke(); tear = 1; },
      };
    },
  });
  css(`
  .rc{position:absolute;inset:0;background:${PAPER};display:grid;grid-template-columns:46% 54%;padding:7% 5% 6% 6%;gap:4%;font-family:${FONT};color:${INK};overflow:hidden;user-select:none;touch-action:none;cursor:ns-resize}
  .rc-l{display:flex;flex-direction:column;min-width:0}
  .rc-l h4{margin:0;font-weight:400;font-size:clamp(15px,5.2cqw,24px);line-height:1.05;letter-spacing:-.02em}
  .rc{container-type:inline-size}
  .rc-l p{margin:6px 0 0;font-size:10px;color:${MUTED};line-height:1.35;max-width:22ch}
  .rc-num{margin-top:auto}
  .rc-num .big{display:block;font-size:clamp(44px,19cqw,92px);line-height:.85;letter-spacing:-.05em;font-variant-numeric:tabular-nums}
  .rc-num .lbl{display:flex;align-items:center;gap:6px;font:500 8.5px ${MONO};letter-spacing:.04em;margin-top:8px;white-space:nowrap}
  .rc-num .tag{font-style:normal;background:${LINE};padding:1px 4px}
  .rc-r{display:flex;flex-direction:column;justify-content:flex-end;min-width:0;position:relative}
  .rc-paper{border:1px dashed #b9b4aa;border-bottom:0;padding:6px 8px 4px;font:500 8px ${MONO};letter-spacing:.02em;display:flex;flex-direction:column;max-height:92%;background:${PAPER}}
  .rc-head{display:flex;justify-content:space-between;padding:4px 0 8px;border-bottom:1px dashed #b9b4aa;margin-bottom:4px}
  .rc-list{display:flex;flex-direction:column;justify-content:flex-end;overflow:hidden;min-height:0}
  .rc-line,.rc-day{display:flex;justify-content:space-between;gap:6px;max-height:0;opacity:0;overflow:hidden;transition:max-height .35s cubic-bezier(.25,1,.5,1),opacity .25s,background .2s,color .2s;white-space:nowrap}
  .rc-line span:first-child,.rc-day span:first-child{overflow:hidden;text-overflow:ellipsis}
  .rc-day{color:${MUTED};margin-top:0}
  .rc-day.on{max-height:20px;opacity:1;padding-top:6px}
  .rc-line.on{max-height:13px;opacity:1;padding:1px 2px}
  .rc-line.cur{background:${INK};color:${PAPER}}
  .rc-slot{position:relative;height:3px;border-top:1px solid ${INK};margin-top:0}
  .rc-slot i{position:absolute;top:-3px;width:12px;height:5px;margin-left:-6px;background:${INK};transition:left .35s cubic-bezier(.25,1,.5,1)}
  `);

  /* ── 4 · Phrase sculpture ── */
  const PS_PHRASE = 'ONE SOURCE · MANY PAGES · NO DRIFT · ';
  const PS_SHAPES = ['Torus', 'Box', 'Twist'];
  add({
    section: SEC,
    name: 'Phrase sculpture',
    desc: 'A 3D shape turning in the dark, written entirely in a repeating phrase: every character is a pixel, and its brightness is the light falling on the shape at that spot. Drag to turn it, hover to scramble the letters under the cursor, click to send a ripple of noise through it.',
    stack: 'Canvas 2D · ray-marched text mode',
    thought: [
      ['Idea', 'A product line repeated a thousand times is wallpaper; the same line shaped into an object is a sculpture. You read the words and see the form at the same time, so the message is the material.'],
      ['How', 'The stage is a grid of character cells. For each cell a ray is marched into a signed distance field (a torus, a rounded box or a twisted column), and where it hits, the surface normal gives a brightness from a light up and to the left. That brightness becomes the opacity of the phrase character in that cell; the phrase runs along each row and shifts a few places per row, so the words never stack into columns.'],
      ['Detail', 'Rays first test a bounding sphere, so empty cells cost almost nothing, and the empty background twinkles with a sparse field of faint marks. Cells under the cursor show random glyphs in accent red, re-rolled on a fast tick, and a click sends a ring of scrambled cells outwards while kicking the spin.'],
    ],
    controls: [
      { type: 'choice', key: 'shape', label: 'Shape', options: PS_SHAPES, value: 'Torus' },
      { type: 'range', key: 'spin', label: 'Spin', min: 0, max: 1.5, step: 0.05, value: 0.5 },
      { type: 'range', key: 'cell', label: 'Cell size', min: 6, max: 12, step: 1, value: 8, unit: 'px' },
      { type: 'toggle', key: 'twinkle', label: 'Background twinkle', value: true },
    ],
    build(s, P, api) {
      const K = IX.canvas(s), ctx = K.ctx;
      K.c.style.touchAction = 'none'; K.c.style.cursor = 'grab';
      const idle = idler(s, 3000);
      let ax = 0.95, ay = 0, vx = 0, vy = 0, T = 0, mouse = { x: -999, y: -999, in: false }, drag = null, rings = [], said = '', hits = 0;
      const SCR = '#$%&*+=?@ABCDEFGHJKMNPRSTUVWXYZ0123456789';
      const sdf = (x, y, z) => {
        if (P.shape === 'Box') { const qx = Math.abs(x) - 0.62, qy = Math.abs(y) - 0.62, qz = Math.abs(z) - 0.62; return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - 0.14; }
        if (P.shape === 'Twist') { const a = y * 1.6, c = Math.cos(a), sn = Math.sin(a), tx = c * x - sn * z, tz = sn * x + c * z; const qx = Math.abs(tx) - 0.42, qy = Math.abs(y) - 0.95, qz = Math.abs(tz) - 0.42; return (Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - 0.06) * 0.6; }
        const q = Math.hypot(x, z) - 0.82; return Math.hypot(q, y) - 0.36;
      };
      const local = (e) => { const r = K.c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
      K.c.addEventListener('pointerdown', (e) => { const [x, y] = local(e); drag = { x, y, lx: x, ly: y, t: performance.now(), moved: 0 }; K.c.setPointerCapture(e.pointerId); K.c.style.cursor = 'grabbing'; });
      K.c.addEventListener('pointermove', (e) => {
        const [x, y] = local(e); mouse = { x, y, in: true };
        if (drag) { const dx = x - drag.lx, dy = y - drag.ly; drag.moved += Math.abs(dx) + Math.abs(dy); ay += dx * 0.012; ax += dy * 0.012; vy = dx * 0.6; vx = dy * 0.6; drag.lx = x; drag.ly = y; }
      });
      K.c.addEventListener('pointerup', () => { if (drag && drag.moved < 6) { rings.push({ x: drag.x, y: drag.y, t: 0 }); vy += 4; } drag = null; K.c.style.cursor = 'grab'; });
      K.c.addEventListener('pointerleave', () => (mouse.in = false));
      const L = loop((dt) => {
        T += dt;
        if (!drag) { ay += (P.spin * 0.6 + vy * 0.012) * dt; ax += vx * 0.012 * dt; vx *= Math.exp(-2 * dt); vy *= Math.exp(-2 * dt); ax = ease(ax, 0.95 + Math.sin(T * 0.3) * 0.3, 0.4, dt); }
        if (P.auto !== false && idle.idle() && Math.floor(T / 4.5) !== Math.floor((T - dt) / 4.5)) rings.push({ x: K.w * (0.3 + Math.random() * 0.4), y: K.h * (0.3 + Math.random() * 0.4), t: 0 });
        rings.forEach((r) => (r.t += dt)); rings = rings.filter((r) => r.t < 1.6);
        const w = K.w, h = K.h, cw = P.cell, ch = cw * 1.6, cols = Math.floor(w / cw), rows = Math.floor(h / ch);
        const ox = (w - cols * cw) / 2, oy = (h - rows * ch) / 2;
        ctx.fillStyle = NIGHT; ctx.fillRect(0, 0, w, h);
        ctx.font = `500 ${ch * 0.78}px ${MONO}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const cx = Math.cos(ax), sx = Math.sin(ax), cy = Math.cos(ay), sy = Math.sin(ay);
        // rotate a vector by the inverse of the object's rotation (y then x)
        const rot = (x, y, z) => { const x1 = cy * x + sy * z, z1 = -sy * x + cy * z; return [x1, cx * y - sx * z1, sx * y + cx * z1]; };
        const ro = rot(0, 0, -3.4), lx = -0.5, ly = 0.65, lz = -0.6, ll = Math.hypot(lx, ly, lz);
        const tick = Math.floor(T * 14), plen = PS_PHRASE.length;
        hits = 0;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const px = ox + (c + 0.5) * cw, py = oy + (r + 0.5) * ch;
            const u = (px - w / 2) / (h / 2), v = -(py - h / 2) / (h / 2);
            let dx = u * 0.42, dy = v * 0.42, dz = 1; const dl = Math.hypot(dx, dy, dz); dx /= dl; dy /= dl; dz /= dl;
            const rd = rot(dx, dy, dz);
            // bounding sphere of radius 1.35
            const b = ro[0] * rd[0] + ro[1] * rd[1] + ro[2] * rd[2], cc = ro[0] * ro[0] + ro[1] * ro[1] + ro[2] * ro[2] - 1.82, disc = b * b - cc;
            let bright = -1;
            if (disc > 0) {
              let t = -b - Math.sqrt(disc), tEnd = -b + Math.sqrt(disc);
              for (let k = 0; k < 40 && t < tEnd; k++) {
                const x = ro[0] + rd[0] * t, y = ro[1] + rd[1] * t, z = ro[2] + rd[2] * t, d = sdf(x, y, z);
                if (d < 0.004) {
                  const e = 0.004, nx = sdf(x + e, y, z) - sdf(x - e, y, z), ny = sdf(x, y + e, z) - sdf(x, y - e, z), nz = sdf(x, y, z + e) - sdf(x, y, z - e), nl = Math.hypot(nx, ny, nz) || 1;
                  // light and view live in camera space: bring the normal back from object space
                  const n0 = nx / nl, n1 = ny / nl, n2 = nz / nl;
                  const y1 = cx * n1 + sx * n2, z1 = -sx * n1 + cx * n2, wx = cy * n0 - sy * z1, wz = sy * n0 + cy * z1, wy = y1;
                  const lam = Math.max(0, (wx * lx + wy * ly + wz * lz) / ll), rim = Math.pow(1 - Math.abs(wz), 3);
                  bright = Math.min(1, 0.04 + lam * 1.0 + rim * 0.3); break;
                }
                t += d;
              }
            }
            // scramble near the cursor and along click rings
            let scr = 0;
            if (mouse.in) { const md = Math.hypot(px - mouse.x, py - mouse.y); if (md < 34) scr = 1 - md / 34; }
            for (const rg of rings) { const rr = rg.t * Math.max(w, h) * 0.7, dd = Math.abs(Math.hypot(px - rg.x, py - rg.y) - rr); if (dd < 16) scr = Math.max(scr, (1 - dd / 16) * (1 - rg.t / 1.6)); }
            const hsh = hash(r * 131 + c * 7.3);
            if (bright >= 0) {
              hits++;
              if (scr > 0 && hash(hsh * 99 + tick) < scr + 0.2) { ctx.fillStyle = ACCENT; ctx.globalAlpha = 0.5 + bright * 0.5; ctx.fillText(SCR[(hash(hsh + tick) * SCR.length) | 0], px, py); continue; }
              const chr = PS_PHRASE[(c + r * 7) % plen]; if (chr === ' ') continue;
              ctx.fillStyle = '#EDEAE3'; ctx.globalAlpha = 0.07 + Math.pow(bright, 1.4) * 0.93; ctx.fillText(chr, px, py);
            } else if (P.twinkle && hsh < 0.16) {
              const tw = 0.5 + 0.5 * Math.sin(T * (1 + hsh * 6) + hsh * 40);
              ctx.fillStyle = scr > 0.2 ? ACCENT : '#EDEAE3'; ctx.globalAlpha = scr > 0.2 ? 0.6 : 0.05 + tw * 0.1; ctx.fillText('·:+*'[(hsh * 400 | 0) % 4], px, py);
            }
          }
        }
        ctx.globalAlpha = 1;
        if (mouse.in && !drag) cursorTag(ctx, mouse.x, mouse.y, 'CLICK');
        const say = `${P.shape}|${Math.round(hits / 20)}`;
        if (say !== said) { said = say; api.read({ shape: P.shape, grid: `${cols} × ${rows}`, 'lit cells': String(hits), phrase: PS_PHRASE.trim() }); }
      });
      return { start() { idle.poke(); L.start(); }, stop() { L.stop(); }, update() { said = ''; } };
    },
  });

  /* ── 5 · ASCII picture ── */
  const AP_PICS = ['Lighthouse', 'Portrait', 'Peaks'];
  const AP_TAGS = { Lighthouse: 'HARBOUR LIGHT · STUDY 01', Portrait: 'SIDE LIGHT · STUDY 02', Peaks: 'LAST SUN · STUDY 03' };
  add({
    section: SEC,
    name: 'ASCII picture',
    desc: 'A small animated picture rendered as characters, from dots in the shadows to dense marks in the light. Hover to look through a lens at the real picture underneath, with a credit tag following the cursor. Click to decode it again from noise.',
    stack: 'Canvas 2D · luminance to glyph ramp',
    thought: [
      ['Idea', 'Showing client work as plain screenshots makes a portfolio look like everyone else’s. Converting every picture into the same character texture makes a gallery feel like one piece, and the lens lets visitors check the real thing without breaking the style.'],
      ['How', 'The picture is drawn live into a tiny canvas the size of the character grid, so one pixel is one cell, and its brightness picks a character from a ramp running from a dot to an at sign. The lens is just the full picture drawn again, clipped to a circle around the cursor, with its radius easing in and out.'],
      ['Detail', 'The pictures move (a lighthouse beam turns, a light circles a head, the sun sinks behind peaks), so the characters shimmer as the light moves across them. A decode gives each cell its own random delay, and until then it shows a random glyph, so the image resolves out of noise.'],
    ],
    controls: [
      { type: 'choice', key: 'pic', label: 'Picture', options: AP_PICS, value: 'Lighthouse' },
      { type: 'range', key: 'cols', label: 'Columns', min: 36, max: 120, step: 2, value: 72 },
      { type: 'range', key: 'lens', label: 'Lens size', min: 0.1, max: 0.45, step: 0.01, value: 0.24 },
      { type: 'toggle', key: 'invert', label: 'Invert', value: false },
      { type: 'button', key: 'decode', label: 'Decode again' },
      { type: 'toggle', key: 'auto', label: 'Lens on its own', value: true },
    ],
    build(s, P, api) {
      const K = IX.canvas(s), ctx = K.ctx;
      const idle = idler(s, 3000);
      const big = document.createElement('canvas'), B = big.getContext('2d'), tiny = document.createElement('canvas'), Ty = tiny.getContext('2d', { willReadFrequently: true });
      let T = 0, mouse = { x: 0, y: 0, in: false }, lensR = 0, decodeT = 9, said = '', delays = null;
      function paint(g, w, h, t) { // the pictures, drawn from scratch every frame
        if (P.pic === 'Lighthouse') {
          const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#05070c'); sky.addColorStop(0.62, '#3a4a66'); sky.addColorStop(0.63, '#0c1018'); sky.addColorStop(1, '#202838');
          g.fillStyle = sky; g.fillRect(0, 0, w, h);
          g.fillStyle = '#f4efe0'; g.beginPath(); g.arc(w * 0.8, h * 0.2, h * 0.07, 0, TAU); g.fill();
          for (let i = 0; i < 9; i++) { g.fillStyle = `rgba(200,210,230,${0.08 + 0.05 * Math.sin(t * 2 + i)})`; g.fillRect(0, h * (0.66 + i * 0.038), w, 2 + i * 0.6); }
          const bx = w * 0.32, top = h * 0.3, a = Math.sin(t * 0.9) * 1.1; // the beam sweeps
          const beam = g.createRadialGradient(bx, top, 2, bx, top, w * 0.9); beam.addColorStop(0, 'rgba(255,240,200,.95)'); beam.addColorStop(1, 'rgba(255,240,200,0)');
          g.fillStyle = beam; g.beginPath(); g.moveTo(bx, top); g.lineTo(bx + Math.cos(a - 0.12) * w, top + Math.sin(a - 0.12) * w * 0.4); g.lineTo(bx + Math.cos(a + 0.12) * w, top + Math.sin(a + 0.12) * w * 0.4); g.fill();
          g.fillStyle = '#e8e2d4'; g.beginPath(); g.moveTo(bx - w * 0.03, top); g.lineTo(bx + w * 0.03, top); g.lineTo(bx + w * 0.05, h * 0.66); g.lineTo(bx - w * 0.05, h * 0.66); g.fill();
          g.fillStyle = '#1a1e26'; [0.42, 0.54].forEach((f) => g.fillRect(bx - w * 0.06, h * f, w * 0.12, h * 0.035));
          g.fillStyle = '#fff6d8'; g.fillRect(bx - w * 0.025, top - h * 0.04, w * 0.05, h * 0.04);
        } else if (P.pic === 'Portrait') {
          g.fillStyle = '#0d0d10'; g.fillRect(0, 0, w, h);
          const lx = Math.cos(t * 0.6) * w * 0.5, ly = -h * 0.2;
          const head = (cx, cy, r) => { const gr = g.createRadialGradient(cx + lx * 0.4, cy + ly * 0.4, r * 0.1, cx, cy, r * 1.15); gr.addColorStop(0, '#f2e6d8'); gr.addColorStop(0.55, '#8a7a6c'); gr.addColorStop(1, '#111'); return gr; };
          g.fillStyle = head(w * 0.5, h * 0.92, w * 0.42); g.beginPath(); g.ellipse(w * 0.5, h * 1.02, w * 0.4, h * 0.3, 0, 0, TAU); g.fill();
          g.fillStyle = head(w * 0.5, h * 0.7, w * 0.12); g.fillRect(w * 0.44, h * 0.55, w * 0.12, h * 0.2);
          g.fillStyle = head(w * 0.5, h * 0.42, h * 0.24); g.beginPath(); g.ellipse(w * 0.5, h * 0.42, h * 0.17, h * 0.22, 0, 0, TAU); g.fill();
        } else {
          const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#1b1726'); sky.addColorStop(0.7, '#b86a4a'); g.fillStyle = sky; g.fillRect(0, 0, w, h);
          const sy = h * (0.45 + 0.12 * (0.5 + 0.5 * Math.sin(t * 0.25)));
          g.fillStyle = '#ffe2b0'; g.beginPath(); g.arc(w * 0.62, sy, h * 0.09, 0, TAU); g.fill();
          [[0.55, '#5a4050', 0.6], [0.68, '#33263a', 1.1], [0.82, '#140f1a', 1.7]].forEach(([base, col, f], k) => {
            g.fillStyle = col; g.beginPath(); g.moveTo(0, h);
            for (let x = 0; x <= w; x += w / 40) g.lineTo(x, h * base - Math.abs(Math.sin(x / w * 5 * f + k * 2)) * h * 0.16 - Math.sin(x / w * 13 * f) * h * 0.02);
            g.lineTo(w, h); g.fill();
          });
        }
      }
      const decode = () => { decodeT = 0; delays = null; };
      const local = (e) => { const r = K.c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
      K.c.addEventListener('pointermove', (e) => { const [x, y] = local(e); mouse = { x, y, in: true }; });
      K.c.addEventListener('pointerleave', () => (mouse.in = false));
      K.c.addEventListener('click', decode);
      const L = loop((dt) => {
        T += dt; decodeT += dt;
        const w = K.w, h = K.h;
        if (P.auto && idle.idle()) { mouse = { x: w * (0.5 + Math.cos(T * 0.45) * 0.3), y: h * (0.5 + Math.sin(T * 0.6) * 0.25), in: true }; }
        const cols = P.cols, cw = w / cols, chh = cw / 0.56, rows = Math.max(4, Math.floor(h / chh));
        if (tiny.width !== cols || tiny.height !== rows) { tiny.width = cols; tiny.height = rows; delays = null; }
        if (!delays || delays.length !== cols * rows) { delays = new Float32Array(cols * rows); for (let i = 0; i < delays.length; i++) delays[i] = Math.random() * 0.9 + (i % cols) / cols * 0.5; }
        const d = Math.min(2, window.devicePixelRatio || 1);
        if (big.width !== Math.round(w * d)) { big.width = Math.round(w * d); big.height = Math.round(h * d); }
        B.setTransform(d, 0, 0, d, 0, 0); paint(B, w, h, T);
        Ty.drawImage(big, 0, 0, cols, rows);
        const px = Ty.getImageData(0, 0, cols, rows).data;
        ctx.fillStyle = NIGHT; ctx.fillRect(0, 0, w, h);
        ctx.font = `500 ${chh * 0.82}px ${MONO}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#E9E6DF';
        const oy = (h - rows * chh) / 2, tick = Math.floor(T * 16);
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
          const i = (r * cols + c) * 4, lum = (0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]) / 255;
          let ch;
          if (decodeT < delays[r * cols + c]) ch = RAMP[1 + ((hash(r * 31 + c + tick * 0.13) * (RAMP.length - 1)) | 0)];
          else { const st = Math.pow(sat((lum - 0.03) / 0.72), 0.8), v = P.invert ? 1 - st : st; ch = RAMP[Math.min(RAMP.length - 1, Math.floor(v * RAMP.length))]; }
          if (ch !== ' ') ctx.fillText(ch, (c + 0.5) * cw, oy + (r + 0.5) * chh);
        }
        // the lens: the real picture, clipped to a circle round the cursor
        lensR = ease(lensR, mouse.in ? P.lens * Math.min(w, h) : 0, 8, dt);
        if (lensR > 1) {
          ctx.save(); ctx.beginPath(); ctx.arc(mouse.x, mouse.y, lensR, 0, TAU); ctx.clip(); ctx.drawImage(big, 0, 0, w, h); ctx.restore();
          ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(mouse.x, mouse.y, lensR, 0, TAU); ctx.stroke();
          cursorTag(ctx, mouse.x + lensR * 0.7 - 14, mouse.y + lensR * 0.7 - 14, AP_TAGS[P.pic], sat(lensR / 20));
        }
        const say = `${P.pic}|${cols}|${decodeT < 1.5}`;
        if (say !== said) { said = say; api.read({ picture: P.pic, grid: `${cols} × ${rows}`, ramp: RAMP.trim(), state: decodeT < 1.5 ? 'decoding' : 'settled' }); }
      });
      return {
        start() { idle.poke(); decode(); L.start(); },
        stop() { L.stop(); },
        update(k) { said = ''; if (k === 'pic') decode(); },
        act() { idle.poke(); decode(); },
      };
    },
  });

  /* ── 6 · Repo window ── */
  const RW_FILES = {
    'README.md': `# Interactions

A library of small web interactions you can
try in the browser, one card each.

## Getting started

Open \`index.html\` and press play on any card.
Nothing runs until you press play, and only
one card plays at a time.

## How a card is built

Every card is one \`IX.add({ ... })\` call:

- \`name\` and \`desc\` for the index
- \`controls\` for the right-hand panel
- \`build(stage, params, api)\` returns
  \`start\`, \`stop\`, \`update\` and \`act\`

## Sections

1. Main library
2. xyz (GSAP and Three.js)
3. Creatives
4. Games
5. Stick figures
6. Creatures
7. Data stories
8. Glyph works

## Rules we keep

- No build step. Plain files.
- Respect reduced motion.
- Measure in the slowest browser first.
- Every card explains itself: idea,
  how, detail.

## Licence

Use anything here in your own work.
A credit is nice, never required.
`,
    'AGENTS.md': `# Notes for agents

Read this before changing a card.

## Conventions

- One file per section in \`js/demos/\`.
- Keep helpers local to the file.
- Colours come from the shared tokens.
- Canvas cards cap the pixel ratio at 2.

## Testing

Run the regression script after every
change. It plays each card, moves the
pointer, clicks every button and pushes
every slider to its maximum.

## Do not

- Add a framework.
- Ship a card without its thinking.
- Copy another site's copy or art.
`,
    'package.json': `{
  "name": "interactions",
  "version": "1.0.0",
  "private": true,
  "description": "Small web interactions",
  "scripts": {
    "serve": "python3 -m http.server 8765",
    "test": "node tests/regression.js"
  },
  "devDependencies": {
    "playwright": "^1.48.0"
  },
  "license": "MIT"
}
`,
    'core.js': `/* registry + shared helpers */
const IX = { list: [], sections: {} };

IX.add = (def) => IX.list.push(def);

IX.loop = (fn) => {
  let id = 0, last = 0;
  const tick = (ts) => {
    const dt = Math.min(0.05, (ts - last) / 1000);
    last = ts;
    fn(dt);
    id = requestAnimationFrame(tick);
  };
  return {
    start() { id = requestAnimationFrame(tick); },
    stop() { cancelAnimationFrame(id); },
  };
};

IX.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
IX.lerp = (a, b, t) => a + (b - a) * t;
`,
  };
  const RW_TREE = [['.github', 0, 1], ['docs', 0, 1], ['js', 0, 1], ['demos', 1, 1], ['core.js', 1, 0], ['tests', 0, 1], ['AGENTS.md', 0, 0], ['README.md', 0, 0], ['package.json', 0, 0]];
  add({
    section: SEC,
    name: 'Repo window',
    desc: 'A repository shown as a small code window: a file tree, an editor with line numbers and simple highlighting, and a minimap you can drag. Scroll the file, click another file in the tree, or drag the minimap’s window to jump.',
    stack: 'DOM · canvas minimap',
    thought: [
      ['Idea', 'When the product is code, the most honest screenshot is the code itself. A live window that people can scroll and open files in says “this is the real thing” far better than a feature list.'],
      ['How', 'The editor is a scrolling block of lines, each with its number and a few highlight rules (headings, inline code, bullets, strings and keys). The minimap is a canvas that draws one thin bar per line, as long as the line and coloured by its kind, with a frame for the visible part; scrolling the editor moves the frame, and dragging the frame scrolls the editor.'],
      ['Detail', 'Opening a file resets the scroll and briefly highlights the tab, the active line follows your click with a blinking caret, and the status bar keeps the small truths (branch, line and column) that make it feel like a real editor.'],
    ],
    controls: [
      { type: 'choice', key: 'file', label: 'File', options: Object.keys(RW_FILES), value: 'README.md' },
      { type: 'toggle', key: 'auto', label: 'Browse on its own', value: true },
    ],
    build(s, P, api) {
      s.innerHTML = `<div class="rw"><div class="rw-top"><i></i><i></i><i></i><span>interactions — main</span></div>
        <div class="rw-body"><nav class="rw-tree">${RW_TREE.map(([n, depth, dir]) => `<button class="${dir ? 'dir' : 'file'}" data-f="${n}" style="padding-left:${8 + depth * 10}px">${dir ? '▸ ' : ''}${n}</button>`).join('')}</nav>
        <div class="rw-ed"><div class="rw-tab"></div><div class="rw-main"><div class="rw-scroll"><pre class="rw-code"></pre></div><canvas class="rw-map"></canvas></div></div></div>
        <div class="rw-status"><span>⎇ main · updated today</span><span class="pos"></span></div></div>`;
      const root = s.firstChild, code = root.querySelector('.rw-code'), scr = root.querySelector('.rw-scroll'), map = root.querySelector('.rw-map'), mctx = map.getContext('2d');
      const tab = root.querySelector('.rw-tab'), pos = root.querySelector('.pos');
      const idle = idler(s, 3500);
      let lines = [], cur = 0, said = '', autoT = 0, mapDrag = false;
      const esc = (t) => t.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
      const kind = (l) => (/^#/.test(l) ? 'h' : /^\s*[-\d]/.test(l) ? 'li' : /`|"/.test(l) ? 'code' : l.trim() ? 'txt' : 'blank');
      const hi = (l) => {
        let h = esc(l);
        if (/^#/.test(l)) return `<b class="h">${h}</b>`;
        h = h.replace(/`([^`]+)`/g, '<i class="c">`$1`</i>').replace(/("[^"]*")(\s*:)/g, '<i class="k">$1</i>$2').replace(/:\s*("[^"]*")/g, ': <i class="s">$1</i>');
        h = h.replace(/\b(const|let|return|=>)\b/g, '<i class="k">$1</i>').replace(/^(\s*)(-|\d+\.)/, '$1<i class="b">$2</i>').replace(/(\/\*.*\*\/)/, '<i class="m">$1</i>');
        return h;
      };
      function open(f) {
        P.file = f; api.set('file', f);
        lines = RW_FILES[f].replace(/\n$/, '').split('\n');
        code.innerHTML = lines.map((l, i) => `<span class="ln" data-i="${i}"><em>${i + 1}</em>${hi(l) || ' '}</span>`).join('');
        tab.innerHTML = `<span class="on">${f}</span>`; tab.firstChild.classList.add('flash');
        root.querySelectorAll('.rw-tree .file').forEach((b) => b.classList.toggle('on', b.dataset.f === f));
        scr.scrollTop = 0; setLine(0); drawMap();
      }
      function setLine(i) { cur = i; code.querySelectorAll('.ln').forEach((el, k) => el.classList.toggle('cur', k === i)); pos.textContent = `Ln ${i + 1}, Col ${lines[i] ? lines[i].length + 1 : 1}`; }
      function drawMap() {
        const r = map.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1); if (!r.width) return;
        if (map.width !== Math.round(r.width * d)) { map.width = Math.round(r.width * d); map.height = Math.round(r.height * d); }
        mctx.setTransform(d, 0, 0, d, 0, 0); mctx.clearRect(0, 0, r.width, r.height);
        const lh = Math.min(3, r.height / Math.max(1, lines.length)), colr = { h: '#F2EFE8', li: '#9b968c', code: ACCENT, txt: '#6d6a64', blank: '' };
        lines.forEach((l, i) => { const k = kind(l); if (k === 'blank') return; mctx.fillStyle = colr[k]; mctx.globalAlpha = k === 'txt' ? 0.8 : 1; mctx.fillRect(3 + (l.length - l.trimStart().length) * 0.8, i * lh + 2, Math.min(r.width - 6, l.trim().length * 0.8), lh * 0.6); });
        mctx.globalAlpha = 1;
        const total = scr.scrollHeight, vis = scr.clientHeight, top = (scr.scrollTop / total) * lines.length * lh, hgt = Math.max(8, (vis / total) * lines.length * lh);
        mctx.fillStyle = 'rgba(255,255,255,.08)'; mctx.fillRect(0, top + 2, r.width, hgt); mctx.strokeStyle = 'rgba(255,255,255,.25)'; mctx.strokeRect(0.5, top + 2.5, r.width - 1, hgt - 1);
      }
      scr.addEventListener('scroll', drawMap, { passive: true });
      root.querySelectorAll('.rw-tree .file').forEach((b) => b.addEventListener('click', () => { idle.poke(); if (RW_FILES[b.dataset.f]) open(b.dataset.f); }));
      root.querySelectorAll('.rw-tree .dir').forEach((b) => b.addEventListener('click', () => { b.classList.toggle('open'); b.textContent = (b.classList.contains('open') ? '▾ ' : '▸ ') + b.dataset.f; }));
      code.addEventListener('click', (e) => { const ln = e.target.closest('.ln'); if (ln) setLine(+ln.dataset.i); });
      const mapTo = (e) => { const r = map.getBoundingClientRect(), lh = Math.min(3, r.height / Math.max(1, lines.length)), line = (e.clientY - r.top - 2) / lh; scr.scrollTop = (line / lines.length) * scr.scrollHeight - scr.clientHeight / 2; };
      map.addEventListener('pointerdown', (e) => { mapDrag = true; map.setPointerCapture(e.pointerId); mapTo(e); });
      map.addEventListener('pointermove', (e) => { if (mapDrag) mapTo(e); });
      map.addEventListener('pointerup', () => (mapDrag = false));
      new ResizeObserver(drawMap).observe(map);
      const L = loop((dt) => {
        if (P.auto && idle.idle()) {
          autoT += dt;
          const max = scr.scrollHeight - scr.clientHeight;
          if (scr.scrollTop < max - 1) scr.scrollTop += dt * 26;
          if (Math.floor(autoT / 0.6) !== Math.floor((autoT - dt) / 0.6)) setLine(Math.min(lines.length - 1, cur + 1));
          if (autoT > 7) { autoT = 0; const ks = Object.keys(RW_FILES); open(ks[(ks.indexOf(P.file) + 1) % ks.length]); }
        } else autoT = 0;
        const say = `${P.file}|${cur}`;
        if (say !== said) { said = say; api.read({ file: P.file, lines: String(lines.length), cursor: `line ${cur + 1}` }); }
      });
      return {
        start() { idle.poke(); open(P.file); L.start(); },
        stop() { L.stop(); },
        update(k) { if (k === 'file') { idle.poke(); open(P.file); } },
      };
    },
  });
  css(`
  .rw{position:absolute;inset:5%;background:#171717;border:1px solid #2b2b2b;display:flex;flex-direction:column;font:500 9px ${MONO};color:#cfcbc2;box-shadow:0 18px 40px rgba(0,0,0,.18);overflow:hidden}
  .rw-top{display:flex;align-items:center;gap:5px;padding:6px 8px;border-bottom:1px solid #2b2b2b;color:#77736b;letter-spacing:.04em}
  .rw-top i{width:7px;height:7px;border-radius:50%;background:#3a3a3a}
  .rw-top span{margin-left:auto;margin-right:auto;text-transform:uppercase;font-size:8px}
  .rw-body{flex:1;display:grid;grid-template-columns:30% 70%;min-height:0}
  .rw-tree{border-right:1px solid #2b2b2b;padding:6px 0;overflow:hidden;display:flex;flex-direction:column}
  .rw-tree button{all:unset;cursor:pointer;padding:2px 6px;color:#9b968c;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-transform:uppercase;font-size:8.5px}
  .rw-tree button:hover{color:#fff}
  .rw-tree .file.on{background:#262626;color:#fff;box-shadow:inset 2px 0 ${ACCENT}}
  .rw-ed{display:flex;flex-direction:column;min-width:0;min-height:0}
  .rw-tab{display:flex;border-bottom:1px solid #2b2b2b}
  .rw-tab span{padding:5px 10px;border-right:1px solid #2b2b2b;color:#fff;font-size:8.5px}
  .rw-tab .flash{animation:rw-flash .6s}
  @keyframes rw-flash{from{background:${ACCENT}}}
  .rw-main{flex:1;display:grid;grid-template-columns:1fr 30px;min-height:0}
  .rw-scroll{overflow:auto;scrollbar-width:none;min-height:0}
  .rw-scroll::-webkit-scrollbar{display:none}
  .rw-code{margin:0;padding:6px 0;font:inherit;line-height:1.55;white-space:pre}
  .rw-code .ln{display:block;padding-right:8px;cursor:text}
  .rw-code .ln.cur{background:#222}
  .rw-code .ln.cur::after{content:'';display:inline-block;width:1px;height:10px;background:#fff;vertical-align:-1px;margin-left:1px;animation:rw-caret 1s steps(1) infinite}
  @keyframes rw-caret{50%{opacity:0}}
  .rw-code em{display:inline-block;width:24px;text-align:right;margin-right:10px;color:#55524d;font-style:normal}
  .rw-code .h{color:#F2EFE8;font-weight:700}
  .rw-code .c{color:${ACCENT};font-style:normal}
  .rw-code .k{color:#d7b98e;font-style:normal}
  .rw-code .s{color:#a9c4a0;font-style:normal}
  .rw-code .b{color:#77736b;font-style:normal}
  .rw-code .m{color:#6d6a64;font-style:normal}
  .rw-map{width:30px;height:100%;border-left:1px solid #2b2b2b;cursor:pointer;touch-action:none}
  .rw-status{display:flex;justify-content:space-between;padding:4px 8px;border-top:1px solid #2b2b2b;color:#77736b;font-size:8px;text-transform:uppercase}
  `);

  /* ── 7 · Page minimap ── */
  add({
    section: SEC,
    name: 'Page minimap',
    desc: 'A long page with a small live map pinned in its corner: every heading, paragraph and picture drawn as a block, with a frame for the part you are looking at. Scroll the page and the frame follows; hover to open the map up, and click or drag inside it to jump.',
    stack: 'DOM · canvas · measured layout',
    thought: [
      ['Idea', 'Long pages lose people because they cannot see how much is left. A map in the corner answers that at a glance and doubles as navigation, the way a code editor’s minimap does.'],
      ['How', 'The map measures the page: every heading, paragraph, picture and button becomes a rectangle in page coordinates, tagged as text, media or accent, and dark sections are drawn as dark bands. It is drawn once into a canvas at the map’s scale; scrolling only moves the frame. Clicking maps the point back into the page and scrolls there smoothly.'],
      ['Detail', 'Text, media and accents use three opacities, so the map reads like a tiny wireframe instead of noise. Hovering grows the map to show more detail, and it re-measures whenever the page changes size.'],
    ],
    controls: [{ type: 'toggle', key: 'auto', label: 'Scroll on its own', value: true }],
    build(s, P, api) {
      const sec = (dark, inner) => `<section class="${dark ? 'dk' : ''}">${inner}</section>`;
      s.innerHTML = `<div class="pm"><div class="pm-page">
        ${sec(0, '<p class="k" data-m="accent">FIELD NOTES · 2026</p><h5 data-m="text">A page that knows<br>where you are.</h5><p data-m="text">Long reads lose people halfway. This one carries its own map, so the rest of the page is never a surprise.</p><span class="btn" data-m="accent">Start reading</span>')}
        ${sec(0, '<div class="img" data-m="media"></div><p data-m="text">Every block on the page is measured and drawn into the map as a rectangle: text, pictures and buttons each get their own weight.</p>')}
        ${sec(1, '<p class="k" data-m="accent">PART ONE</p><h5 data-m="text">Dark sections stay dark.</h5><div class="cards"><div data-m="media"></div><div data-m="media"></div><div data-m="media"></div></div><p data-m="text">The map paints them as dark bands, so you can tell the chapters apart before you reach them.</p>')}
        ${sec(0, '<h5 data-m="text">Click anywhere on the map.</h5><p data-m="text">The point you click is mapped back into the page, and the page scrolls there smoothly.</p><div class="grid"><div data-m="media"></div><div data-m="media"></div><div data-m="media"></div><div data-m="media"></div></div>')}
        ${sec(1, '<blockquote data-m="text">“I always know how much is left, which is the only reason I finish.”</blockquote><p class="k" data-m="accent">A READER</p>')}
        ${sec(0, '<h5 data-m="text">The end, in sight.</h5><p data-m="text">That is the whole trick: show the shape of the page, and people read more of it.</p><span class="btn" data-m="accent">Back to top</span>')}
        </div><div class="pm-map"><canvas></canvas></div></div>`;
      const root = s.firstChild, page = root.querySelector('.pm-page'), box = root.querySelector('.pm-map'), cv = box.querySelector('canvas'), c2 = cv.getContext('2d');
      const idle = idler(s, 3000);
      let blocks = [], bands = [], H = 1, said = '', dir = 1, hold = 0, key = '';
      function measure() {
        const pr = page.getBoundingClientRect(), top = page.scrollTop;
        H = page.scrollHeight;
        bands = [...page.querySelectorAll('section')].map((el) => { const r = el.getBoundingClientRect(); return { y: r.top - pr.top + top, h: r.height, dark: el.classList.contains('dk') }; });
        blocks = [...page.querySelectorAll('[data-m]')].map((el) => { const r = el.getBoundingClientRect(); return { x: r.left - pr.left, y: r.top - pr.top + top, w: r.width, h: r.height, kind: el.dataset.m, dark: !!el.closest('.dk') }; });
      }
      function draw() {
        const r = box.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1); if (!r.width) return;
        if (cv.width !== Math.round(r.width * d) || cv.height !== Math.round(r.height * d)) { cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d); }
        const sx = r.width / page.clientWidth, sy = sx, vis = page.clientHeight, off = clamp(page.scrollTop * sy - (r.height - vis * sy) * (page.scrollTop / Math.max(1, H - vis)), 0, Math.max(0, H * sy - r.height));
        c2.setTransform(d, 0, 0, d, 0, 0); c2.clearRect(0, 0, r.width, r.height);
        bands.forEach((b) => { c2.fillStyle = b.dark ? NIGHT : PAPER; c2.fillRect(0, b.y * sy - off, r.width, b.h * sy + 0.5); });
        const al = { text: 0.35, media: 0.18, accent: 0.75 };
        blocks.forEach((b) => { c2.globalAlpha = al[b.kind]; c2.fillStyle = b.kind === 'accent' ? ACCENT : b.dark ? '#fff' : INK; c2.fillRect(b.x * sx, b.y * sy - off, Math.max(1, b.w * sx), Math.max(1, b.h * sy)); });
        c2.globalAlpha = 1; c2.strokeStyle = ACCENT; c2.lineWidth = 1; c2.strokeRect(0.5, page.scrollTop * sy - off + 0.5, r.width - 1, vis * sy - 1);
        box._off = off; box._sy = sy;
      }
      page.addEventListener('scroll', draw, { passive: true });
      new ResizeObserver(() => { measure(); draw(); }).observe(page);
      box.addEventListener('transitionend', draw);
      let mdrag = false;
      const jump = (e, smooth) => { const r = box.getBoundingClientRect(), y = (e.clientY - r.top + (box._off || 0)) / (box._sy || 1); page.scrollTo({ top: y - page.clientHeight / 2, behavior: smooth ? 'smooth' : 'auto' }); };
      box.addEventListener('pointerdown', (e) => { mdrag = true; box.setPointerCapture(e.pointerId); jump(e, true); });
      box.addEventListener('pointermove', (e) => { if (mdrag) jump(e, false); });
      box.addEventListener('pointerup', () => (mdrag = false));
      const L = loop((dt) => {
        const k = `${page.clientWidth}x${page.clientHeight}|${document.fonts ? document.fonts.status : ''}`;
        if (k !== key) { key = k; measure(); }
        draw();
        if (P.auto && idle.idle()) {
          const max = H - page.clientHeight;
          if (hold > 0) hold -= dt; else { page.scrollTop += dir * dt * (dir > 0 ? 60 : 260); if (page.scrollTop >= max - 1) { dir = -1; hold = 1.5; } else if (page.scrollTop <= 0 && dir < 0) { dir = 1; hold = 1.5; } }
        }
        const pct = Math.round((page.scrollTop / Math.max(1, H - page.clientHeight)) * 100);
        const at = bands.findIndex((b) => b.y + b.h > page.scrollTop + page.clientHeight * 0.4);
        const say = `${pct}|${at}`;
        if (said !== say) { said = say; api.read({ scrolled: pct + '%', section: `${at + 1} of ${bands.length}`, blocks: String(blocks.length) }); }
      });
      return { start() { idle.poke(); key = ''; L.start(); }, stop() { L.stop(); } };
    },
  });
  css(`
  .pm{position:absolute;inset:0;background:${PAPER}}
  .pm-page{position:absolute;inset:0;overflow:auto;scrollbar-width:none;font-family:${FONT};color:${INK}}
  .pm-page::-webkit-scrollbar{display:none}
  .pm-page section{padding:26px 22px 22px;display:flex;flex-direction:column;gap:10px}
  .pm-page section.dk{background:${NIGHT};color:#EDEAE3}
  .pm-page .k{font:500 8.5px ${MONO};letter-spacing:.06em;color:${ACCENT};margin:0}
  .pm-page h5{margin:0;font-weight:400;font-size:22px;line-height:1.05;letter-spacing:-.02em;max-width:15ch}
  .pm-page p{margin:0;font-size:11.5px;line-height:1.45;max-width:34ch;color:inherit;opacity:.8}
  .pm-page .btn{align-self:flex-start;background:${INK};color:${PAPER};font:500 9px ${MONO};padding:6px 10px;letter-spacing:.05em;text-transform:uppercase}
  .pm-page .img{height:120px;background:linear-gradient(135deg,#c9c2b4,#8d8578 60%,#5e584f)}
  .pm-page .cards{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
  .pm-page .cards div{height:70px;background:#2a2a2a}
  .pm-page .grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
  .pm-page .grid div{height:60px;background:#d4cec2}
  .pm-page blockquote{margin:0;font-size:18px;line-height:1.25;max-width:20ch}
  .pm-map{position:absolute;top:10px;right:10px;width:44px;height:58px;border:1px solid rgba(20,20,20,.25);background:${PAPER};box-shadow:0 6px 18px rgba(0,0,0,.12);transition:width .35s cubic-bezier(.25,1,.5,1),height .35s cubic-bezier(.25,1,.5,1);cursor:pointer;touch-action:none;overflow:hidden}
  .pm-map:hover{width:92px;height:150px}
  .pm-map canvas{width:100%;height:100%;display:block}
  `);

  /* ── 8 · Price card ── */
  const PC_ED = {
    Solo: { now: 189, was: 320, feats: ['Starter repo, every page', 'Unlimited personal projects', 'Updates for life', 'Agent notes and skills', 'Email support'] },
    Studio: { now: 459, was: 720, feats: ['Everything in Solo', 'Unlimited client projects', 'Five seats for your team', 'Private review call', 'Priority support'] },
  };
  add({
    section: SEC,
    name: 'Price card',
    desc: 'A one-time price with everything moving just enough: a ticker runs the offer along the top, the old price is struck through, and switching edition rolls each digit of the price like an odometer while the feature list restacks line by line.',
    stack: 'DOM · CSS transforms',
    thought: [
      ['Idea', 'A price is the one number everybody reads twice. Letting it change mechanically, digit by digit, makes the switch between editions feel like a real difference rather than a swapped label, and the struck-out price gives the saving a physical edge.'],
      ['How', 'Each digit is a column of 0 to 9 inside a one-character window; changing the price slides every column to its new digit with a stagger from the right, so the digits settle like a counter. The strike line on the old price is a separate bar that scales in from the left, and the feature list fades out and rebuilds with a small delay per row.'],
      ['Detail', 'The ticker is two copies of the same text sliding left forever with soft fading edges, the saving tag is computed from the two prices, and the numbers use tabular figures so nothing shifts sideways while it rolls.'],
    ],
    controls: [
      { type: 'choice', key: 'ed', label: 'Edition', options: Object.keys(PC_ED), value: 'Solo' },
      { type: 'toggle', key: 'auto', label: 'Switch on its own', value: true },
    ],
    build(s, P, api) {
      const tick = 'WINTER PRICE · $189 INSTEAD OF $320 · EITHER EDITION · UNTIL 31 JANUARY · ';
      s.innerHTML = `<div class="pc"><div class="pc-tick"><div><span>${tick}</span><span>${tick}</span></div></div>
        <div class="pc-card"><div class="pc-l"><span class="k">ONE-TIME, PER EDITION</span><div class="was"><s></s><i class="strike"></i><b class="save"></b></div><div class="now">$<span class="odo"></span></div>
        <div class="seg">${Object.keys(PC_ED).map((k) => `<button data-e="${k}">${k.toUpperCase()}</button>`).join('')}</div></div>
        <ol class="pc-f"></ol><div class="pc-cta"><button class="buy">BUY</button><button class="pre">PREVIEW</button></div></div>
        <div class="pc-foot"><span class="faces">${['AM', 'JK', 'RS', 'TL', 'NO'].map((x) => `<i>${x}</i>`).join('')}</span>TRUSTED BY 90+ STUDIOS</div></div>`;
      const root = s.firstChild, odo = root.querySelector('.odo'), was = root.querySelector('.was s'), save = root.querySelector('.save'), strike = root.querySelector('.strike'), list = root.querySelector('.pc-f');
      const idle = idler(s, 3500);
      let ed = '', autoT = 0;
      const digits = (n) => String(n).split('').map(Number);
      function setEd(k) {
        if (k === ed) return; ed = k; P.ed = k; api.set('ed', k);
        const E = PC_ED[k], ds = digits(E.now);
        if (odo.children.length !== ds.length) odo.innerHTML = ds.map(() => `<span class="col"><span>${[...Array(10).keys()].join('<br>')}</span></span>`).join('');
        [...odo.children].forEach((c, i) => { c.firstChild.style.transitionDelay = `${(ds.length - 1 - i) * 0.07}s`; c.firstChild.style.transform = `translateY(${-ds[i] * 10}%)`; });
        was.textContent = '$' + E.was; save.textContent = `SAVE $${E.was - E.now}`;
        strike.classList.remove('on'); void strike.offsetWidth; strike.classList.add('on');
        list.innerHTML = E.feats.map((f, i) => `<li style="--d:${0.15 + i * 0.06}s"><em>${String(i + 1).padStart(2, '0')}</em>${f.toUpperCase()}</li>`).join('');
        root.querySelectorAll('.seg button').forEach((b) => b.classList.toggle('on', b.dataset.e === k));
        api.read({ edition: k, price: '$' + E.now, saving: `$${E.was - E.now} (${Math.round((1 - E.now / E.was) * 100)}%)` });
      }
      root.querySelectorAll('.seg button').forEach((b) => b.addEventListener('click', () => { idle.poke(); setEd(b.dataset.e); }));
      const L = loop((dt) => {
        if (P.auto && idle.idle()) { autoT += dt; if (autoT > 3.2) { autoT = 0; const ks = Object.keys(PC_ED); setEd(ks[(ks.indexOf(ed) + 1) % ks.length]); } } else autoT = 0;
      });
      return {
        start() { idle.poke(); ed = ''; setEd(P.ed); L.start(); },
        stop() { L.stop(); },
        update(k) { if (k === 'ed') { idle.poke(); setEd(P.ed); } },
      };
    },
  });
  css(`
  .pc{position:absolute;inset:0;background:${PAPER};font-family:${FONT};color:${INK};display:flex;flex-direction:column;container-type:inline-size}
  .pc-tick{border-bottom:1px solid ${INK};overflow:hidden;font:500 8.5px ${MONO};letter-spacing:.05em;padding:5px 0;-webkit-mask:linear-gradient(90deg,transparent,#000 8%,#000 92%,transparent);mask:linear-gradient(90deg,transparent,#000 8%,#000 92%,transparent)}
  .pc-tick div{display:flex;width:max-content;animation:pc-tick 16s linear infinite}
  .pc-tick span{white-space:pre}
  @keyframes pc-tick{to{transform:translateX(-50%)}}
  .pc-card{margin:5% 5% 0;background:${NIGHT};color:#EDEAE3;padding:14px;display:grid;grid-template-columns:1fr 1fr;gap:10px 14px;align-items:start}
  .pc-l{display:flex;flex-direction:column;gap:6px;min-width:0}
  .pc-l .k{font:500 8px ${MONO};letter-spacing:.06em;color:#9a968c}
  .pc .was{display:flex;align-items:center;gap:6px;position:relative;width:max-content}
  .pc .was s{text-decoration:none;font-size:16px;color:#8f8b82;font-variant-numeric:tabular-nums}
  .pc .strike{position:absolute;left:-2px;top:50%;width:44px;height:1.5px;background:#EDEAE3;transform:scaleX(0);transform-origin:left}
  .pc .strike.on{transition:transform .5s .2s cubic-bezier(.25,1,.5,1);transform:scaleX(1)}
  .pc .save{font:500 7.5px ${MONO};background:#2e2e2e;padding:2px 4px;color:#EDEAE3}
  .pc .now{font-size:clamp(40px,15cqw,64px);line-height:.9;letter-spacing:-.04em;display:flex;font-variant-numeric:tabular-nums}
  .pc .odo{display:inline-flex}
  .pc .col{display:inline-block;height:1em;overflow:hidden;line-height:1em}
  .pc .col > span{display:block;transition:transform .7s cubic-bezier(.65,0,.2,1)}
  .pc .seg{display:flex;gap:0;margin-top:6px;border:1px solid #3a3a3a;width:max-content}
  .pc .seg button{all:unset;cursor:pointer;font:500 8px ${MONO};padding:4px 8px;color:#9a968c;letter-spacing:.05em}
  .pc .seg button.on{background:#EDEAE3;color:${INK}}
  .pc-f{list-style:none;margin:0;padding:0;font:500 8px ${MONO};letter-spacing:.03em;display:flex;flex-direction:column}
  .pc-f li{display:flex;gap:8px;padding:5px 0;border-bottom:1px solid #2e2e2e;opacity:0;transform:translateY(4px);animation:pc-in .45s var(--d) cubic-bezier(.25,1,.5,1) forwards}
  .pc-f em{font-style:normal;color:#6f6b64}
  @keyframes pc-in{to{opacity:1;transform:none}}
  .pc-cta{grid-column:1 / -1;display:flex;gap:6px;justify-content:flex-end}
  .pc-cta button{all:unset;cursor:pointer;font:500 8.5px ${MONO};padding:6px 12px;letter-spacing:.05em;border:1px solid #3a3a3a}
  .pc-cta .buy{background:#EDEAE3;color:${INK};border-color:#EDEAE3}
  .pc-cta button:hover{background:${ACCENT};border-color:${ACCENT};color:#fff}
  .pc-foot{display:flex;align-items:center;gap:8px;margin:12px 5% 0;font:500 8px ${MONO};letter-spacing:.05em;color:${MUTED}}
  .pc-foot .faces{display:flex}
  .pc-foot i{width:18px;height:18px;border-radius:50%;background:#cfc8bb;border:1.5px solid ${PAPER};margin-left:-5px;display:grid;place-items:center;font:600 6.5px ${MONO};font-style:normal;color:${INK}}
  .pc-foot i:first-child{margin-left:0}
  @container (max-width:300px){.pc-card{grid-template-columns:1fr}}
  `);
})();
