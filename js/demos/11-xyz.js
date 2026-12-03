/* ─────────────────────────────────────────────────────────────
   xyz · what I can build with GSAP and Three.js
   18 builds: GSAP and its plugins, and Three.js scenes driven by GSAP.
   The libraries load from jsDelivr only when one of these cards is first
   built, so the rest of the library stays light.
   Each build carries a `thought` (idea, how, detail) for the right panel.
   ───────────────────────────────────────────────────────────── */
(function () {
  const { add, css, loop, clamp, lerp, icon } = IX;
  const GSAP_V = '3.13.0';
  const THREE_V = '0.180.0';
  const PLUGINS = ['ScrollTrigger', 'SplitText', 'Flip', 'Draggable', 'InertiaPlugin', 'MorphSVGPlugin', 'DrawSVGPlugin', 'MotionPathPlugin', 'CustomEase', 'Observer'];
  const INK = '#141414', CARD = '#FBFAF7', PAPER = '#F3F2EE', LINE = '#D9D6CE', MUTED = '#8a867d', ACCENT = '#E8462B';
  const SEC = 'xyz';
  const D2R = Math.PI / 180;

  IX.sections[SEC] = {
    title: 'xyz',
    intro: 'What can I build with GSAP and Three.js? Each card here is one answer, from text and layout motion to full 3D scenes. Select a card to read the thinking behind it in the right panel.',
    tags: ['GSAP ' + GSAP_V, 'Three.js r' + THREE_V.split('.')[1], 'Loaded only when needed'],
  };

  /* ── loading: GSAP (+ plugins) and Three.js, once, on demand ── */
  const cache = {};
  const script = (src) => new Promise((ok, fail) => {
    const el = document.createElement('script');
    el.src = src;
    el.onload = ok;
    el.onerror = () => fail(new Error('Could not load ' + src));
    document.head.appendChild(el);
  });
  const LIB = {
    gsap() {
      if (!cache.gsap) {
        const url = (f) => `https://cdn.jsdelivr.net/npm/gsap@${GSAP_V}/dist/${f}.min.js`;
        cache.gsap = script(url('gsap'))
          .then(() => Promise.all(PLUGINS.map((p) => script(url(p)))))
          .then(() => { window.gsap.registerPlugin(...PLUGINS.map((p) => window[p])); return window.gsap; })
          .catch((e) => { cache.gsap = null; throw e; });
      }
      return cache.gsap;
    },
    three() {
      if (!cache.three) {
        cache.three = import(`https://cdn.jsdelivr.net/npm/three@${THREE_V}/build/three.module.js`)
          .catch((e) => { cache.three = null; throw e; });
      }
      return cache.three;
    },
  };

  /* builds wait for their libraries (and the web font); start/stop called early are remembered */
  function lazy(s, needThree, factory) {
    s.innerHTML = `<p class="x-load">Loading ${needThree ? 'Three.js' : 'GSAP'}…</p>`;
    let inst = null, want = false;
    Promise.all([LIB.gsap(), needThree ? LIB.three() : null, document.fonts ? document.fonts.ready : null])
      .then(([gsap, THREE]) => {
        s.innerHTML = '';
        inst = factory(gsap, THREE) || {};
        if (want && inst.start) inst.start();
      })
      .catch((err) => {
        console.error('xyz:', err);
        const gl = /webgl/i.test(String(err && err.message));
        s.innerHTML = `<p class="x-load">${gl ? 'WebGL is not available in this browser.' : 'Could not load the library. Check your connection, then reload.'}</p>`;
      });
    return {
      start() { want = true; if (inst && inst.start) inst.start(); },
      stop() { want = false; if (inst && inst.stop) inst.stop(); },
      update(k, v) { if (inst && inst.update) inst.update(k, v); },
      act(k) { if (inst && inst.act) inst.act(k); },
    };
  }

  /* Three.js: transparent renderer that always fills its box */
  function scene3(box, THREE, { ortho = 0, fov = 30 } = {}) {
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); }
    catch (e) { throw new Error('WebGL unavailable'); }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setClearColor(0x000000, 0);
    const cv = renderer.domElement;
    cv.classList.add('ix-cv');
    box.appendChild(cv);
    const scene = new THREE.Scene();
    const camera = ortho ? new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200) : new THREE.PerspectiveCamera(fov, 1, 0.1, 200);
    const o = { renderer, scene, camera, cv, w: 1, h: 1, onresize: null, render: () => renderer.render(scene, camera) };
    const fit = () => {
      const w = box.clientWidth, h = box.clientHeight;
      if (!w || !h) return;
      o.w = w; o.h = h;
      renderer.setSize(w, h, false);
      if (ortho) { const a = w / h; Object.assign(camera, { left: -ortho * a, right: ortho * a, top: ortho, bottom: -ortho }); }
      else camera.aspect = w / h;
      camera.updateProjectionMatrix();
      if (o.onresize) o.onresize();
      o.render();
    };
    new ResizeObserver(fit).observe(box);
    o.fit = fit;
    fit();
    return o;
  }

  /* line-drawing look: paper faces + ink edges (hidden-line drawing) */
  const drawMats = (THREE) => ({
    face: new THREE.MeshBasicMaterial({ color: CARD, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
    line: new THREE.LineBasicMaterial({ color: INK }),
  });
  function drawBox(THREE, M, w, h, d) {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geo, M.face);
    mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), M.line));
    return mesh;
  }

  /* Draggable on an invisible proxy: turns drags on the stage into numbers (with inertia) */
  function dragProxy(s, vars) {
    const gsap = window.gsap;
    const proxy = document.createElement('div');
    proxy.className = 'x-proxy';
    s.appendChild(proxy);
    const d = window.Draggable.create(proxy, Object.assign({ type: 'x', trigger: s, inertia: true }, vars))[0];
    return {
      d, proxy,
      x: () => gsap.getProperty(proxy, 'x'),
      y: () => gsap.getProperty(proxy, 'y'),
      reset() { gsap.killTweensOf(proxy); gsap.set(proxy, { x: 0, y: 0 }); d.update(); },
      to(x, onUpdate) { return gsap.to(proxy, { x, duration: 0.9, ease: 'power3.inOut', overwrite: true, onUpdate, onComplete: () => d.update() }); },
    };
  }

  /* an inner scroll box (the card is a small page) */
  const scrollBox = (inner, tall = 4) =>
    `<div class="x-sc"><div class="x-tall" style="height:${tall * 100}%"><div class="x-view" style="height:${100 / tall}%">${inner}<div class="x-hint">Scroll inside</div></div></div></div>`;
  function snapBack(wrap, st) {
    wrap.scrollTop = 0;
    st.update();
    const tw = st.getTween && st.getTween();
    if (tw) tw.progress(1);
  }

  // shared with later sections (e.g. Creatives) so the libraries load once
  IX.xyz = { LIB, lazy, scene3 };

  css(`
  .x-load{font-size:13px;color:var(--muted)}
  .x-dial,.x-ease,.x-slides,.x-flip,.x-labels{-webkit-user-select:none;user-select:none}
  .x-proxy{position:absolute;left:0;top:0;width:1px;height:1px;visibility:hidden;pointer-events:none}
  .x-sc{position:absolute;inset:0;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin}
  .x-tall{position:relative}
  .x-view{position:sticky;top:0;overflow:hidden}
  .x-hint{position:absolute;left:0;right:0;bottom:8px;text-align:center;font-size:12px;color:var(--muted);transition:opacity .3s;pointer-events:none;z-index:4}
  .x-glwrap{position:absolute;inset:0}
  .x-glwrap .ix-cv{position:absolute;inset:0;width:100%;height:100%;display:block}
  /* text */
  .x-split{width:86%;font-size:24px;line-height:1.12;letter-spacing:-.01em}
  .x-split.masked .x-line{overflow:hidden;padding-bottom:.14em;margin-bottom:-.14em}
  /* flip */
  .x-flip{position:absolute;inset:14px}
  .x-tile{position:relative;border:1px solid var(--ink);background:var(--card);overflow:hidden;font-size:11px}
  .x-tile.k0{background:repeating-linear-gradient(135deg,var(--paper2) 0 5px,var(--card) 5px 10px)}
  .x-tile.k1{background:var(--ink);color:var(--paper)}
  .x-tile.k2{background:linear-gradient(var(--line) 1px,transparent 1px) 0 0/10px 10px,linear-gradient(90deg,var(--line) 1px,transparent 1px) 0 0/10px 10px,var(--card)}
  .x-tile.k3{background:radial-gradient(circle at 50% 50%,transparent 28%,var(--ink) 28.5%,var(--ink) 30%,transparent 30.5%),var(--card)}
  .x-tile span{position:absolute;left:6px;top:4px}
  .x-tile small{position:absolute;left:28px;top:4px;font-size:12px;opacity:0;transition:opacity .4s;white-space:nowrap}
  .x-flip.is-grid{display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:repeat(3,1fr);gap:6px}
  .x-flip.is-list{display:flex;flex-direction:column;gap:3px}
  .x-flip.is-list .x-tile{flex:1}
  .x-flip.is-list .x-tile small{opacity:1}
  .x-flip.is-stack .x-tile{position:absolute;width:48%;height:64%;left:26%;top:18%;transform:translate(calc((var(--k) - 4) * 7px),calc((var(--k) - 4) * -4px)) rotate(calc((var(--k) - 4) * 2.5deg))}
  .x-flip.is-stack .x-tile small{opacity:1;left:6px;top:auto;bottom:5px}
  /* dial */
  .x-dial{width:76%;height:auto;overflow:visible}
  .x-dial .tk line{stroke:var(--line);stroke-width:1.4}
  .x-dial .tk line.on{stroke:var(--ink)}
  .x-dial .arc{fill:none;stroke:var(--ink);stroke-width:2}
  .x-dial .knob{cursor:grab}
  .x-dial .knob .o{fill:var(--card);stroke:var(--ink)}
  .x-dial .knob .i{fill:var(--paper);stroke:var(--line)}
  .x-dial .knob line{stroke:var(--ink);stroke-width:2;stroke-linecap:round}
  .x-dial .knob .dot{fill:var(--accent)}
  .x-dial .val{font-size:30px;fill:var(--ink);font-family:inherit;pointer-events:none}
  .x-dial .unit{font-size:7px;letter-spacing:.16em;fill:var(--muted);font-family:inherit;pointer-events:none}
  /* ease designer */
  .x-ease{position:absolute;inset:0;display:flex;flex-direction:column}
  .x-ease svg{flex:1;width:100%;min-height:0;overflow:visible}
  .x-ease .bx{fill:none;stroke:var(--line)}
  .x-ease .dg{stroke:var(--line);stroke-dasharray:3 3}
  .x-ease .cv{fill:none;stroke:var(--ink);stroke-width:1.6}
  .x-ease .ln{stroke:var(--mark)}
  .x-ease .h{cursor:grab}
  .x-ease .h .hit{fill:transparent}
  .x-ease .h .knob{fill:var(--card);stroke:var(--ink)}
  .x-ease .mk{fill:var(--accent)}
  .x-ease text{font-size:7px;letter-spacing:.14em;fill:var(--muted);font-family:inherit}
  .x-track{position:relative;height:40px;margin:0 16% 6px;border-top:1px solid var(--line)}
  .x-track i,.x-track b{position:absolute;left:0;width:12px;height:12px;border-radius:50%}
  .x-track i{top:7px;background:var(--ink)}
  .x-track b{top:23px;background:var(--mark)}
  /* morph */
  .x-morph{display:grid;justify-items:center;gap:6px;width:100%}
  .x-morph svg{width:54%;overflow:visible}
  .x-morph .sh{fill:var(--ink);stroke:var(--ink);stroke-width:1;stroke-linejoin:round}
  .x-morph .base{stroke:var(--line)}
  .x-cap{font-size:15px;height:20px}
  /* scroll route */
  .x-route{position:absolute;left:6px;top:6px;width:calc(100% - 12px);height:calc(100% - 64px);overflow:visible}
  .x-route .plan rect{fill:none;stroke:var(--line)}
  .x-route .ghost{fill:none;stroke:var(--mark);stroke-dasharray:2 3}
  .x-route .road{fill:none;stroke:var(--ink);stroke-width:1.6;stroke-linecap:round}
  .x-route .stop circle{fill:var(--card);stroke:var(--mark);transition:fill .3s,stroke .3s}
  .x-route .stop.on circle{fill:var(--ink);stroke:var(--ink)}
  .x-route .stop text{font-size:7px;fill:var(--muted);font-family:inherit}
  .x-route .stop.on text{fill:var(--ink)}
  .x-route .mk{fill:var(--accent)}
  .x-chap{position:absolute;left:14px;right:28px;bottom:28px;display:grid;grid-template-columns:24px 1fr;align-items:baseline}
  .x-chap-bg{left:10px;right:auto;bottom:24px;padding:8px 12px 9px 10px;background:rgba(255,255,255,.88);border:1px solid var(--line)}
  .x-chap .n{font-size:12px;color:var(--muted);grid-row:span 2}
  .x-chap b{font-weight:400;font-size:17px}
  .x-chap p{font-size:12px;color:var(--muted)}
  .x-prog{position:absolute;right:12px;top:14px;bottom:14px;width:1px;background:var(--line);z-index:3}
  .x-prog i{position:absolute;inset:0;background:var(--ink);transform-origin:top;transform:scaleY(0)}
  /* slides */
  .x-slides{position:absolute;inset:0;overflow:hidden}
  .x-sl{position:absolute;inset:0;display:flex;align-items:flex-end;padding:18px 18px 22px;visibility:hidden}
  .x-sl .in{width:100%}
  .x-sl .n{font-size:12px;color:var(--muted)}
  .x-sl h4{font-weight:400;font-size:42px;line-height:1;letter-spacing:-.02em;overflow:hidden;padding-bottom:.12em;margin:6px 0 2px}
  .x-sl p{font-size:13px;color:var(--muted)}
  .x-sl.k0{background:linear-gradient(var(--line) 1px,transparent 1px) 0 0/24px 24px,linear-gradient(90deg,var(--line) 1px,transparent 1px) 0 0/24px 24px,var(--paper)}
  .x-sl.k1{background:var(--ink);color:var(--paper)}
  .x-sl.k1 .n,.x-sl.k1 p{color:rgba(243,242,238,.6)}
  .x-sl.k2{background:repeating-linear-gradient(135deg,var(--paper2) 0 6px,var(--card) 6px 12px)}
  .x-sl.k3{background:var(--card)}
  .x-sl.k3::before{content:"";position:absolute;left:18px;top:18px;width:40px;height:2px;background:var(--accent)}
  .x-sl-count{position:absolute;top:14px;right:16px;z-index:5;display:flex;gap:4px;font-size:12px;color:#fff;mix-blend-mode:difference}
  .x-sl-count .w{display:inline-block;overflow:hidden;height:15px}
  .x-sl-count .cur{display:inline-block}
  /* labels pinned to 3D points */
  .x-labels{position:absolute;inset:0;pointer-events:none;overflow:hidden}
  .x-lbl{position:absolute;left:0;top:0;will-change:transform}
  .x-lbl>span{position:absolute;right:2px;top:0;transform:translateY(-50%);display:flex;align-items:center;gap:4px;white-space:nowrap;font-size:11px}
  .x-lbl i{display:block;width:16px;height:1px;background:var(--ink)}
  .x-city{position:absolute;left:0;top:0;font-size:11px;white-space:nowrap;transition:opacity .25s;will-change:transform}
  `);

  /* ═════════ GSAP ═════════ */

  /* 1 · SplitText */
  add({
    section: SEC,
    name: 'Text choreographer',
    desc: 'One sentence, five entrances. SplitText cuts it into lines, words and letters, and a GSAP timeline choreographs them.',
    stack: 'GSAP · SplitText · timelines',
    thought: [
      ['Idea', 'Text is on every page, so the first thing I reach for is a better headline entrance. One sentence that can enter five different ways lets you compare them side by side and pick a voice.'],
      ['How', 'SplitText breaks the sentence into lines, words and letters. Each effect is a short GSAP timeline that staggers those pieces: in reading order, from the centre out, or randomly. For Rise and Lines, every line clips its letters so they come up from behind an edge.'],
      ['Detail', 'The split waits for the web font to load, because line breaks measured with a fallback font would be wrong. Speed only changes the timeline’s timeScale, so the choreography stays identical, just faster or slower.'],
    ],
    controls: [
      { type: 'choice', key: 'fx', label: 'Effect', options: ['Rise', 'Lines', 'Scatter', 'Wave', 'Flip'], value: 'Rise' },
      { type: 'range', key: 'speed', label: 'Speed', min: 0.25, max: 2, step: 0.25, value: 1, unit: '×' },
      { type: 'button', key: 'replay', label: 'Replay' },
    ],
    build(s, P, api) {
      return lazy(s, false, (gsap) => {
        const { SplitText } = window;
        s.innerHTML = '<p class="x-split">Every line is a decision. Every detail is a promise kept.</p>';
        const el = s.querySelector('.x-split');
        let split = null, tl = null, w = 0, on = false;
        const parts = () => [split.chars, split.words, split.lines];
        const doSplit = () => {
          if (split) split.revert();
          split = SplitText.create(el, { type: 'lines,words,chars', linesClass: 'x-line' });
          w = el.clientWidth;
          api.read({ lines: split.lines.length, words: split.words.length, letters: split.chars.length });
        };
        doSplit();
        const FX = {
          Rise: () => gsap.from(split.chars, { yPercent: 115, duration: 0.9, ease: 'power4.out', stagger: 0.018 }),
          Lines: () => gsap.from(split.lines, { yPercent: 110, duration: 1.1, ease: 'expo.out', stagger: 0.14 }),
          Scatter: () => gsap.from(split.chars, {
            x: () => gsap.utils.random(-140, 140), y: () => gsap.utils.random(-90, 90), rotation: () => gsap.utils.random(-120, 120),
            opacity: 0, duration: 1.2, ease: 'power3.out', stagger: { each: 0.012, from: 'random' },
          }),
          Wave: () => gsap.from(split.chars, { y: -46, opacity: 0, duration: 1, ease: 'back.out(3)', stagger: { each: 0.022, from: 'center' } }),
          Flip: () => gsap.from(split.chars, { rotationX: -100, transformPerspective: 400, transformOrigin: '50% 50% -24px', opacity: 0, duration: 0.9, ease: 'power3.out', stagger: 0.02 }),
        };
        const clear = () => { if (tl) tl.kill(); tl = null; gsap.set(parts(), { clearProps: 'transform,opacity' }); };
        const run = () => {
          clear();
          el.classList.toggle('masked', P.fx === 'Rise' || P.fx === 'Lines');
          tl = gsap.timeline().add(FX[P.fx]()).timeScale(P.speed);
        };
        new ResizeObserver(() => {
          if (Math.abs(el.clientWidth - w) < 2) return;
          const was = on && tl && tl.isActive();
          clear(); doSplit();
          if (was) run();
        }).observe(el);
        return {
          start() { on = true; run(); },
          act: run,
          stop() { on = false; clear(); el.classList.remove('masked'); },
          update(k) { if (!on) return; if (k === 'speed' && tl) tl.timeScale(P.speed); if (k === 'fx') run(); },
        };
      });
    },
  });

  /* 2 · Flip */
  add({
    section: SEC,
    name: 'Layout morph',
    desc: 'The same nine cards rearrange between a grid, a list and a stack. Flip animates every card from where it was to where it lands.',
    stack: 'GSAP · Flip',
    thought: [
      ['Idea', 'Switching from a grid to a list usually just jumps, and you lose your place. I wanted every card to travel to its new spot so your eye can follow it.'],
      ['How', 'GSAP Flip records where each card is, then I change one class on the container and let CSS lay everything out again. Flip measures the difference and animates each card from its old box to its new one, with a small stagger.'],
      ['Detail', 'The three layouts are plain CSS (grid, list and stack), so the animation never fights the layout. While they move, the cards are taken out of the flow, so the container never jumps in size.'],
    ],
    controls: [
      { type: 'choice', key: 'layout', label: 'Layout', options: ['Grid', 'List', 'Stack'], value: 'Grid' },
      { type: 'toggle', key: 'auto', label: 'Cycle automatically', value: true },
    ],
    build(s, P, api) {
      return lazy(s, false, (gsap) => {
        const { Flip } = window;
        const names = ['Atrium', 'Bridge', 'Cloister', 'Dome', 'Eave', 'Facade', 'Gable', 'Hall', 'Isle'];
        s.innerHTML = `<div class="x-flip is-grid">${names.map((n, i) => `<div class="x-tile k${i % 4}" style="--k:${i}"><span>${String(i + 1).padStart(2, '0')}</span><small>${n}</small></div>`).join('')}</div>`;
        const box = s.querySelector('.x-flip'), tiles = [...box.children], order = ['Grid', 'List', 'Stack'];
        let cur = 'Grid', timer = 0, on = false;
        const setClass = (name) => { box.className = 'x-flip is-' + name.toLowerCase(); cur = name; };
        const apply = (name) => {
          if (name === cur) return;
          Flip.killFlipsOf(tiles, true);
          const state = Flip.getState(tiles);
          setClass(name);
          Flip.from(state, { duration: 0.8, ease: 'power3.inOut', stagger: 0.025, absolute: true });
          api.set('layout', name);
          api.read({ layout: name.toLowerCase(), cards: tiles.length, move: '0.8s · stagger 0.025s' });
        };
        const auto = () => { clearInterval(timer); if (on && P.auto) timer = setInterval(() => apply(order[(order.indexOf(cur) + 1) % 3]), 2400); };
        return {
          start() { on = true; auto(); },
          stop() { on = false; clearInterval(timer); Flip.killFlipsOf(tiles, true); setClass('Grid'); api.set('layout', 'Grid'); },
          update(k, v) {
            if (k === 'layout') { if (on) { apply(v); auto(); } else setClass(v); }
            if (k === 'auto') auto();
          },
        };
      });
    },
  });

  /* 3 · Draggable + Inertia */
  add({
    section: SEC,
    name: 'Inertia dial',
    desc: 'Flick the knob: it keeps spinning, slows down naturally and clicks into the nearest step.',
    stack: 'GSAP · Draggable · InertiaPlugin',
    thought: [
      ['Idea', 'Physical controls feel good because they have weight. I wanted a dial you can flick, that keeps spinning and then settles on a value, like a good hi-fi knob.'],
      ['How', 'Draggable turns the knob into a rotation control. InertiaPlugin measures how fast you let go and continues the spin, slowing it down naturally. A snap function makes it land exactly on one of 20 steps, and bounds stop it at either end of its 270° track.'],
      ['Detail', 'The number, the ticks and the arc all read the knob’s angle on every frame, so they stay in sync while it spins, not only when it stops. Turn snapping off to feel the difference: the dial then stops wherever its momentum runs out.'],
    ],
    controls: [
      { type: 'toggle', key: 'snap', label: 'Snap to steps', value: true },
      { type: 'button', key: 'reset', label: 'Reset' },
    ],
    build(s, P, api) {
      return lazy(s, false, (gsap) => {
        const { Draggable } = window;
        const N = 21, MIN = -135, MAX = 135, STEP = (MAX - MIN) / (N - 1), START = MIN + STEP * 8;
        const pt = (deg, r) => { const a = (deg - 90) * D2R; return [100 + Math.cos(a) * r, 100 + Math.sin(a) * r]; };
        const ticks = Array.from({ length: N }, (_, i) => { const d = MIN + i * STEP, [x1, y1] = pt(d, i % 5 ? 82 : 78), [x2, y2] = pt(d, 90); return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`; }).join('');
        s.innerHTML = `<svg class="x-dial" viewBox="0 0 200 200"><g class="tk">${ticks}</g><path class="arc"/>
          <g class="knob"><circle class="o" cx="100" cy="100" r="62"/><circle class="i" cx="100" cy="100" r="40"/><line x1="100" y1="42" x2="100" y2="56"/></g>
          <text class="val" x="100" y="108" text-anchor="middle">0</text><text class="unit" x="100" y="122" text-anchor="middle">VALUE</text></svg>`;
        const knob = s.querySelector('.knob'), tk = [...s.querySelectorAll('.tk line')], val = s.querySelector('.val'), arc = s.querySelector('.arc');
        let last = { r: START, t: performance.now() }, vel = 0, d = null;
        const arcD = (deg) => { const [x0, y0] = pt(MIN, 70), [x1, y1] = pt(deg, 70); return `M${x0} ${y0} A70 70 0 ${deg - MIN > 180 ? 1 : 0} 1 ${x1} ${y1}`; };
        const paint = () => {
          const r = gsap.getProperty(knob, 'rotation');
          const v = Math.round(((r - MIN) / (MAX - MIN)) * 100);
          val.textContent = v;
          tk.forEach((t, i) => t.classList.toggle('on', MIN + i * STEP <= r + 0.5));
          arc.setAttribute('d', r - MIN < 0.5 ? '' : arcD(r));
          const now = performance.now();
          vel = vel * 0.6 + ((r - last.r) / Math.max(1, now - last.t)) * 1000 * 0.4;
          last = { r, t: now };
          api.read({ value: v, angle: Math.round(r) + '°', spin: Math.round(Math.abs(vel)) + '°/s' });
        };
        const make = () => {
          if (d) d.kill();
          d = Draggable.create(knob, {
            type: 'rotation', inertia: true,
            bounds: { minRotation: MIN, maxRotation: MAX },
            snap: P.snap ? (v) => Math.round((v - MIN) / STEP) * STEP + MIN : undefined,
            onDrag: paint, onThrowUpdate: paint,
            onThrowComplete() { vel = 0; paint(); },
          })[0];
        };
        gsap.set(knob, { svgOrigin: '100 100', rotation: START });
        paint();
        make();
        return {
          update(k) { if (k === 'snap') make(); },
          act() { gsap.to(knob, { rotation: MIN, duration: 0.9, ease: 'power3.inOut', onUpdate: paint, onComplete() { d.update(); vel = 0; paint(); } }); },
          stop() { gsap.killTweensOf(knob); gsap.set(knob, { rotation: START }); d.update(); vel = 0; paint(); },
        };
      });
    },
  });

  /* 4 · CustomEase */
  add({
    section: SEC,
    name: 'Ease designer',
    desc: 'Drag the two handles to shape a curve. CustomEase turns it into a real GSAP ease right away, and the dot shows how it feels.',
    stack: 'GSAP · CustomEase · Draggable',
    thought: [
      ['Idea', 'Easing is what makes motion feel cheap or expensive, but it is hard to imagine from four numbers. I wanted a tool where you shape the curve by hand and feel the result straight away.'],
      ['How', 'Draggable moves the two handles of a cubic Bézier curve. Every move rebuilds a real GSAP ease with CustomEase. The black dot replays with it while the grey dot moves at constant speed, and a red marker rides the curve to show where in time you are.'],
      ['Detail', 'The presets are the easings from this site’s own design language: UI is the library’s, Snap comes from the Enerblock teardown and Landing from Santa Larch. Copy CSS gives you the same curve as cubic-bezier() to paste anywhere.'],
    ],
    controls: [
      { type: 'choice', key: 'preset', label: 'Start from', options: ['UI', 'Snap', 'Landing', 'Back', 'Linear'], value: 'UI' },
      { type: 'button', key: 'copy', label: 'Copy CSS' },
    ],
    build(s, P, api) {
      return lazy(s, false, (gsap) => {
        const { Draggable, CustomEase } = window;
        const PRE = { UI: [0.2, 0.8, 0.2, 1], Snap: [0.53, 0, 0, 1], Landing: [0.25, 1, 0.5, 1], Back: [0.34, 1.56, 0.64, 1], Linear: [0, 0, 1, 1] };
        const X0 = 40, W = 120, Y0 = 150, H = 120; // graph box: time → x, progress → up
        const toPx = (x, y) => [X0 + x * W, Y0 - y * H];
        s.innerHTML = `<div class="x-ease"><svg viewBox="0 0 200 200">
          <rect class="bx" x="${X0}" y="${Y0 - H}" width="${W}" height="${H}"/><line class="dg" x1="${X0}" y1="${Y0}" x2="${X0 + W}" y2="${Y0 - H}"/>
          <line class="ln l1"/><line class="ln l2"/><path class="cv"/><circle class="mk" r="3.5" cx="${X0}" cy="${Y0}"/>
          <g class="h h1"><circle class="hit" r="14"/><circle class="knob" r="5.5"/></g><g class="h h2"><circle class="hit" r="14"/><circle class="knob" r="5.5"/></g>
          <text x="${X0}" y="${Y0 + 14}">TIME</text><text x="${X0 - 6}" y="${Y0 - H}" text-anchor="end">1</text><text x="${X0 - 6}" y="${Y0}" text-anchor="end">0</text>
        </svg><div class="x-track"><i></i><b></b></div></div>`;
        const h1 = s.querySelector('.h1'), h2 = s.querySelector('.h2'), cv = s.querySelector('.cv'), l1 = s.querySelector('.l1'), l2 = s.querySelector('.l2'), mk = s.querySelector('.mk');
        const track = s.querySelector('.x-track'), puck = track.querySelector('i'), ghost = track.querySelector('b');
        let vals = PRE.UI, ease = null, tw = null, gw = null, on = false;
        const css = () => `cubic-bezier(${vals.map((v) => v.toFixed(2)).join(', ')})`;
        const setLine = (l, a, b) => { l.setAttribute('x1', a[0]); l.setAttribute('y1', a[1]); l.setAttribute('x2', b[0]); l.setAttribute('y2', b[1]); };
        const preview = () => {
          const tt = tw ? tw.totalTime() : 0, dx = () => track.clientWidth - 12;
          if (tw) tw.kill(); if (gw) gw.kill();
          tw = gsap.fromTo(puck, { x: 0 }, { x: dx, ease, duration: 1.3, repeat: -1, yoyo: true, repeatDelay: 0.35, paused: !on });
          gw = gsap.fromTo(ghost, { x: 0 }, { x: dx, ease: 'none', duration: 1.3, repeat: -1, yoyo: true, repeatDelay: 0.35, paused: !on });
          tw.totalTime(tt); gw.totalTime(tt);
        };
        const update = () => {
          const a = [gsap.getProperty(h1, 'x'), gsap.getProperty(h1, 'y')], b = [gsap.getProperty(h2, 'x'), gsap.getProperty(h2, 'y')];
          vals = [(a[0] - X0) / W, (Y0 - a[1]) / H, (b[0] - X0) / W, (Y0 - b[1]) / H];
          cv.setAttribute('d', `M${X0} ${Y0} C${a[0]} ${a[1]} ${b[0]} ${b[1]} ${X0 + W} ${Y0 - H}`);
          setLine(l1, [X0, Y0], a); setLine(l2, [X0 + W, Y0 - H], b);
          ease = CustomEase.create('xyz-ease', vals.map((v) => +v.toFixed(3)).join(','));
          preview();
          api.read({ css: css() });
        };
        const place = (v, dur = 0) => {
          const [ax, ay] = toPx(v[0], v[1]), [bx, by] = toPx(v[2], v[3]);
          if (!dur) { gsap.set(h1, { x: ax, y: ay }); gsap.set(h2, { x: bx, y: by }); update(); return; }
          gsap.to(h1, { x: ax, y: ay, duration: dur, ease: 'power3.inOut', onUpdate: update });
          gsap.to(h2, { x: bx, y: by, duration: dur, ease: 'power3.inOut', onComplete: () => { update(); drags.forEach((d) => d.update()); } });
        };
        const drags = [h1, h2].map((h) => Draggable.create(h, { type: 'x,y', bounds: { minX: X0, maxX: X0 + W, minY: 6, maxY: 194 }, onDrag: update })[0]);
        const marker = () => { if (!tw) return; const p = tw.progress(); mk.setAttribute('cx', X0 + p * W); mk.setAttribute('cy', Y0 - ease(p) * H); };
        place(PRE.UI);
        drags.forEach((d) => d.update());
        return {
          start() { on = true; tw.play(); gw.play(); gsap.ticker.add(marker); },
          stop() { on = false; gsap.ticker.remove(marker); tw.pause(0); gw.pause(0); mk.setAttribute('cx', X0); mk.setAttribute('cy', Y0); },
          update(k, v) { if (k === 'preset') place(PRE[v], on ? 0.6 : 0); },
          act(k) {
            if (k !== 'copy') return;
            const text = css();
            (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => api.read({ copied: 'yes' }), () => api.read({ copied: 'select the value above' }));
          },
        };
      });
    },
  });

  /* 5 · MorphSVG + DrawSVG */
  add({
    section: SEC,
    name: 'Shape morph',
    desc: 'An outline draws itself, fills in, then morphs between five building shapes, point by point.',
    stack: 'GSAP · MorphSVG · DrawSVG',
    thought: [
      ['Idea', 'Icons usually swap with a fade. I wanted one shape to become the next, so the change itself tells a small story: house, tower, arch, dome, stairs.'],
      ['How', 'DrawSVG draws the outline from 0 to 100%, then the fill fades in. MorphSVG then turns each path into the next, even though they have different numbers of points, and lines up their starting points so the shape doesn’t twist on the way.'],
      ['Detail', 'All five shapes are drawn on the same 100×100 grid and stand on the same ground line, so it reads as one building changing rather than icons jumping around. Picking a shape in the panel interrupts the cycle smoothly.'],
    ],
    controls: [
      { type: 'choice', key: 'shape', label: 'Shape', options: ['House', 'Tower', 'Arch', 'Dome', 'Stairs'], value: 'House' },
      { type: 'toggle', key: 'auto', label: 'Cycle automatically', value: true },
    ],
    build(s, P, api) {
      return lazy(s, false, (gsap) => {
        const SH = {
          House: 'M20 88 L20 46 L50 16 L80 46 L80 88 Z',
          Tower: 'M36 88 L36 16 L50 6 L64 16 L64 88 Z',
          Arch: 'M16 88 L16 50 C16 31 31 16 50 16 C69 16 84 31 84 50 L84 88 L64 88 L64 52 C64 44 58 38 50 38 C42 38 36 44 36 52 L36 88 Z',
          Dome: 'M14 88 L14 70 C14 46 30 30 50 30 C70 30 86 46 86 70 L86 88 Z',
          Stairs: 'M14 88 L14 72 L32 72 L32 56 L50 56 L50 40 L68 40 L68 24 L86 24 L86 88 Z',
        };
        const names = Object.keys(SH);
        s.innerHTML = `<div class="x-morph"><svg viewBox="0 0 100 100"><line class="base" x1="4" y1="88" x2="96" y2="88"/><path class="sh" d="${SH.House}"/></svg><p class="x-cap">House</p></div>`;
        const path = s.querySelector('.sh'), cap = s.querySelector('.x-cap');
        let cur = 'House', timer = 0, intro = null, on = false;
        const label = (n) => gsap.timeline().to(cap, { y: -8, opacity: 0, duration: 0.2, ease: 'power2.in' }).set(cap, { textContent: n, y: 8 }).to(cap, { y: 0, opacity: 1, duration: 0.4, ease: 'power3.out' });
        const morph = (n) => {
          if (n === cur) return;
          cur = n;
          api.set('shape', n);
          api.read({ shape: n.toLowerCase() });
          if (!on) { path.setAttribute('d', SH[n]); cap.textContent = n; return; }
          label(n);
          gsap.to(path, { morphSVG: { shape: SH[n], shapeIndex: 'auto' }, duration: 1, ease: 'power3.inOut', overwrite: true });
        };
        const auto = () => { clearInterval(timer); if (on && P.auto) timer = setInterval(() => morph(names[(names.indexOf(cur) + 1) % names.length]), 2200); };
        const reset = () => {
          clearInterval(timer);
          if (intro) intro.kill();
          gsap.killTweensOf([path, cap]);
          gsap.set(path, { clearProps: 'all' });
          gsap.set(cap, { clearProps: 'all' });
          path.setAttribute('d', SH.House); cap.textContent = 'House'; cur = 'House';
        };
        return {
          start() {
            reset(); on = true;
            intro = gsap.timeline({ onComplete: auto })
              .fromTo(path, { drawSVG: '0%', fillOpacity: 0 }, { drawSVG: '100%', duration: 1.4, ease: 'power2.inOut' })
              .to(path, { fillOpacity: 1, duration: 0.5, ease: 'power1.out' })
              .set(path, { clearProps: 'strokeDasharray,strokeDashoffset' });
          },
          stop() { on = false; reset(); api.set('shape', 'House'); },
          update(k, v) {
            if (k === 'shape') { if (intro && intro.isActive()) intro.progress(1); morph(v); auto(); }
            if (k === 'auto') auto();
          },
        };
      });
    },
  });

  /* 6 · ScrollTrigger + MotionPath + DrawSVG */
  add({
    section: SEC,
    name: 'Scroll route',
    desc: 'Scroll inside the card: a route draws itself across a site plan, a marker follows it, and the scroll snaps to each stop.',
    stack: 'GSAP · ScrollTrigger · MotionPath · DrawSVG',
    thought: [
      ['Idea', 'Many pages tell a journey: a process, a site visit, a timeline. I wanted scrolling to walk you along a route and pause at each stop so you can read about it.'],
      ['How', 'One GSAP timeline holds the whole story: DrawSVG draws the route and MotionPath moves the marker along it, turning to face the way it goes. ScrollTrigger links that timeline to this card’s own scroll box and snaps to its labels, so a small scroll settles on the next stop.'],
      ['Detail', 'The stops are placed by asking MotionPath where each one falls along the path, so editing the route never misplaces them. Scrub is slightly loose (0.6s), so the marker glides behind your scroll instead of twitching with it.'],
    ],
    build(s, P, api) {
      return lazy(s, false, (gsap) => {
        const { MotionPathPlugin, ScrollTrigger } = window;
        const D = 'M16 128 C40 128 46 100 66 96 C88 92 92 66 112 64 C134 62 140 96 160 92 C180 88 178 50 184 20';
        const F = [0, 0.36, 0.68, 1];
        const STOPS = [['Gate', 'Where the visit begins.'], ['Court', 'An open square to pause in.'], ['Hall', 'The main room, under one roof.'], ['Garden', 'The quiet end of the route.']];
        const plan = [[22, 98, 34, 20], [74, 104, 30, 22], [86, 40, 22, 18], [126, 70, 26, 16], [146, 108, 36, 18], [150, 30, 22, 26], [30, 40, 40, 30]]
          .map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}"/>`).join('');
        s.innerHTML = scrollBox(`<svg class="x-route" viewBox="0 0 200 150"><g class="plan">${plan}</g><path class="ghost" d="${D}"/><path class="road" d="${D}"/><g class="stops"></g><path class="mk" d="M-5 -4 L6 0 L-5 4 Z"/></svg>
          <div class="x-chap"><span class="n">01</span><b>Gate</b><p>Where the visit begins.</p></div><div class="x-prog"><i></i></div>`, 4);
        const wrap = s.querySelector('.x-sc'), tall = s.querySelector('.x-tall'), road = s.querySelector('.road'), mk = s.querySelector('.mk');
        const hint = s.querySelector('.x-hint'), chap = s.querySelector('.x-chap'), bar = s.querySelector('.x-prog i');
        const raw = MotionPathPlugin.getRawPath(road);
        MotionPathPlugin.cacheRawPathMeasurements(raw);
        s.querySelector('.stops').innerHTML = F.map((f, i) => {
          const p = MotionPathPlugin.getPositionOnPath(raw, f);
          return `<g class="stop"><circle cx="${p.x}" cy="${p.y}" r="3.4"/><text x="${p.x + 6}" y="${p.y - 6}">${STOPS[i][0]}</text></g>`;
        }).join('');
        const stops = [...s.querySelectorAll('.stop')];
        let ch = -1, tl = null;
        const paint = () => {
          if (!tl) return;
          const p = tl.progress(), c = Math.min(3, Math.floor(p * 3 + 0.12));
          bar.style.transform = `scaleY(${p})`;
          hint.style.opacity = wrap.scrollTop > 6 ? 0 : 1;
          stops.forEach((st, i) => st.classList.toggle('on', i <= c));
          if (c !== ch) {
            ch = c;
            gsap.timeline()
              .to(chap, { opacity: 0, y: 6, duration: 0.15 })
              .call(() => { chap.querySelector('.n').textContent = String(c + 1).padStart(2, '0'); chap.querySelector('b').textContent = STOPS[c][0]; chap.querySelector('p').textContent = STOPS[c][1]; })
              .to(chap, { opacity: 1, y: 0, duration: 0.35, ease: 'power3.out' });
          }
          api.read({ progress: Math.round(p * 100) + '%', stop: STOPS[c][0] });
        };
        gsap.set(road, { drawSVG: '0%' });
        tl = gsap.timeline({
          defaults: { ease: 'none', duration: 1 },
          scrollTrigger: {
            scroller: wrap, trigger: tall, start: 'top top', end: 'bottom bottom', scrub: 0.6,
            snap: { snapTo: 'labelsDirectional', inertia: false, duration: { min: 0.2, max: 0.6 }, delay: 0.05, ease: 'power1.inOut' },
          },
          onUpdate: paint,
        });
        tl.addLabel('s0', 0);
        for (let k = 1; k < F.length; k++) {
          tl.to(mk, { motionPath: { path: road, align: road, alignOrigin: [0.5, 0.5], autoRotate: true, start: F[k - 1], end: F[k] } })
            .to(road, { drawSVG: `0% ${F[k] * 100}%` }, '<')
            .addLabel('s' + k);
        }
        tl.progress(0.001).progress(0);
        paint();
        let raf = 0;
        new ResizeObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => ScrollTrigger.refresh()); }).observe(wrap);
        return { stop() { snapBack(wrap, tl.scrollTrigger); tl.progress(0); paint(); } };
      });
    },
  });

  /* 7 · Observer */
  add({
    section: SEC,
    name: 'Gesture slides',
    desc: 'Wheel, swipe or drag inside the card. Observer turns any gesture into next or previous, and each slide wipes in with its title.',
    stack: 'GSAP · Observer · SplitText',
    thought: [
      ['Idea', 'Full-screen story sections often fight with scrolling. I wanted one gesture to mean one slide, whether you use a mouse wheel, a trackpad, a finger or a mouse drag.'],
      ['How', 'GSAP Observer listens to wheel, touch and pointer input and boils it all down to up or down. Each step plays one timeline: the new slide wipes in with clip-path, its title letters rise (split by SplitText), and the old slide drifts away underneath.'],
      ['Detail', 'Gestures are ignored while a transition is running, so one long trackpad swipe can’t skip three slides. Observer only listens while the card is playing, so it never blocks scrolling the page.'],
    ],
    controls: [{ type: 'button', key: 'prev', label: 'Previous' }, { type: 'button', key: 'next', label: 'Next' }],
    build(s, P, api) {
      return lazy(s, false, (gsap) => {
        const { SplitText, Observer } = window;
        const data = [['Light', 'Rooms that follow the sun.'], ['Structure', 'What holds it all up.'], ['Material', 'Timber, stone and glass.'], ['Detail', 'Where two things meet.']];
        const n = data.length;
        s.innerHTML = `<div class="x-slides">${data.map(([t, d], i) => `<section class="x-sl k${i}"><div class="in"><span class="n">0${i + 1}</span><h4>${t}</h4><p>${d}</p></div></section>`).join('')}
          <div class="x-sl-count"><span class="w"><span class="cur">01</span></span><span>/ 0${n}</span></div></div>`;
        const slides = [...s.querySelectorAll('.x-sl')], cur = s.querySelector('.cur');
        const splits = slides.map((sl) => SplitText.create(sl.querySelector('h4'), { type: 'chars' }));
        let idx = 0, busy = false, obs = null, input = '—', tl = null;
        const reset = () => {
          if (tl) tl.kill();
          gsap.set(slides, { autoAlpha: 0, zIndex: 0, clearProps: 'clipPath' });
          gsap.set(slides.map((sl) => sl.querySelector('.in')), { clearProps: 'transform' });
          gsap.set(splits.map((sp) => sp.chars), { clearProps: 'transform,opacity' });
          gsap.set(slides[0], { autoAlpha: 1, zIndex: 1 });
          idx = 0; busy = false; cur.textContent = '01';
        };
        const go = (dir) => {
          if (busy) return;
          busy = true;
          const to = (idx + dir + n) % n, out = slides[idx], inn = slides[to];
          gsap.set(out, { zIndex: 1 });
          gsap.set(inn, { zIndex: 2, autoAlpha: 1, clipPath: dir > 0 ? 'inset(100% 0% 0% 0%)' : 'inset(0% 0% 100% 0%)' });
          tl = gsap.timeline({ defaults: { ease: 'power3.inOut' }, onComplete: () => { gsap.set(out, { autoAlpha: 0, zIndex: 0 }); busy = false; } })
            .to(inn, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.9 })
            .fromTo(inn.querySelector('.in'), { yPercent: 14 * dir }, { yPercent: 0, duration: 0.9 }, 0)
            .to(out.querySelector('.in'), { yPercent: -14 * dir, duration: 0.9 }, 0)
            .fromTo(splits[to].chars, { yPercent: 110 * dir, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.7, ease: 'power3.out', stagger: 0.03 }, 0.25)
            .to(cur, { yPercent: -100 * dir, duration: 0.25, ease: 'power2.in' }, 0)
            .call(() => { cur.textContent = '0' + (to + 1); })
            .set(cur, { yPercent: 100 * dir })
            .to(cur, { yPercent: 0, duration: 0.35, ease: 'power3.out' });
          idx = to;
          api.read({ slide: `${to + 1} / ${n}`, input });
        };
        reset();
        return {
          start() {
            obs = Observer.create({
              target: s, type: 'wheel,touch,pointer', wheelSpeed: -1, tolerance: 12, preventDefault: true,
              onUp: (self) => { input = self.event ? self.event.type : 'gesture'; go(1); },
              onDown: (self) => { input = self.event ? self.event.type : 'gesture'; go(-1); },
            });
          },
          stop() { if (obs) obs.kill(); obs = null; reset(); },
          act(k) { input = 'button'; go(k === 'next' ? 1 : -1); },
        };
      });
    },
  });

  /* ═════════ Three.js + GSAP ═════════ */

  /* 8 · exploded axonometric */
  add({
    section: SEC,
    name: 'Exploded axonometric',
    desc: 'A building drawn in lines comes apart floor by floor. Drag to turn it; the slider scrubs the same timeline.',
    stack: 'Three.js · GSAP timeline · Draggable + Inertia',
    thought: [
      ['Idea', 'Architects explain buildings with exploded axonometric drawings, so I wanted the drawing itself to come apart. White faces with black edges also match this site’s paper-and-ink look.'],
      ['How', 'Three.js builds each floor from simple boxes; white faces plus EdgesGeometry lines give a clean hidden-line drawing. An orthographic camera keeps parallel lines parallel, like a real axonometric. One GSAP timeline lifts the floors with a stagger, and the slider scrubs that same timeline.'],
      ['Detail', 'The floor labels are normal HTML, re-projected from 3D on every frame so they stay attached as the model turns. Dragging uses Draggable with inertia, so the building keeps turning for a moment and settles naturally.'],
    ],
    controls: [
      { type: 'range', key: 'explode', label: 'Explode', min: 0, max: 100, value: 0, unit: '%' },
      { type: 'button', key: 'toggle', label: 'Explode / assemble' },
    ],
    build(s, P, api) {
      return lazy(s, true, (gsap, THREE) => {
        const g = scene3(s, THREE, { ortho: 3.5 });
        const { scene, camera } = g, M = drawMats(THREE);
        const root = new THREE.Group(), levels = [], H = 1.1, R0 = -0.4;
        scene.add(root);
        root.rotation.y = R0;
        const put = (L, w, h, d, x, y, z) => { const b = drawBox(THREE, M, w, h, d); b.position.set(x, y, z); L.add(b); };
        const level = (i, fill) => { const L = new THREE.Group(); L.userData.base = i * H; L.position.y = i * H; fill(L); root.add(L); levels.push(L); };
        const cols = (L, y0, h) => [-1.8, 0, 1.8].forEach((x) => [-1.3, 1.3].forEach((z) => put(L, 0.12, h, 0.12, x, y0 + h / 2, z)));
        level(0, (L) => { put(L, 4.4, 0.2, 3.4, 0, 0.1, 0); cols(L, 0.2, 0.9); put(L, 0.8, 0.9, 0.9, 1.1, 0.65, -0.75); put(L, 1.4, 0.06, 0.7, -0.6, 1.0, 1.7); });
        for (let f = 1; f <= 3; f++) level(f, (L) => { put(L, 4, 0.12, 3, 0, 0.06, 0); cols(L, 0.12, 0.98); put(L, 0.8, 0.98, 0.9, 1.1, 0.61, -0.75); if (f === 2) put(L, 1.8, 0.98, 0.05, -0.8, 0.61, 1.3); });
        level(4, (L) => { put(L, 4.2, 0.14, 3.2, 0, 0.07, 0); put(L, 1, 0.5, 1, 1.1, 0.39, -0.75); });
        // labels pinned to each floor
        const names = ['Ground', 'Level 1', 'Level 2', 'Level 3', 'Roof'];
        const ov = document.createElement('div');
        ov.className = 'x-labels';
        ov.innerHTML = names.map((n) => `<div class="x-lbl"><span>${n}<i></i></span></div>`).join('');
        s.appendChild(ov);
        const lbls = [...ov.children], anchor = new THREE.Vector3(), target = new THREE.Vector3(), dir = new THREE.Vector3(1, 0.82, 1).normalize();
        const draw = () => {
          const p = tl.progress();
          target.set(0, lerp(2.3, 3.4, p), 0);
          camera.position.copy(target).addScaledVector(dir, 20);
          camera.lookAt(target);
          camera.zoom = lerp(1, 0.66, p);
          camera.updateProjectionMatrix();
          root.updateMatrixWorld(true);
          levels.forEach((L, i) => {
            anchor.set(-2, 0.06, 1.5);
            L.localToWorld(anchor).project(camera);
            lbls[i].style.transform = `translate(${(anchor.x * 0.5 + 0.5) * g.w}px,${(-anchor.y * 0.5 + 0.5) * g.h}px)`;
            lbls[i].style.opacity = clamp(p * 2.4 - i * 0.12, 0, 1);
          });
          g.render();
          api.read({ explode: Math.round(p * 100) + '%', turn: Math.round((root.rotation.y - R0) / D2R) + '°' });
        };
        const tl = gsap.timeline({ paused: true, defaults: { duration: 1, ease: 'power3.inOut' }, onUpdate: () => { api.set('explode', Math.round(tl.progress() * 100)); draw(); } });
        levels.forEach((L, i) => tl.to(L.position, { y: L.userData.base + i * 0.8 }, i * 0.07));
        const dp = dragProxy(s, { onDrag: spin, onThrowUpdate: spin });
        function spin() { root.rotation.y = R0 + dp.x() * 0.008; draw(); }
        g.onresize = () => draw();
        draw();
        let tw = null;
        const to = (v, dur = 1.6) => { if (tw) tw.kill(); tw = gsap.to(tl, { progress: v, duration: dur, ease: 'power2.inOut' }); };
        return {
          start() { to(1); },
          stop() { if (tw) tw.kill(); dp.reset(); root.rotation.y = R0; tl.progress(0); draw(); },
          update(k, v) { if (k === 'explode') { if (tw) tw.kill(); tl.progress(v / 100); } },
          act() { to(tl.progress() > 0.5 ? 0 : 1, 1.4); },
        };
      });
    },
  });

  /* 9 · instanced city + stagger grid */
  add({
    section: SEC,
    name: 'Ripple city',
    desc: 'Click any building in this white massing model: a wave rises from that spot and rolls across the whole city.',
    stack: 'Three.js InstancedMesh · GSAP stagger grid',
    thought: [
      ['Idea', 'I wanted a 3D scene that answers your click, like dropping a stone into a model city. Hovering highlights the building you would hit.'],
      ['How', 'The 121 buildings are one InstancedMesh, so the whole city is drawn in a single call. A raycaster finds the building under the cursor, then one GSAP tween animates every height with a grid stagger that starts from the clicked building, which is what makes the wave spread outward.'],
      ['Detail', 'GSAP’s stagger already understands grids (rows × columns, starting from any cell), so the ripple needs no custom maths. Each height runs through keyframes (up, a small dip, then rest), so it settles like water instead of stopping dead.'],
    ],
    controls: [
      { type: 'range', key: 'strength', label: 'Wave height', min: 0.4, max: 3, step: 0.1, value: 1.6 },
      { type: 'range', key: 'spread', label: 'Spread time', min: 0.4, max: 2.5, step: 0.1, value: 1.2, unit: 's' },
      { type: 'button', key: 'centre', label: 'Ripple from the centre' },
    ],
    build(s, P, api) {
      return lazy(s, true, (gsap, THREE) => {
        const g = scene3(s, THREE, { ortho: 4.6 });
        const { scene, camera } = g;
        camera.position.set(10, 9, 10);
        camera.lookAt(0, 0.5, 0);
        scene.add(new THREE.HemisphereLight(0xffffff, 0xbdb8ae, 1.6));
        const sun = new THREE.DirectionalLight(0xffffff, 1.6);
        sun.position.set(-4, 10, 6);
        scene.add(sun);
        const N = 11, STEP = 0.72, SIZE = 0.56, half = ((N - 1) * STEP) / 2, COUNT = N * N;
        const geo = new THREE.BoxGeometry(SIZE, 1, SIZE);
        geo.translate(0, 0.5, 0);
        const mesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: 0xffffff }), COUNT);
        scene.add(mesh);
        const gv = [];
        for (let i = 0; i <= N; i++) { const t = -half - STEP / 2 + i * STEP, e = half + STEP / 2; gv.push(t, 0, -e, t, 0, e, -e, 0, t, e, 0, t); }
        const gg = new THREE.BufferGeometry();
        gg.setAttribute('position', new THREE.Float32BufferAttribute(gv, 3));
        scene.add(new THREE.LineSegments(gg, new THREE.LineBasicMaterial({ color: LINE })));
        const base = [], waves = [];
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
          const x = c * STEP - half, z = r * STEP - half, d = Math.min(1, Math.hypot(x, z) / (half * 1.25));
          const n = 0.5 + 0.5 * Math.sin(c * 1.7 + r * 0.6) * Math.cos(r * 1.3 - c * 0.4);
          base.push(0.16 + (1 - d) * 1.5 * (0.3 + 0.7 * n) + Math.random() * 0.12);
          waves.push({ v: 0 });
        }
        const dummy = new THREE.Object3D(), white = new THREE.Color(0xffffff), hot = new THREE.Color(ACCENT);
        for (let i = 0; i < COUNT; i++) mesh.setColorAt(i, white);
        const layout = () => {
          for (let i = 0; i < COUNT; i++) {
            dummy.position.set((i % N) * STEP - half, 0, Math.floor(i / N) * STEP - half);
            dummy.scale.set(1, Math.max(0.04, base[i] + waves[i].v), 1);
            dummy.updateMatrix();
            mesh.setMatrixAt(i, dummy.matrix);
          }
          mesh.instanceMatrix.needsUpdate = true;
          mesh.computeBoundingSphere();
        };
        const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
        const pick = (e) => {
          const r = g.cv.getBoundingClientRect();
          ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
          ray.setFromCamera(ndc, camera);
          const hit = ray.intersectObject(mesh)[0];
          return hit ? hit.instanceId : -1;
        };
        let hover = -1, lastUser = 0, lastAuto = 0;
        const setHover = (id) => {
          if (id === hover) return;
          if (hover > -1) mesh.setColorAt(hover, white);
          hover = id;
          if (id > -1) mesh.setColorAt(id, hot);
          mesh.instanceColor.needsUpdate = true;
        };
        const ripple = (id) => {
          gsap.to(waves, {
            keyframes: { v: [0, P.strength, -P.strength * 0.22, 0], easeEach: 'sine.inOut' },
            duration: 1.1, overwrite: 'auto',
            stagger: { grid: [N, N], from: id, amount: P.spread },
          });
          api.read({ ripple: `row ${Math.floor(id / N) + 1} · column ${(id % N) + 1}`, buildings: COUNT });
        };
        g.cv.addEventListener('pointermove', (e) => setHover(pick(e)));
        g.cv.addEventListener('pointerleave', () => setHover(-1));
        g.cv.addEventListener('click', (e) => { const id = pick(e); if (id > -1) { lastUser = performance.now(); ripple(id); } });
        const L = loop(() => {
          const now = performance.now();
          if (now - lastUser > 3500 && now - lastAuto > 2800) { lastAuto = now; ripple(Math.floor(Math.random() * COUNT)); }
          layout();
          g.render();
        });
        layout();
        g.render();
        return {
          start() { lastAuto = performance.now() - 2000; L.start(); },
          stop() { L.stop(); gsap.killTweensOf(waves); waves.forEach((w) => (w.v = 0)); setHover(-1); layout(); g.render(); },
          act() { lastUser = performance.now(); ripple((COUNT - 1) / 2); },
        };
      });
    },
  });

  /* 10 · particle morph */
  add({
    section: SEC,
    name: 'Particle morph',
    desc: 'Thousands of points dissolve and reassemble as a sphere, a cube, a knot and the word “xyz”. Move the cursor to push them aside.',
    stack: 'Three.js Points · custom shader · GSAP',
    thought: [
      ['Idea', 'Particles that reassemble into new shapes are a classic way to show 3D on the web. I made the section’s own name, xyz, one of the shapes.'],
      ['How', 'About 4,800 points live on the GPU. Each stores where it is and where it is going, a custom shader blends between the two, and GSAP tweens one number from 0 to 1 to drive the whole morph. The xyz shape comes from drawing the word on a hidden canvas and sampling its pixels.'],
      ['Detail', 'Every particle starts its move at a slightly different moment and arcs outward on the way, so the shape dissolves and reforms instead of sliding. The cursor push is calculated in the shader too, so it stays smooth with thousands of points.'],
    ],
    controls: [
      { type: 'choice', key: 'shape', label: 'Shape', options: ['Sphere', 'Cube', 'Knot', 'xyz'], value: 'Sphere' },
      { type: 'toggle', key: 'auto', label: 'Cycle automatically', value: true },
    ],
    build(s, P, api) {
      return lazy(s, true, (gsap, THREE) => {
        const g = scene3(s, THREE, { fov: 35 });
        const { scene, camera, renderer } = g;
        camera.position.set(0, 0, 6.4);
        const COUNT = 4800, J = () => Math.random() - 0.5;
        const sphere = () => { const a = new Float32Array(COUNT * 3); for (let i = 0; i < COUNT; i++) { const y = 1 - (i / (COUNT - 1)) * 2, r = Math.sqrt(1 - y * y), th = i * 2.399963, R = 1.55 + J() * 0.05; a.set([Math.cos(th) * r * R, y * R, Math.sin(th) * r * R], i * 3); } return a; };
        const cube = () => { const a = new Float32Array(COUNT * 3), S = 1.15; for (let i = 0; i < COUNT; i++) { const f = i % 6, u = J() * 2 * S, v = J() * 2 * S, w = (f % 2 ? 1 : -1) * S; a.set(f < 2 ? [w, u, v] : f < 4 ? [u, w, v] : [u, v, w], i * 3); } return a; };
        const knot = () => { const a = new Float32Array(COUNT * 3); for (let i = 0; i < COUNT; i++) { const t = (i / COUNT) * Math.PI * 2, r = Math.cos(3 * t) + 2.2; a.set([(r * Math.cos(2 * t) + J() * 0.4) * 0.5, (r * Math.sin(2 * t) + J() * 0.4) * 0.5, (-Math.sin(3 * t) + J() * 0.4) * 0.5], i * 3); } return a; };
        const word = () => {
          const W = 320, Hh = 160, c = document.createElement('canvas');
          c.width = W; c.height = Hh;
          const x = c.getContext('2d');
          x.font = '150px Fragment, Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 3;
          x.fillText('xyz', W / 2, Hh / 2 + 4); x.strokeText('xyz', W / 2, Hh / 2 + 4);
          const d = x.getImageData(0, 0, W, Hh).data, px = [];
          for (let yy = 0; yy < Hh; yy += 2) for (let xx = 0; xx < W; xx += 2) if (d[(yy * W + xx) * 4 + 3] > 128) px.push(xx, yy);
          if (!px.length) return sphere();
          const a = new Float32Array(COUNT * 3), n = px.length / 2;
          for (let i = 0; i < COUNT; i++) { const k = Math.floor(Math.random() * n) * 2; a.set([(px[k] / W - 0.5) * 4.5 + J() * 0.02, -(px[k + 1] / Hh - 0.5) * 2.25 + J() * 0.02, J() * 0.2], i * 3); }
          return a;
        };
        const SH = { Sphere: sphere(), Cube: cube(), Knot: knot(), xyz: word() };
        const geo = new THREE.BufferGeometry();
        const aFrom = new THREE.BufferAttribute(SH.Sphere.slice(), 3), aTo = new THREE.BufferAttribute(SH.Sphere.slice(), 3);
        const rnd = new Float32Array(COUNT).map(() => Math.random());
        geo.setAttribute('position', new THREE.BufferAttribute(SH.Sphere.slice(), 3));
        geo.setAttribute('aFrom', aFrom);
        geo.setAttribute('aTo', aTo);
        geo.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 1));
        const U = { uT: { value: 0 }, uTime: { value: 0 }, uMouse: { value: new THREE.Vector2(9, 9) }, uAspect: { value: 1 }, uSize: { value: 15 }, uPR: { value: renderer.getPixelRatio() }, uColor: { value: new THREE.Color(INK) } };
        const mat = new THREE.ShaderMaterial({
          uniforms: U, transparent: true, depthWrite: false,
          vertexShader: `
            uniform float uT; uniform float uTime; uniform vec2 uMouse; uniform float uAspect; uniform float uSize; uniform float uPR;
            attribute vec3 aFrom; attribute vec3 aTo; attribute float aRnd;
            varying float vA;
            void main() {
              float t = clamp((uT - aRnd * 0.35) / 0.65, 0.0, 1.0);
              t = t * t * (3.0 - 2.0 * t);
              vec3 p = mix(aFrom, aTo, t);
              p += vec3(sin(aRnd * 40.0), cos(aRnd * 31.0), sin(aRnd * 17.0)) * sin(t * 3.14159265) * 0.35;
              p.y += sin(uTime * 1.3 + aRnd * 6.2831) * 0.015;
              vec4 mv = modelViewMatrix * vec4(p, 1.0);
              vec4 cl = projectionMatrix * mv;
              vec2 d = (cl.xy / cl.w - uMouse) * vec2(uAspect, 1.0);
              float f = smoothstep(0.38, 0.0, length(d));
              mv.xy += normalize(d + 1e-5) * f * 0.5;
              gl_Position = projectionMatrix * mv;
              gl_PointSize = uSize * uPR * (0.55 + aRnd * 0.8) / -mv.z;
              vA = 0.22 + 0.5 * aRnd;
            }`,
          fragmentShader: `
            uniform vec3 uColor; varying float vA;
            void main() {
              vec2 c = gl_PointCoord - 0.5;
              float r = length(c);
              if (r > 0.5) discard;
              gl_FragColor = vec4(uColor, vA * smoothstep(0.5, 0.25, r));
              #include <colorspace_fragment>
            }`,
        });
        const pts = new THREE.Points(geo, mat);
        pts.frustumCulled = false;
        scene.add(pts);
        g.onresize = () => { U.uAspect.value = g.w / g.h; };
        g.onresize();
        g.cv.addEventListener('pointermove', (e) => { const r = g.cv.getBoundingClientRect(); U.uMouse.value.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); });
        g.cv.addEventListener('pointerleave', () => U.uMouse.value.set(9, 9));
        let cur = 'Sphere', busy = false, pending = null, on = false, timer = 0, tw = null;
        const setNow = (name) => { aFrom.array.set(SH[name]); aTo.array.set(SH[name]); aFrom.needsUpdate = aTo.needsUpdate = true; U.uT.value = 0; cur = name; };
        const morph = (name) => {
          if (busy) { pending = name; return; }
          if (name === cur) return;
          busy = true;
          aTo.array.set(SH[name]);
          aTo.needsUpdate = true;
          U.uT.value = 0;
          api.set('shape', name);
          api.read({ shape: name, particles: COUNT.toLocaleString('en-US') });
          tw = gsap.to(U.uT, {
            value: 1, duration: 1.8, ease: 'power2.inOut',
            onComplete: () => {
              aFrom.array.set(SH[name]); aFrom.needsUpdate = true; U.uT.value = 0; cur = name; busy = false;
              const p = pending; pending = null;
              if (p && p !== cur) morph(p);
            },
          });
        };
        const order = ['xyz', 'Knot', 'Cube', 'Sphere'];
        const auto = () => { clearInterval(timer); if (on && P.auto) timer = setInterval(() => morph(order[(order.indexOf(cur) + 1) % order.length]), 3400); };
        const L = loop((dt) => { U.uTime.value += dt; pts.rotation.y += dt * 0.25; g.render(); });
        g.render();
        return {
          start() { on = true; L.start(); gsap.delayedCall(0.4, () => on && morph('xyz')); auto(); },
          stop() { on = false; clearInterval(timer); L.stop(); if (tw) tw.kill(); gsap.killTweensOf(U.uT); busy = false; pending = null; setNow('Sphere'); pts.rotation.y = 0; U.uMouse.value.set(9, 9); api.set('shape', 'Sphere'); g.render(); },
          update(k, v) {
            if (k === 'shape') { if (on) morph(v); else { setNow(v); g.render(); } }
            if (k === 'auto') auto();
          },
        };
      });
    },
  });

  /* 11 · ring gallery */
  add({
    section: SEC,
    name: 'Ring gallery',
    desc: 'Ten cards on a turning ring. Throw it with a drag and it snaps one card to the front; click a side card to bring it round.',
    stack: 'Three.js · canvas textures · GSAP Draggable + Inertia',
    thought: [
      ['Idea', 'A carousel that behaves like a real object: cards on a ring you can throw. It suits a portfolio or a product range.'],
      ['How', 'Each card is a plane in Three.js with a texture drawn on a canvas at runtime (number, title and a small elevation drawing), so there are no image files. Dragging is GSAP Draggable on an invisible handle, with InertiaPlugin for the throw and a snap so it always stops with one card facing you.'],
      ['Detail', 'Cards fade and shrink slightly as they turn away, which gives depth without any lighting. Clicking a side card turns the ring the shortest way round, never the long way.'],
    ],
    controls: [{ type: 'button', key: 'prev', label: 'Previous' }, { type: 'button', key: 'next', label: 'Next' }],
    build(s, P, api) {
      return lazy(s, true, (gsap, THREE) => {
        const g = scene3(s, THREE, { fov: 30 });
        const { scene, camera, renderer } = g;
        camera.position.set(0, 1.15, 7.6);
        camera.lookAt(0, 0, 0);
        const titles = ['Courtyard House', 'Timber Pavilion', 'Stone Tower', 'Garden Arcade', 'Hill Chapel', 'River Bridge', 'Quiet Library', 'Market Hall', 'Glass Atrium', 'Studio Loft'];
        const N = titles.length, R = 2.2, STEP = (Math.PI * 2) / N, K = 0.0045, STEP_PX = STEP / K;
        const elev = (x, k) => {
          x.save(); x.translate(192, 330); x.strokeStyle = INK; x.lineWidth = 6; x.lineJoin = 'round'; x.beginPath();
          if (k === 0) { x.moveTo(-110, 0); x.lineTo(-110, -120); x.lineTo(0, -200); x.lineTo(110, -120); x.lineTo(110, 0); x.rect(-25, -70, 50, 70); }
          else if (k === 1) { x.rect(-55, -230, 110, 230); for (let r = 0; r < 5; r++) for (let c = 0; c < 2; c++) x.rect(-35 + c * 45, -210 + r * 40, 25, 22); }
          else if (k === 2) { x.moveTo(-130, 0); x.lineTo(-130, -150); x.lineTo(130, -150); x.lineTo(130, 0); for (let a = 0; a < 4; a++) { const cx = -97 + a * 65; x.moveTo(cx - 24, 0); x.lineTo(cx - 24, -70); x.arc(cx, -70, 24, Math.PI, 0); x.lineTo(cx + 24, 0); } }
          else if (k === 3) { x.moveTo(-120, 0); x.lineTo(-120, -90); x.arc(0, -90, 120, Math.PI, 0); x.lineTo(120, 0); x.moveTo(-10, -210); x.lineTo(-10, -240); x.lineTo(10, -240); x.lineTo(10, -210); }
          else { x.moveTo(-150, 0); x.quadraticCurveTo(0, -170, 150, 0); x.moveTo(-160, -70); x.lineTo(160, -70); for (let a = -120; a <= 120; a += 40) { x.moveTo(a, -70); x.lineTo(a, -70 + 70 * (1 - (a / 150) ** 2) * 0.9); } }
          x.stroke();
          x.beginPath(); x.moveTo(-170, 0); x.lineTo(170, 0); x.lineWidth = 3; x.stroke();
          x.restore();
        };
        const tex = (i) => {
          const c = document.createElement('canvas');
          c.width = 384; c.height = 512;
          const x = c.getContext('2d');
          x.fillStyle = CARD; x.fillRect(0, 0, 384, 512);
          x.strokeStyle = INK; x.lineWidth = 5; x.strokeRect(2.5, 2.5, 379, 507);
          x.fillStyle = MUTED; x.font = '34px Fragment, Georgia, serif'; x.fillText(String(i + 1).padStart(2, '0'), 26, 52);
          elev(x, i % 5);
          x.fillStyle = INK; x.font = '44px Fragment, Georgia, serif'; x.fillText(titles[i].split(' ')[0], 26, 438); x.fillText(titles[i].split(' ').slice(1).join(' '), 26, 484);
          const t = new THREE.CanvasTexture(c);
          t.colorSpace = THREE.SRGBColorSpace;
          t.anisotropy = renderer.capabilities.getMaxAnisotropy();
          return t;
        };
        const ring = new THREE.Group();
        scene.add(ring);
        const plane = new THREE.PlaneGeometry(1.4, 1.86), edges = new THREE.EdgesGeometry(plane);
        const backMat = new THREE.MeshBasicMaterial({ color: '#ECEAE4' }), lineMat = new THREE.LineBasicMaterial({ color: LINE });
        const cards = titles.map((_, i) => {
          const a = i * STEP, grp = new THREE.Group();
          const front = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ map: tex(i), transparent: true }));
          const back = new THREE.Mesh(plane, backMat);
          back.rotation.y = Math.PI;
          grp.add(front, back, new THREE.LineSegments(edges, lineMat));
          grp.position.set(Math.sin(a) * R, 0, Math.cos(a) * R);
          grp.rotation.y = a;
          front.userData.i = i;
          ring.add(grp);
          return { grp, front, a };
        });
        const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
        let dp = null;
        const rot = () => dp.x() * K;
        const frontIndex = () => ((Math.round(-rot() / STEP) % N) + N) % N;
        const frame = () => {
          const r = rot();
          ring.rotation.y = r;
          cards.forEach((c) => {
            const f = Math.cos(c.a + r);
            c.front.material.opacity = 0.25 + 0.75 * clamp((f + 0.2) / 1.2, 0, 1);
            c.grp.scale.setScalar(1 + 0.07 * clamp((f - 0.85) / 0.15, 0, 1));
          });
          g.render();
          api.read({ front: `${String(frontIndex() + 1).padStart(2, '0')} · ${titles[frontIndex()]}` });
        };
        const goTo = (rTarget) => dp.to(rTarget / K, frame);
        const pickCard = (e) => {
          const r = g.cv.getBoundingClientRect();
          ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
          ray.setFromCamera(ndc, camera);
          const hit = ray.intersectObjects(cards.map((c) => c.front))[0];
          if (!hit) return;
          const a = cards[hit.object.userData.i].a, cur = rot();
          let t = -a;
          t += Math.round((cur - t) / (Math.PI * 2)) * Math.PI * 2; // shortest way round
          goTo(t);
        };
        dp = dragProxy(s, { snap: (v) => Math.round(v / STEP_PX) * STEP_PX, onDrag: frame, onThrowUpdate: frame, onClick: pickCard });
        const L = loop(frame);
        g.onresize = frame;
        frame();
        return {
          start: L.start,
          stop() { L.stop(); dp.reset(); frame(); },
          act(k) { goTo((Math.round(rot() / STEP) + (k === 'next' ? -1 : 1)) * STEP); },
        };
      });
    },
  });

  /* 12 · camera path on scroll */
  add({
    section: SEC,
    name: 'Camera walk',
    desc: 'Scroll inside the card to walk through a colonnade. The camera follows a curved path and pauses at four chapters.',
    stack: 'Three.js · CatmullRom curve · GSAP ScrollTrigger',
    thought: [
      ['Idea', 'Instead of scrolling past pictures of a space, you walk through it. Every scroll moves the camera along a path through a colonnade of frames.'],
      ['How', 'The path is a smooth CatmullRom curve; the camera sits on it and looks slightly ahead. A GSAP tween moves a single value along the curve, and ScrollTrigger scrubs that tween from this card’s own scroll box and snaps to four chapters.'],
      ['Detail', 'Fog fades distant frames into the paper colour, so the line drawing gets depth without any lighting. Scrub is set to one second, which turns jumpy trackpad scrolling into a steady walk.'],
    ],
    build(s, P, api) {
      return lazy(s, true, (gsap, THREE) => {
        const { ScrollTrigger } = window;
        const CH = [['Entrance', 'Step through the first frame.'], ['Colonnade', 'The frames bend the view.'], ['Courtyard', 'The walls open up.'], ['Exit', 'Out into the light.']];
        s.innerHTML = scrollBox(`<div class="x-glwrap"></div><div class="x-chap x-chap-bg"><span class="n">01</span><b>Entrance</b><p>Step through the first frame.</p></div><div class="x-prog"><i></i></div>`, 5);
        const wrap = s.querySelector('.x-sc'), tall = s.querySelector('.x-tall'), hint = s.querySelector('.x-hint'), chap = s.querySelector('.x-chap'), bar = s.querySelector('.x-prog i');
        const g = scene3(s.querySelector('.x-glwrap'), THREE, { fov: 55 });
        const { scene, camera } = g, M = drawMats(THREE);
        scene.fog = new THREE.Fog(PAPER, 3, 19);
        const curve = new THREE.CatmullRomCurve3([[0, 0, 10], [0.7, 0, 6], [-0.9, 0, 2], [0.5, 0, -2], [-0.4, 0, -6], [0, 0, -10], [0, 0, -14]].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
        for (let u = 0.04; u <= 0.97; u += 0.055) {
          if (u > 0.52 && u < 0.69) continue; // courtyard: an open gap in the colonnade
          const p = curve.getPointAt(u), t = curve.getTangentAt(u), fr = new THREE.Group();
          fr.position.copy(p);
          fr.rotation.y = Math.atan2(t.x, t.z);
          const b = (w, h, d, x, y) => { const m = drawBox(THREE, M, w, h, d); m.position.set(x, y, 0); fr.add(m); };
          b(0.16, 2.6, 0.16, -1.1, 1.3); b(0.16, 2.6, 0.16, 1.1, 1.3); b(2.52, 0.16, 0.16, 0, 2.68);
          scene.add(fr);
        }
        const pe = curve.getPointAt(1), te = curve.getTangentAt(1), gate = new THREE.Group();
        gate.position.copy(pe);
        gate.rotation.y = Math.atan2(te.x, te.z);
        [[0.3, 3.6, 0.3, -2, 1.8], [0.3, 3.6, 0.3, 2, 1.8], [4.6, 0.3, 0.3, 0, 3.75]].forEach(([w, h, d, x, y]) => { const m = drawBox(THREE, M, w, h, d); m.position.set(x, y, 0); gate.add(m); });
        scene.add(gate);
        const pc = curve.getPointAt(0.61), pv = drawBox(THREE, M, 1.2, 0.5, 1.2);
        pv.position.set(pc.x + 2.4, 0.25, pc.z);
        scene.add(pv);
        const floor = new THREE.BufferGeometry().setFromPoints(curve.getSpacedPoints(200));
        scene.add(new THREE.Line(floor, new THREE.LineBasicMaterial({ color: MUTED })));
        const STOPS = [0, 0.27, 0.5, 0.665]; // entrance · inside the colonnade · edge of the courtyard · looking down the last frames to the gate
        const along = (t) => { const k = Math.min(2, Math.floor(t * 3)), f = t * 3 - k; return lerp(STOPS[k], STOPS[k + 1], f); };
        const eye = new THREE.Vector3(), look = new THREE.Vector3(), state = { t: 0 };
        let ch = -1;
        const place = () => {
          const u = along(state.t);
          curve.getPointAt(u, eye);
          curve.getPointAt(Math.min(1, u + 0.05), look);
          eye.y = 1.25; look.y = 1.15;
          camera.position.copy(eye);
          camera.lookAt(look);
          g.render();
          const c = Math.min(3, Math.floor(state.t * 3 + 0.12));
          bar.style.transform = `scaleY(${state.t})`;
          hint.style.opacity = wrap.scrollTop > 6 ? 0 : 1;
          if (c !== ch) {
            ch = c;
            gsap.timeline()
              .to(chap, { opacity: 0, y: 6, duration: 0.15 })
              .call(() => { chap.querySelector('.n').textContent = '0' + (c + 1); chap.querySelector('b').textContent = CH[c][0]; chap.querySelector('p').textContent = CH[c][1]; })
              .to(chap, { opacity: 1, y: 0, duration: 0.35, ease: 'power3.out' });
          }
          api.read({ chapter: CH[c][0], progress: Math.round(state.t * 100) + '%' });
        };
        const tw = gsap.to(state, {
          t: 1, ease: 'none', onUpdate: place,
          scrollTrigger: { scroller: wrap, trigger: tall, start: 'top top', end: 'bottom bottom', scrub: 1, snap: { snapTo: [0, 1 / 3, 2 / 3, 1], directional: true, inertia: false, duration: { min: 0.3, max: 0.9 }, delay: 0.08, ease: 'power1.inOut' } },
        });
        g.onresize = place;
        place();
        let raf = 0;
        new ResizeObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => ScrollTrigger.refresh()); }).observe(wrap);
        return { stop() { snapBack(wrap, tw.scrollTrigger); state.t = 0; place(); } };
      });
    },
  });

  /* 13 · wire globe with arcs */
  add({
    section: SEC,
    name: 'Wire globe',
    desc: 'A drawn globe with routes arcing between cities. Drag to spin it; the labels hide as cities turn away.',
    stack: 'Three.js lines · GSAP draw ranges · Draggable + Inertia',
    thought: [
      ['Idea', 'A light, drawn globe for a “where we work” section, with routes arcing between cities instead of a heavy textured earth.'],
      ['How', 'The globe is just latitude and longitude lines plus a plain inner sphere that hides the back half. Each route is a curve lifted off the surface; GSAP tweens how much of the line is drawn, first drawing it in and then erasing it from the start, while a small red head leads the way.'],
      ['Detail', 'City labels are HTML placed by projecting the 3D points, and they fade out when a city turns to the back. Dragging spins the globe with inertia; when you let go, the slow automatic spin simply carries on from there.'],
    ],
    controls: [
      { type: 'range', key: 'arcs', label: 'Routes at once', min: 1, max: 8, value: 4 },
      { type: 'toggle', key: 'labels', label: 'City labels', value: true },
    ],
    build(s, P, api) {
      return lazy(s, true, (gsap, THREE) => {
        const g = scene3(s, THREE, { fov: 30 });
        const { scene, camera } = g;
        camera.position.set(0, 0, 8.6);
        const R = 1.5, TILT = 0.32;
        const globe = new THREE.Group();
        globe.rotation.x = TILT;
        scene.add(globe);
        const v = [], seg = 72;
        for (let lat = -60; lat <= 60; lat += 30) {
          const y = R * Math.sin(lat * D2R), rr = R * Math.cos(lat * D2R);
          for (let k = 0; k < seg; k++) { const a0 = (k / seg) * Math.PI * 2, a1 = ((k + 1) / seg) * Math.PI * 2; v.push(rr * Math.cos(a0), y, rr * Math.sin(a0), rr * Math.cos(a1), y, rr * Math.sin(a1)); }
        }
        for (let lon = 0; lon < 180; lon += 30) {
          const p = (b) => [R * Math.cos(b) * Math.cos(lon * D2R), R * Math.sin(b), R * Math.cos(b) * Math.sin(lon * D2R)];
          for (let k = 0; k < seg; k++) v.push(...p((k / seg) * Math.PI * 2), ...p(((k + 1) / seg) * Math.PI * 2));
        }
        const gg = new THREE.BufferGeometry();
        gg.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
        globe.add(new THREE.LineSegments(gg, new THREE.LineBasicMaterial({ color: INK, transparent: true, opacity: 0.22 })));
        globe.add(new THREE.Mesh(new THREE.SphereGeometry(R * 0.995, 48, 32), new THREE.MeshBasicMaterial({ color: CARD, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })));
        const C = [['London', 51.5, -0.1], ['Lisbon', 38.7, -9.1], ['Milan', 45.5, 9.2], ['Dubai', 25.2, 55.3], ['Mumbai', 19.1, 72.9], ['Singapore', 1.35, 103.8], ['Tokyo', 35.7, 139.7], ['Sydney', -33.9, 151.2], ['Cape Town', -33.9, 18.4], ['São Paulo', -23.5, -46.6], ['New York', 40.7, -74]];
        const ll = (lat, lon, r = R) => { const ph = (90 - lat) * D2R, th = (lon + 180) * D2R; return new THREE.Vector3(-r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph), r * Math.sin(ph) * Math.sin(th)); };
        const dotGeo = new THREE.SphereGeometry(0.03, 10, 8), dotMat = new THREE.MeshBasicMaterial({ color: INK });
        const cities = C.map(([n, la, lo]) => { const m = new THREE.Mesh(dotGeo, dotMat); m.position.copy(ll(la, lo)); globe.add(m); return { n, m }; });
        const ov = document.createElement('div');
        ov.className = 'x-labels';
        ov.innerHTML = cities.map((c) => `<span class="x-city">${c.n}</span>`).join('');
        s.appendChild(ov);
        const lbls = [...ov.children], wp = new THREE.Vector3(), toCam = new THREE.Vector3();
        const arcMat = new THREE.LineBasicMaterial({ color: INK }), headGeo = new THREE.SphereGeometry(0.045, 10, 8), headMat = new THREE.MeshBasicMaterial({ color: ACCENT });
        const live = [];
        const spawn = () => {
          if (live.length >= P.arcs) return;
          const a = Math.floor(Math.random() * C.length);
          let b = Math.floor(Math.random() * C.length);
          if (b === a) b = (a + 4) % C.length;
          const A = ll(C[a][1], C[a][2]), B = ll(C[b][1], C[b][2]), mid = A.clone().add(B);
          if (mid.length() < 0.2) return;
          mid.normalize().multiplyScalar(R + A.distanceTo(B) * 0.28);
          const pts = new THREE.QuadraticBezierCurve3(A, mid, B).getPoints(64);
          const geo = new THREE.BufferGeometry().setFromPoints(pts);
          geo.setDrawRange(0, 0);
          const line = new THREE.Line(geo, arcMat), head = new THREE.Mesh(headGeo, headMat);
          globe.add(line, head);
          const st = { h: 0, t: 0 }, rec = {};
          rec.tl = gsap.timeline({
            onUpdate: () => { const h = Math.round(st.h), t = Math.round(st.t); geo.setDrawRange(t, Math.max(0, h - t)); head.position.copy(pts[Math.min(64, h)]); head.visible = st.t < 1; },
            onComplete: () => { globe.remove(line, head); geo.dispose(); live.splice(live.indexOf(rec), 1); },
          })
            .to(st, { h: 65, duration: 1.4, ease: 'power2.inOut' })
            .to(st, { t: 65, duration: 1.1, ease: 'power2.inOut' }, '>-0.25');
          live.push(rec);
          api.read({ route: `${C[a][0]} → ${C[b][0]}`, 'routes live': live.length });
        };
        const SPIN0 = -2.25;
        let spinY = SPIN0, dragging = false;
        const dp = dragProxy(s, {
          type: 'x,y',
          onPress() { dragging = true; }, onRelease() { dragging = false; },
          onDrag: apply, onThrowUpdate: apply,
        });
        function apply() { globe.rotation.y = spinY + dp.x() * 0.006; globe.rotation.x = clamp(TILT + dp.y() * 0.004, -0.6, 1.1); }
        const frame = () => {
          apply();
          globe.updateMatrixWorld(true);
          cities.forEach((c, i) => {
            c.m.getWorldPosition(wp);
            toCam.copy(camera.position).sub(wp).normalize();
            const facing = wp.clone().normalize().dot(toCam);
            const p = wp.project(camera);
            lbls[i].style.transform = `translate(${(p.x * 0.5 + 0.5) * g.w + 6}px,${(-p.y * 0.5 + 0.5) * g.h - 14}px)`;
            lbls[i].style.opacity = P.labels && facing > 0.2 ? 1 : 0;
          });
          g.render();
        };
        let acc = 0;
        const L = loop((dt) => {
          if (!dragging) spinY += dt * 0.12;
          acc += dt;
          if (acc > 0.6) { acc = 0; spawn(); }
          frame();
        });
        g.onresize = frame;
        frame();
        return {
          start() { acc = 0.6; L.start(); },
          stop() { L.stop(); live.slice().forEach((r) => r.tl.progress(1)); dp.reset(); spinY = SPIN0; frame(); },
          update(k) { if (k === 'labels') frame(); },
        };
      });
    },
  });

  /* ═════════ Requested builds ═════════ */

  css(`
  .x-dock,.x-radial,.x-pathed,.x-resp{-webkit-user-select:none;user-select:none}
  /* dock */
  .x-dockbox{position:absolute;inset:0}
  .x-dock{position:absolute;left:50%;bottom:26px;transform:translateX(-50%);display:flex;align-items:flex-end;gap:6px;padding:0 7px 7px;border:1px solid var(--line);background:var(--card)}
  .x-dk{position:relative;flex:none;display:grid;place-items:center;padding:0;background:#fff;border:1px solid var(--line);color:var(--ink);transform-origin:50% 100%;transition:border-color .2s}
  .x-dk.hot{border-color:var(--ink)}
  .x-dk svg{width:52%;height:52%}
  .x-dk .run{position:absolute;left:50%;bottom:-6px;width:4px;height:4px;margin-left:-2px;border-radius:50%;background:var(--ink);opacity:0}
  .x-tip{position:absolute;left:0;top:0;z-index:3;padding:3px 8px;font-size:12px;white-space:nowrap;background:var(--ink);color:var(--paper);pointer-events:none;visibility:hidden}
  /* radial menu */
  .x-radial{position:absolute;inset:0;display:grid;place-items:center}
  .x-radial>*{grid-area:1/1}
  .x-wedges{overflow:visible}
  .x-wedges .wd{fill:var(--card);stroke:var(--line);transition:fill .2s}
  .x-wedges .wd.on{fill:var(--paper2)}
  .x-wedges .needle{fill:none;stroke:var(--accent);stroke-width:3;stroke-linecap:round}
  .x-items{position:relative;width:0;height:0}
  .x-rb{position:absolute;left:-19px;top:-19px;width:38px;height:38px;border-radius:50%;display:grid;place-items:center;padding:0;background:#fff;border:1px solid var(--line);color:var(--ink);transition:background .2s,color .2s,border-color .2s}
  .x-rb.on{background:var(--ink);color:var(--paper);border-color:var(--ink)}
  .x-hub{position:relative;z-index:2;width:64px;height:64px;border-radius:50%;display:grid;place-content:center;justify-items:center;gap:1px;background:#fff;border:1px solid var(--ink);color:var(--ink)}
  .x-hub .ic{display:grid;place-items:center}
  .x-hub .lb{font-size:11px;line-height:1}
  /* path editor */
  .x-pathed{position:absolute;inset:0}
  .x-pathed svg{position:absolute;left:0;top:18px;width:100%;height:calc(100% - 44px);overflow:visible;outline:none}
  .pe-line{fill:none;stroke:var(--ink);stroke-width:1.6}
  .pe-hit{fill:none;stroke:transparent;stroke-width:14;pointer-events:stroke;cursor:copy}
  .pe-hl line{stroke:var(--mark)}
  .pe-h{fill:#fff;stroke:var(--ink);cursor:grab}
  .pe-a{fill:#fff;stroke:var(--ink);stroke-width:1.2;cursor:grab}
  .pe-a.on{fill:var(--ink)}
  .x-pathed svg.no-h .pe-hl,.x-pathed svg.no-h .pe-hd{display:none}
  .pe-mk{fill:var(--accent);pointer-events:none}
  .pe-tip{position:absolute;left:12px;top:6px;font-size:11px;color:var(--muted)}
  .pe-d{position:absolute;left:12px;right:12px;bottom:8px;font-size:11px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  /* animate along a path */
  .x-follow{width:86%;height:auto;overflow:visible}
  .x-follow .ap-path{fill:none;stroke:var(--mark);stroke-dasharray:2 3}
  .x-follow .fl{fill:var(--ink)}
  .x-follow .fl.lead{fill:var(--accent)}
  /* responsive animation */
  .x-resp{position:absolute;inset:0}
  .x-rframe{position:absolute;left:12px;top:14px;bottom:40px;border:1px solid var(--ink);background:#fff;overflow:hidden}
  .rf-bar{display:flex;align-items:center;gap:3px;height:16px;padding:0 6px;border-bottom:1px solid var(--line)}
  .rf-bar i{width:4px;height:4px;border-radius:50%;background:var(--line)}
  .rf-bar .rf-w{margin-left:auto;font-size:10px;color:var(--muted)}
  .rf-in{padding:10px}
  .rf-in h5{font-weight:400;font-size:18px;line-height:1.1;margin-bottom:8px;white-space:nowrap}
  .rf-tiles{display:grid;gap:6px}
  .rf-t{border:1px solid var(--ink);height:44px}
  .rf-t.t1{background:repeating-linear-gradient(135deg,var(--paper2) 0 5px,var(--card) 5px 10px)}
  .rf-t.t2{background:var(--ink)}
  .rf-t.t3{background:linear-gradient(var(--line) 1px,transparent 1px) 0 0/8px 8px,linear-gradient(90deg,var(--line) 1px,transparent 1px) 0 0/8px 8px,var(--card)}
  .bp-phone .rf-tiles{grid-template-columns:1fr}
  .bp-phone .rf-t{height:28px}
  .bp-phone h5{font-size:15px}
  .bp-tablet .rf-tiles{grid-template-columns:1fr 1fr}
  .bp-tablet .rf-t.t3{grid-column:span 2;height:30px}
  .bp-desktop .rf-tiles{grid-template-columns:repeat(3,1fr)}
  .bp-desktop .rf-t{height:72px}
  .bp-desktop h5{font-size:22px}
  .x-rhandle{position:absolute;left:0;top:14px;bottom:40px;width:14px;cursor:ew-resize;display:grid;place-items:center;touch-action:none}
  .x-rhandle span{width:5px;height:30px;border-left:1px solid var(--ink);border-right:1px solid var(--ink)}
  .x-rticks{position:absolute;left:0;right:0;bottom:22px;height:12px}
  .x-rticks span{position:absolute;bottom:0;font-size:9px;color:var(--muted);transform:translateX(-50%);padding-bottom:7px;white-space:nowrap}
  .x-rticks span::after{content:"";position:absolute;left:50%;bottom:0;width:1px;height:5px;background:var(--mark)}
  .x-rbp{position:absolute;left:12px;bottom:6px;font-size:12px}
  `);

  /* 14 · dock magnification */
  add({
    section: SEC,
    name: 'Dock magnification',
    desc: 'Icons swell as the cursor glides along the dock, their neighbours grow with them, and a click plays the launch bounce.',
    stack: 'GSAP · quickTo · keyframes',
    thought: [
      ['Idea', 'The macOS Dock is one of the best-known micro-interactions: icons swell as your cursor approaches, so the one you are aiming at becomes the biggest target. I wanted that feel in this site’s monochrome style.'],
      ['How', 'Each icon’s size comes from its distance to the cursor, counted in icons, through a smooth cosine curve, so its neighbours grow a little too. GSAP quickTo eases every icon towards its new size on each pointer move, which keeps it fluid without a hand-written animation loop. A click plays the familiar launch bounce as GSAP keyframes and lights a running dot.'],
      ['Detail', 'Distances are measured from where the icons sit at rest, not where they are while growing, otherwise the dock would chase its own tail and jitter. The icon size adapts to the card’s width so the fully magnified dock always fits, and keyboard focus magnifies too.'],
    ],
    controls: [
      { type: 'range', key: 'mag', label: 'Magnification', min: 1.2, max: 2.6, step: 0.1, value: 1.9, unit: '×' },
      { type: 'range', key: 'reach', label: 'Reach (icons)', min: 1.5, max: 5, step: 0.5, value: 3 },
      { type: 'toggle', key: 'labels', label: 'Labels', value: true },
    ],
    build(s, P, api) {
      return lazy(s, false, (gsap) => {
        const APPS = [['Library', 'card'], ['Gallery', 'image'], ['Ideas', 'spark'], ['Launch', 'rocket'], ['Models', 'cube'], ['Saved', 'bookmark'], ['Search', 'search']];
        const N = APPS.length, GAP = 6, PAD = 7;
        s.innerHTML = `<div class="x-dockbox"><span class="x-tip"></span><div class="x-dock">${APPS.map(([n, ic], i) => `<button class="x-dk" data-i="${i}" aria-label="${n}">${icon(ic, 20)}<i class="run"></i></button>`).join('')}</div></div>`;
        const dock = s.querySelector('.x-dock'), tip = s.querySelector('.x-tip'), els = [...dock.children];
        const fall = (d) => (d >= P.reach ? 0 : (Math.cos((Math.PI * d) / P.reach) + 1) / 2);
        const running = new Set([0]);
        let base = 30, setW = [], setH = [], hot = -1;
        const sumK = () => { let k = 0; const c = Math.ceil(P.reach); for (let o = -c; o <= c; o++) k += fall(Math.abs(o)); return k; };
        const restLeft = () => (s.clientWidth - (N * base + (N - 1) * GAP + 2 * PAD)) / 2;
        const setHot = (i) => {
          if (i === hot) return;
          if (hot > -1) els[hot].classList.remove('hot');
          hot = i;
          if (i > -1) els[i].classList.add('hot');
          if (i < 0 || !P.labels) { gsap.to(tip, { autoAlpha: 0, duration: 0.15 }); return; }
          tip.textContent = APPS[i][0];
          gsap.to(tip, { autoAlpha: 1, duration: 0.2 });
        };
        const follow = () => {
          if (hot < 0) return;
          const r = s.getBoundingClientRect(), b = els[hot].getBoundingClientRect();
          gsap.set(tip, { x: b.left - r.left + b.width / 2, y: b.top - r.top - 8, xPercent: -50, yPercent: -100 });
        };
        const fit = () => {
          base = clamp((s.clientWidth - 28 - (N - 1) * GAP - 2 * PAD) / (N + (P.mag - 1) * sumK()), 18, 44);
          dock.style.height = base + PAD * 2 + 'px';
          gsap.killTweensOf(els, 'width,height');
          gsap.set(els, { width: base, height: base });
          setW = els.map((el) => gsap.quickTo(el, 'width', { duration: 0.22, ease: 'power3.out' }));
          setH = els.map((el) => gsap.quickTo(el, 'height', { duration: 0.22, ease: 'power3.out' }));
          setHot(-1);
        };
        const aim = (steps) => {
          let best = -1, bestF = 0;
          els.forEach((el, i) => {
            const f = fall(Math.abs(i - steps)), size = base * (1 + (P.mag - 1) * f);
            setW[i](size); setH[i](size);
            if (f > bestF) { bestF = f; best = i; }
          });
          setHot(bestF > 0.55 ? best : -1);
          api.read({ hover: bestF > 0.55 ? APPS[best][0] : '—', scale: (1 + (P.mag - 1) * bestF).toFixed(2) + '×' });
        };
        const rest = () => { els.forEach((el, i) => { setW[i](base); setH[i](base); }); setHot(-1); api.read({ hover: '—', scale: '1.00×' }); };
        s.addEventListener('pointermove', (e) => {
          const r = s.getBoundingClientRect(), d = dock.getBoundingClientRect();
          if (e.clientY < d.top - base * (P.mag + 0.8)) { rest(); return; } // only near the dock
          aim((e.clientX - r.left - restLeft() - PAD - base / 2) / (base + GAP));
        });
        s.addEventListener('pointerleave', rest);
        els.forEach((el, i) => {
          el.addEventListener('focus', () => aim(i));
          el.addEventListener('blur', rest);
          el.addEventListener('keydown', (e) => { const k = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (k) { e.preventDefault(); els[(i + k + N) % N].focus(); } });
          el.addEventListener('click', () => {
            if (!running.has(i)) {
              running.add(i);
              gsap.to(el, { keyframes: { y: [0, -base * 0.9, 0, -base * 0.45, 0, -base * 0.18, 0], easeEach: 'sine.inOut' }, duration: 1.2, overwrite: 'auto' });
              gsap.to(el.querySelector('.run'), { opacity: 1, duration: 0.3, delay: 1 });
            } else gsap.fromTo(el, { scale: 0.88 }, { scale: 1, duration: 0.45, ease: 'back.out(3)' });
            api.read({ opened: APPS[i][0], running: running.size });
          });
        });
        const resetRunning = () => {
          running.clear(); running.add(0);
          els.forEach((el, i) => { gsap.killTweensOf(el, 'y,scale'); gsap.set(el, { y: 0, scale: 1 }); gsap.set(el.querySelector('.run'), { opacity: running.has(i) ? 1 : 0 }); });
        };
        resetRunning();
        fit();
        new ResizeObserver(() => fit()).observe(s);
        return {
          start() { gsap.ticker.add(follow); },
          stop() { gsap.ticker.remove(follow); fit(); resetRunning(); },
          update(k) { if (k === 'mag' || k === 'reach') fit(); if (k === 'labels' && !P.labels) setHot(-1); },
        };
      });
    },
  });

  /* 15 · radial menu */
  add({
    section: SEC,
    name: 'Radial menu',
    desc: 'Actions fan out in a ring around the centre. Point in a direction to pick one, or press the centre and drag to choose in one gesture.',
    stack: 'GSAP · timeline · stagger',
    thought: [
      ['Idea', 'For a handful of actions, a radial (pie) menu beats a list: every option is the same distance from the centre, and you can choose by direction alone. I wanted one that opens with a bit of spring and works with a click, a drag or the keyboard.'],
      ['How', 'Items are placed around a circle with a little trigonometry and fly out from the centre on a GSAP timeline with a stagger and a back ease; closing plays the same timeline in reverse, faster. The pointer’s angle from the centre picks the wedge, so you don’t have to land on the small button. Press the centre and drag towards an item to choose it in one gesture, like a marking menu.'],
      ['Detail', 'The red marker always turns the shortest way round to the active wedge. Arrow keys move around the ring, Enter chooses and Escape closes, so it isn’t mouse-only.'],
    ],
    controls: [
      { type: 'range', key: 'items', label: 'Items', min: 4, max: 8, value: 6 },
      { type: 'button', key: 'toggle', label: 'Open / close' },
    ],
    build(s, P, api) {
      return lazy(s, false, (gsap) => {
        const ALL = [['Cards', 'card'], ['Images', 'image'], ['Like', 'heart'], ['Share', 'share'], ['Save', 'bookmark'], ['Star', 'star'], ['Search', 'search'], ['Delete', 'trash']];
        s.innerHTML = `<div class="x-radial"><svg class="x-wedges"></svg><div class="x-items"></div><button class="x-hub" aria-label="Open menu" aria-expanded="false"><span class="ic">${icon('plus', 22)}</span><span class="lb">Menu</span></button></div>`;
        const root = s.querySelector('.x-radial'), svg = s.querySelector('.x-wedges'), box = s.querySelector('.x-items'), hub = s.querySelector('.x-hub'), hubIc = hub.querySelector('.ic'), hubLb = hub.querySelector('.lb');
        let n = 0, items = [], wedges = [], needle = null, tl = null, isOpen = false, active = -1, picked = -1;
        let marking = false, moved = false, justOpened = false, chosenAt = 0, needleRot = 0, geo = { inner: 30, outer: 100 }, on = false;
        const pt = (a, r) => `${(Math.cos(a * D2R) * r).toFixed(2)} ${(Math.sin(a * D2R) * r).toFixed(2)}`;
        const sector = (a0, a1, r0, r1) => `M${pt(a0, r0)} L${pt(a0, r1)} A${r1} ${r1} 0 0 1 ${pt(a1, r1)} L${pt(a1, r0)} A${r0} ${r0} 0 0 0 ${pt(a0, r0)} Z`;
        const ang = (i) => -90 + (i * 360) / n;
        const label = () => { hubLb.textContent = active > -1 ? ALL[active][0] : picked > -1 ? ALL[picked][0] : 'Menu'; };
        const setActive = (i) => {
          if (i === active) return;
          active = i;
          wedges.forEach((w, k) => w.classList.toggle('on', k === i));
          items.forEach((b, k) => b.classList.toggle('on', k === i));
          label();
          if (i > -1) {
            const target = (i * 360) / n;
            needleRot += ((((target - needleRot) % 360) + 540) % 360) - 180; // shortest way round
            gsap.to(needle, { rotation: needleRot, svgOrigin: '0 0', opacity: 1, duration: 0.35, ease: 'power3.out', overwrite: true });
          } else gsap.to(needle, { opacity: 0, duration: 0.2, overwrite: 'auto' });
          api.read({ active: i > -1 ? ALL[i][0] : '—' });
        };
        const setOpen = (v) => {
          if (v === isOpen) return;
          isOpen = v;
          hub.setAttribute('aria-expanded', String(v));
          if (v) tl.timeScale(1).play();
          else { setActive(-1); tl.timeScale(1.7).reverse(); }
          api.read({ menu: v ? 'open' : 'closed' });
        };
        const choose = (i) => {
          picked = i;
          chosenAt = performance.now();
          gsap.fromTo(items[i], { scale: 1.25 }, { scale: 1, duration: 0.3, ease: 'back.out(3)' });
          api.read({ chosen: ALL[i][0] });
          gsap.delayedCall(0.2, () => { setOpen(false); label(); });
        };
        const build = () => {
          n = P.items;
          const W = s.clientWidth, H = s.clientHeight, outer = Math.max(60, Math.min(W, H) / 2 - 14), inner = outer * 0.34, rItem = (inner + outer) / 2, step = 360 / n, size = outer * 2 + 10;
          geo = { inner, outer };
          svg.setAttribute('viewBox', `${-size / 2} ${-size / 2} ${size} ${size}`);
          svg.style.width = svg.style.height = size + 'px';
          svg.innerHTML = Array.from({ length: n }, (_, i) => `<path class="wd" d="${sector(ang(i) - step / 2, ang(i) + step / 2, inner, outer)}"/>`).join('') +
            `<path class="needle" d="M${pt(-90 - step / 2 + 4, outer + 3)} A${outer + 3} ${outer + 3} 0 0 1 ${pt(-90 + step / 2 - 4, outer + 3)}"/>`;
          wedges = [...svg.querySelectorAll('.wd')];
          needle = svg.querySelector('.needle');
          active = -1;
          gsap.set(needle, { svgOrigin: '0 0', rotation: needleRot, opacity: 0 });
          box.innerHTML = Array.from({ length: n }, (_, i) => `<button class="x-rb" aria-label="${ALL[i][0]}">${icon(ALL[i][1], 17)}</button>`).join('');
          items = [...box.children];
          items.forEach((b, i) => b.addEventListener('click', (e) => { e.stopPropagation(); choose(i); }));
          const pos = items.map((_, i) => ({ x: Math.cos(ang(i) * D2R) * rItem, y: Math.sin(ang(i) * D2R) * rItem }));
          if (tl) tl.kill();
          gsap.set(items, { x: 0, y: 0, scale: 0.3, autoAlpha: 0 });
          gsap.set(svg, { scale: 0.5, rotation: -30, autoAlpha: 0, transformOrigin: '50% 50%' });
          gsap.set(hubIc, { rotation: 0 });
          tl = gsap.timeline({ paused: true })
            .to(svg, { scale: 1, rotation: 0, autoAlpha: 1, duration: 0.45, ease: 'power3.out' }, 0)
            .to(items, { x: (i) => pos[i].x, y: (i) => pos[i].y, scale: 1, autoAlpha: 1, duration: 0.5, ease: 'back.out(1.8)', stagger: 0.035 }, 0.04)
            .to(hubIc, { rotation: 45, duration: 0.35, ease: 'power3.out' }, 0);
          if (isOpen) tl.progress(1);
          label();
        };
        const pick = (e) => {
          const r = root.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2), dist = Math.hypot(dx, dy);
          if (dist < geo.inner * 0.8 || dist > geo.outer * 1.5) return -1;
          return ((Math.round((Math.atan2(dy, dx) / D2R + 90) / (360 / n)) % n) + n) % n;
        };
        s.addEventListener('pointermove', (e) => { if (!isOpen) return; const i = pick(e); if (marking && i > -1) moved = true; setActive(i); });
        hub.addEventListener('pointerdown', () => { if (!isOpen) { setOpen(true); marking = true; moved = false; justOpened = true; } });
        window.addEventListener('pointerup', () => {
          if (marking) { marking = false; if (moved && active > -1) choose(active); }
          setTimeout(() => (justOpened = false), 0); // the click that follows this press must not close the menu again
        });
        hub.addEventListener('click', (e) => { e.stopPropagation(); if (justOpened) { justOpened = false; return; } setOpen(!isOpen); });
        s.addEventListener('click', () => {
          if (!isOpen || performance.now() - chosenAt < 350) return;
          if (active > -1) choose(active); else setOpen(false);
        });
        s.addEventListener('keydown', (e) => {
          if (!isOpen) return;
          const k = e.key;
          if (k === 'ArrowRight' || k === 'ArrowDown') { e.preventDefault(); setActive((active + 1 + n) % n); }
          else if (k === 'ArrowLeft' || k === 'ArrowUp') { e.preventDefault(); setActive(active < 0 ? n - 1 : (active - 1 + n) % n); }
          else if ((k === 'Enter' || k === ' ') && active > -1) { e.preventDefault(); choose(active); }
          else if (k === 'Escape') { e.preventDefault(); setOpen(false); }
        });
        build();
        new ResizeObserver(() => build()).observe(s);
        return {
          start() { on = true; gsap.delayedCall(0.3, () => on && setOpen(true)); },
          stop() {
            on = false; isOpen = false; picked = -1; marking = false; justOpened = false;
            hub.setAttribute('aria-expanded', 'false');
            gsap.killTweensOf([...items, svg, hubIc, needle]);
            build();
          },
          update(k) { if (k === 'items') build(); },
          act() { setOpen(!isOpen); },
        };
      });
    },
  });

  /* 16 · path editor */
  add({
    section: SEC,
    name: 'Path editor',
    desc: 'Edit a curve right on the page, like the pen tool: drag points and handles, click the line to add a point, and watch a marker follow it.',
    stack: 'GSAP · Draggable · MotionPath',
    thought: [
      ['Idea', 'Designers edit paths every day with the pen tool. I wanted that editing to happen right on the page, and to show what a path is for: a marker travels along it while you change it.'],
      ['How', 'The shape is a chain of cubic Bézier curves. GSAP Draggable moves every point and handle, and a smooth point mirrors its other handle. Clicking the line splits the curve at exactly that spot (de Casteljau’s method), so adding a point never changes the shape. The marker rides the live path with GSAP MotionPath, and Copy path gives you the SVG path data.'],
      ['Detail', 'The line has an invisible, thicker twin that catches clicks, so it is easy to hit. Double-clicking a point toggles a sharp corner or a smooth curve with a short animation, and the marker re-measures the path after every edit, so it never leaves the line.'],
    ],
    controls: [
      { type: 'toggle', key: 'handles', label: 'Show handles', value: true },
      { type: 'toggle', key: 'closed', label: 'Close the path', value: false },
      { type: 'range', key: 'lap', label: 'Marker lap', min: 1, max: 8, step: 0.5, value: 3.5, unit: 's' },
      { type: 'button', key: 'copy', label: 'Copy path' },
      { type: 'button', key: 'del', label: 'Delete point' },
      { type: 'button', key: 'reset', label: 'Reset' },
    ],
    build(s, P, api) {
      return lazy(s, false, (gsap) => {
        const { Draggable, MotionPathPlugin } = window;
        const VW = 300, VH = 240, BOUNDS = { minX: 6, maxX: VW - 6, minY: 6, maxY: VH - 6 };
        s.innerHTML = `<div class="x-pathed"><svg viewBox="0 0 ${VW} ${VH}" tabindex="0" aria-label="Path editor"><path class="pe-line"/><path class="pe-hit"/><g class="pe-hl"></g><g class="pe-hd"></g><g class="pe-an"></g><path class="pe-mk" d="M-6 -4.5 L7 0 L-6 4.5 Z"/></svg>
          <p class="pe-tip">Drag points · click the line to add · double-click for a corner</p><p class="pe-d"></p></div>`;
        const svg = s.querySelector('svg'), line = s.querySelector('.pe-line'), hit = s.querySelector('.pe-hit'), hl = s.querySelector('.pe-hl'), hd = s.querySelector('.pe-hd'), an = s.querySelector('.pe-an'), mk = s.querySelector('.pe-mk'), pd = s.querySelector('.pe-d');
        const L = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
        const smoothAt = (pts, i) => {
          const p = pts[i], m = pts.length, prev = pts[i - 1] || (P.closed ? pts[m - 1] : p), next = pts[i + 1] || (P.closed ? pts[0] : p);
          const dx = (next.x - prev.x) * 0.2, dy = (next.y - prev.y) * 0.2;
          p.hin = { x: p.x - dx, y: p.y - dy };
          p.hout = { x: p.x + dx, y: p.y + dy };
        };
        const START = () => { const pts = [[40, 180], [112, 70], [188, 170], [262, 64]].map(([x, y]) => ({ x, y, smooth: true })); pts.forEach((_, i) => smoothAt(pts, i)); return pts; };
        let pts = START(), sel = -1, anchors = [], hdots = [], hlines = [], drags = [], raw = null, lastT = 0, tw = null, lastClick = { i: -1, t: 0 };
        const prog = { t: 0 };
        const f = (v) => Math.round(v * 10) / 10;
        const dOf = () => {
          const seg = (a, b) => ` C${f(a.hout.x)} ${f(a.hout.y)} ${f(b.hin.x)} ${f(b.hin.y)} ${f(b.x)} ${f(b.y)}`;
          let d = `M${f(pts[0].x)} ${f(pts[0].y)}`;
          for (let i = 1; i < pts.length; i++) d += seg(pts[i - 1], pts[i]);
          if (P.closed) d += seg(pts[pts.length - 1], pts[0]) + ' Z';
          return d;
        };
        const placeMarker = () => {
          if (!raw) return;
          const q = MotionPathPlugin.getPositionOnPath(raw, prog.t, true), back = prog.t < lastT && !P.closed;
          lastT = prog.t;
          mk.setAttribute('transform', `translate(${q.x} ${q.y}) rotate(${q.angle + (back ? 180 : 0)})`);
        };
        const render = () => {
          const d = dOf(), m = pts.length;
          line.setAttribute('d', d);
          hit.setAttribute('d', d);
          raw = MotionPathPlugin.getRawPath(line);
          MotionPathPlugin.cacheRawPathMeasurements(raw);
          pts.forEach((p, i) => {
            gsap.set(anchors[i], { x: p.x, y: p.y });
            anchors[i].setAttribute('rx', p.smooth ? 4.5 : 0);
            anchors[i].classList.toggle('on', i === sel);
            const showIn = p.smooth && (P.closed || i > 0), showOut = p.smooth && (P.closed || i < m - 1);
            [[hdots[i][0], hlines[i][0], p.hin, showIn], [hdots[i][1], hlines[i][1], p.hout, showOut]].forEach(([dot, ln, h, show]) => {
              gsap.set(dot, { x: h.x, y: h.y, display: show ? 'inline' : 'none' });
              ln.setAttribute('x1', p.x); ln.setAttribute('y1', p.y); ln.setAttribute('x2', h.x); ln.setAttribute('y2', h.y);
              ln.style.display = show ? '' : 'none';
            });
          });
          svg.classList.toggle('no-h', !P.handles);
          pd.textContent = `d="${d}"`;
          placeMarker();
          api.read({ points: m, length: Math.round(raw.totalLength || line.getTotalLength()) + ' units', selected: sel > -1 ? `point ${sel + 1}${pts[sel].smooth ? '' : ' (corner)'}` : '—' });
        };
        const toggleCorner = (i) => {
          const p = pts[i];
          p.smooth = !p.smooth;
          let to = { hin: { x: p.x, y: p.y }, hout: { x: p.x, y: p.y } };
          if (p.smooth) { const tmp = pts.map((q) => ({ ...q })); smoothAt(tmp, i); to = tmp[i]; }
          gsap.to(p.hin, { x: to.hin.x, y: to.hin.y, duration: 0.3, ease: 'power3.out', onUpdate: render });
          gsap.to(p.hout, { x: to.hout.x, y: to.hout.y, duration: 0.3, ease: 'power3.out', onUpdate: render });
        };
        const rebuild = () => {
          drags.forEach((d) => d.kill());
          drags = [];
          an.innerHTML = pts.map(() => '<rect class="pe-a" x="-4.5" y="-4.5" width="9" height="9"/>').join('');
          hd.innerHTML = pts.map(() => '<circle class="pe-h" r="3.6"/><circle class="pe-h" r="3.6"/>').join('');
          hl.innerHTML = pts.map(() => '<line/><line/>').join('');
          anchors = [...an.children];
          const hs = [...hd.children], ls = [...hl.children];
          hdots = pts.map((_, i) => [hs[i * 2], hs[i * 2 + 1]]);
          hlines = pts.map((_, i) => [ls[i * 2], ls[i * 2 + 1]]);
          render(); // place everything before Draggable reads positions
          anchors.forEach((el, i) => {
            drags.push(Draggable.create(el, {
              type: 'x,y', bounds: BOUNDS,
              onPress() { sel = i; },
              onDrag() {
                const p = pts[i], x = gsap.getProperty(el, 'x'), y = gsap.getProperty(el, 'y'), dx = x - p.x, dy = y - p.y;
                p.x = x; p.y = y;
                p.hin = { x: p.hin.x + dx, y: p.hin.y + dy };
                p.hout = { x: p.hout.x + dx, y: p.hout.y + dy };
                render();
              },
              onClick() { const now = performance.now(); if (lastClick.i === i && now - lastClick.t < 350) toggleCorner(i); lastClick = { i, t: now }; render(); },
            })[0]);
          });
          hdots.forEach((pair, i) => pair.forEach((el, side) => {
            const k = side ? 'hout' : 'hin', o = side ? 'hin' : 'hout';
            drags.push(Draggable.create(el, {
              type: 'x,y', bounds: BOUNDS,
              onPress() { sel = i; },
              onDrag() {
                const p = pts[i];
                p[k] = { x: gsap.getProperty(el, 'x'), y: gsap.getProperty(el, 'y') };
                if (p.smooth) { // mirror the other handle's direction, keep its length
                  const len = Math.hypot(p[o].x - p.x, p[o].y - p.y), vx = p[k].x - p.x, vy = p[k].y - p.y, mm = Math.hypot(vx, vy) || 1;
                  p[o] = { x: p.x - (vx / mm) * len, y: p.y - (vy / mm) * len };
                }
                render();
              },
            })[0]);
          }));
        };
        const toSvg = (e) => { const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse()); return { x: q.x, y: q.y }; };
        const bez = (a, b, t) => { const q0 = L(a, a.hout, t), q1 = L(a.hout, b.hin, t), q2 = L(b.hin, b, t), r0 = L(q0, q1, t), r1 = L(q1, q2, t); return { q0, q2, r0, r1, s: L(r0, r1, t) }; };
        hit.addEventListener('click', (e) => {
          const c = toSvg(e), segs = P.closed ? pts.length : pts.length - 1;
          let best = { d: Infinity, i: 0, t: 0.5 };
          for (let i = 0; i < segs; i++) {
            const a = pts[i], b = pts[(i + 1) % pts.length];
            for (let k = 1; k < 60; k++) { const t = k / 60, q = bez(a, b, t).s, d = (q.x - c.x) ** 2 + (q.y - c.y) ** 2; if (d < best.d) best = { d, i, t }; }
          }
          const a = pts[best.i], b = pts[(best.i + 1) % pts.length], sp = bez(a, b, best.t);
          a.hout = sp.q0; b.hin = sp.q2; // de Casteljau split: the curve keeps its exact shape
          pts.splice(best.i + 1, 0, { x: sp.s.x, y: sp.s.y, hin: sp.r0, hout: sp.r1, smooth: true });
          sel = best.i + 1;
          rebuild();
          gsap.from(anchors[sel], { scale: 0, duration: 0.35, ease: 'back.out(3)', transformOrigin: '50% 50%' });
          svg.focus({ preventScroll: true });
        });
        const del = () => { if (sel < 0 || pts.length <= (P.closed ? 3 : 2)) return; pts.splice(sel, 1); sel = -1; rebuild(); };
        svg.addEventListener('pointerdown', () => svg.focus({ preventScroll: true }));
        svg.addEventListener('click', (e) => { if (e.target === svg) { sel = -1; render(); } });
        svg.addEventListener('keydown', (e) => {
          if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); del(); }
          if (e.key === 'Escape') { sel = -1; render(); }
        });
        const run = () => { if (tw) tw.kill(); tw = gsap.to(prog, { t: 1, duration: 1, ease: 'none', repeat: -1, yoyo: !P.closed, onUpdate: placeMarker }).timeScale(1 / P.lap); };
        rebuild();
        return {
          start() { prog.t = 0; lastT = 0; run(); },
          stop() { if (tw) tw.kill(); tw = null; pts = START(); sel = -1; prog.t = 0; lastT = 0; rebuild(); },
          update(k) {
            if (k === 'closed') { [0, pts.length - 1].forEach((i) => pts[i].smooth && smoothAt(pts, i)); render(); if (tw) { prog.t = 0; run(); } }
            if (k === 'handles') render();
            if (k === 'lap' && tw) tw.timeScale(1 / P.lap);
          },
          act(k) {
            if (k === 'copy') (navigator.clipboard ? navigator.clipboard.writeText(dOf()) : Promise.reject()).then(() => api.read({ copied: 'yes' }), () => api.read({ copied: 'select the path data below' }));
            if (k === 'del') del();
            if (k === 'reset') { pts = START(); sel = -1; rebuild(); }
          },
        };
      });
    },
  });

  /* 17 · animate along a path */
  add({
    section: SEC,
    name: 'Animate along a path',
    desc: 'A train of arrows rides one path, evenly spaced and turning with every curve. Switch shapes and they keep riding while the path morphs.',
    stack: 'GSAP · MotionPath · MorphSVG',
    thought: [
      ['Idea', 'Moving things along a path is one of the most useful motion tools: a product flying into a basket, a route on a map, a logo drawing itself in. Here a whole train of arrows rides one path, and the path can change shape underneath them.'],
      ['How', 'GSAP’s MotionPath plugin measures the path and gives the point and angle at any fraction of its length. One tween moves a single progress value, and each arrow sits at that progress plus its own offset, wrapping round the loop and turning to face where it is going. Switching shapes morphs the path with MorphSVG, and the arrows re-measure it on every frame, so they ride the new curve as it forms.'],
      ['Detail', 'Offsets are fractions of the path’s length, so the arrows stay evenly spaced on any shape. All four shapes are drawn from the same number of points, which keeps the morph smooth instead of tangled. The leader is red, so your eye has one thing to follow.'],
    ],
    controls: [
      { type: 'choice', key: 'shape', label: 'Path', options: ['Loop', 'Figure 8', 'Clover', 'Square'], value: 'Loop' },
      { type: 'range', key: 'count', label: 'Followers', min: 1, max: 16, value: 9 },
      { type: 'range', key: 'lap', label: 'One lap', min: 2, max: 12, step: 0.5, value: 6, unit: 's' },
      { type: 'toggle', key: 'face', label: 'Face the direction of travel', value: true },
    ],
    build(s, P, api) {
      return lazy(s, false, (gsap) => {
        const { MotionPathPlugin } = window;
        // every shape is sampled from a closed curve with the same number of points, then smoothed
        const curve = (fn, n = 48) => {
          const p = Array.from({ length: n }, (_, i) => fn((i / n) * Math.PI * 2));
          const at = (i) => p[(i + n) % n], r = (v) => v.toFixed(2);
          let d = `M${r(p[0][0])} ${r(p[0][1])}`;
          for (let i = 0; i < n; i++) {
            const a = at(i - 1), b = at(i), c = at(i + 1), e = at(i + 2);
            d += ` C${r(b[0] + (c[0] - a[0]) / 6)} ${r(b[1] + (c[1] - a[1]) / 6)} ${r(c[0] - (e[0] - b[0]) / 6)} ${r(c[1] - (e[1] - b[1]) / 6)} ${r(c[0])} ${r(c[1])}`;
          }
          return d + ' Z';
        };
        const sq = (v) => Math.sign(v) * Math.sqrt(Math.abs(v));
        const SH = {
          Loop: curve((t) => [100 + 84 * Math.cos(t), 80 + 58 * Math.sin(t)]),
          'Figure 8': curve((t) => [100 + 86 * Math.sin(t), 80 + 62 * Math.sin(t) * Math.cos(t)]),
          Clover: curve((t) => { const r = 44 + 26 * Math.cos(3 * t); return [100 + r * Math.cos(t), 80 + r * Math.sin(t)]; }),
          Square: curve((t) => [100 + 78 * sq(Math.cos(t)), 80 + 62 * sq(Math.sin(t))]),
        };
        s.innerHTML = `<svg class="x-follow" viewBox="0 0 200 160"><path class="ap-path" d="${SH.Loop}"/><g class="fls"></g></svg>`;
        const path = s.querySelector('.ap-path'), box = s.querySelector('.fls');
        const prog = { t: 0 };
        let fls = [], raw = null, dirty = true, cur = 'Loop', tw = null, morphing = null;
        const make = () => {
          box.innerHTML = Array.from({ length: P.count }, (_, i) => `<path class="fl${i ? '' : ' lead'}" d="M-5 -3.8 L6 0 L-5 3.8 Z"/>`).join('');
          fls = [...box.children];
        };
        const place = () => {
          if (dirty || morphing) { raw = MotionPathPlugin.getRawPath(path); MotionPathPlugin.cacheRawPathMeasurements(raw); dirty = false; }
          fls.forEach((el, i) => {
            const q = MotionPathPlugin.getPositionOnPath(raw, gsap.utils.wrap(0, 1, prog.t - i / fls.length), true);
            el.setAttribute('transform', `translate(${q.x.toFixed(2)} ${q.y.toFixed(2)})${P.face ? ` rotate(${q.angle.toFixed(1)})` : ''}`);
          });
        };
        const info = () => api.read({ path: cur, followers: fls.length, 'path length': Math.round(raw.totalLength || path.getTotalLength()) });
        const to = (name) => {
          if (name === cur) return;
          cur = name;
          api.set('shape', name);
          if (!tw) { path.setAttribute('d', SH[name]); dirty = true; place(); info(); return; }
          if (morphing) morphing.kill();
          morphing = gsap.to(path, { morphSVG: { shape: SH[name], shapeIndex: 0 }, duration: 1.1, ease: 'power3.inOut', onComplete: () => { morphing = null; dirty = true; info(); } });
        };
        make();
        place();
        info();
        return {
          start() { tw = gsap.to(prog, { t: 1, duration: 1, ease: 'none', repeat: -1, onUpdate: place }).timeScale(1 / P.lap); },
          stop() { if (tw) tw.kill(); tw = null; if (morphing) morphing.kill(); morphing = null; prog.t = 0; cur = 'Loop'; path.setAttribute('d', SH.Loop); api.set('shape', 'Loop'); dirty = true; place(); info(); },
          update(k, v) {
            if (k === 'shape') to(v);
            if (k === 'count') { make(); place(); info(); }
            if (k === 'lap' && tw) tw.timeScale(1 / P.lap);
            if (k === 'face') place();
          },
        };
      });
    },
  });

  /* 18 · responsive animation */
  add({
    section: SEC,
    name: 'Responsive animation',
    desc: 'Drag the frame’s edge to resize it. Each screen size gets its own layout and its own motion, plus a calmer version for reduced motion.',
    stack: 'GSAP · matchMedia · context · Draggable',
    thought: [
      ['Idea', 'Responsive design usually stops at layout, but motion should adapt too: a sideways slide that feels great on a wide screen is cramped on a phone. I wanted one small page with its own choreography at each size, and a calmer version for people who ask their device to reduce motion.'],
      ['How', 'Drag the frame’s edge to resize it. Its width maps to a pretend screen width and three breakpoints (phone, tablet and desktop), each with its own layout and GSAP timeline: desktop slides in from the side, tablet pops out from the centre and phone rises row by row. Every timeline is created inside a gsap.context, so crossing a breakpoint reverts the old animation cleanly before the new one plays.'],
      ['Detail', 'GSAP’s matchMedia() watches your device’s real reduce-motion setting and switches on the reduced version, which keeps only gentle fades. On a real site you would also use matchMedia for the screen sizes; here the frame stands in for the screen, so you can watch the motion change without resizing your browser.'],
    ],
    controls: [
      { type: 'toggle', key: 'reduce', label: 'Reduce motion', value: false },
      { type: 'button', key: 'phone', label: 'Phone' },
      { type: 'button', key: 'tablet', label: 'Tablet' },
      { type: 'button', key: 'desktop', label: 'Desktop' },
      { type: 'button', key: 'replay', label: 'Replay' },
    ],
    build(s, P, api) {
      return lazy(s, false, (gsap) => {
        const { Draggable } = window;
        s.innerHTML = `<div class="x-resp"><div class="x-rframe"><div class="rf-bar"><i></i><i></i><i></i><span class="rf-w"></span></div>
          <div class="rf-in"><h5>Studio</h5><div class="rf-tiles"><div class="rf-t t1"></div><div class="rf-t t2"></div><div class="rf-t t3"></div></div></div></div>
          <div class="x-rhandle" aria-label="Drag to resize"><span></span></div><div class="x-rticks"><span>640</span><span>1024</span></div><p class="x-rbp"></p></div>`;
        const frame = s.querySelector('.x-rframe'), handle = s.querySelector('.x-rhandle'), title = s.querySelector('h5'), tiles = [...s.querySelectorAll('.rf-t')];
        const wl = s.querySelector('.rf-w'), lbl = s.querySelector('.x-rbp'), ticks = [...s.querySelectorAll('.x-rticks span')];
        const FL = 12, LO = 320, HI = 1440;
        let MIN = 96, MAXW = 250, w = 0, bp = '', ctx = null, auto = null, on = false, d = null;
        const sim = () => Math.round(lerp(LO, HI, (w - MIN) / Math.max(1, MAXW - MIN)));
        const widthFor = (px) => MIN + ((px - LO) / (HI - LO)) * (MAXW - MIN);
        const which = (px) => (px < 640 ? 'phone' : px < 1024 ? 'tablet' : 'desktop');
        const ANIM = {
          desktop: () => gsap.timeline()
            .from(title, { xPercent: -25, opacity: 0, duration: 0.6, ease: 'power3.out' })
            .from(tiles, { x: -40, opacity: 0, duration: 0.6, ease: 'power3.out', stagger: 0.08 }, '-=0.35'),
          tablet: () => gsap.timeline()
            .from(title, { y: 12, opacity: 0, duration: 0.5, ease: 'power2.out' })
            .from(tiles, { scale: 0.55, opacity: 0, duration: 0.55, ease: 'back.out(1.8)', stagger: { each: 0.08, from: 'center' } }, '-=0.2'),
          phone: () => gsap.timeline()
            .from(title, { opacity: 0, duration: 0.4 })
            .from(tiles, { y: 22, opacity: 0, duration: 0.5, ease: 'power2.out', stagger: 0.1 }, '-=0.1'),
          reduce: () => gsap.timeline().from([title, ...tiles], { opacity: 0, duration: 0.45, ease: 'none', stagger: 0.06 }),
        };
        const setBp = (name, animate) => {
          if (ctx) ctx.revert();
          ctx = null;
          frame.classList.remove('bp-phone', 'bp-tablet', 'bp-desktop');
          frame.classList.add('bp-' + name);
          if (animate) ctx = gsap.context(() => { ANIM[P.reduce ? 'reduce' : name](); }, frame);
        };
        const setW = (nw, fromDrag) => {
          w = clamp(nw, MIN, MAXW);
          frame.style.width = w + 'px';
          if (!fromDrag) { gsap.set(handle, { x: FL + w }); if (d) d.update(); }
          const px = sim(), b = which(px);
          wl.textContent = px + 'px';
          lbl.textContent = `${b[0].toUpperCase() + b.slice(1)} · ${px}px`;
          if (b !== bp) { bp = b; setBp(b, on); }
          api.read({ viewport: px + 'px', breakpoint: b, motion: P.reduce ? 'reduced' : 'full' });
        };
        const fit = () => {
          MAXW = Math.max(140, s.clientWidth - FL * 2 - 14);
          MIN = Math.min(96, MAXW * 0.45);
          ticks[0].style.left = FL + widthFor(640) + 'px';
          ticks[1].style.left = FL + widthFor(1024) + 'px';
          if (d) d.applyBounds({ minX: FL + MIN, maxX: FL + MAXW });
          setW(w || MAXW);
        };
        const glide = (px) => { if (auto) auto.kill(); const o = { w }; auto = gsap.to(o, { w: widthFor(px), duration: 0.8, ease: 'power3.inOut', onUpdate: () => setW(o.w) }); };
        d = Draggable.create(handle, {
          type: 'x', bounds: { minX: FL + MIN, maxX: FL + MAXW },
          onPress() { if (auto) auto.kill(); },
          onDrag() { setW(gsap.getProperty(handle, 'x') - FL, true); },
        })[0];
        // the device's own reduce-motion setting flips the toggle (and back) automatically
        const mm = gsap.matchMedia();
        mm.add('(prefers-reduced-motion: reduce)', () => {
          api.set('reduce', true);
          if (on) setBp(bp, true);
          return () => { api.set('reduce', false); if (on) setBp(bp, true); };
        });
        fit();
        new ResizeObserver(() => fit()).observe(s);
        return {
          start() {
            on = true;
            setW(MAXW);
            setBp(bp, true);
            const o = { w: MAXW };
            auto = gsap.to(o, { w: MIN, duration: 3.2, ease: 'sine.inOut', yoyo: true, repeat: -1, repeatDelay: 1.2, delay: 1.6, onUpdate: () => setW(o.w) });
          },
          stop() { on = false; if (auto) auto.kill(); auto = null; if (ctx) ctx.revert(); ctx = null; setW(MAXW); setBp(bp, false); },
          update(k) { if (k === 'reduce') { if (on) setBp(bp, true); api.read({ motion: P.reduce ? 'reduced' : 'full' }); } },
          act(k) {
            if (k === 'replay') { if (auto) auto.kill(); setBp(bp, true); return; }
            glide({ phone: 390, tablet: 820, desktop: 1280 }[k]);
          },
        };
      });
    },
  });
})();
