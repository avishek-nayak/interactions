/* ─────────────────────────────────────────────────────────────
   Games · gamification visuals
   XP, streaks, badges, odds, loot, ranks and maps: the reward loops that
   make a product feel like play. Each card is a small working system
   (not a mock-up) drawn in Canvas 2D, with DOM where real buttons or
   rows belong. Each build carries a `thought` for the right panel.
   ───────────────────────────────────────────────────────────── */
(function () {
  const { add, css, loop, clamp, lerp, rand } = IX;
  const INK = '#141414', CARD = '#FBFAF7', PAPER = '#F3F2EE', PAPER2 = '#E9E7E1', LINE = '#D9D6CE', MUTED = '#8a867d', ACCENT = '#E8462B', HL = '#F4D35E';
  const BLUE = '#3D6FD9', GREEN = '#2E9E6B', PURPLE = '#7A4FD0', GOLD = '#E2A72E';
  const SEC = 'games';
  const FONT = "'Karla', sans-serif";
  const TAU = Math.PI * 2;

  IX.sections[SEC] = {
    title: 'Games',
    intro: 'Gamification visuals: the XP, streaks, badges, odds, loot and ranks that make a product feel like play. Each card is a small working system; select one to read the thinking behind it.',
    tags: ['Canvas 2D', 'Particles', 'Springs', 'DOM + FLIP'],
  };

  const E = {
    out3: (t) => 1 - Math.pow(1 - t, 3),
    in3: (t) => t * t * t,
    io3: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    out5: (t) => 1 - Math.pow(1 - t, 5),
    back: (t, s = 1.70158) => 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2),
    elastic: (t) => (t <= 0 ? 0 : t >= 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * (TAU / 3)) + 1),
  };
  const sat = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
  const font = (px) => `${px}px ${FONT}`;

  /* damped spring: s.t is the target, s.step(dt) returns the value */
  function spring(x = 0, k = 220, d = 18) {
    return {
      x, v: 0, t: x, k, d,
      step(dt) {
        const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n;
        for (let i = 0; i < n; i++) { this.v += (this.k * (this.t - this.x) - this.d * this.v) * h; this.x += this.v * h; }
        return this.x;
      },
    };
  }

  function idler(s, ms = 3000) {
    let last = -1e9;
    const poke = () => (last = performance.now());
    ['pointerdown', 'pointermove', 'wheel', 'keydown', 'touchstart'].forEach((ev) => s.addEventListener(ev, poke, { passive: true }));
    return { poke, idle: (t = ms) => performance.now() - last > t };
  }

  function rr(x, X, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    x.beginPath(); x.moveTo(X + r, y); x.arcTo(X + w, y, X + w, y + h, r); x.arcTo(X + w, y + h, X, y + h, r); x.arcTo(X, y + h, X, y, r); x.arcTo(X, y, X + w, y, r); x.closePath();
  }
  function starPath(x, cx, cy, R, r, n = 5, rot = -Math.PI / 2) {
    x.beginPath();
    for (let i = 0; i < n * 2; i++) { const a = rot + (i * Math.PI) / n, d = i % 2 ? r : R; x.lineTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d); }
    x.closePath();
  }
  /* big numerals and headlines in a bold cut of the same face */
  function heavy(x, str, X, Y, px, col) {
    x.font = `700 ${px}px ${FONT}`; x.fillStyle = col; x.fillText(str, X, Y);
  }
  function check(x, cx, cy, s, col, lw = 2, q = 1) {
    const P = [[-0.45, 0.02], [-0.12, 0.34], [0.48, -0.32]];
    x.strokeStyle = col; x.lineWidth = lw; x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath();
    const L1 = Math.hypot(0.33, 0.32), L2 = Math.hypot(0.6, 0.66), d = q * (L1 + L2);
    x.moveTo(cx + P[0][0] * s, cy + P[0][1] * s);
    if (d <= L1) { const f = d / L1; x.lineTo(cx + lerp(P[0][0], P[1][0], f) * s, cy + lerp(P[0][1], P[1][1], f) * s); }
    else { const f = (d - L1) / L2; x.lineTo(cx + P[1][0] * s, cy + P[1][1] * s); x.lineTo(cx + lerp(P[1][0], P[2][0], f) * s, cy + lerp(P[1][1], P[2][1], f) * s); }
    x.stroke();
  }

  /* confetti, sparks and floating labels on one 2D context */
  function FX() {
    const P = [], T = [], COLS = [ACCENT, HL, INK, BLUE, GREEN];
    return {
      confetti(x, y, n = 40, spread = 1, up = 1) {
        for (let i = 0; i < n; i++) P.push({ k: 0, x, y, vx: rand(-1, 1) * 230 * spread, vy: -rand(160, 430) * up, r: rand(0, TAU), vr: rand(-14, 14), w: rand(4, 7), h: rand(2.2, 3.6), c: COLS[i % COLS.length], t: 0, life: rand(1.3, 2.2) });
      },
      spark(x, y, n = 14, c = HL, sp = 1) {
        for (let i = 0; i < n; i++) { const a = rand(0, TAU), v = rand(70, 240) * sp; P.push({ k: 1, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, c, t: 0, life: rand(0.35, 0.7), s: rand(1.2, 2.6) }); }
      },
      text(x, y, s, c = INK, px = 15) { T.push({ x, y, s, c, px, t: 0, life: 1.1 }); },
      step(dt) {
        for (let i = P.length - 1; i >= 0; i--) {
          const p = P[i]; p.t += dt;
          if (p.t > p.life) { P.splice(i, 1); continue; }
          if (p.k === 0) { p.vy += 620 * dt; p.vx *= 1 - 1.6 * dt; p.vy *= 1 - 1.4 * dt; p.r += p.vr * dt; }
          else { p.vx *= 1 - 4 * dt; p.vy *= 1 - 4 * dt; }
          p.x += p.vx * dt; p.y += p.vy * dt;
        }
        for (let i = T.length - 1; i >= 0; i--) { T[i].t += dt; if (T[i].t > T[i].life) T.splice(i, 1); }
      },
      draw(x) {
        for (const p of P) {
          const a = 1 - sat((p.t - p.life + 0.4) / 0.4);
          x.globalAlpha = a; x.fillStyle = p.c;
          if (p.k === 0) { x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.scale(1, Math.cos(p.r * 1.7)); x.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); x.restore(); }
          else { x.beginPath(); x.arc(p.x, p.y, p.s * (1 - p.t / p.life * 0.6), 0, TAU); x.fill(); }
        }
        x.textAlign = 'center'; x.textBaseline = 'middle';
        for (const t of T) {
          const q = t.t / t.life, sc = E.back(sat(q / 0.25), 2.4);
          x.globalAlpha = 1 - sat((q - 0.65) / 0.35);
          x.save(); x.translate(t.x, t.y - 26 * E.out3(q)); x.scale(sc, sc); heavy(x, t.s, 0, 0, t.px, t.c, 0.05); x.restore();
        }
        x.globalAlpha = 1;
      },
      get n() { return P.length + T.length; },
      clear() { P.length = 0; T.length = 0; },
    };
  }

  /* number that rolls toward its target */
  function roller(v = 0, rate = 9) {
    return { v, t: v, step(dt) { const d = this.t - this.v; this.v = Math.abs(d) < 0.5 ? this.t : this.v + d * Math.min(1, rate * dt); return Math.round(this.v); } };
  }

  css(`
  .gm-ov{position:absolute;z-index:2}
  .gm-btn{font:inherit;font-size:12px;color:var(--card);background:var(--ink);border:0;border-radius:999px;padding:7px 14px;cursor:pointer;line-height:1;transition:transform .15s var(--ease),opacity .2s}
  .gm-btn:active{transform:scale(.95)}
  .gm-btn[disabled]{opacity:.35;cursor:default}
  .stage canvas.gm-hit{cursor:pointer}
  `);

  /* ───────── XP level-up ───────── */
  add({
    section: SEC,
    name: 'XP level-up',
    desc: 'Finish a quest and its XP flies into the bar as orbs. Fill the bar to level up: the badge pops, the bar resets and the leftover XP carries into the next level.',
    stack: 'Canvas 2D · DOM buttons · springs',
    thought: [
      ['Idea', 'Progress you can watch arrive. Instead of a number quietly changing, the reward travels from the thing you did into the bar it fills, so cause and effect sit in one glance and the bar feels earned.'],
      ['How', 'Each quest splits its XP into orbs that fly on curved paths to the live end of the bar. The bar only grows when an orb lands and chases its new value on a spring, so a big reward fills in a run of small steps instead of one jump.'],
      ['Detail', 'Each level asks for a little more XP than the last, so the first levels come fast and the next one always feels within reach. On a level-up the overflow is kept and rolls into the new bar, so no effort is lost. Quests come back after a short cooldown, which paces the rewards.'],
    ],
    controls: [
      { type: 'choice', key: 'curve', label: 'Level curve', options: ['Gentle', 'Steep'], value: 'Gentle' },
      { type: 'toggle', key: 'orbs', label: 'Fly XP orbs', value: true },
      { type: 'toggle', key: 'auto', label: 'Play on its own', value: true },
      { type: 'button', key: 'reset', label: 'Reset' },
    ],
    build(s, P, api) {
      const cv = IX.canvas(s), x = cv.ctx, fx = FX(), idle = idler(s, 3500);
      const qbox = document.createElement('div'); qbox.className = 'gm-ov gm-xp-q'; s.appendChild(qbox);
      const Q = [['Read a lesson', 40], ['Daily login', 25], ['Finish a quiz', 120], ['Perfect week', 300]];
      const need = (L) => (P.curve === 'Steep' ? Math.round((90 * Math.pow(1.55, L - 1)) / 10) * 10 : 100 + (L - 1) * 50);
      let level = 1, xp = 0, orbs = [], flash = 0, banner = -1, autoT = 0, said = '';
      const fill = spring(0, 150, 19), badge = spring(1, 340, 11), shown = roller(0, 10);
      const chips = Q.map(([name, v], i) => {
        const b = document.createElement('button'); b.className = 'gm-chip';
        b.innerHTML = `<span>${name}</span><b>+${v} XP</b>`;
        b.onclick = () => claim(i); qbox.appendChild(b);
        return { b, v, cd: 0 };
      });
      let w = 1, h = 1, u = 1, B = {};
      cv.onresize = () => { w = cv.w; h = cv.h; u = clamp(Math.min(w, h * 1.16) / 300, 0.8, 1.5); const R = 21 * u; B = { R, cx: 16 + R, cy: 18 + R, x0: 16 + 2 * R + 14, x1: w - 16, y: 18 + R + 6, hh: 6 * u }; };
      cv.onresize();
      const barEnd = () => lerp(B.x0, B.x1, clamp(fill.x, 0, 1));

      function claim(i) {
        const c = chips[i]; if (c.cd > 0) return;
        c.cd = 2.8; c.b.classList.add('done');
        const r = c.b.getBoundingClientRect(), S = s.getBoundingClientRect();
        const ox = r.left - S.left + r.width / 2, oy = r.top - S.top + r.height / 2;
        fx.text(ox, oy - 16, `+${c.v} XP`, ACCENT, 14);
        if (!P.orbs) { xp += c.v; return; }
        const n = clamp(Math.round(c.v / 18), 3, 14);
        let rem = c.v;
        for (let k = 0; k < n; k++) {
          const val = k === n - 1 ? rem : Math.round(c.v / n); rem -= val;
          orbs.push({ x0: ox + rand(-26, 26), y0: oy + rand(-6, 6), t: -k * 0.055, dur: rand(0.55, 0.8), bx: rand(-70, 70), by: rand(-90, -30), v: val, px: ox, py: oy });
        }
      }
      function reset() { level = 1; xp = 0; orbs = []; fill.x = fill.t = 0; fill.v = 0; shown.v = shown.t = 0; banner = -1; fx.clear(); chips.forEach((c) => { c.cd = 0; c.b.classList.remove('done'); }); }

      const L = loop((dt, now) => {
        // quests: cooldown + auto play
        chips.forEach((c) => { if (c.cd > 0) { c.cd -= dt; c.b.style.setProperty('--p', sat(c.cd / 2.8)); if (c.cd <= 0) c.b.classList.remove('done'); } });
        if (P.auto && idle.idle()) { autoT -= dt; if (autoT <= 0) { const free = chips.map((c, i) => (c.cd > 0 ? -1 : i)).filter((i) => i >= 0); if (free.length) claim(free[Math.floor(Math.random() * free.length)]); autoT = 1.5; } }
        // orbs in flight
        const ex = barEnd();
        for (let i = orbs.length - 1; i >= 0; i--) {
          const o = orbs[i]; o.t += dt; if (o.t < 0) continue;
          const q = E.io3(sat(o.t / o.dur)), mx = (o.x0 + ex) / 2 + o.bx, my = Math.min(o.y0, B.y) + o.by;
          o.px = o.x; o.py = o.y;
          o.x = (1 - q) * (1 - q) * o.x0 + 2 * (1 - q) * q * mx + q * q * ex;
          o.y = (1 - q) * (1 - q) * o.y0 + 2 * (1 - q) * q * my + q * q * B.y;
          if (o.t >= o.dur) { xp += o.v; fx.spark(ex, B.y, 4, HL, 0.5); orbs.splice(i, 1); }
        }
        // bar + level-ups (the bar fills to the end before it resets)
        const nd = need(level);
        fill.t = Math.min(1.02, xp / nd); fill.step(dt);
        if (xp >= nd && fill.x > 0.99) {
          xp -= nd; level++; fill.x = 0; fill.v = 0; flash = 1; banner = 0; badge.v = 16;
          fx.confetti(B.cx, B.cy, 46, 1.1, 0.9); fx.spark(B.cx, B.cy, 22, HL, 1.2);
        }
        shown.t = Math.min(xp, need(level)); shown.step(dt);
        badge.step(dt); flash = Math.max(0, flash - dt * 2.2); if (banner >= 0) { banner += dt; if (banner > 2) banner = -1; }
        fx.step(dt);

        // ── draw
        x.clearRect(0, 0, w, h);
        // rays behind the badge right after a level-up
        if (banner >= 0 && banner < 1.2) {
          const q = banner / 1.2; x.save(); x.translate(B.cx, B.cy); x.rotate(now * 0.8); x.globalAlpha = (1 - q) * 0.5; x.fillStyle = HL;
          for (let k = 0; k < 12; k++) { x.rotate(TAU / 12); x.beginPath(); x.moveTo(0, 0); x.lineTo(B.R * (2.4 + q), -B.R * 0.32); x.lineTo(B.R * (2.4 + q), B.R * 0.32); x.fill(); }
          x.restore(); x.globalAlpha = 1;
        }
        // badge
        x.save(); x.translate(B.cx, B.cy); x.scale(badge.x, badge.x);
        x.fillStyle = INK; x.beginPath(); x.arc(0, 0, B.R, 0, TAU); x.fill();
        x.strokeStyle = HL; x.lineWidth = 1.5; x.beginPath(); x.arc(0, 0, B.R - 4, 0, TAU); x.stroke();
        x.textAlign = 'center'; x.textBaseline = 'middle'; heavy(x, String(level), 0, 1, 19 * u, CARD, 0.05);
        x.restore();
        // labels + bar
        x.textBaseline = 'alphabetic'; x.textAlign = 'left'; x.fillStyle = INK; x.font = font(13 * u); x.fillText(`Level ${level}`, B.x0, B.y - B.hh - 7);
        x.textAlign = 'right'; x.fillStyle = MUTED; x.font = font(11 * u); x.fillText(`${shown.step(0)} / ${need(level)} XP`, B.x1, B.y - B.hh - 7);
        rr(x, B.x0, B.y - B.hh, B.x1 - B.x0, B.hh * 2, B.hh); x.fillStyle = PAPER2; x.fill();
        const fw = (B.x1 - B.x0) * clamp(fill.x, 0, 1);
        if (fw > 1) { rr(x, B.x0, B.y - B.hh, Math.max(fw, B.hh * 2), B.hh * 2, B.hh); x.fillStyle = ACCENT; x.fill(); x.fillStyle = 'rgba(255,255,255,.25)'; x.fillRect(B.x0 + B.hh, B.y - B.hh + 2, Math.max(0, fw - B.hh * 2), 2); }
        if (flash > 0) { rr(x, B.x0, B.y - B.hh, B.x1 - B.x0, B.hh * 2, B.hh); x.fillStyle = `rgba(244,211,94,${flash})`; x.fill(); }
        x.strokeStyle = LINE; x.lineWidth = 1; rr(x, B.x0 + 0.5, B.y - B.hh + 0.5, B.x1 - B.x0 - 1, B.hh * 2 - 1, B.hh); x.stroke();
        for (let k = 1; k < 4; k++) { const tx = lerp(B.x0, B.x1, k / 4); x.fillStyle = 'rgba(20,20,20,.12)'; x.fillRect(tx, B.y - B.hh + 3, 1, B.hh * 2 - 6); }
        // middle: banner or next-level hint
        const my = B.y + (h * 0.56 - 12 - B.y) / 2 + 6;
        x.textAlign = 'center'; x.textBaseline = 'middle';
        if (banner >= 0) {
          const a = sat(banner / 0.2) * (1 - sat((banner - 1.6) / 0.4)), sc = E.back(sat(banner / 0.45), 2.2);
          x.globalAlpha = a; x.save(); x.translate(w / 2, my - 6); x.scale(sc, sc); heavy(x, 'Level up!', 0, 0, 30 * u, INK, 0.045); x.restore();
          x.fillStyle = ACCENT; x.font = font(12 * u); x.fillText(`Level ${level} unlocked · next needs ${need(level)} XP`, w / 2, my + 20 * u); x.globalAlpha = 1;
        } else {
          x.fillStyle = MUTED; x.font = font(12 * u); x.fillText(`${need(level) - Math.round(Math.min(xp, need(level)))} XP to level ${level + 1}`, w / 2, my);
        }
        // orbs
        for (const o of orbs) {
          if (o.t < 0) continue;
          x.strokeStyle = 'rgba(226,167,46,.45)'; x.lineWidth = 3; x.lineCap = 'round'; x.beginPath(); x.moveTo(o.px, o.py); x.lineTo(o.x, o.y); x.stroke();
          x.fillStyle = HL; x.beginPath(); x.arc(o.x, o.y, 4.2, 0, TAU); x.fill(); x.strokeStyle = GOLD; x.lineWidth = 1; x.stroke();
        }
        fx.draw(x);
        const say = `${level}|${Math.round(Math.min(xp, need(level)) / 5)}`;
        if (say !== said) { said = say; api.read({ level: String(level), xp: `${Math.round(Math.min(xp, need(level)))} / ${need(level)}`, 'orbs in flight': String(orbs.length) }); }
      });
      return { start() { idle.poke(); L.start(); }, stop() { L.stop(); }, act(k) { if (k === 'reset') reset(); } };
    },
  });

  css(`
  .gm-xp-q{left:12px;right:12px;bottom:12px;display:grid;grid-template-columns:1fr 1fr;gap:6px}
  .gm-chip{position:relative;overflow:hidden;display:flex;flex-direction:column;align-items:flex-start;gap:3px;padding:7px 10px;border:1px solid var(--line);background:#fff;border-radius:8px;font:inherit;font-size:12px;line-height:1.1;color:var(--ink);cursor:pointer;text-align:left;transition:transform .15s var(--ease),border-color .2s}
  .gm-chip:hover{border-color:var(--ink)}
  .gm-chip:active{transform:scale(.97)}
  .gm-chip b{font-weight:400;font-size:11px;color:var(--accent)}
  .gm-chip.done{color:var(--muted);cursor:default;border-color:var(--line)}
  .gm-chip.done b{color:var(--muted)}
  .gm-chip.done b::before{content:'✓ ';color:var(--ink)}
  .gm-chip::after{content:'';position:absolute;left:0;bottom:0;height:2px;width:calc(var(--p,0) * 100%);background:var(--ink);opacity:.3}
  `);

  /* ───────── Streak flame ───────── */
  const TIERS = [
    { n: 'Ember', at: 0, c: ['#B3AFA6', '#D9D6CE', '#F3F2EE'] },
    { n: 'Spark', at: 1, c: ['#F08C2E', '#F4D35E', '#FFF6D6'] },
    { n: 'Flame', at: 3, c: ['#E8462B', '#F4A23A', '#FCE6A0'] },
    { n: 'Blaze', at: 7, c: ['#B8281A', '#E8462B', '#F4D35E'] },
    { n: 'Inferno', at: 14, c: ['#4B3BC4', '#3D6FD9', '#CFEAFF'] },
  ];
  const tierOf = (s) => TIERS.reduce((a, t) => (s >= t.at ? t : a), TIERS[0]);

  add({
    section: SEC,
    name: 'Streak flame',
    desc: 'Check in each day to feed the flame: it grows with the streak and changes colour at milestones. Miss a day and it gutters out, unless a streak freeze saves it.',
    stack: 'Canvas 2D · procedural flame · particles',
    thought: [
      ['Idea', 'A streak is a promise to yourself, and a number alone is easy to shrug off. A flame that you keep alive turns it into something you care for: it grows when you show up and you can see exactly what you would lose.'],
      ['How', 'The flame is three layered teardrops (outer, middle and core) whose height, sway and flicker come from a few sine waves, with embers rising off the top. Its size follows the streak on a spring, and checking in sends a spark from today’s circle into the flame, which flares as it lands.'],
      ['Detail', 'Milestones at 3, 7 and 14 days change the colour (all the way to a blue inferno), so long streaks look different, not only bigger. A missed day doesn’t vanish quietly: the flame gutters to smoke first. A streak freeze, earned every 7 days, turns the missed day icy and keeps the streak, which softens the loss without making it meaningless.'],
    ],
    controls: [
      { type: 'toggle', key: 'freeze', label: 'Streak freezes', value: true },
      { type: 'toggle', key: 'auto', label: 'Play on its own', value: true },
      { type: 'button', key: 'checkin', label: 'Check in' },
      { type: 'button', key: 'miss', label: 'Miss a day' },
    ],
    build(s, P, api) {
      const cv = IX.canvas(s), x = cv.ctx, fx = FX(), idle = idler(s, 3500);
      const bar = document.createElement('div'); bar.className = 'gm-ov gm-row';
      bar.innerHTML = '<button class="gm-btn" data-a="in">Check in</button><button class="gm-btn gm-ghost" data-a="miss">Miss a day</button>';
      s.appendChild(bar);
      const bIn = bar.children[0];
      bar.children[0].onclick = () => act('checkin'); bar.children[1].onclick = () => act('miss');
      const LET = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
      let streak = 4, best = 4, freezes = 1, dayNo = 4, days = ['done', 'done', 'done', 'done', 'open'], busy = 0, autoT = 0, said = '', lost = 0, iced = 0;
      let spark = null, emb = [], slide = spring(0, 170, 20);
      const size = spring(0, 120, 14), flare = spring(0, 260, 9);
      let w = 1, h = 1, u = 1;
      const want = () => (streak ? 0.34 + 0.66 * Math.sqrt(Math.min(streak, 30) / 30) : 0.22);
      size.x = size.t = want();
      cv.onresize = () => { w = cv.w; h = cv.h; u = clamp(Math.min(w, h * 1.16) / 300, 0.8, 1.5); };
      cv.onresize();
      const rowY = () => h - 64 * u, slotX = (i, n) => w / 2 + (i - (n - 1) / 2) * 30 * u;

      function act(k) {
        if (busy > 0 || days[days.length - 1] !== 'open') return;
        const n = Math.min(days.length, 7), tx = slotX(n - 1, n), ty = rowY();
        if (k === 'checkin') {
          days[days.length - 1] = 'done';
          spark = { t: 0, x0: tx, y0: ty };
          busy = 1.15;
        } else if (k === 'miss') {
          if (P.freeze && freezes > 0) { days[days.length - 1] = 'frozen'; freezes--; iced = 1; fx.text(w / 2, h * 0.2, 'Freeze used', BLUE, 14); }
          else { days[days.length - 1] = 'missed'; if (streak) { lost = 1; fx.text(w / 2, h * 0.2, `${streak}-day streak lost`, MUTED, 13); } streak = 0; size.t = want(); }
          busy = 1.1;
        }
      }
      function land() {
        const before = tierOf(streak);
        streak++; best = Math.max(best, streak); size.t = want(); flare.v = 9;
        const t = tierOf(streak), fy = h * 0.46;
        fx.spark(w / 2, fy - 20 * u, 16, t.c[1], 0.9);
        if (t !== before) { fx.text(w / 2, h * 0.16, t.n + '!', t.c[0], 18); fx.confetti(w / 2, fy - 30, 40); }
        if (streak % 7 === 0 && freezes < 2) { freezes++; fx.text(w * 0.82, 24 * u, '+1 freeze', BLUE, 12); }
      }
      function nextDay() { days.push('open'); dayNo++; if (days.length > 7) { days.shift(); slide.x = 1; slide.v = 0; } }

      function flame(cx, by, r, H, sw, col) {
        x.fillStyle = col; x.beginPath(); x.moveTo(cx + sw, by - H);
        x.bezierCurveTo(cx + sw * 0.5 + r * 0.25, by - H * 0.6, cx + r * 1.08, by - r * 1.2, cx + r, by - r * 0.1);
        x.arc(cx, by - r * 0.1, r, 0, Math.PI);
        x.bezierCurveTo(cx - r * 1.08, by - r * 1.2, cx + sw * 0.5 - r * 0.25, by - H * 0.6, cx + sw, by - H);
        x.fill();
      }
      function flake(cx, cy, r, col) { x.strokeStyle = col; x.lineWidth = 1.2; x.beginPath(); for (let k = 0; k < 3; k++) { const a = (k * Math.PI) / 3; x.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); x.lineTo(cx - Math.cos(a) * r, cy - Math.sin(a) * r); } x.stroke(); }

      const L = loop((dt, now) => {
        if (P.auto && idle.idle() && busy <= 0) { autoT -= dt; if (autoT <= 0) { act(Math.random() < 0.86 ? 'checkin' : 'miss'); autoT = 0.6; } }
        if (busy > 0) { busy -= dt; if (busy <= 0) nextDay(); }
        bIn.disabled = busy > 0;
        if (spark) { spark.t += dt; if (spark.t >= 0.55) { spark = null; land(); } }
        size.step(dt); flare.step(dt); slide.step(dt); fx.step(dt);
        lost = Math.max(0, lost - dt * 0.8); iced = Math.max(0, iced - dt * 0.6);
        const tier = tierOf(streak), C = tier.c;
        const cx = w / 2, by = h * 0.46, sz = size.x * (1 + 0.12 * flare.x);
        const r = 26 * u * sz, H = 92 * u * sz * (1 + 0.06 * Math.sin(now * 11) + 0.04 * Math.sin(now * 17.3));
        const sw = r * (0.35 * Math.sin(now * 3.1) + 0.15 * Math.sin(now * 7.7));
        // embers (or smoke when the flame has gone out)
        if (Math.random() < dt * (streak ? 10 * sz : 4)) emb.push({ x: cx + rand(-r, r) * 0.6, y: by - H * 0.6, vx: rand(-14, 14), vy: -rand(30, 70), t: 0, life: rand(0.7, 1.4), smoke: !streak });
        for (let i = emb.length - 1; i >= 0; i--) { const e = emb[i]; e.t += dt; e.x += (e.vx + Math.sin(now * 4 + i) * 10) * dt; e.y += e.vy * dt; if (e.t > e.life) emb.splice(i, 1); }

        x.clearRect(0, 0, w, h);
        // glow
        const g = x.createRadialGradient(cx, by - H * 0.35, 0, cx, by - H * 0.35, H * 0.95 + 1);
        g.addColorStop(0, streak ? C[1] + '55' : 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        x.fillStyle = g; x.fillRect(0, 0, w, h);
        // wick + base
        x.fillStyle = PAPER2; x.beginPath(); x.ellipse(cx, by + 4 * u, 34 * u, 6 * u, 0, 0, TAU); x.fill();
        for (const e of emb) { const a = 1 - e.t / e.life; x.globalAlpha = a * (e.smoke ? 0.35 : 0.9); x.fillStyle = e.smoke ? MUTED : C[1]; x.beginPath(); x.arc(e.x, e.y, (e.smoke ? 4 + e.t * 8 : 1.6) * u, 0, TAU); x.fill(); }
        x.globalAlpha = 1;
        flame(cx, by, r, H, sw, C[0]);
        flame(cx, by, r * 0.68, H * 0.7, sw * 0.7, C[1]);
        flame(cx, by + 1, r * 0.4, H * 0.42, sw * 0.4, C[2]);
        if (iced > 0) { x.globalAlpha = iced; x.strokeStyle = BLUE; x.lineWidth = 2; x.beginPath(); x.arc(cx, by - H * 0.38, H * 0.62 + 8, 0, TAU); x.stroke(); x.fillStyle = 'rgba(61,111,217,.08)'; x.fill(); x.globalAlpha = 1; }
        // count
        x.textAlign = 'center'; x.textBaseline = 'middle';
        heavy(x, String(streak), cx, h * 0.585, 26 * u, streak ? INK : MUTED, 0.05);
        x.fillStyle = MUTED; x.font = font(11 * u); x.fillText(`day streak · ${tier.n.toLowerCase()} · best ${best}`, cx, h * 0.665);
        // freezes
        x.textAlign = 'right'; x.fillStyle = P.freeze ? BLUE : LINE; x.font = font(12 * u); x.fillText(`× ${freezes}`, w - 14, 22 * u); flake(w - 14 - 30 * u, 22 * u, 6 * u, P.freeze ? BLUE : LINE);
        // week row (slides left when a new day comes in)
        const n = Math.min(days.length, 7), ry = rowY(), R = 11 * u, off = slide.x * 30 * u;
        for (let i = 0; i < n; i++) {
          const st = days[days.length - n + i], X = slotX(i, n) + off, d = (dayNo - (n - 1 - i) + 7 * 50) % 7;
          x.beginPath(); x.arc(X, ry, R, 0, TAU);
          if (st === 'done') { x.fillStyle = ACCENT; x.fill(); check(x, X, ry, R * 1.1, CARD, 1.8); }
          else if (st === 'frozen') { x.fillStyle = '#E3ECFB'; x.fill(); x.strokeStyle = BLUE; x.lineWidth = 1; x.stroke(); flake(X, ry, R * 0.55, BLUE); }
          else if (st === 'missed') { x.fillStyle = PAPER2; x.fill(); x.strokeStyle = MUTED; x.lineWidth = 1.2; x.beginPath(); x.moveTo(X - R * 0.4, ry - R * 0.4); x.lineTo(X + R * 0.4, ry + R * 0.4); x.moveTo(X + R * 0.4, ry - R * 0.4); x.lineTo(X - R * 0.4, ry + R * 0.4); x.stroke(); }
          else { x.fillStyle = '#fff'; x.fill(); x.strokeStyle = INK; x.lineWidth = 1.4 + 0.6 * Math.sin(now * 5); x.stroke(); x.fillStyle = INK; x.font = font(10 * u); x.textAlign = 'center'; x.fillText(LET[d], X, ry + 1); }
          x.fillStyle = i === n - 1 ? INK : MUTED; x.font = font(9 * u); x.textAlign = 'center'; x.fillText(i === n - 1 ? 'today' : LET[d], X, ry + R + 9 * u);
        }
        // the spark that carries today's check-in into the flame
        if (spark) {
          const q = E.io3(sat(spark.t / 0.55)), X0 = spark.x0, Y0 = spark.y0, X1 = cx, Y1 = by - H * 0.3, mx = (X0 + X1) / 2 + 40 * u, my = Math.min(Y0, Y1) - 10;
          const px = (1 - q) * (1 - q) * X0 + 2 * (1 - q) * q * mx + q * q * X1, py = (1 - q) * (1 - q) * Y0 + 2 * (1 - q) * q * my + q * q * Y1;
          x.fillStyle = HL; x.beginPath(); x.arc(px, py, 4.5 * u, 0, TAU); x.fill(); x.strokeStyle = ACCENT; x.lineWidth = 1; x.stroke();
        }
        if (lost > 0) { x.globalAlpha = lost * 0.16; x.fillStyle = MUTED; x.fillRect(0, 0, w, h); x.globalAlpha = 1; }
        fx.draw(x);
        const say = `${streak}|${best}|${freezes}|${tier.n}`;
        if (say !== said) { said = say; api.read({ streak: `${streak} days`, best: `${best} days`, flame: tier.n, freezes: String(freezes) }); }
      });
      return { start() { idle.poke(); L.start(); }, stop() { L.stop(); }, act };
    },
  });

  css(`
  .gm-row{left:0;right:0;bottom:12px;display:flex;justify-content:center;gap:8px}
  .gm-ghost{background:transparent;color:var(--ink);box-shadow:inset 0 0 0 1px var(--line)}
  `);

  /* ───────── Badge unlock ───────── */
  const BADGES = {
    'Quick learner': { goal: 10, unit: 'lessons', emblem: 'bolt', rarity: 'Rare', pct: 8 },
    'Night owl': { goal: 5, unit: 'late sessions', emblem: 'moon', rarity: 'Uncommon', pct: 21 },
    Perfectionist: { goal: 3, unit: 'perfect scores', emblem: 'star', rarity: 'Epic', pct: 2 },
  };
  add({
    section: SEC,
    name: 'Badge unlock',
    desc: 'Make progress and the ring around a locked badge fills. Complete it and the badge flips to gold, ribbons drop and a shine sweeps across. Tilt it with your cursor.',
    stack: 'Canvas 2D · fake 3D flip · springs',
    thought: [
      ['Idea', 'An achievement is a promise made visible before it is kept. The locked badge shows its silhouette and how far you are, so it works as a goal; unlocking it should feel like a small ceremony, not a toast that slides away.'],
      ['How', 'The ring fills one segment per step on a spring. At the goal the badge dips (anticipation), flips by scaling its width through zero, and swaps the grey face for gold at the exact middle of the turn, so the change hides inside the motion. Then rays, ribbons, a shine sweep and confetti arrive in sequence rather than all at once.'],
      ['Detail', 'Rarity (“8% of learners have this”) tells you what the badge is worth, which matters more than the art. Once unlocked the badge follows your cursor with a small tilt and a moving highlight, so it feels like an object you hold rather than an icon.'],
    ],
    controls: [
      { type: 'choice', key: 'badge', label: 'Badge', options: Object.keys(BADGES), value: 'Quick learner' },
      { type: 'toggle', key: 'auto', label: 'Play on its own', value: true },
      { type: 'button', key: 'step', label: '+1 progress' },
      { type: 'button', key: 'reset', label: 'Reset' },
    ],
    build(s, P, api) {
      const cv = IX.canvas(s), x = cv.ctx, fx = FX(), idle = idler(s, 3000), ptr = IX.pointer(s);
      cv.c.classList.add('gm-hit');
      const bar = document.createElement('div'); bar.className = 'gm-ov gm-row'; bar.innerHTML = '<button class="gm-btn">+1 lesson</button>'; s.appendChild(bar);
      const btn = bar.firstChild;
      let count = 0, ut = -1, autoT = 0, said = '';
      const ring = spring(0, 160, 17), pop = spring(1, 380, 13), tx = spring(0, 90, 12), ty = spring(0, 90, 12), drop = spring(0, 120, 10);
      let w = 1, h = 1, u = 1;
      cv.onresize = () => { w = cv.w; h = cv.h; u = clamp(Math.min(w, h * 1.16) / 300, 0.8, 1.5); };
      cv.onresize();
      const B = () => BADGES[P.badge];
      const label = () => { btn.textContent = ut >= 0 ? 'Next badge' : `+1 ${B().unit.replace(/s$/, '')}`; };
      label();
      function step() {
        if (ut >= 0) { next(); return; }
        count = Math.min(B().goal, count + 1); ring.t = count / B().goal; pop.v = 6;
        const a = -Math.PI / 2 + ring.t * TAU, R = 52 * u;
        fx.spark(w / 2 + Math.cos(a) * R, h * 0.4 + Math.sin(a) * R, 6, ACCENT, 0.5);
        if (count === B().goal) { ut = 0; label(); }
      }
      function reset() { count = 0; ut = -1; ring.x = ring.t = 0; drop.x = drop.t = 0; fx.clear(); label(); }
      function next() { const k = Object.keys(BADGES); const n = k[(k.indexOf(P.badge) + 1) % k.length]; P.badge = n; api.set('badge', n); reset(); }
      btn.onclick = step;
      cv.c.addEventListener('pointerdown', (e) => { const r = cv.c.getBoundingClientRect(); if (Math.hypot(e.clientX - r.left - w / 2, e.clientY - r.top - h * 0.4) < 60 * u) step(); });

      function emblem(kind, r, col) {
        x.fillStyle = col;
        if (kind === 'bolt') { const p = [[0.12, -0.62], [-0.36, 0.08], [-0.03, 0.08], [-0.14, 0.62], [0.36, -0.1], [0.03, -0.1]]; x.beginPath(); p.forEach(([a, b]) => x.lineTo(a * r, b * r)); x.closePath(); x.fill(); }
        else if (kind === 'moon') { x.save(); x.beginPath(); x.arc(0, 0, r * 0.55, 0, TAU); x.clip(); x.beginPath(); x.arc(0, 0, r * 0.55, 0, TAU); x.arc(r * 0.3, -r * 0.18, r * 0.46, 0, TAU, true); x.fill('evenodd'); x.restore(); }
        else { starPath(x, 0, 0, r * 0.58, r * 0.25); x.fill(); }
      }
      function medal(R, gold, kind, lx, ly) {
        // serrated rim
        starPath(x, 0, 0, R, R * 0.93, 22, 0);
        if (gold) { const g = x.createLinearGradient(-R, -R, R, R); g.addColorStop(0, '#F7D774'); g.addColorStop(0.55, GOLD); g.addColorStop(1, '#A8730F'); x.fillStyle = g; } else x.fillStyle = LINE;
        x.fill();
        x.beginPath(); x.arc(0, 0, R * 0.8, 0, TAU);
        if (gold) { const g = x.createRadialGradient(-R * 0.3 + lx * R * 0.3, -R * 0.35 + ly * R * 0.3, 2, 0, 0, R * 0.9); g.addColorStop(0, '#FFF3C4'); g.addColorStop(0.6, '#EFC458'); g.addColorStop(1, '#C8901E'); x.fillStyle = g; } else x.fillStyle = PAPER2;
        x.fill();
        x.strokeStyle = gold ? 'rgba(120,80,10,.45)' : 'rgba(20,20,20,.12)'; x.lineWidth = 1; x.beginPath(); x.arc(0, 0, R * 0.68, 0, TAU); x.stroke();
        x.save(); x.translate(lx * 3, ly * 3); emblem(kind, R * 0.75, gold ? '#8A5A08' : '#C9C5BC'); x.restore();
        if (!gold) { // padlock
          x.save(); x.translate(R * 0.55, R * 0.55); x.fillStyle = INK; rr(x, -7, -4, 14, 11, 2); x.fill();
          x.strokeStyle = INK; x.lineWidth = 2; x.beginPath(); x.arc(0, -4, 4.5, Math.PI, 0); x.stroke(); x.restore();
        }
      }

      const L = loop((dt, now) => {
        if (P.auto && idle.idle()) { autoT -= dt; if (autoT <= 0) { if (ut < 0) { step(); autoT = 0.55; } else if (ut > 3.2) { next(); autoT = 0.8; } } }
        if (ut >= 0) ut += dt;
        ring.step(dt); pop.step(dt); fx.step(dt);
        const unlocked = ut >= 0.62;
        if (ut >= 0.9 && drop.t === 0) { drop.t = 1; fx.confetti(w / 2, h * 0.4, 60, 1.2); fx.spark(w / 2, h * 0.4, 20, HL, 1.3); }
        drop.step(dt);
        const inside = ptr.in && unlocked;
        tx.t = inside ? clamp((ptr.x - w / 2) / (w * 0.4), -1, 1) : Math.sin(now * 0.9) * 0.3 * (unlocked ? 1 : 0);
        ty.t = inside ? clamp((ptr.y - h * 0.4) / (h * 0.4), -1, 1) : Math.cos(now * 0.7) * 0.2 * (unlocked ? 1 : 0);
        tx.step(dt); ty.step(dt);

        x.clearRect(0, 0, w, h);
        const cx = w / 2, cy = h * 0.4, R = 40 * u, b = B();
        // rays
        if (unlocked) {
          const a = sat((ut - 0.7) / 0.5);
          x.save(); x.translate(cx, cy); x.rotate(now * 0.35); x.globalAlpha = 0.35 * a; x.fillStyle = HL;
          for (let k = 0; k < 14; k++) { x.rotate(TAU / 14); x.beginPath(); x.moveTo(0, 0); x.lineTo(R * 2.3, -R * 0.26); x.lineTo(R * 2.3, R * 0.26); x.fill(); }
          x.restore(); x.globalAlpha = 1;
        }
        // progress ring
        const RR = R + 12 * u;
        x.lineCap = 'round';
        x.strokeStyle = PAPER2; x.lineWidth = 5 * u; x.beginPath(); x.arc(cx, cy, RR, 0, TAU); x.stroke();
        if (ring.x > 0.002) { x.strokeStyle = unlocked ? GOLD : ACCENT; x.beginPath(); x.arc(cx, cy, RR, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(ring.x, 0, 1)); x.stroke(); }
        for (let k = 0; k < b.goal; k++) { const a = -Math.PI / 2 + (k / b.goal) * TAU; x.fillStyle = CARD; x.fillRect(cx + Math.cos(a) * RR - 1, cy + Math.sin(a) * RR - 1, 2, 2); }
        // ribbons
        if (drop.x > 0.01) {
          [[-1, ACCENT], [1, '#B8281A']].forEach(([sd, c]) => {
            x.save(); x.translate(cx + sd * R * 0.3, cy + R * 0.55); x.rotate(sd * 0.28); const L2 = R * 0.62 * drop.x;
            x.fillStyle = c; x.beginPath(); x.moveTo(-R * 0.2, 0); x.lineTo(R * 0.2, 0); x.lineTo(R * 0.2, L2); x.lineTo(0, L2 - R * 0.16); x.lineTo(-R * 0.2, L2); x.closePath(); x.fill(); x.restore();
          });
        }
        // the medal: dip, flip (width through zero), then tilt
        let sx = 1, sy = 1, gold = unlocked;
        if (ut >= 0 && ut < 0.25) { const q = ut / 0.25; sx = sy = 1 - 0.1 * E.out3(q); }
        else if (ut >= 0.25 && ut < 0.95) { const q = (ut - 0.25) / 0.7; sx = Math.abs(Math.cos(Math.PI * E.io3(q))) * 0.9 + 0.001; sy = 0.9 + 0.1 * Math.sin(Math.PI * q) + 0.0 * q; gold = q > 0.5; if (q > 0.5) sy = lerp(0.9, 1.08, (q - 0.5) * 2); }
        else if (ut >= 0.95) { const q = sat((ut - 0.95) / 0.5); sx = sy = lerp(1.08, 1, E.out3(q)); }
        const ps = 1 + 0.06 * (pop.x - 1);
        x.save(); x.translate(cx, cy); x.scale(sx * ps * (1 - Math.abs(tx.x) * 0.12), sy * ps * (1 - Math.abs(ty.x) * 0.12)); x.transform(1, ty.x * 0.04, tx.x * 0.04, 1, 0, 0);
        x.shadowColor = 'rgba(20,20,20,.25)'; x.shadowBlur = 12; x.shadowOffsetY = 6;
        starPath(x, 0, 0, R, R * 0.93, 22, 0); x.fillStyle = '#000'; x.fill();
        x.shadowColor = 'transparent';
        medal(R, gold, b.emblem, tx.x, ty.x);
        // shine sweep
        if (gold && ut > 1.0 && ut < 1.7) {
          const q = (ut - 1.0) / 0.7; x.save(); x.beginPath(); x.arc(0, 0, R, 0, TAU); x.clip();
          x.rotate(-0.5); const sxp = lerp(-R * 1.6, R * 1.6, E.io3(q)); const g = x.createLinearGradient(sxp - 14, 0, sxp + 14, 0);
          g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,.85)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(-R * 2, -R * 2, R * 4, R * 4); x.restore();
        }
        if (gold) { const g = x.createRadialGradient(-tx.x * R * 0.5 - R * 0.2, -ty.x * R * 0.5 - R * 0.3, 1, 0, 0, R); g.addColorStop(0, 'rgba(255,255,255,.35)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.arc(0, 0, R, 0, TAU); x.fill(); }
        x.restore();
        // text
        x.textAlign = 'center'; x.textBaseline = 'middle';
        const ty0 = h * 0.4 + RR + 22 * u;
        x.fillStyle = INK; x.font = font(15 * u); x.fillText(P.badge, cx, ty0);
        x.font = font(11 * u);
        if (unlocked) { x.globalAlpha = sat((ut - 0.9) / 0.4); x.fillStyle = ACCENT; x.fillText(`Unlocked · ${b.rarity} · ${b.pct}% of learners have it`, cx, ty0 + 17 * u); x.globalAlpha = 1; }
        else { x.fillStyle = MUTED; x.fillText(`${count} / ${b.goal} ${b.unit}`, cx, ty0 + 17 * u); }
        fx.draw(x);
        const say = `${P.badge}|${count}|${unlocked}`;
        if (say !== said) { said = say; api.read({ badge: P.badge, progress: `${count} / ${b.goal}`, state: unlocked ? 'unlocked' : 'locked', rarity: `${b.rarity} · ${b.pct}%` }); }
      });
      return {
        start() { idle.poke(); L.start(); }, stop() { L.stop(); },
        update(k) { if (k === 'badge') reset(); },
        act(k) { if (k === 'step') step(); if (k === 'reset') reset(); },
      };
    },
  });

  /* ───────── Prize wheel ───────── */
  const PRIZES = [['50 XP', 3], ['Gem', 2], ['2× XP', 2], ['Try again', 3], ['100 XP', 2], ['Chest', 1.5], ['10 XP', 3], ['Jackpot', 0.5]];
  add({
    section: SEC,
    name: 'Prize wheel',
    desc: 'Flick the wheel (or press Spin). The flapper clicks over every peg, the wheel slows on friction and the prize it lands on lights up. Switch on the odds to see what each slice is really worth.',
    stack: 'Canvas 2D · angular momentum · springs',
    thought: [
      ['Idea', 'A wheel turns a random reward into a moment you take part in: you throw it, you watch it slow, you hear it click. The suspense is the reward as much as the prize, so the motion has to feel physical and fair.'],
      ['How', 'Dragging tracks the pointer’s angle around the centre, so the wheel turns with your hand, and the release speed becomes its spin. Friction slows it in proportion to its speed, and each peg that passes kicks a springy flapper and steals a little speed, which gives the familiar slowing tick-tick-tick at the end.'],
      ['Detail', 'With weighted slices the size of each slice is its true chance, and “Show odds” prints the percentages, so the rarity of the jackpot is honest and visible instead of hidden behind equal slices. The lights around the rim chase while it spins and blink on the result, and everything except the winning slice dims.'],
    ],
    controls: [
      { type: 'choice', key: 'slices', label: 'Slices', options: ['Weighted', 'Equal'], value: 'Weighted' },
      { type: 'toggle', key: 'odds', label: 'Show odds', value: false },
      { type: 'toggle', key: 'auto', label: 'Spin on its own', value: true },
      { type: 'button', key: 'spin', label: 'Spin' },
    ],
    build(s, P, api) {
      const cv = IX.canvas(s), x = cv.ctx, fx = FX(), idle = idler(s, 3000);
      cv.c.style.touchAction = 'none'; cv.c.classList.add('gm-hit');
      let a = 0, om = 0, drag = null, seg = -1, landed = -1, landT = 0, spins = 0, autoT = 1, said = '', lastA = 0;
      const flap = spring(0, 700, 16);
      let w = 1, h = 1, u = 1, cx = 0, cy = 0, R = 1;
      cv.onresize = () => { w = cv.w; h = cv.h; u = clamp(Math.min(w, h * 1.16) / 300, 0.8, 1.5); R = Math.min(w, h) * 0.38; cx = w / 2; cy = h * 0.53; };
      cv.onresize();
      const weights = () => PRIZES.map((p) => (P.slices === 'Equal' ? 1 : p[1]));
      const bounds = () => { const W = weights(), S = W.reduce((m, v) => m + v, 0); let acc = 0; return W.map((v) => { const s0 = acc; acc += (v / S) * TAU; return [s0, acc, v / S]; }); };
      const norm = (v) => ((v % TAU) + TAU) % TAU;
      const under = (bs) => { const rel = norm(-Math.PI / 2 - a); return bs.findIndex(([s0, s1]) => rel >= s0 && rel < s1); };
      const COLS = [[ACCENT, CARD], [CARD, INK], [INK, CARD], [HL, INK]];

      function spin(dir = 1) { if (drag) return; om = dir * rand(13, 19); landed = -1; spins++; }
      const ang = (e) => { const r = cv.c.getBoundingClientRect(); return Math.atan2(e.clientY - r.top - cy, e.clientX - r.left - cx); };
      cv.c.addEventListener('pointerdown', (e) => {
        const r = cv.c.getBoundingClientRect(), d = Math.hypot(e.clientX - r.left - cx, e.clientY - r.top - cy);
        if (d > R * 1.08) return;
        if (d < R * 0.22) { spin(1); return; }
        drag = { p: ang(e), t: performance.now(), v: 0 }; om = 0; landed = -1; cv.c.setPointerCapture(e.pointerId);
      });
      cv.c.addEventListener('pointermove', (e) => {
        if (!drag) return;
        const p = ang(e), now = performance.now(); let d = p - drag.p; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU;
        a += d; const dt = Math.max(1, now - drag.t) / 1000; drag.v = lerp(drag.v, d / dt, 0.5); drag.p = p; drag.t = now;
      });
      const up = () => { if (!drag) return; const v = performance.now() - drag.t > 120 ? 0 : drag.v; om = clamp(v, -26, 26); if (Math.abs(om) > 3) spins++; else om = 0; drag = null; };
      cv.c.addEventListener('pointerup', up); cv.c.addEventListener('pointercancel', up);

      const L = loop((dt, now) => {
        const bs = bounds();
        if (P.auto && idle.idle() && !drag && om === 0) { autoT -= dt; if (autoT <= 0) { spin(1); autoT = 2.6; } }
        if (!drag && om !== 0) {
          om -= Math.sign(om) * (0.55 + 0.33 * Math.abs(om)) * dt;
          a += om * dt;
          if (Math.abs(om) < 0.06) {
            om = 0; landed = under(bs); landT = 0;
            const p = PRIZES[landed][0];
            if (p === 'Jackpot') { fx.confetti(cx, cy - R * 0.3, 90, 1.4, 1.1); fx.text(cx, cy - R - 8, 'JACKPOT', ACCENT, 20); }
            else if (p === 'Try again') fx.text(cx, cy - R - 8, 'So close', MUTED, 15);
            else { fx.confetti(cx, cy - R * 0.3, 34); fx.text(cx, cy - R - 8, p, INK, 17); }
          }
        }
        const sNow = under(bs);
        if (sNow !== seg) { if (seg !== -1 && Math.abs(a - lastA) > 0) { const sp = drag ? Math.abs(drag.v) : Math.abs(om); flap.v += -Math.sign(drag ? drag.v : om || 1) * Math.min(sp, 14) * 6; if (!drag && Math.abs(om) < 7) om *= 0.985; } seg = sNow; }
        lastA = a;
        flap.step(dt); fx.step(dt); landT += dt;

        x.clearRect(0, 0, w, h);
        // shadow + rim
        x.fillStyle = 'rgba(20,20,20,.08)'; x.beginPath(); x.ellipse(cx, cy + R + 10 * u, R * 0.8, 6 * u, 0, 0, TAU); x.fill();
        x.fillStyle = INK; x.beginPath(); x.arc(cx, cy, R + 9 * u, 0, TAU); x.fill();
        // slices
        x.save(); x.translate(cx, cy); x.rotate(a);
        bs.forEach(([s0, s1, f], i) => {
          const [bg, fg] = COLS[i % 4];
          x.fillStyle = bg; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, R, s0, s1); x.closePath(); x.fill();
          if (landed >= 0 && i !== landed) { x.fillStyle = 'rgba(251,250,247,.62)'; x.fill(); }
          x.strokeStyle = 'rgba(20,20,20,.25)'; x.lineWidth = 1; x.beginPath(); x.moveTo(0, 0); x.lineTo(Math.cos(s0) * R, Math.sin(s0) * R); x.stroke();
          const mid = (s0 + s1) / 2, span = s1 - s0;
          x.save(); x.rotate(mid); x.fillStyle = fg; x.textAlign = 'right'; x.textBaseline = 'middle';
          const px = Math.min(12 * u, span * R * 0.42);
          if (px > 6) { x.font = font(px); x.fillText(PRIZES[i][0], R - 10 * u, 0); }
          if (P.odds) { x.globalAlpha = 0.75; x.font = font(Math.max(7, px * 0.75)); x.textAlign = 'left'; x.fillText(`${(f * 100).toFixed(f < 0.1 ? 1 : 0)}%`, R * 0.25, 0); x.globalAlpha = 1; }
          x.restore();
          // peg
          x.fillStyle = CARD; x.beginPath(); x.arc(Math.cos(s0) * (R + 1), Math.sin(s0) * (R + 1), 2.6 * u, 0, TAU); x.fill();
        });
        if (landed >= 0) { const [s0, s1] = bs[landed]; x.strokeStyle = HL; x.lineWidth = 3 + Math.sin(landT * 8) * 1.2; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, R - 1.5, s0, s1); x.closePath(); x.stroke(); }
        x.restore();
        // rim bulbs: chase while spinning, blink on a result
        const nB = 24, spinning = Math.abs(om) > 0.2 || drag;
        for (let k = 0; k < nB; k++) {
          const t = (k / nB) * TAU, on = spinning ? (k + Math.floor(now * 14)) % 3 === 0 : landed >= 0 ? Math.floor(landT * 4) % 2 === 0 : k % 2 === 0;
          x.fillStyle = on ? HL : '#4a4740'; x.beginPath(); x.arc(cx + Math.cos(t) * (R + 4.5 * u), cy + Math.sin(t) * (R + 4.5 * u), 1.7 * u, 0, TAU); x.fill();
        }
        // hub
        x.fillStyle = CARD; x.strokeStyle = INK; x.lineWidth = 2; x.beginPath(); x.arc(cx, cy, R * 0.2, 0, TAU); x.fill(); x.stroke();
        x.textAlign = 'center'; x.textBaseline = 'middle';
        if (landed >= 0) { const p = PRIZES[landed][0]; x.fillStyle = p === 'Jackpot' ? ACCENT : INK; x.font = font(Math.min(10.5 * u, R * 0.12)); x.fillText(p, cx, cy); }
        else { x.fillStyle = INK; x.font = font(11 * u); x.fillText(spinning ? '…' : 'Spin', cx, cy); }
        // flapper
        x.save(); x.translate(cx, cy - R - 13 * u); x.rotate(clamp(flap.x, -0.9, 0.9));
        x.fillStyle = ACCENT; x.strokeStyle = INK; x.lineWidth = 1.5; x.beginPath(); x.moveTo(-7 * u, 0); x.lineTo(7 * u, 0); x.lineTo(0, 20 * u); x.closePath(); x.fill(); x.stroke();
        x.fillStyle = INK; x.beginPath(); x.arc(0, 0, 3.2 * u, 0, TAU); x.fill(); x.restore();
        fx.draw(x);
        const rpm = Math.round((Math.abs(drag ? drag.v : om) * 60) / TAU);
        const say = `${spins}|${landed}|${Math.round(rpm / 5)}|${P.slices}`;
        if (say !== said) { said = say; api.read({ spins: String(spins), speed: `${rpm} rpm`, landed: landed >= 0 ? PRIZES[landed][0] : '—', 'its odds': landed >= 0 ? `${(bs[landed][2] * 100).toFixed(1)}%` : '—' }); }
      });
      return { start() { idle.poke(); L.start(); }, stop() { L.stop(); }, act(k) { if (k === 'spin') spin(1); }, update(k) { if (k === 'slices') landed = -1; } };
    },
  });

  /* ───────── Scratch card ───────── */
  function coin(x, cx, cy, r, tilt = 1) {
    x.save(); x.translate(cx, cy); x.scale(tilt, 1);
    x.fillStyle = '#B07A12'; x.beginPath(); x.arc(1.2, 1.2, r, 0, TAU); x.fill();
    const g = x.createLinearGradient(-r, -r, r, r); g.addColorStop(0, '#FBE7A1'); g.addColorStop(1, GOLD);
    x.fillStyle = g; x.beginPath(); x.arc(0, 0, r, 0, TAU); x.fill();
    x.strokeStyle = 'rgba(138,90,8,.55)'; x.lineWidth = Math.max(1, r * 0.1); x.beginPath(); x.arc(0, 0, r * 0.72, 0, TAU); x.stroke();
    starPath(x, 0, 0, r * 0.42, r * 0.18); x.fillStyle = 'rgba(138,90,8,.7)'; x.fill();
    x.restore();
  }
  function symbol(x, k, cx, cy, r) {
    if (k === 0) { starPath(x, cx, cy, r, r * 0.45); x.fillStyle = GOLD; x.fill(); }
    else if (k === 1) { x.fillStyle = BLUE; x.beginPath(); x.moveTo(cx, cy - r); x.lineTo(cx + r * 0.8, cy - r * 0.2); x.lineTo(cx, cy + r); x.lineTo(cx - r * 0.8, cy - r * 0.2); x.closePath(); x.fill(); x.fillStyle = 'rgba(255,255,255,.35)'; x.beginPath(); x.moveTo(cx, cy - r); x.lineTo(cx + r * 0.8, cy - r * 0.2); x.lineTo(cx, cy - r * 0.1); x.closePath(); x.fill(); }
    else { x.fillStyle = ACCENT; x.beginPath(); x.moveTo(cx, cy + r * 0.85); x.bezierCurveTo(cx - r * 1.3, cy - r * 0.1, cx - r * 0.55, cy - r * 1.05, cx, cy - r * 0.38); x.bezierCurveTo(cx + r * 0.55, cy - r * 1.05, cx + r * 1.3, cy - r * 0.1, cx, cy + r * 0.85); x.fill(); }
  }
  add({
    section: SEC,
    name: 'Scratch card',
    desc: 'Scratch the silver foil with your cursor or finger. Flakes come off where you scratch, and once you have cleared enough the rest falls away and the prize is revealed.',
    stack: 'Canvas 2D · destination-out · coverage sampling',
    thought: [
      ['Idea', 'A reveal you do yourself. The prize was decided the moment the card appeared, but uncovering it a stroke at a time turns a plain result into a small ritual, and the effort makes the outcome feel like yours.'],
      ['How', 'The foil is its own canvas, and scratching draws thick round strokes onto it with the destination-out blend, which erases instead of paints. A tiny copy of the foil is read a few times a second to count how much has been cleared.'],
      ['Detail', 'Nobody wants to scrub every corner, so past a threshold (55%) the remaining foil fades away by itself and the result plays. Flakes of foil fall from the coin as you scratch, which makes it feel physical. On a “no match” card the reveal stays calm instead of celebrating, so the wins still mean something.'],
    ],
    controls: [
      { type: 'choice', key: 'prize', label: 'Card', options: ['Coins', 'Match three'], value: 'Match three' },
      { type: 'range', key: 'brush', label: 'Coin size', min: 12, max: 44, step: 1, value: 26, unit: 'px' },
      { type: 'toggle', key: 'auto', label: 'Scratch on its own', value: true },
      { type: 'button', key: 'new', label: 'New card' },
    ],
    build(s, P, api) {
      const cv = IX.canvas(s), x = cv.ctx, fx = FX(), idle = idler(s, 3000), ptr = IX.pointer(s);
      cv.c.style.touchAction = 'none';
      const bar = document.createElement('div'); bar.className = 'gm-ov gm-row'; bar.innerHTML = '<button class="gm-btn gm-ghost">New card</button>'; s.appendChild(bar);
      bar.firstChild.onclick = () => deal();
      let w = 1, h = 1, u = 1, C = {}, cover = null, prize = null, probe = null, cleared = 0, fade = -1, won = false, result = '', scratching = false, last = null, flakes = [], probeT = 0, ph = 0, phOn = false, cards = 0, said = '';
      cv.onresize = () => { w = cv.w; h = cv.h; u = clamp(Math.min(w, h * 1.16) / 300, 0.8, 1.5); const cw = Math.min(w * 0.84, 300 * u), ch = Math.min(cw * 0.6, h * 0.56); C = { x: (w - cw) / 2, y: h * 0.08, w: cw, h: ch }; deal(true); };

      function paintPrize() {
        const dpr = Math.min(2, devicePixelRatio || 1), c = document.createElement('canvas'); c.width = C.w * dpr; c.height = C.h * dpr;
        const p = c.getContext('2d'); p.setTransform(dpr, 0, 0, dpr, 0, 0);
        p.fillStyle = '#fff'; p.fillRect(0, 0, C.w, C.h);
        p.strokeStyle = LINE; p.setLineDash([3, 3]); p.strokeRect(6.5, 6.5, C.w - 13, C.h - 13); p.setLineDash([]);
        p.textAlign = 'center'; p.textBaseline = 'middle';
        if (P.prize === 'Coins') {
          const amt = [50, 100, 250, 500, 1000][Math.floor(Math.random() * 5)];
          coin(p, C.w * 0.3, C.h * 0.5, C.h * 0.22); coin(p, C.w * 0.3 + C.h * 0.12, C.h * 0.44, C.h * 0.22);
          heavy(p, String(amt), C.w * 0.64, C.h * 0.44, C.h * 0.26, INK, 0.04); p.fillStyle = MUTED; p.font = font(C.h * 0.1); p.fillText('coins', C.w * 0.64, C.h * 0.68);
          won = true; result = `${amt} coins`;
        } else {
          const win = Math.random() < 0.4, k = Math.floor(Math.random() * 3);
          let S = win ? [k, k, k] : [0, 1, 2].map(() => Math.floor(Math.random() * 3)); if (!win && S[0] === S[1] && S[1] === S[2]) S[2] = (S[2] + 1) % 3;
          S.forEach((v, i) => { const X = C.w * (0.22 + i * 0.28); p.fillStyle = PAPER; rr(p, X - C.h * 0.2, C.h * 0.18, C.h * 0.4, C.h * 0.46, 6); p.fill(); symbol(p, v, X, C.h * 0.41, C.h * 0.13); });
          p.fillStyle = win ? ACCENT : MUTED; p.font = font(C.h * 0.1); p.fillText(win ? 'Three of a kind · you win' : 'No match this time', C.w / 2, C.h * 0.82);
          won = win; result = win ? ['Three stars', 'Three gems', 'Three hearts'][k] : 'No match';
        }
        return c;
      }
      function paintCover() {
        const dpr = Math.min(2, devicePixelRatio || 1), c = document.createElement('canvas'); c.width = C.w * dpr; c.height = C.h * dpr;
        const p = c.getContext('2d'); p.setTransform(dpr, 0, 0, dpr, 0, 0);
        const g = p.createLinearGradient(0, 0, C.w, C.h); g.addColorStop(0, '#C9C8C4'); g.addColorStop(0.45, '#EDECE8'); g.addColorStop(0.55, '#BDBBB5'); g.addColorStop(1, '#D8D6D0');
        p.fillStyle = g; p.fillRect(0, 0, C.w, C.h);
        p.globalAlpha = 0.18; p.fillStyle = INK; p.font = font(9); p.textBaseline = 'middle';
        for (let yy = 8, r = 0; yy < C.h; yy += 14, r++) for (let xx = (r % 2) * 30 - 20; xx < C.w; xx += 60) p.fillText('SCRATCH', xx, yy);
        p.globalAlpha = 1; p.fillStyle = 'rgba(255,255,255,.75)'; rr(p, C.w / 2 - 62, C.h / 2 - 15, 124, 30, 15); p.fill();
        p.fillStyle = INK; p.font = font(13); p.textAlign = 'center'; p.fillText('Scratch here', C.w / 2 + 8, C.h / 2 + 1); coin(p, C.w / 2 - 44, C.h / 2, 8);
        return c;
      }
      function deal(keep) {
        if (!C.w) return;
        prize = paintPrize(); cover = paintCover(); cleared = 0; fade = -1; last = null; flakes = []; ph = 0; fx.clear();
        if (!keep) cards++;
        probe = document.createElement('canvas'); probe.width = 48; probe.height = 28;
      }
      function measure() {
        const p = probe.getContext('2d', { willReadFrequently: true }); p.clearRect(0, 0, 48, 28); p.drawImage(cover, 0, 0, 48, 28);
        const d = p.getImageData(0, 0, 48, 28).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] < 100) n++;
        cleared = n / (48 * 28);
        if (cleared >= 0.55 && fade < 0) fade = 0;
      }
      function scratchTo(px, py) {
        if (fade >= 0) return;
        const cx = px - C.x, cy = py - C.y, o = cover.getContext('2d'), dpr = cover.width / C.w;
        o.save(); o.setTransform(dpr, 0, 0, dpr, 0, 0); o.globalCompositeOperation = 'destination-out'; o.lineCap = 'round'; o.lineJoin = 'round'; o.lineWidth = P.brush;
        o.beginPath(); if (last) o.moveTo(last[0], last[1]); else o.moveTo(cx - 0.1, cy); o.lineTo(cx, cy); o.stroke(); o.restore();
        const dist = last ? Math.hypot(cx - last[0], cy - last[1]) : 0;
        for (let k = 0; k < Math.min(6, 1 + dist / 6); k++) flakes.push({ x: px + rand(-P.brush, P.brush) * 0.4, y: py + rand(-4, 4), vx: rand(-40, 40), vy: rand(-60, 10), r: rand(0.6, 1.6), t: 0, c: Math.random() < 0.5 ? '#BDBBB5' : '#E4E2DC' });
        last = [cx, cy];
      }
      const onCard = (px, py) => px > C.x && px < C.x + C.w && py > C.y && py < C.y + C.h;
      cv.c.addEventListener('pointerdown', (e) => { scratching = true; phOn = false; last = null; cv.c.setPointerCapture(e.pointerId); const r = cv.c.getBoundingClientRect(); if (onCard(e.clientX - r.left, e.clientY - r.top)) scratchTo(e.clientX - r.left, e.clientY - r.top); });
      cv.c.addEventListener('pointermove', (e) => { const r = cv.c.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top; if (scratching && onCard(px, py)) scratchTo(px, py); else if (scratching) last = null; });
      const up = () => { scratching = false; last = null; };
      cv.c.addEventListener('pointerup', up); cv.c.addEventListener('pointercancel', up);

      const L = loop((dt, now) => {
        // phantom scratcher: a zigzag across the card
        let cur = ptr.in ? [ptr.x, ptr.y] : null;
        if (P.auto && idle.idle() && fade < 0) {
          ph += dt; phOn = true;
          const q = (ph * 0.42) % 1, rows = 5, rI = Math.floor(q * rows), f = (q * rows) % 1;
          const X = C.x + C.w * (0.1 + 0.8 * (rI % 2 ? 1 - f : f)), Y = C.y + C.h * (0.18 + (0.64 * (rI + f * 0.9)) / rows) + Math.sin(ph * 30) * 6;
          if (ph > 0.4) scratchTo(X, Y); cur = [X, Y];
        } else if (phOn) { phOn = false; last = null; }
        if (fade < 0 && (scratching || phOn)) { probeT -= dt; if (probeT <= 0) { measure(); probeT = 0.15; } }
        if (fade >= 0) {
          fade += dt;
          if (fade - dt < 0.45 && fade >= 0.45) {
            cleared = 1;
            if (won) { fx.confetti(w / 2, C.y + C.h * 0.4, 60, 1.2); fx.text(w / 2, C.y + C.h + 18 * u, result, ACCENT, 16); }
            else fx.text(w / 2, C.y + C.h + 18 * u, 'Better luck next card', MUTED, 13);
          }
          if (P.auto && idle.idle() && fade > 3.2) deal();
        }
        for (let i = flakes.length - 1; i >= 0; i--) { const f = flakes[i]; f.t += dt; f.vy += 500 * dt; f.x += f.vx * dt; f.y += f.vy * dt; if (f.t > 1.2 || f.y > h) flakes.splice(i, 1); }
        fx.step(dt);

        x.clearRect(0, 0, w, h);
        x.save(); x.shadowColor = 'rgba(20,20,20,.18)'; x.shadowBlur = 16; x.shadowOffsetY = 6; rr(x, C.x, C.y, C.w, C.h, 10); x.fillStyle = '#fff'; x.fill(); x.restore();
        x.save(); rr(x, C.x, C.y, C.w, C.h, 10); x.clip();
        x.drawImage(prize, C.x, C.y, C.w, C.h);
        const fa = fade < 0 ? 1 : 1 - E.in3(sat(fade / 0.45));
        if (fa > 0) { x.globalAlpha = fa; x.drawImage(cover, C.x, C.y + (fade < 0 ? 0 : 10 * E.in3(sat(fade / 0.45))), C.w, C.h); x.globalAlpha = 1; }
        if (fade >= 0.45 && won) { const q = sat((fade - 0.45) / 0.8); x.rotate(-0.4); const sx = lerp(C.x - 60, C.x + C.w + 120, q); const g = x.createLinearGradient(sx - 30, 0, sx + 30, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,.7)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(-w, -h, w * 3, h * 3); }
        x.restore();
        x.strokeStyle = LINE; x.lineWidth = 1; rr(x, C.x + 0.5, C.y + 0.5, C.w - 1, C.h - 1, 10); x.stroke();
        for (const f of flakes) { x.globalAlpha = 1 - f.t / 1.2; x.fillStyle = f.c; x.fillRect(f.x, f.y, f.r * 2, f.r * 2); }
        x.globalAlpha = 1;
        // meter under the card
        const my = C.y + C.h + 40 * u;
        if (fade < 0.45) { x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = MUTED; x.font = font(11 * u); x.fillText(`${Math.round(cleared * 100)}% scratched · the rest goes at 55%`, w / 2, my); }
        // coin cursor
        if (cur && onCard(cur[0], cur[1]) && fade < 0) { cv.c.style.cursor = 'none'; coin(x, cur[0], cur[1], P.brush * 0.42, 0.75 + 0.25 * Math.cos(now * 9)); } else cv.c.style.cursor = '';
        fx.draw(x);
        const say = `${Math.round(cleared * 20)}|${fade >= 0.45}|${cards}`;
        if (say !== said) { said = say; api.read({ scratched: `${Math.round(cleared * 100)}%`, result: fade >= 0.45 ? result : 'hidden', cards: String(cards + 1) }); }
      });
      cv.onresize();
      return { start() { idle.poke(); L.start(); }, stop() { L.stop(); }, act(k) { if (k === 'new') deal(); }, update(k) { if (k === 'prize') deal(); } };
    },
  });

  /* ───────── Loot chest ───────── */
  const RAR = [
    { n: 'Common', c: '#9C988F', p: 0.58, items: ['Wooden shield', 'Leather boots', 'Old map', 'Clay pot'] },
    { n: 'Rare', c: BLUE, p: 0.28, items: ['Silver compass', 'Swift boots', 'Moon lantern'] },
    { n: 'Epic', c: PURPLE, p: 0.1, items: ['Storm blade', 'Arcane tome'] },
    { n: 'Legendary', c: GOLD, p: 0.04, items: ['Crown of dawn', 'Phoenix feather'] },
  ];
  const roll = () => { let r = Math.random(); for (let i = 0; i < RAR.length; i++) { if (r < RAR[i].p) return i; r -= RAR[i].p; } return 0; };
  add({
    section: SEC,
    name: 'Loot chest',
    desc: 'Tap the chest until it bursts open. Three cards fly out face down; tap each to flip it and see how rare it is. Rarer cards glow before you flip them.',
    stack: 'Canvas 2D · state machine · particles',
    thought: [
      ['Idea', 'Opening is the reward. A chest that simply lists its contents wastes the best part, so the reveal is split into beats: you build it up, it bursts, the loot arrives hidden, and you uncover it one card at a time.'],
      ['How', 'A small state machine runs closed → opening → cards → done. Each tap shakes the chest harder on a spring and lets more light leak from the seam; the last tap squashes it (anticipation), pops the lid and sends the cards out on staggered arcs. A flip scales a card’s width through zero and swaps the back for the face at the middle.'],
      ['Detail', 'Rarity is shown three ways at once (colour, stars and name) so it reads at a glance, and a legendary gets its own shine and confetti. The rarity glow on the backs is a choice worth making on purpose: it builds anticipation, but it also tells you which card to flip last.'],
    ],
    controls: [
      { type: 'choice', key: 'taps', label: 'Taps to open', options: ['1', '3'], value: '3' },
      { type: 'toggle', key: 'hint', label: 'Glow hints rarity', value: true },
      { type: 'toggle', key: 'auto', label: 'Play on its own', value: true },
      { type: 'button', key: 'again', label: 'Another chest' },
    ],
    build(s, P, api) {
      const cv = IX.canvas(s), x = cv.ctx, fx = FX(), idle = idler(s, 3000);
      cv.c.classList.add('gm-hit');
      let st = 'closed', taps = 0, t = 0, lid = 0, cards = [], opened = 0, best = -1, last = '—', autoT = 0.6, said = '';
      const shake = spring(0, 520, 9), squash = spring(1, 420, 11);
      let w = 1, h = 1, u = 1, K = {}, cw = 60, ch = 80;
      cv.onresize = () => {
        w = cv.w; h = cv.h; u = clamp(Math.min(w, h * 1.16) / 300, 0.8, 1.5);
        K = { cx: w / 2, by: h - 34 * u, W: 104 * u, H: 46 * u, lh: 24 * u };
        cw = Math.min(w * 0.25, 74 * u); ch = Math.min(cw * 1.36, h * 0.42);
        cards.forEach((c, i) => { c.tx = w / 2 + (i - 1) * (cw + 10 * u); c.ty = 14 * u + ch / 2; });
      };
      cv.onresize();
      const need = () => +P.taps;
      function tap() {
        if (st !== 'closed') return;
        taps++; shake.v += (taps % 2 ? 1 : -1) * (7 + taps * 4); squash.v -= 4 + taps;
        fx.spark(K.cx + rand(-K.W * 0.4, K.W * 0.4), K.by - K.H, 5 + taps * 3, HL, 0.6);
        if (taps >= need()) { st = 'opening'; t = 0; }
      }
      function burst() {
        cards = [0, 1, 2].map((i) => { const r = roll(); return { r, name: RAR[r].items[Math.floor(Math.random() * RAR[r].items.length)], t: -i * 0.13, flip: -1, spin: rand(-1, 1) * 6, tx: 0, ty: 0 }; });
        cv.onresize(); opened++; st = 'cards';
        fx.spark(K.cx, K.by - K.H, 26, HL, 1.3);
      }
      function flip(c) {
        if (c.flip >= 0 || c.t < 0.6) return;
        c.flip = 0;
      }
      function reset() { st = 'closed'; taps = 0; t = 0; lid = 0; cards = []; fx.clear(); }
      cv.c.addEventListener('pointerdown', (e) => {
        const r = cv.c.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
        const inChest = Math.abs(px - K.cx) < K.W * 0.65 && py > K.by - K.H - K.lh - 20 && py < K.by + 10;
        if (st === 'closed' && inChest) tap();
        else if (st === 'cards') { const c = cards.find((c) => Math.abs(px - c.tx) < cw / 2 && Math.abs(py - c.ty) < ch / 2); if (c) flip(c); }
        else if (st === 'done' && inChest) reset();
      });

      function drawChest(now) {
        const { cx, by, W, H, lh } = K;
        x.save(); x.translate(cx, by); x.rotate(shake.x * 0.012); x.scale(1 / Math.max(0.7, squash.x) ** 0.4, squash.x); x.translate(-cx, -by);
        x.fillStyle = 'rgba(20,20,20,.1)'; x.beginPath(); x.ellipse(cx, by + 3, W * 0.62, 6 * u, 0, 0, TAU); x.fill();
        // light from inside once open
        if (lid > 0.05) {
          x.save(); x.translate(cx, by - H); x.globalAlpha = Math.min(1, lid) * 0.55;
          x.rotate(now * 0.6); x.fillStyle = HL;
          for (let k = 0; k < 10; k++) { x.rotate(TAU / 10); x.beginPath(); x.moveTo(0, 0); x.lineTo(W * 1.1, -10 * u); x.lineTo(W * 1.1, 10 * u); x.fill(); }
          x.restore(); x.globalAlpha = 1;
        }
        // body
        rr(x, cx - W / 2, by - H, W, H, 4 * u); x.fillStyle = '#9A5B2E'; x.fill();
        x.fillStyle = '#7E4823'; for (let k = 1; k < 3; k++) x.fillRect(cx - W / 2, by - H + (H * k) / 3, W, 1.2);
        x.fillStyle = '#3B2A1E'; [-0.36, 0.36].forEach((f) => x.fillRect(cx + f * W - 4 * u, by - H, 8 * u, H));
        if (lid > 0.05) { x.fillStyle = '#2a1b12'; x.fillRect(cx - W / 2 + 3, by - H, W - 6, 6 * u); x.fillStyle = `rgba(244,211,94,${0.7 * Math.min(1, lid)})`; x.fillRect(cx - W / 2 + 3, by - H, W - 6, 3 * u); }
        // seam light that grows with each tap
        if (st === 'closed' && taps > 0) { x.strokeStyle = `rgba(244,211,94,${(taps / need()) * (0.6 + 0.4 * Math.sin(now * 12))})`; x.lineWidth = 2 + taps; x.beginPath(); x.moveTo(cx - W / 2 + 2, by - H); x.lineTo(cx + W / 2 - 2, by - H); x.stroke(); }
        // lid (pops up and tips back)
        x.save(); x.translate(cx, by - H - lid * H * 0.22); x.rotate(-0.16 * Math.min(1, lid));
        x.beginPath(); x.moveTo(-W / 2, 0); x.lineTo(-W / 2, -lh * 0.45); x.quadraticCurveTo(0, -lh * 1.55, W / 2, -lh * 0.45); x.lineTo(W / 2, 0); x.closePath();
        x.fillStyle = '#A86636'; x.fill(); x.strokeStyle = '#7E4823'; x.lineWidth = 1; x.stroke();
        x.fillStyle = '#3B2A1E'; [-0.36, 0.36].forEach((f) => x.fillRect(f * W - 4 * u, -lh * 1.02, 8 * u, lh * 1.02));
        x.fillStyle = '#3B2A1E'; x.fillRect(-W / 2, -2.5 * u, W, 4 * u);
        x.restore();
        // lock plate
        if (lid < 0.05) { rr(x, cx - 8 * u, by - H - 7 * u, 16 * u, 17 * u, 3); x.fillStyle = GOLD; x.fill(); x.fillStyle = '#3B2A1E'; x.beginPath(); x.arc(cx, by - H + 1 * u, 2.4 * u, 0, TAU); x.fill(); x.fillRect(cx - 1 * u, by - H + 1 * u, 2 * u, 5 * u); }
        x.restore();
      }
      function drawCard(c, now) {
        const q = E.out3(sat(c.t / 0.6));
        if (c.t < 0) return;
        const sx0 = K.cx, sy0 = K.by - K.H, mx = (sx0 + c.tx) / 2, my = Math.min(sy0, c.ty) - 50 * u;
        const X = (1 - q) * (1 - q) * sx0 + 2 * (1 - q) * q * mx + q * q * c.tx, Y = (1 - q) * (1 - q) * sy0 + 2 * (1 - q) * q * my + q * q * c.ty;
        const fq = c.flip < 0 ? 0 : sat(c.flip / 0.45), face = fq > 0.5, R = RAR[c.r];
        const sc = lerp(0.3, 1, q) * (face ? 1 + 0.08 * Math.sin(Math.PI * sat((c.flip - 0.45) / 0.3)) : 1);
        x.save(); x.translate(X, Y); x.rotate((1 - q) * c.spin); x.scale(sc * Math.max(0.02, Math.abs(Math.cos(Math.PI * E.io3(fq)))), sc);
        const hw = cw / 2, hh = ch / 2;
        if (!face) {
          if (P.hint && c.r >= 1 && q >= 1) { x.shadowColor = R.c; x.shadowBlur = 8 + c.r * 6 * (0.6 + 0.4 * Math.sin(now * 5)); }
          rr(x, -hw, -hh, cw, ch, 7); x.fillStyle = INK; x.fill(); x.shadowBlur = 0; x.shadowColor = 'transparent';
          x.save(); rr(x, -hw + 4, -hh + 4, cw - 8, ch - 8, 5); x.clip(); x.strokeStyle = 'rgba(255,255,255,.08)'; x.lineWidth = 1;
          for (let d = -ch; d < cw + ch; d += 6) { x.beginPath(); x.moveTo(-hw + d, -hh); x.lineTo(-hw + d - ch, hh); x.stroke(); } x.restore();
          x.strokeStyle = 'rgba(255,255,255,.25)'; rr(x, -hw + 4, -hh + 4, cw - 8, ch - 8, 5); x.stroke();
          starPath(x, 0, 0, cw * 0.14, cw * 0.06); x.fillStyle = HL; x.fill();
        } else {
          x.shadowColor = 'rgba(20,20,20,.2)'; x.shadowBlur = 10; x.shadowOffsetY = 4;
          rr(x, -hw, -hh, cw, ch, 7); x.fillStyle = '#fff'; x.fill(); x.shadowColor = 'transparent';
          x.lineWidth = 2.5; x.strokeStyle = R.c; rr(x, -hw + 1.25, -hh + 1.25, cw - 2.5, ch - 2.5, 6); x.stroke();
          x.fillStyle = R.c; x.globalAlpha = 0.14; x.fillRect(-hw + 3, -hh + 3, cw - 6, ch * 0.5); x.globalAlpha = 1;
          // gem
          const gy = -hh + ch * 0.24, gr = cw * 0.16;
          x.fillStyle = R.c; x.beginPath(); x.moveTo(0, gy - gr); x.lineTo(gr, gy - gr * 0.25); x.lineTo(0, gy + gr); x.lineTo(-gr, gy - gr * 0.25); x.closePath(); x.fill();
          x.fillStyle = 'rgba(255,255,255,.4)'; x.beginPath(); x.moveTo(0, gy - gr); x.lineTo(gr, gy - gr * 0.25); x.lineTo(0, gy - gr * 0.05); x.closePath(); x.fill();
          for (let k = 0; k <= c.r; k++) { starPath(x, (k - c.r / 2) * cw * 0.15, -hh + ch * 0.45, cw * 0.055, cw * 0.024); x.fillStyle = R.c; x.fill(); }
          x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = INK; x.font = font(Math.min(11 * u, cw * 0.15));
          const words = c.name.split(' ');
          if (x.measureText(c.name).width < cw * 0.88 || words.length < 2) x.fillText(c.name, 0, -hh + ch * 0.64);
          else { x.fillText(words.slice(0, -1).join(' '), 0, -hh + ch * 0.6); x.fillText(words[words.length - 1], 0, -hh + ch * 0.6 + Math.min(12 * u, cw * 0.17)); }
          x.fillStyle = R.c; x.font = font(Math.min(8.5 * u, cw * 0.11)); x.fillText(R.n.toUpperCase(), 0, hh - ch * 0.1);
          if (c.r === 3) { const sq = sat((c.flip - 0.45) / 0.8); x.save(); rr(x, -hw, -hh, cw, ch, 7); x.clip(); x.rotate(-0.5); const sxp = lerp(-cw * 1.2, cw * 1.2, sq); const g = x.createLinearGradient(sxp - 14, 0, sxp + 14, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(-cw * 2, -ch * 2, cw * 4, ch * 4); x.restore(); }
        }
        x.restore();
      }

      const L = loop((dt, now) => {
        const auto = P.auto && idle.idle();
        if (auto) {
          autoT -= dt;
          if (autoT <= 0) {
            if (st === 'closed') { tap(); autoT = 0.42; }
            else if (st === 'cards') { const c = cards.find((c) => c.flip < 0 && c.t >= 0.6); if (c) flip(c); autoT = 0.75; }
            else if (st === 'done') { reset(); autoT = 1.2; }
          }
        }
        if (st === 'opening') {
          t += dt; squash.t = t < 0.22 ? 0.82 : 1;
          if (t > 0.22) lid = Math.min(1, lid + dt * 5);
          if (t > 0.32) burst();
        } else { squash.t = 1; if (st !== 'closed') lid = Math.min(1, lid + dt * 5); }
        shake.step(dt); squash.step(dt);
        for (const c of cards) {
          c.t += dt;
          if (c.flip >= 0) {
            const before = c.flip; c.flip += dt;
            if (before < 0.225 && c.flip >= 0.225) {
              const R = RAR[c.r]; last = `${c.name} (${R.n})`; best = Math.max(best, c.r);
              fx.spark(c.tx, c.ty, 8 + c.r * 8, R.c, 0.7 + c.r * 0.25);
              if (c.r >= 2) fx.text(c.tx, c.ty - ch / 2 - 6, R.n + '!', R.c, 13 + c.r * 2);
              if (c.r === 3) fx.confetti(c.tx, c.ty, 70, 1.2);
            }
          }
        }
        if (st === 'cards' && cards.length && cards.every((c) => c.flip > 0.9)) { st = 'done'; autoT = 2.6; }
        fx.step(dt);

        x.clearRect(0, 0, w, h);
        drawChest(now);
        cards.forEach((c) => drawCard(c, now));
        x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = MUTED; x.font = font(11 * u);
        const hint = st === 'closed' ? (need() > 1 ? `Tap the chest · ${need() - taps} more` : 'Tap the chest') : st === 'cards' ? 'Tap a card to flip it' : st === 'done' ? 'Tap the chest for another' : '';
        if (st === 'closed') x.fillText(hint, w / 2, h * 0.32); else x.fillText(hint, w / 2, K.by + 18 * u);
        fx.draw(x);
        const say = `${st}|${opened}|${last}`;
        if (say !== said) { said = say; api.read({ state: st, 'chests opened': String(opened), 'last card': last, 'best so far': best < 0 ? '—' : RAR[best].n }); }
      });
      return { start() { idle.poke(); L.start(); }, stop() { L.stop(); }, act(k) { if (k === 'again') reset(); }, update(k) { if (k === 'taps' && st === 'closed') taps = 0; } };
    },
  });

  /* ───────── Leaderboard climb ───────── */
  add({
    section: SEC,
    name: 'Leaderboard climb',
    desc: 'Play a round and your score rolls up while your row lifts and climbs past the players you overtake. Reach the top three to enter the promotion zone; rivals keep playing too.',
    stack: 'DOM rows · CSS transforms · Canvas 2D confetti',
    thought: [
      ['Idea', 'A rank only means something next to the people around it. Watching your own row physically pass named players makes a score change into a story (“I just passed Kofi”), which a new number at the top of the screen never does.'],
      ['How', 'Every row is placed by a transform from its rank, so re-sorting the list is just changing numbers and the browser animates each row to its new slot. Your row lifts above the others on a shadow and moves more slowly than the rows it pushes down, so your eye follows it; the score counts up while it travels.'],
      ['Detail', 'Zones give the ranks meaning: the top three promote and the bottom two are at risk, marked with a line instead of colour on every row. The ▲/▼ chip says how many places changed. Rivals score on their own timer, so you can also be overtaken, which is what makes coming back to the board worthwhile.'],
    ],
    controls: [
      { type: 'toggle', key: 'rivals', label: 'Rivals play too', value: true },
      { type: 'toggle', key: 'auto', label: 'Play on its own', value: true },
      { type: 'button', key: 'play', label: 'Play a round' },
      { type: 'button', key: 'reset', label: 'New week' },
    ],
    build(s, P, api) {
      const cv = IX.canvas(s), x = cv.ctx, fx = FX(), idle = idler(s, 3000);
      cv.c.style.pointerEvents = 'none'; cv.c.style.zIndex = 3;
      const root = document.createElement('div'); root.className = 'gm-ov gm-lb';
      root.innerHTML = '<div class="gm-lb-h"><span>Weekly league</span><span>Top 3 promote</span></div><div class="gm-lb-list"></div><div class="gm-lb-z gm-lb-up"><i>promotion</i></div><div class="gm-lb-z gm-lb-down"><i>demotion</i></div>';
      s.appendChild(root);
      const bar = document.createElement('div'); bar.className = 'gm-ov gm-row'; bar.innerHTML = '<button class="gm-btn">Play a round</button>'; s.appendChild(bar);
      const list = root.querySelector('.gm-lb-list'), zUp = root.querySelector('.gm-lb-up'), zDown = root.querySelector('.gm-lb-down');
      const NAMES = ['Maya', 'Theo', 'Ines', 'Kofi', 'Lena', 'Ravi', 'You', 'Sam'], AV = [ACCENT, BLUE, GREEN, PURPLE, GOLD, '#9C988F', INK, '#C77D4A'];
      let ps = [], rowH = 24, rivalT = 3, autoT = 1, said = '', passed = '—', topT = 0;
      function seed() {
        const base = [2140, 1980, 1720, 1610, 1490, 1350, 1200, 980];
        ps = NAMES.map((n, i) => ({ n, s: base[i] + Math.round(rand(-40, 40) / 10) * 10, me: n === 'You', disp: roller(0, 7), rank: i, d: 0, dT: 0 }));
        ps.forEach((p) => (p.disp.v = p.disp.t = p.s));
        list.innerHTML = '';
        ps.forEach((p, i) => {
          const el = document.createElement('div'); el.className = 'gm-lb-r' + (p.me ? ' me' : '');
          el.innerHTML = `<span class="rk"></span><span class="av" style="background:${AV[i]}">${p.n[0]}</span><span class="nm">${p.n}</span><span class="dl"></span><span class="sc"></span>`;
          list.appendChild(el); p.el = el; p.rk = el.querySelector('.rk'); p.dl = el.querySelector('.dl'); p.sc = el.querySelector('.sc');
        });
        resort(true);
      }
      function layout() {
        const H = s.clientHeight;
        rowH = Math.max(18, Math.floor((H - 30 - 50) / 8));
        list.style.height = rowH * 8 + 'px';
        ps.forEach((p) => { p.el.style.height = rowH - 2 + 'px'; });
        zUp.style.top = 30 + rowH * 3 - 1 + 'px'; zDown.style.top = 30 + rowH * 6 - 1 + 'px';
        resort(true);
      }
      function resort(quiet) {
        const old = ps.map((p) => p.rank);
        const order = ps.slice().sort((a, b) => b.s - a.s);
        order.forEach((p, i) => (p.rank = i));
        ps.forEach((p, i) => {
          const moved = old[i] - p.rank;
          if (!quiet && moved) { p.d = moved; p.dT = 2.6; }
          p.el.style.transform = `translateY(${p.rank * rowH}px)`;
          p.rk.textContent = p.rank + 1;
          p.el.classList.toggle('top', p.rank === 0);
        });
        return order;
      }
      function gain(p, v) {
        const me = ps.find((q) => q.me), before = me.rank, ahead = ps.filter((q) => q.rank < p.rank).map((q) => q);
        p.s += v; p.disp.t = p.s;
        if (p.me) {
          p.el.classList.add('lift'); setTimeout(() => p.el.classList.remove('lift'), 950);
          resort(false);
          const over = ahead.filter((q) => q.rank > p.rank).map((q) => q.n);
          passed = over.length ? over.join(', ') : '—';
          const y = 30 + rowH * (before + 0.5) + 6;
          fx.text(s.clientWidth * 0.56, y, `+${v}`, ACCENT, 15);
          if (p.rank === 0 && before !== 0) { setTimeout(() => fx.confetti(s.clientWidth / 2, 30 + rowH * 0.5, 70, 1.3), 650); }
          else if (p.rank < 3 && before >= 3) setTimeout(() => fx.text(s.clientWidth / 2, 30 + rowH * 2.6, 'Promotion zone', GREEN, 14), 650);
        } else { resort(false); if (me.rank > before) passed = `${p.n} passed you`; }
      }
      const play = () => { const me = ps.find((q) => q.me); gain(me, Math.round(rand(150, 520) / 10) * 10); };
      bar.firstChild.onclick = play;
      seed(); new ResizeObserver(layout).observe(s); layout();

      const L = loop((dt) => {
        if (P.rivals) { rivalT -= dt; if (rivalT <= 0) { const r = ps.filter((q) => !q.me); gain(r[Math.floor(Math.random() * r.length)], Math.round(rand(60, 300) / 10) * 10); rivalT = rand(2.2, 4); } }
        const me = ps.find((q) => q.me);
        if (P.auto && idle.idle()) { autoT -= dt; if (autoT <= 0) { if (me.rank === 0 && topT > 2.5) { seed(); topT = 0; } else play(); autoT = 2.4; } }
        topT = me.rank === 0 ? topT + dt : 0;
        ps.forEach((p) => {
          p.sc.textContent = p.disp.step(dt).toLocaleString('en-US');
          if (p.dT > 0) { p.dT -= dt; p.dl.textContent = p.d > 0 ? `▲${p.d}` : `▼${-p.d}`; p.dl.className = 'dl ' + (p.d > 0 ? 'up' : 'dn'); p.dl.style.opacity = Math.min(1, p.dT * 2); }
          else p.dl.style.opacity = 0;
        });
        fx.step(dt);
        x.clearRect(0, 0, cv.w, cv.h); fx.draw(x);
        const zone = me.rank < 3 ? 'promotion' : me.rank >= 6 ? 'demotion' : 'safe';
        const say = `${me.rank}|${me.s}|${passed}`;
        if (say !== said) { said = say; api.read({ rank: `#${me.rank + 1} of 8`, score: me.s.toLocaleString('en-US'), zone, 'last change': passed }); }
      });
      return { start() { idle.poke(); L.start(); }, stop() { L.stop(); }, act(k) { if (k === 'play') play(); if (k === 'reset') seed(); } };
    },
  });

  css(`
  .gm-lb{left:12px;right:12px;top:8px}
  .gm-lb-h{display:flex;justify-content:space-between;align-items:center;height:30px;font-size:12px;color:var(--muted)}
  .gm-lb-h span:first-child{color:var(--ink);font-size:13px}
  .gm-lb-list{position:relative}
  .gm-lb-r{position:absolute;left:0;right:0;top:0;display:flex;align-items:center;gap:8px;padding:0 8px;font-size:12px;background:#fff;border:1px solid var(--line);border-radius:6px;margin-top:1px;box-sizing:border-box;transition:transform .55s cubic-bezier(.2,.8,.2,1),box-shadow .3s;will-change:transform}
  .gm-lb-r .rk{min-width:14px;white-space:nowrap;color:var(--muted);font-variant-numeric:tabular-nums}
  .gm-lb-r .av{width:16px;height:16px;border-radius:50%;color:#fff;font-size:9px;display:grid;place-items:center;flex:none}
  .gm-lb-r .nm{flex:1}
  .gm-lb-r .sc{font-variant-numeric:tabular-nums}
  .gm-lb-r .dl{font-size:10px;opacity:0;transition:opacity .3s}
  .gm-lb-r .dl.up{color:${GREEN}} .gm-lb-r .dl.dn{color:var(--accent)}
  .gm-lb-r.me{background:var(--ink);color:var(--card);border-color:var(--ink);z-index:2}
  .gm-lb-r.me .rk{color:var(--hl)}
  .gm-lb-r.lift{transition:transform .95s cubic-bezier(.3,.7,.2,1),box-shadow .3s;box-shadow:0 10px 24px -8px rgba(20,20,20,.5);z-index:3}
  .gm-lb-r.top .rk::after{content:' ♛';color:${GOLD}}
  .gm-lb-z{position:absolute;left:0;right:0;height:0;border-top:1px dashed ${GREEN};z-index:4;pointer-events:none}
  .gm-lb-z i{position:absolute;left:50%;transform:translateX(-50%);top:-7px;font-style:normal;font-size:9px;line-height:12px;padding:0 4px;background:var(--card);color:${GREEN};border-radius:3px}
  .gm-lb-down{border-color:var(--accent)} .gm-lb-down i{color:var(--accent)}
  `);

  /* ───────── Quest map ───────── */
  add({
    section: SEC,
    name: 'Quest map',
    desc: 'A winding path of levels. Complete the current one and its stars pop in, the path draws itself to the next level, your token hops along it and the map scrolls to follow. Every fifth level is a chest.',
    stack: 'Canvas 2D · Catmull-Rom path · camera spring',
    thought: [
      ['Idea', 'A list of lessons says what is left; a path says where you are going. Laying the levels out as a road gives progress a direction and a place, shows the next reward ahead of you and makes the distance already travelled visible behind you.'],
      ['How', 'The levels sit on a smooth Catmull-Rom curve through a zig-zag of points. The finished part of the road is drawn solid up to a progress value, so completing a level animates that value forward: the road draws itself, the token rides along it with a hop, and a softly damped camera keeps it in view.'],
      ['Detail', 'Only one level is ever “current”: it pulses and carries a Start bubble, so there is no doubt about what to do next. Stars are awarded one at a time, every fifth level is a chest that celebrates a unit, and locked levels stay visible ahead, so the next goal is always on screen.'],
    ],
    controls: [
      { type: 'toggle', key: 'auto', label: 'Play on its own', value: true },
      { type: 'button', key: 'complete', label: 'Complete level' },
      { type: 'button', key: 'reset', label: 'Start over' },
    ],
    build(s, P, api) {
      const cv = IX.canvas(s), x = cv.ctx, fx = FX(), idle = idler(s, 3000);
      cv.c.classList.add('gm-hit');
      const N = 20, UNITS = ['Basics', 'Timing', 'Easing', 'Physics'];
      let done = 0, prog = 0, moving = null, stars = new Array(N).fill(0), starPop = null, unlockT = 9, autoT = 1, said = '', endT = 0;
      const cam = spring(0, 55, 14);
      let w = 1, h = 1, u = 1, amp = 60, sp = 50, baseY = 0;
      cv.onresize = () => { w = cv.w; h = cv.h; u = clamp(Math.min(w, h * 1.16) / 300, 0.8, 1.5); amp = Math.min(w * 0.27, 84 * u); sp = 50 * u; baseY = h * 0.68; };
      cv.onresize();
      const node = (i) => [w / 2 + Math.sin(i * 0.95) * amp, i * sp];
      function at(f) {
        f = clamp(f, 0, N - 1); const i = Math.min(N - 2, Math.floor(f)), t = f - i;
        const p0 = node(Math.max(0, i - 1)), p1 = node(i), p2 = node(i + 1), p3 = node(Math.min(N - 1, i + 2));
        const c = (a, b, c2, d) => 0.5 * (2 * b + (-a + c2) * t + (2 * a - 5 * b + 4 * c2 - d) * t * t + (-a + 3 * b - 3 * c2 + d) * t * t * t);
        return [c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1])];
      }
      const scr = (p) => [p[0], baseY - (p[1] - cam.x)];
      const isChest = (i) => i % 5 === 4;
      function complete() {
        if (moving || done >= N) return;
        const got = Math.random() < 0.55 ? 3 : Math.random() < 0.7 ? 2 : 1;
        stars[done] = got; starPop = { i: done, t: 0 };
        if (isChest(done)) { const p = scr(node(done)); fx.confetti(p[0], p[1], 60, 1.2); fx.text(p[0], p[1] - 34 * u, `Unit ${Math.floor(done / 5) + 1} complete`, ACCENT, 14); }
        if (done === N - 1) { done = N; prog = N - 1; endT = 0; const p = scr(node(N - 1)); fx.confetti(p[0], p[1], 90, 1.4); return; }
        moving = { t: 0, from: done };
      }
      function reset() { done = 0; prog = 0; moving = null; stars.fill(0); starPop = null; cam.x = cam.t = 0; cam.v = 0; fx.clear(); }
      cv.c.addEventListener('pointerdown', (e) => {
        const r = cv.c.getBoundingClientRect(), p = scr(node(Math.min(done, N - 1)));
        if (Math.hypot(e.clientX - r.left - p[0], e.clientY - r.top - p[1]) < 26 * u) complete();
      });

      const L = loop((dt, now) => {
        if (P.auto && idle.idle()) { autoT -= dt; if (autoT <= 0) { if (done >= N) { if (endT > 2.5) reset(); } else complete(); autoT = 1.7; } }
        if (done >= N) endT += dt;
        if (moving) {
          moving.t += dt; prog = moving.from + E.io3(sat((moving.t - 0.45) / 0.8));
          if (moving.t >= 1.25) { done = moving.from + 1; prog = done; moving = null; unlockT = 0; const p = scr(node(done)); fx.spark(p[0], p[1], 14, ACCENT, 0.8); }
        }
        if (starPop) starPop.t += dt;
        unlockT += dt;
        cam.t = prog * sp; cam.step(dt); fx.step(dt);

        x.clearRect(0, 0, w, h);
        // unit dividers
        x.textAlign = 'left'; x.textBaseline = 'middle';
        for (let k = 0; k < 4; k++) {
          const yy = scr([0, (k * 5 - 0.5) * sp])[1];
          if (k > 0 && yy > -10 && yy < h + 10) { x.strokeStyle = LINE; x.setLineDash([2, 4]); x.beginPath(); x.moveTo(12, yy); x.lineTo(w - 12, yy); x.stroke(); x.setLineDash([]); }
          const ly = k === 0 ? Math.min(h - 12, scr([0, -0.3 * sp])[1]) : yy - 9;
          if (ly > 8 && ly < h) { x.fillStyle = MUTED; x.font = font(10 * u); x.fillText(`Unit ${k + 1} · ${UNITS[k]}`, 12, ly); }
        }
        // the road: dashed ahead, solid behind
        const steps = (N - 1) * 14;
        x.lineCap = 'round'; x.lineJoin = 'round';
        x.strokeStyle = PAPER2; x.lineWidth = 10 * u; x.beginPath();
        for (let k = 0; k <= steps; k++) { const p = scr(at((k / steps) * (N - 1))); k ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]); } x.stroke();
        x.strokeStyle = LINE; x.lineWidth = 1.5; x.setLineDash([4, 6]); x.stroke(); x.setLineDash([]);
        if (prog > 0) {
          x.strokeStyle = ACCENT; x.lineWidth = 5 * u; x.beginPath();
          const n = Math.max(2, Math.round(prog * 14));
          for (let k = 0; k <= n; k++) { const p = scr(at((k / n) * prog)); k ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]); } x.stroke();
        }
        // levels
        for (let i = 0; i < N; i++) {
          const [X, Y] = scr(node(i)); if (Y < -40 || Y > h + 40) continue;
          const chest = isChest(i), R = (chest ? 17 : 13) * u, cur = i === done && !moving;
          let sc = 1; if (i === done && unlockT < 0.6) sc = E.back(sat(unlockT / 0.45), 3);
          x.save(); x.translate(X, Y); x.scale(sc, sc);
          if (cur) { const q = (now * 1.2) % 1; x.strokeStyle = `rgba(232,70,43,${0.5 * (1 - q)})`; x.lineWidth = 2; x.beginPath(); x.arc(0, 0, R + 4 + q * 12, 0, TAU); x.stroke(); }
          x.fillStyle = 'rgba(20,20,20,.12)'; x.beginPath(); x.ellipse(0, R * 0.75, R * 0.9, R * 0.35, 0, 0, TAU); x.fill();
          x.beginPath(); x.arc(0, 0, R, 0, TAU);
          if (i < done || (moving && i === moving.from)) { x.fillStyle = chest ? GOLD : ACCENT; x.fill(); if (chest) { x.fillStyle = '#fff'; rr(x, -R * 0.45, -R * 0.2, R * 0.9, R * 0.55, 2); x.fill(); x.fillStyle = GOLD; x.fillRect(-R * 0.45, -R * 0.05, R * 0.9, 1.5); } else check(x, 0, 0, R * 1.1, '#fff', 2); }
          else if (cur) { x.fillStyle = '#fff'; x.fill(); x.strokeStyle = INK; x.lineWidth = 2.5; x.stroke(); x.fillStyle = INK; x.font = font(12 * u); x.textAlign = 'center'; x.fillText(chest ? '★' : String(i + 1), 0, 1); }
          else { x.fillStyle = PAPER2; x.fill(); x.strokeStyle = LINE; x.lineWidth = 1; x.stroke(); x.fillStyle = MUTED; x.font = font(10 * u); x.textAlign = 'center'; x.fillText(chest ? '★' : String(i + 1), 0, 1); }
          x.restore();
          // stars above finished levels (popping in one at a time)
          if (stars[i]) {
            for (let k = 0; k < 3; k++) {
              let ss = 1; if (starPop && starPop.i === i) ss = E.back(sat((starPop.t - k * 0.13) / 0.3), 3);
              if (ss <= 0) continue;
              const sx = X + (k - 1) * 10 * u, sy = Y - R - 7 * u - (k === 1 ? 3 * u : 0);
              starPath(x, sx, sy, 4.6 * u * ss, 2 * u * ss); x.fillStyle = k < stars[i] ? GOLD : LINE; x.fill();
            }
          }
        }
        // the token riding the road
        const ap = scr(at(Math.min(prog, N - 1))), fr = prog % 1, hop = moving ? Math.sin(fr * Math.PI) * 14 * u : 0;
        const tx = ap[0] + 22 * u * (Math.sin(Math.min(prog, N - 1) * 0.95) > 0 ? -1 : 1), ty = ap[1] - hop - 6 * u;
        x.fillStyle = 'rgba(20,20,20,.15)'; x.beginPath(); x.ellipse(tx, ap[1] + 6 * u, 7 * u * (1 - hop / (40 * u)), 2.5 * u, 0, 0, TAU); x.fill();
        x.fillStyle = INK; x.beginPath(); x.moveTo(tx - 7 * u, ty + 10 * u); x.quadraticCurveTo(tx, ty - 6 * u, tx + 7 * u, ty + 10 * u); x.closePath(); x.fill();
        x.beginPath(); x.arc(tx, ty - 4 * u, 5 * u, 0, TAU); x.fill(); x.fillStyle = HL; x.beginPath(); x.arc(tx, ty - 4 * u, 2 * u, 0, TAU); x.fill();
        // Start bubble
        if (!moving && done < N) {
          const [X, Y] = scr(node(done)), R = (isChest(done) ? 17 : 13) * u, by = Y - R - 26 * u + Math.sin(now * 3) * 2, bw = 44 * u, bh = 18 * u;
          x.fillStyle = INK; rr(x, X - bw / 2, by - bh / 2, bw, bh, bh / 2); x.fill(); x.beginPath(); x.moveTo(X - 5, by + bh / 2 - 1); x.lineTo(X + 5, by + bh / 2 - 1); x.lineTo(X, by + bh / 2 + 5); x.fill();
          x.fillStyle = CARD; x.font = font(11 * u); x.textAlign = 'center'; x.fillText(isChest(done) ? 'Open' : 'Start', X, by + 1);
        }
        fx.draw(x);
        const tot = stars.reduce((a, b) => a + b, 0), nextChest = done >= N ? '—' : `${4 - (done % 5)} level${4 - (done % 5) === 1 ? '' : 's'}`;
        const say = `${done}|${tot}`;
        if (say !== said) { said = say; api.read({ level: done >= N ? 'all done' : `${done + 1} of ${N}`, stars: `${tot} / ${done * 3}`, 'next chest in': done >= N ? '—' : (isChest(done) ? 'this one' : nextChest) }); }
      });
      return { start() { idle.poke(); L.start(); }, stop() { L.stop(); }, act(k) { if (k === 'complete') complete(); if (k === 'reset') reset(); } };
    },
  });

  /* ───────── Slot machine ───────── */
  const SYM = ['cherry', 'lemon', 'bar', 'star', 'bell', 'gem', 'seven'];
  const SYM_W = [5, 4, 3, 3, 2, 2, 1]; // stops per symbol on each 20-stop reel
  const PAYS = { seven: 100, gem: 50, bell: 30, star: 25, bar: 20, lemon: 12, cherry: 12 };
  const PLURAL = { cherry: 'cherries', lemon: 'lemons', bar: 'bars', star: 'stars', bell: 'bells', gem: 'gems', seven: 'sevens' };
  const LABEL = { cherry: 'Cherry', lemon: 'Lemon', bar: 'Bar', star: 'Star', bell: 'Bell', gem: 'Gem', seven: 'Seven' };
  function payOf(s) {
    if (s[0] === s[1] && s[1] === s[2]) return PAYS[s[0]];
    if (s[0] === 'cherry' && s[1] === 'cherry') return 5;
    if (s[0] === 'cherry') return 1;
    return 0;
  }
  function makeStrip(seed) {
    const a = []; SYM.forEach((k, i) => { for (let n = 0; n < SYM_W[i]; n++) a.push(k); });
    let r = seed; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  const STRIPS = [makeStrip(7), makeStrip(101), makeStrip(4242)];
  /* exact payback and hit rate over every stop combination (20³) */
  const ODDS = (() => {
    let tot = 0, hits = 0; const n = STRIPS[0].length;
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) for (let c = 0; c < n; c++) { const p = payOf([STRIPS[0][a], STRIPS[1][b], STRIPS[2][c]]); tot += p; if (p > 1) hits++; }
    return { rtp: tot / n ** 3, hit: hits / n ** 3 };
  })();

  function drawSym(x, k, cx, cy, r) {
    x.save(); x.translate(cx, cy);
    if (k === 'cherry') {
      x.strokeStyle = GREEN; x.lineWidth = Math.max(1.5, r * 0.09); x.lineCap = 'round';
      x.beginPath(); x.moveTo(-r * 0.35, r * 0.15); x.quadraticCurveTo(-r * 0.2, -r * 0.5, r * 0.25, -r * 0.7); x.moveTo(r * 0.38, r * 0.25); x.quadraticCurveTo(r * 0.3, -r * 0.3, r * 0.25, -r * 0.7); x.stroke();
      x.fillStyle = GREEN; x.beginPath(); x.ellipse(r * 0.42, -r * 0.68, r * 0.24, r * 0.1, -0.4, 0, TAU); x.fill();
      [[-r * 0.38, r * 0.35], [r * 0.36, r * 0.45]].forEach(([a, b]) => { x.fillStyle = ACCENT; x.beginPath(); x.arc(a, b, r * 0.3, 0, TAU); x.fill(); x.fillStyle = 'rgba(255,255,255,.55)'; x.beginPath(); x.arc(a - r * 0.1, b - r * 0.1, r * 0.07, 0, TAU); x.fill(); });
    } else if (k === 'lemon') {
      x.fillStyle = HL; x.beginPath(); x.ellipse(0, 0, r * 0.62, r * 0.46, -0.25, 0, TAU); x.fill();
      x.beginPath(); x.ellipse(-r * 0.6, r * 0.16, r * 0.12, r * 0.08, -0.25, 0, TAU); x.ellipse(r * 0.6, -r * 0.16, r * 0.12, r * 0.08, -0.25, 0, TAU); x.fill();
      x.strokeStyle = GOLD; x.lineWidth = 1; x.beginPath(); x.ellipse(0, 0, r * 0.62, r * 0.46, -0.25, 0, TAU); x.stroke();
      x.fillStyle = 'rgba(255,255,255,.5)'; x.beginPath(); x.ellipse(-r * 0.18, -r * 0.16, r * 0.18, r * 0.07, -0.25, 0, TAU); x.fill();
    } else if (k === 'bar') {
      rr(x, -r * 0.72, -r * 0.34, r * 1.44, r * 0.68, r * 0.12); x.fillStyle = INK; x.fill();
      x.fillStyle = CARD; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `800 ${r * 0.5}px ${FONT}`; x.fillText('BAR', 0, r * 0.03);
    } else if (k === 'star') {
      starPath(x, 0, 0, r * 0.7, r * 0.32); x.fillStyle = BLUE; x.fill();
      starPath(x, -r * 0.08, -r * 0.1, r * 0.28, r * 0.13); x.fillStyle = 'rgba(255,255,255,.35)'; x.fill();
    } else if (k === 'bell') {
      const g = x.createLinearGradient(-r, -r, r, r); g.addColorStop(0, '#F7D774'); g.addColorStop(1, '#B9811A');
      x.fillStyle = g; x.beginPath(); x.moveTo(-r * 0.6, r * 0.38); x.quadraticCurveTo(-r * 0.5, r * 0.1, -r * 0.46, -r * 0.15); x.quadraticCurveTo(-r * 0.4, -r * 0.66, 0, -r * 0.66); x.quadraticCurveTo(r * 0.4, -r * 0.66, r * 0.46, -r * 0.15); x.quadraticCurveTo(r * 0.5, r * 0.1, r * 0.6, r * 0.38); x.closePath(); x.fill();
      x.fillStyle = '#8A5A08'; x.beginPath(); x.arc(0, r * 0.48, r * 0.13, 0, TAU); x.fill(); x.fillRect(-r * 0.62, r * 0.32, r * 1.24, r * 0.1);
      x.beginPath(); x.arc(0, -r * 0.7, r * 0.09, 0, TAU); x.fill();
    } else if (k === 'gem') {
      x.fillStyle = PURPLE; x.beginPath(); x.moveTo(-r * 0.62, -r * 0.2); x.lineTo(-r * 0.34, -r * 0.55); x.lineTo(r * 0.34, -r * 0.55); x.lineTo(r * 0.62, -r * 0.2); x.lineTo(0, r * 0.62); x.closePath(); x.fill();
      x.fillStyle = 'rgba(255,255,255,.35)'; x.beginPath(); x.moveTo(-r * 0.62, -r * 0.2); x.lineTo(-r * 0.34, -r * 0.55); x.lineTo(-r * 0.05, -r * 0.55); x.lineTo(-r * 0.2, -r * 0.2); x.closePath(); x.fill();
      x.strokeStyle = 'rgba(255,255,255,.4)'; x.lineWidth = 1; x.beginPath(); x.moveTo(-r * 0.62, -r * 0.2); x.lineTo(r * 0.62, -r * 0.2); x.moveTo(-r * 0.2, -r * 0.2); x.lineTo(0, r * 0.62); x.lineTo(r * 0.2, -r * 0.2); x.stroke();
    } else {
      x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `800 ${r * 1.45}px ${FONT}`; x.lineJoin = 'round';
      x.strokeStyle = INK; x.lineWidth = r * 0.14; x.strokeText('7', 0, r * 0.08); x.fillStyle = ACCENT; x.fillText('7', 0, r * 0.08);
    }
    x.restore();
  }

  add({
    section: SEC,
    name: 'Slot machine',
    desc: 'Pull the lever (or press Spin). The three reels whirl, stop left to right with a bounce, and a line of three pays out in rolling credits. Switch on the pay table to see what each line is worth.',
    stack: 'Canvas 2D · weighted reel strips · springs',
    thought: [
      ['Idea', 'The oldest reward loop there is, rebuilt to show how its feel is made: a physical pull, a blur of motion, reels that stop one after another so the result arrives in three beats, and a payout you watch count up.'],
      ['How', 'Each reel is a strip of 20 stops with more cherries than sevens, and the result is picked at random the moment you pull. The reels then spin and are steered onto those stops: each one hands its speed into an overshooting ease, so it lands, bounces past the line and settles back, and the stops are staggered left to right.'],
      ['Detail', 'Because the odds live in the strips, the machine can show exactly what it pays back (95% here) and how often a spin wins, so the right panel reports both. A spin that only returns your bet (one cherry) is shown quietly as “returned”, not celebrated, to avoid the trick of dressing a loss up as a win. The slow last reel only plays when the first two really match; it never fakes a near miss.'],
    ],
    controls: [
      { type: 'choice', key: 'bet', label: 'Bet', options: ['1', '2', '5'], value: '2' },
      { type: 'toggle', key: 'tease', label: 'Slow last reel on two of a kind', value: true },
      { type: 'toggle', key: 'table', label: 'Show pay table', value: false },
      { type: 'toggle', key: 'auto', label: 'Play on its own', value: true },
      { type: 'button', key: 'spin', label: 'Spin' },
      { type: 'button', key: 'refill', label: 'Refill credits' },
    ],
    build(s, P, api) {
      const cv = IX.canvas(s), x = cv.ctx, fx = FX(), idle = idler(s, 3000);
      cv.c.style.touchAction = 'none';
      const N = STRIPS[0].length;
      const reels = STRIPS.map((st, i) => ({ st, pos: Math.floor(Math.random() * N), v: 0, state: 'idle', t: 0, stop: 0, stopAt: 0, tw: null, bump: spring(0, 500, 14) }));
      let credits = 100, spins = 0, wins = 0, lastWin = 0, result = '—', spinT = 0, phase = 'idle', winT = 9, winAmt = 0, winLine = null, tease = false, autoT = 1.2, said = '', coins = [], msg = '';
      const shown = roller(credits, 8), lever = spring(0, 160, 11);
      let drag = null;
      let w = 1, h = 1, u = 1, G = {};
      cv.onresize = () => {
        w = cv.w; h = cv.h; u = clamp(Math.min(w, h * 1.16) / 300, 0.8, 1.5);
        const x0 = 12, x1 = w - 46 * u, top = 8, mq = 28 * u, ch = clamp((h - top - mq - 8 - 68 * u - 16) / 3, 24, 70);
        const rx0 = x0 + 10, rw = (x1 - x0 - 20 - 8) / 3, ry = top + mq + 6;
        G = { x0, x1, top, mq, ch, rx0, rw, ry, rh: ch * 3, infoY: ry + ch * 3 + 8, bot: h - 8 };
        G.btn = { x: (x0 + x1) / 2 - 46 * u, y: G.infoY + 30 * u + 4, w: 92 * u, h: 26 * u };
        G.lx = x1 + 22 * u; G.ly = ry + ch * 1.5; G.L = Math.min(ch * 1.3, 56 * u);
      };
      cv.onresize();
      const bet = () => +P.bet;
      const center = (r) => r.st[((Math.round(r.pos) % N) + N) % N];

      function spin() {
        if (phase !== 'idle') return;
        if (credits < bet()) { msg = 'Out of credits'; return; }
        credits -= bet(); shown.t = credits; spins++; msg = ''; winLine = null; winT = 9;
        phase = 'spin'; spinT = 0; lever.v = Math.max(lever.v, 9);
        reels.forEach((r, i) => { r.stop = Math.floor(Math.random() * N); r.state = 'spin'; r.v = 0; r.t = 0; r.stopAt = 0.85 + i * 0.38; r.tw = null; });
        const a = reels[0].st[reels[0].stop], b = reels[1].st[reels[1].stop];
        tease = P.tease && a === b && a !== 'cherry';
        if (tease) reels[2].stopAt += 1.3;
      }
      function settle() {
        const sy = reels.map(center), pay = payOf(sy) * bet();
        lastWin = pay;
        if (pay > bet()) {
          wins++; winAmt = pay; winT = 0; winLine = sy; credits += pay; shown.t = credits;
          result = sy[0] === sy[1] && sy[1] === sy[2] ? `Three ${PLURAL[sy[0]]}` : 'Two cherries';
          const big = pay >= bet() * 20;
          fx.confetti(w / 2, G.ry + G.ch * 1.5, big ? 90 : 36, big ? 1.4 : 1);
          for (let k = 0; k < (big ? 30 : 12); k++) coins.push({ x: (G.x0 + G.x1) / 2 + rand(-30, 30), y: G.infoY, vx: rand(-90, 90), vy: -rand(160, 320), t: 0, s: rand(0.7, 1.1), r: rand(0, TAU) });
        } else if (pay > 0) { credits += pay; shown.t = credits; result = 'Returned the bet'; msg = 'Returned ' + pay; }
        else result = 'No win';
        phase = 'idle';
      }

      cv.c.addEventListener('pointerdown', (e) => {
        const r = cv.c.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
        const ky = G.ly - G.L + lever.x * G.L * 2;
        if (Math.hypot(px - G.lx, py - ky) < 20 * u) { drag = { y0: py - lever.x * G.L * 2 }; cv.c.setPointerCapture(e.pointerId); return; }
        const B = G.btn; if (px > B.x && px < B.x + B.w && py > B.y && py < B.y + B.h) { spin(); return; }
        if (credits < bet() && phase === 'idle' && py > G.infoY) { credits = 100; shown.t = credits; msg = ''; }
      });
      cv.c.addEventListener('pointermove', (e) => { if (!drag) return; const r = cv.c.getBoundingClientRect(); lever.x = lever.t = clamp((e.clientY - r.top - drag.y0) / (G.L * 2), 0, 1); lever.v = 0; });
      const up = () => { if (!drag) return; drag = null; if (lever.x > 0.55) spin(); lever.t = 0; };
      cv.c.addEventListener('pointerup', up); cv.c.addEventListener('pointercancel', up);

      const L = loop((dt, now) => {
        if (P.auto && idle.idle() && phase === 'idle') { autoT -= dt; if (autoT <= 0) { if (credits < bet()) { credits = 100; shown.t = credits; } spin(); autoT = 2.4; } }
        if (!drag) { lever.t = 0; lever.step(dt); lever.x = clamp(lever.x, -0.15, 1); }
        if (phase === 'spin') {
          spinT += dt;
          reels.forEach((r, i) => {
            r.bump.step(dt);
            if (r.state === 'spin') {
              r.t += dt;
              if (r.t < 0.14) r.pos -= 3 * dt; // a small kick backwards before the reel takes off
              else { r.v = Math.min(r.v + 70 * dt, i === 2 && tease && r.t > r.stopAt - 1.3 ? 9 : 22); r.pos += r.v * dt; }
              if (r.t >= r.stopAt) {
                const sb = 1.2, dur0 = 0.5, base = r.pos + (r.v * dur0) / (sb + 3);
                // keep spinning until the chosen stop is just inside braking distance, then brake onto it
                let T = Math.ceil(base); while (((T % N) + N) % N !== r.stop) T++;
                if (T - base < r.v * dt * 1.2 + 0.05) {
                  r.tw = { from: r.pos, to: T, t: 0, dur: Math.max(0.3, ((T - r.pos) * (sb + 3)) / Math.max(r.v, 1)), s: sb };
                  r.state = 'stop';
                }
              }
            } else if (r.state === 'stop') {
              r.tw.t += dt; const q = sat(r.tw.t / r.tw.dur);
              r.pos = r.tw.from + (r.tw.to - r.tw.from) * E.back(q, r.tw.s);
              if (q >= 1) { r.pos = r.tw.to; r.state = 'idle'; r.v = 0; r.bump.v = 6; if (reels.every((q2) => q2.state === 'idle')) settle(); }
            }
          });
        } else reels.forEach((r) => r.bump.step(dt));
        winT += dt; fx.step(dt);
        for (let i = coins.length - 1; i >= 0; i--) { const c = coins[i]; c.t += dt; c.vy += 700 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.r += dt * 8; if (c.y > h + 20) coins.splice(i, 1); }
        const cr = shown.step(dt);

        // ── cabinet
        x.clearRect(0, 0, w, h);
        const { x0, x1, top, mq, ch, rx0, rw, ry, rh, infoY } = G;
        x.save(); x.shadowColor = 'rgba(20,20,20,.25)'; x.shadowBlur = 14; x.shadowOffsetY = 6;
        rr(x, x0, top, x1 - x0, G.bot - top, 12); x.fillStyle = INK; x.fill(); x.restore();
        // marquee + bulbs
        const spinning = phase === 'spin', won = winT < 2.4;
        x.textAlign = 'center'; x.textBaseline = 'middle';
        heavy(x, 'LUCKY SEVENS', (x0 + x1) / 2, top + mq / 2 + 1, Math.min(15 * u, mq * 0.55), tease && spinning ? (Math.floor(now * 8) % 2 ? HL : ACCENT) : HL);
        const nb = 14;
        for (let k = 0; k < nb; k++) {
          const bx = x0 + 10 + ((x1 - x0 - 20) * k) / (nb - 1);
          const on = spinning ? (k + Math.floor(now * (tease ? 22 : 12))) % 3 === 0 : won ? Math.floor(winT * 6) % 2 === k % 2 : k % 2 === 0;
          x.fillStyle = on ? HL : '#3a3833'; x.beginPath(); x.arc(bx, top + 4, 1.8 * u, 0, TAU); x.fill(); x.beginPath(); x.arc(bx, top + mq - 1, 1.8 * u, 0, TAU); x.fill();
        }
        // reels
        reels.forEach((r, i) => {
          const rx = rx0 + i * (rw + 4), cyR = ry + rh / 2, blur = Math.abs(r.state === 'spin' ? r.v : 0) > 8;
          x.save(); rr(x, rx, ry, rw, rh, 6); x.clip(); x.fillStyle = '#fff'; x.fillRect(rx, ry, rw, rh);
          const b0 = Math.floor(r.pos) - 2, b1 = Math.ceil(r.pos) + 2;
          for (let k = b0; k <= b1; k++) {
            const sym = r.st[((k % N) + N) % N], y = cyR + (r.pos - k) * ch - r.bump.x * 2;
            const hit = winLine && Math.round(r.pos) === k && won, sc = hit ? 1 + 0.12 * Math.abs(Math.sin(winT * 7)) : 1;
            if (blur) { x.globalAlpha = 0.28; drawSym(x, sym, rx + rw / 2, y - ch * 0.18, ch * 0.36); drawSym(x, sym, rx + rw / 2, y + ch * 0.18, ch * 0.36); x.globalAlpha = 0.55; }
            drawSym(x, sym, rx + rw / 2, y, ch * 0.36 * sc); x.globalAlpha = 1;
          }
          // cylinder shading
          const g = x.createLinearGradient(0, ry, 0, ry + rh); g.addColorStop(0, 'rgba(20,20,20,.38)'); g.addColorStop(0.22, 'rgba(20,20,20,0)'); g.addColorStop(0.78, 'rgba(20,20,20,0)'); g.addColorStop(1, 'rgba(20,20,20,.38)');
          x.fillStyle = g; x.fillRect(rx, ry, rw, rh);
          if (tease && spinning && i === 2 && r.state !== 'idle') { x.strokeStyle = `rgba(244,211,94,${0.6 + 0.4 * Math.sin(now * 14)})`; x.lineWidth = 4; rr(x, rx + 2, ry + 2, rw - 4, rh - 4, 5); x.stroke(); }
          x.restore();
        });
        // payline
        const py = ry + rh / 2;
        x.strokeStyle = won && winLine ? HL : 'rgba(232,70,43,.85)'; x.lineWidth = won && winLine ? 3 : 1.5;
        x.beginPath(); x.moveTo(rx0 - 6, py); x.lineTo(rx0 + 3 * rw + 8 + 6, py); x.stroke();
        x.fillStyle = ACCENT; [[rx0 - 7, 1], [rx0 + 3 * rw + 8 + 7, -1]].forEach(([ax, d]) => { x.beginPath(); x.moveTo(ax, py - 5); x.lineTo(ax + 6 * d, py); x.lineTo(ax, py + 5); x.fill(); });
        // pay table overlay
        if (P.table && phase === 'idle' && !won) {
          x.fillStyle = '#1f1d19'; rr(x, rx0, ry, 3 * rw + 8, rh, 6); x.fill();
          const rows = [['seven', 100], ['gem', 50], ['bell', 30], ['star', 25], ['bar', 20], ['lemon', 12], ['cherry', 12]], cw2 = (3 * rw + 8) / 2, rh2 = rh / 5;
          rows.forEach(([k, m], j) => {
            const col = j < 4 ? 0 : 1, row = j < 4 ? j : j - 4, X = rx0 + col * cw2 + 10, Y = ry + rh2 * (row + 0.7);
            for (let q = 0; q < 3; q++) drawSym(x, k, X + q * rh2 * 0.62 + 4, Y, rh2 * 0.3);
            x.fillStyle = CARD; x.font = font(Math.min(11 * u, rh2 * 0.5)); x.textAlign = 'right'; x.fillText(`×${m}`, rx0 + (col + 1) * cw2 - 10, Y);
          });
          const Y2 = ry + rh2 * 3.7, X2 = rx0 + cw2 + 10;
          drawSym(x, 'cherry', X2 + 4, Y2, rh2 * 0.3); drawSym(x, 'cherry', X2 + rh2 * 0.62 + 4, Y2, rh2 * 0.3);
          x.fillStyle = CARD; x.textAlign = 'right'; x.fillText('×5', rx0 + 2 * cw2 - 10, Y2);
          x.fillStyle = 'rgba(251,250,247,.6)'; x.font = font(Math.min(9 * u, rh2 * 0.42)); x.textAlign = 'center'; x.fillText(`one cherry returns the bet · pays back ${(ODDS.rtp * 100).toFixed(1)}%`, rx0 + cw2, ry + rh2 * 4.62);
        }
        // big win banner
        if (won && winLine) {
          const a = sat(winT / 0.15) * (1 - sat((winT - 2) / 0.4)), sc = E.back(sat(winT / 0.4), 2.4);
          x.globalAlpha = a; x.save(); x.translate((x0 + x1) / 2, ry + rh * 0.18); x.scale(sc, sc);
          rr(x, -54 * u, -13 * u, 108 * u, 26 * u, 13 * u); x.fillStyle = ACCENT; x.fill();
          x.textAlign = 'center'; x.textBaseline = 'middle'; heavy(x, `WIN ${winAmt}`, 0, 1, 14 * u, CARD); x.restore(); x.globalAlpha = 1;
        }
        // info readouts
        const iw = (x1 - x0 - 28) / 3, ih = 26 * u;
        [['CREDITS', String(cr)], ['BET', String(bet())], ['WIN', won && winLine ? String(winAmt) : msg && msg.startsWith('Returned') ? String(lastWin) : '0']].forEach(([lab, val], i) => {
          const bx = x0 + 10 + i * (iw + 4);
          rr(x, bx, infoY, iw, ih, 4); x.fillStyle = '#26241f'; x.fill();
          x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillStyle = MUTED; x.font = font(8 * u); x.fillText(lab, bx + 6, infoY + ih / 2);
          x.textAlign = 'right'; x.fillStyle = i === 2 && won && winLine ? HL : CARD; x.font = `700 ${12 * u}px ${FONT}`; x.fillText(val, bx + iw - 6, infoY + ih / 2 + 1);
        });
        // spin button
        const B = G.btn, can = phase === 'idle' && credits >= bet();
        rr(x, B.x, B.y, B.w, B.h, B.h / 2); x.fillStyle = can ? ACCENT : '#4a4740'; x.fill();
        x.textAlign = 'center'; x.fillStyle = CARD; x.font = `700 ${12 * u}px ${FONT}`;
        x.fillText(credits < bet() && phase === 'idle' ? 'NO CREDITS' : spinning ? 'SPINNING' : 'SPIN', B.x + B.w / 2, B.y + B.h / 2 + 1);
        if (msg) { x.fillStyle = msg.startsWith('Out') ? HL : MUTED; x.font = font(9 * u); x.fillText(msg.startsWith('Out') ? 'Out of credits · tap here to refill' : msg, (x0 + x1) / 2, infoY - 0 + ih + 2 + (B.y - infoY - ih) / 2 - 1); }
        // lever
        const ky = G.ly - G.L + lever.x * G.L * 2;
        x.fillStyle = '#3a3833'; rr(x, x1 - 2, G.ly - 12 * u, 10 * u, 24 * u, 3); x.fill();
        x.strokeStyle = '#8a867d'; x.lineWidth = 4 * u; x.lineCap = 'round'; x.beginPath(); x.moveTo(x1 + 6 * u, G.ly); x.lineTo(G.lx, ky); x.stroke();
        const kg = x.createRadialGradient(G.lx - 3, ky - 3, 1, G.lx, ky, 9 * u); kg.addColorStop(0, '#FF8A70'); kg.addColorStop(1, ACCENT);
        x.fillStyle = kg; x.beginPath(); x.arc(G.lx, ky, 8.5 * u, 0, TAU); x.fill();
        // coins
        for (const c of coins) { x.save(); x.translate(c.x, c.y); coin(x, 0, 0, 6 * u * c.s, Math.abs(Math.cos(c.r))); x.restore(); }
        fx.draw(x);
        const say = `${credits}|${spins}|${result}|${P.bet}`;
        if (say !== said) { said = say; api.read({ credits: String(credits), 'last spin': spins ? `${result}${lastWin ? ` (+${lastWin})` : ''}` : '—', spins: String(spins), 'pays back': `${(ODDS.rtp * 100).toFixed(1)}%`, 'wins 1 in': (1 / ODDS.hit).toFixed(1) + ' spins' }); }
      });
      return {
        start() { idle.poke(); L.start(); }, stop() { L.stop(); },
        act(k) { if (k === 'spin') spin(); if (k === 'refill') { credits = 100; shown.t = credits; msg = ''; } },
      };
    },
  });
})();
