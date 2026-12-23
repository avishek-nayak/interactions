/* ─────────────────────────────────────────────────────────────
   Interactions · the intro as a sheet of silk
   The one-time intro first shows as ordinary HTML. Once it has settled,
   it is drawn, pixel for pixel, onto a canvas; that canvas is printed on
   a cloth (the Verlet sheet from card 141, Silk page) that fills the
   screen and hangs from its two top corners in a breeze. At rest the
   cloth matches the page exactly, so the swap can't be seen; then it
   sags, breathes, ripples under the pointer and can be grabbed.
   Its buttons still work: a press is traced to the spot on the cloth
   and from there to the button printed under it. "Enter the library"
   lets go of both corners and the sheet drops away.
   The HTML stays in place (invisible) for screen readers and keys.
   Needs Three.js (loaded on demand by js/demos/11-xyz.js); without it,
   or with reduced motion, the intro stays the plain HTML page.
   ───────────────────────────────────────────────────────────── */
(function () {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ── draw the intro's HTML onto a canvas ── */
  function transparent(c) { return !c || c === 'transparent' || /rgba\(.*,\s*0\)$/.test(c); }
  function rrect(g, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    g.beginPath();
    if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h);
  }
  function raster(intro, scale, focusEl) {
    const W = innerWidth, H = innerHeight;
    const c = document.createElement('canvas');
    c.width = Math.round(W * scale); c.height = Math.round(H * scale);
    const g = c.getContext('2d');
    g.scale(scale, scale);
    const skip = (el) => el.closest('.intro-cloth');
    const hidden = (st) => st.display === 'none' || st.visibility === 'hidden';
    // the sheet's colour is the theme's page colour (the intro itself is see-through while the cloth is up)
    g.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--ch-0').trim() || getComputedStyle(intro).backgroundColor; g.fillRect(0, 0, W, H);
    const dots = intro.querySelector('#introCv');
    if (dots && dots.width) g.drawImage(dots, 0, 0, W, H);
    const hits = [];
    // boxes: backgrounds and borders, in document order
    for (const el of intro.querySelectorAll('*')) {
      if (skip(el) || el.id === 'introCv') continue;
      const st = getComputedStyle(el);
      if (hidden(st)) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      if (el.matches('button, a[href]')) hits.push({ el, x: r.left, y: r.top, w: r.width, h: r.height });
      const rad = parseFloat(st.borderTopLeftRadius) || 0;
      if (!transparent(st.backgroundColor)) { g.fillStyle = st.backgroundColor; rrect(g, r.left, r.top, r.width, r.height, rad); g.fill(); }
      const bw = ['Top', 'Right', 'Bottom', 'Left'].map((s) => (st[`border${s}Style`] === 'none' ? 0 : parseFloat(st[`border${s}Width`]) || 0));
      const bc = ['Top', 'Right', 'Bottom', 'Left'].map((s) => st[`border${s}Color`]);
      if (bw.every((w) => w === bw[0]) && bw[0] > 0 && bc.every((x) => x === bc[0])) {
        // bottom border thicker (kbd) is handled by the per-side branch below
        g.strokeStyle = bc[0]; g.lineWidth = bw[0];
        rrect(g, r.left + bw[0] / 2, r.top + bw[0] / 2, r.width - bw[0], r.height - bw[0], Math.max(0, rad - bw[0] / 2)); g.stroke();
      } else if (bw.some((w) => w > 0)) {
        if (rad > 0) {
          // a rounded box with one heavier side (a key cap): outline it, then thicken that side
          const w0 = Math.min(...bw.filter((w) => w > 0));
          g.strokeStyle = bc[0]; g.lineWidth = w0;
          rrect(g, r.left + w0 / 2, r.top + w0 / 2, r.width - w0, r.height - w0, Math.max(0, rad - w0 / 2)); g.stroke();
          if (bw[2] > w0) { g.fillStyle = bc[2]; g.fillRect(r.left + rad, r.bottom - bw[2], r.width - rad * 2, bw[2]); }
        } else {
          if (bw[0]) { g.fillStyle = bc[0]; g.fillRect(r.left, r.top, r.width, bw[0]); }
          if (bw[1]) { g.fillStyle = bc[1]; g.fillRect(r.right - bw[1], r.top, bw[1], r.height); }
          if (bw[2]) { g.fillStyle = bc[2]; g.fillRect(r.left, r.bottom - bw[2], r.width, bw[2]); }
          if (bw[3]) { g.fillStyle = bc[3]; g.fillRect(r.left, r.top, bw[3], r.height); }
        }
      }
      if (el.tagName.toLowerCase() === 'svg') icon(g, el, r);
    }
    // text, word by word, exactly where the browser laid it out
    const tw = document.createTreeWalker(intro, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = tw.nextNode())) {
      const p = n.parentElement;
      if (!p || skip(p) || !n.data.trim()) continue;
      const st = getComputedStyle(p);
      if (hidden(st)) continue;
      g.font = `${st.fontStyle} ${st.fontWeight} ${st.fontSize} ${st.fontFamily}`;
      g.fillStyle = st.color;
      if ('letterSpacing' in g) g.letterSpacing = st.letterSpacing === 'normal' ? '0px' : st.letterSpacing;
      const up = st.textTransform === 'uppercase';
      const re = /\S+/g;
      let m;
      while ((m = re.exec(n.data))) {
        const rg = document.createRange();
        rg.setStart(n, m.index); rg.setEnd(n, m.index + m[0].length);
        const rects = rg.getClientRects();
        if (!rects.length) continue;
        const rr = rects[0], word = up ? m[0].toUpperCase() : m[0], mt = g.measureText(word);
        const asc = mt.fontBoundingBoxAscent != null ? mt.fontBoundingBoxAscent : parseFloat(st.fontSize) * 0.8;
        g.fillText(word, rr.left, rr.top + asc);
      }
    }
    if ('letterSpacing' in g) g.letterSpacing = '0px';
    // keyboard focus is drawn on the cloth, since the real button is invisible
    if (focusEl) {
      const r = focusEl.getBoundingClientRect(), st = getComputedStyle(focusEl);
      g.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--primary').trim() || '#ff0909';
      g.lineWidth = 2;
      rrect(g, r.left - 3, r.top - 3, r.width + 6, r.height + 6, (parseFloat(st.borderTopLeftRadius) || 4) + 3); g.stroke();
    }
    return { canvas: c, hits };
  }
  function icon(g, svg, r) {
    const vb = svg.viewBox && svg.viewBox.baseVal && svg.viewBox.baseVal.width ? svg.viewBox.baseVal : { x: 0, y: 0, width: r.width, height: r.height };
    const k = r.width / vb.width;
    g.save(); g.translate(r.left - vb.x * k, r.top - vb.y * k); g.scale(k, k);
    for (const sh of svg.querySelectorAll('path, circle, rect, line, polyline')) {
      const ss = getComputedStyle(sh), tag = sh.tagName.toLowerCase(), a = (x) => parseFloat(sh.getAttribute(x)) || 0;
      let p;
      if (tag === 'path') p = new Path2D(sh.getAttribute('d'));
      else { p = new Path2D(); if (tag === 'circle') p.arc(a('cx'), a('cy'), a('r'), 0, Math.PI * 2); else if (tag === 'rect') p.rect(a('x'), a('y'), a('width'), a('height')); else if (tag === 'line') { p.moveTo(a('x1'), a('y1')); p.lineTo(a('x2'), a('y2')); } }
      if (ss.fill && ss.fill !== 'none') { g.fillStyle = ss.fill; g.fill(p); }
      if (ss.stroke && ss.stroke !== 'none') { g.strokeStyle = ss.stroke; g.lineWidth = parseFloat(ss.strokeWidth) || 1; g.lineCap = ss.strokeLinecap; g.lineJoin = ss.strokeLinejoin; g.stroke(p); }
    }
    g.restore();
  }

  /* ── the cloth ── */
  IX.introCloth = function (intro, opts = {}) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !IX.xyz) return null;
    const WIND = opts.wind != null ? opts.wind : 1.5;
    const wrap = document.createElement('div');
    wrap.className = 'intro-cloth';
    wrap.setAttribute('aria-hidden', 'true');
    let alive = true, on = false, T = null, R = null, raf = 0, rtT = 0;

    function build() {
      const THREE = T, W = innerWidth, H = innerHeight, dpr = Math.min(2, devicePixelRatio || 1);
      let renderer;
      try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch (e) { return false; }
      renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); renderer.setClearColor(0x000000, 0);
      const cv = renderer.domElement;
      const scene = new THREE.Scene();
      const FOV = 30, SH = 3, SW = (SH * W) / H, D = SH / 2 / Math.tan((FOV * Math.PI) / 360);
      const camera = new THREE.PerspectiveCamera(FOV, W / H, 0.1, 100);
      camera.position.set(0, 0, D);
      // about 26 cells down; square cells across
      const NY = 26, NX = clamp(Math.round((SW / SH) * (NY - 1)) + 1, 10, 48), N = NX * NY;
      const geo = new THREE.PlaneGeometry(SW, SH, NX - 1, NY - 1);
      const scale = Math.min(dpr, (renderer.capabilities.maxTextureSize || 4096) / Math.max(W, H));
      let page = raster(intro, scale);
      const tex = new THREE.CanvasTexture(page.canvas);
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      // lit so that a flat sheet shows the page's exact colours; folds shade and catch a silky sheen
      const mat = new THREE.ShaderMaterial({
        uniforms: { map: { value: tex }, sheen: { value: new THREE.Color('#ffffff') } },
        side: THREE.DoubleSide, transparent: true,
        vertexShader: 'varying vec2 vUv; varying vec3 vN; void main(){ vUv = uv; vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform sampler2D map; uniform vec3 sheen; varying vec2 vUv; varying vec3 vN;
          void main(){
            vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
            vec3 L = normalize(vec3(0.35, 0.55, 1.0));
            float flat0 = L.z, d = dot(n, L);
            float f = clamp(1.0 + (d - flat0) * 1.6, 0.55, 1.12);
            vec4 c = texture2D(map, vUv);
            float g = pow(1.0 - clamp(abs(n.z), 0.0, 1.0), 2.0);
            vec3 col = c.rgb * f + sheen * g * 0.22;
            if (!gl_FrontFacing) col *= 0.82;
            gl_FragColor = vec4(col, c.a);
            #include <colorspace_fragment>
          }`,
      });
      const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; scene.add(mesh);

      // Verlet cloth, as in card 141; pinned at the two top corners
      const X = new Float32Array(N * 3), O = new Float32Array(N * 3), pin = new Uint8Array(N);
      const base = geo.attributes.position.array.slice();
      X.set(base); O.set(base);
      pin[0] = 1; pin[NX - 1] = 1;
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
      let phase = 'hang', phaseT = 0, grab = -1, grabZ = 0, brush = null, pressed = null, downAt = [0, 0], onDrop = null, t0 = performance.now(), last = t0;
      const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), hit = new THREE.Vector3(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
      const toNdc = (e) => { const r = cv.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera); };
      const onPlane = (e, z) => { toNdc(e); plane.constant = -z; return ray.ray.intersectPlane(plane, hit) ? hit.clone() : null; };
      // which printed button is under the pointer (through the cloth's folds)
      const buttonAt = (e) => {
        toNdc(e);
        const h = ray.intersectObject(mesh, false)[0];
        if (!h || !h.uv) return { h: null, b: null };
        const px = h.uv.x * W, py = (1 - h.uv.y) * H;
        // a little give around each button: it is moving with the silk
        const m = e.pointerType === 'touch' ? 18 : 8;
        return { h, b: page.hits.slice().reverse().find((b) => px >= b.x - m && px <= b.x + b.w + m && py >= b.y - m && py <= b.y + b.h + m) || null };
      };
      cv.addEventListener('pointerdown', (e) => {
        if (phase !== 'hang') return;
        const { h, b } = buttonAt(e);
        if (!h) return;
        if (b) { pressed = b.el; downAt = [e.clientX, e.clientY]; return; }
        let best = -1, bd = 0.5;
        for (let k = 0; k < N; k++) { const d = Math.hypot(X[k * 3] - h.point.x, X[k * 3 + 1] - h.point.y); if (d < bd) { bd = d; best = k; } }
        if (best < 0) return;
        grab = best; grabZ = X[best * 3 + 2];
        cv.setPointerCapture(e.pointerId); cv.style.cursor = 'grabbing';
      });
      cv.addEventListener('pointermove', (e) => {
        if (grab >= 0) { const p = onPlane(e, grabZ); if (p) { X[grab * 3] = p.x; X[grab * 3 + 1] = p.y; X[grab * 3 + 2] = grabZ; O.set(X.subarray(grab * 3, grab * 3 + 3), grab * 3); } return; }
        const { h, b } = buttonAt(e);
        cv.style.cursor = b ? 'pointer' : 'grab';
        cv.dataset.over = b ? b.el.textContent.trim() : '';
        if (!h) { brush = null; return; }
        const p = h.point, now = performance.now();
        brush = brush ? { x: p.x, y: p.y, dx: p.x - brush.x, dy: p.y - brush.y, t: now } : { x: p.x, y: p.y, dx: 0, dy: 0, t: now };
      });
      cv.addEventListener('pointerup', (e) => {
        if (grab >= 0) { grab = -1; cv.style.cursor = 'grab'; return; }
        // the cloth keeps moving under a press: a tap that stays put counts, even if the button drifted
        if (pressed) { const { b } = buttonAt(e), el = pressed, still = Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) < 12; pressed = null; if (still || (b && b.el === el)) el.click(); }
      });
      cv.addEventListener('pointercancel', () => { grab = -1; pressed = null; });
      cv.addEventListener('pointerleave', () => { brush = null; });
      // dragging the silk on a phone is not the swipe that closes the intro
      ['touchstart', 'touchmove'].forEach((t) => cv.addEventListener(t, (e) => e.stopPropagation(), { passive: true }));

      function push(bx, by, s) {
        for (let k = 0; k < N; k++) { const d = Math.hypot(X[k * 3] - bx, X[k * 3 + 1] - by); if (d < 0.5 && !pin[k]) X[k * 3 + 2] -= s * (1 - d / 0.5); }
      }
      function sim(dt, time) {
        const g = phase === 'drop' ? -11 : -3.2, wind = phase === 'hang' ? WIND : WIND * 0.3;
        const gust = 0.55 + 0.45 * Math.sin(time * 0.37) * Math.sin(time * 0.71 + 1.3);
        const h2 = dt * dt;
        for (let k = 0; k < N; k++) {
          if (pin[k] || k === grab) continue;
          const i3 = k * 3, x = X[i3], y = X[i3 + 1], z = X[i3 + 2];
          const wz = wind * gust * (0.5 + 0.5 * Math.sin(time * 1.3 + x * 1.1 + y * 0.9)) * (0.6 + 0.4 * Math.sin(time * 2.3 - y * 2.2)) * 2.6;
          const wx = wind * 0.15 * Math.sin(time * 0.8 + y * 2.1);
          X[i3] += (x - O[i3]) * 0.985 + wx * h2; X[i3 + 1] += (y - O[i3 + 1]) * 0.985 + g * h2; X[i3 + 2] += (z - O[i3 + 2]) * 0.985 - wz * h2;
          O[i3] = x; O[i3 + 1] = y; O[i3 + 2] = z;
        }
        // more passes than card 141: a full-screen sheet needs them to stay silk, not rubber
        for (let it = 0; it < 16; it++) {
          for (let c = 0; c < cons.length; c++) {
            const q = cons[c], a3 = q[0] * 3, b3 = q[1] * 3;
            const dx = X[b3] - X[a3], dy = X[b3 + 1] - X[a3 + 1], dz = X[b3 + 2] - X[a3 + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
            const f = ((d - q[2]) / d) * q[3], ia = pin[q[0]] || q[0] === grab ? 0 : 1, ib = pin[q[1]] || q[1] === grab ? 0 : 1, sum = ia + ib;
            if (!sum) continue;
            const ka = (f * ia) / sum, kb = (f * ib) / sum;
            X[a3] += dx * ka; X[a3 + 1] += dy * ka; X[a3 + 2] += dz * ka;
            X[b3] -= dx * kb; X[b3 + 1] -= dy * kb; X[b3 + 2] -= dz * kb;
          }
        }
      }
      function frame(now) {
        const dt = Math.min(0.05, (now - last) / 1000 || 0.016), time = (now - t0) / 1000;
        last = now; phaseT += dt;
        if (brush && now - brush.t < 80 && grab < 0) push(brush.x, brush.y, clamp(Math.hypot(brush.dx, brush.dy) * 0.9, 0, 0.09));
        for (let i = 0; i < 2; i++) sim(Math.min(dt, 1 / 30) / 2, time);
        geo.attributes.position.array.set(X);
        geo.attributes.position.needsUpdate = true;
        geo.computeVertexNormals(); geo.computeBoundingSphere();
        renderer.render(scene, camera);
        if (phase === 'drop' && phaseT > 1.1 && onDrop) { const f = onDrop; onDrop = null; f(); return; }
        raf = requestAnimationFrame(frame);
      }
      const refresh = (focusEl) => { page = raster(intro, scale, focusEl); tex.image = page.canvas; tex.needsUpdate = true; };
      const onFocus = () => { const f = intro.querySelector(':focus-visible'); refresh(f && f.matches('button, a[href]') ? f : null); };
      // reprint after the theme's colour transitions have finished (buttons fade theirs over .18s)
      let prefT = 0;
      const onPrefs = () => { clearTimeout(prefT); prefT = setTimeout(() => refresh(), 260); };
      intro.addEventListener('focusin', onFocus); intro.addEventListener('focusout', onFocus);
      addEventListener('ix-prefs', onPrefs);
      wrap.appendChild(cv);
      raf = requestAnimationFrame(frame);
      return {
        drop(done) { phase = 'drop'; phaseT = 0; grab = -1; pin.fill(0); onDrop = done; wrap.style.transition = 'opacity .5s .55s'; wrap.style.opacity = '0'; },
        teardown() {
          cancelAnimationFrame(raf);
          intro.removeEventListener('focusin', onFocus); intro.removeEventListener('focusout', onFocus);
          removeEventListener('ix-prefs', onPrefs);
          geo.dispose(); mat.dispose(); tex.dispose(); renderer.dispose(); cv.remove();
        },
      };
    }
    function start() {
      if (!alive) return;
      R = build();
      if (!R) { wrap.remove(); return; }
      on = true; intro.classList.add('cloth-on');
    }
    // a new size means a new layout: print the page again on a fresh sheet
    const onResize = () => {
      clearTimeout(rtT);
      if (!on) return;
      if (R) { R.teardown(); R = null; }
      intro.classList.remove('cloth-on'); on = false;
      rtT = setTimeout(start, 250);
    };
    addEventListener('resize', onResize);
    intro.appendChild(wrap);
    // wait for Three.js, the fonts, and the intro's own rise-in to finish
    const ready = Promise.all([
      IX.xyz.LIB.three(),
      document.fonts ? document.fonts.ready : null,
      new Promise((r) => setTimeout(r, opts.delay != null ? opts.delay : 1500)),
    ]).then(([THREE]) => { T = THREE; start(); }).catch((e) => { console.warn('intro silk:', e); wrap.remove(); });
    return {
      ready,
      get on() { return on; },
      drop(done) { if (R && on) R.drop(done); else done(); },
      destroy() {
        alive = false; on = false; clearTimeout(rtT);
        removeEventListener('resize', onResize);
        if (R) { R.teardown(); R = null; }
        intro.classList.remove('cloth-on'); wrap.remove();
      },
    };
  };
})();
