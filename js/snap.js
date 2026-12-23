/* ─────────────────────────────────────────────────────────────
   Snap · turn any card's stage into a PNG
   The stage is cloned with its computed styles into an SVG
   foreignObject, canvases are swapped for images of their current
   frame, Karla is embedded, and the SVG is drawn into a canvas at 2×.
   No library, no server.
   ───────────────────────────────────────────────────────────── */
(() => {
  // WebGL clears its drawing buffer after each frame is shown, so a later
  // read would come back blank. Keep the buffer for every WebGL canvas.
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, attrs) {
    if (type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl') attrs = Object.assign({}, attrs, { preserveDrawingBuffer: true });
    return getContext.call(this, type, attrs);
  };

  const XHTML = 'http://www.w3.org/1999/xhtml', SVGNS = 'http://www.w3.org/2000/svg';
  // properties that only matter while the page is live
  const SKIP = /^(--|transition|animation|will-change|cursor|pointer-events|user-select|-webkit-user|touch-action|caret-color|content-visibility|contain-intrinsic|view-transition)/;
  const DROP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'LINK', 'META', 'IFRAME']);

  /* user-agent defaults per tag, read from a blank same-origin iframe */
  let frame = null;
  const defaults = new Map();
  function defaultsFor(el) {
    const key = el.namespaceURI + '|' + el.localName;
    if (defaults.has(key)) return defaults.get(key);
    if (!frame) {
      frame = document.createElement('iframe');
      frame.setAttribute('aria-hidden', 'true'); frame.tabIndex = -1;
      frame.style.cssText = 'position:fixed;left:-9999px;top:0;width:10px;height:10px;border:0;visibility:hidden';
      document.body.appendChild(frame);
    }
    const d = frame.contentDocument, host = el.namespaceURI === SVGNS ? d.body.appendChild(d.createElementNS(SVGNS, 'svg')) : d.body;
    const probe = host.appendChild(d.createElementNS(el.namespaceURI || XHTML, el.localName));
    const cs = frame.contentWindow.getComputedStyle(probe), out = {};
    for (let i = 0; i < cs.length; i++) out[cs[i]] = cs.getPropertyValue(cs[i]);
    (host === d.body ? probe : host).remove();
    defaults.set(key, out);
    return out;
  }

  /* fonts: Karla as base64 so the SVG image can use it */
  let fontCSS = null;
  const toB64 = (buf) => { let s = ''; const b = new Uint8Array(buf); for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); };
  async function fonts() {
    if (fontCSS !== null) return fontCSS;
    const faces = [];
    for (const r of document.styleSheets) {
      let rules; try { rules = r.cssRules; } catch (e) { continue; }
      for (const rule of rules) {
        if (!(rule instanceof CSSFontFaceRule) || !/karla/i.test(rule.style.getPropertyValue('font-family'))) continue; // the artboard face only
        const m = /url\(["']?([^"')]+)["']?\)/.exec(rule.style.getPropertyValue('src')); if (!m) continue;
        try {
          const href = new URL(m[1], r.href || location.href).href, buf = await (await fetch(href)).arrayBuffer();
          faces.push(`@font-face{font-family:${rule.style.getPropertyValue('font-family')};src:url(data:font/woff2;base64,${toB64(buf)}) format('woff2');font-weight:${rule.style.getPropertyValue('font-weight') || 'normal'};font-style:${rule.style.getPropertyValue('font-style') || 'normal'};${rule.style.getPropertyValue('unicode-range') ? 'unicode-range:' + rule.style.getPropertyValue('unicode-range') + ';' : ''}}`);
        } catch (e) { /* a missing font only changes the face */ }
      }
    }
    return (fontCSS = faces.join('\n'));
  }

  const canvasURL = (c) => { try { return c.width && c.height ? c.toDataURL('image/png') : ''; } catch (e) { return ''; } };
  function imgURL(img) {
    if (!img.currentSrc || img.currentSrc.startsWith('data:') || !img.naturalWidth) return img.currentSrc || img.src;
    try { const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext('2d').drawImage(img, 0, 0); return c.toDataURL('image/png'); } catch (e) { return img.src; }
  }

  function styleText(cs, parentCS, def, root) {
    const out = [];
    for (let i = 0; i < cs.length; i++) {
      const name = cs[i]; if (SKIP.test(name)) continue;
      let v = cs.getPropertyValue(name);
      if ((name === 'overflow-x' || name === 'overflow-y' || name === 'overflow') && (v === 'auto' || v === 'scroll')) v = 'hidden';
      // write a value when it differs from the default, or when the parent's differs (so inheritance cannot leak in)
      if (root || v !== def[name] || (parentCS && parentCS.getPropertyValue(name) !== v)) out.push(`${name}:${v}`);
    }
    return out.join(';');
  }

  function clone(src, parentCS, ctx, root) {
    if (src.nodeType === 3) return document.createTextNode(src.data);
    if (src.nodeType !== 1 || DROP.has(src.tagName.toUpperCase())) return null;
    const cs = getComputedStyle(src);
    if (cs.display === 'none') return null;
    let el;
    if (src.localName === 'canvas') {
      el = document.createElementNS(XHTML, 'img');
      const u = canvasURL(src); if (u) el.setAttribute('src', u);
    } else if (src.localName === 'video') {
      el = document.createElementNS(XHTML, 'img');
      try { const c = document.createElement('canvas'); c.width = src.videoWidth; c.height = src.videoHeight; c.getContext('2d').drawImage(src, 0, 0); el.setAttribute('src', c.toDataURL()); } catch (e) { /* skip the frame */ }
    } else {
      el = src.cloneNode(false);
      el.removeAttribute('id'); el.removeAttribute('inert');
      if (src.localName === 'img') { el.setAttribute('src', imgURL(src)); el.removeAttribute('srcset'); el.removeAttribute('loading'); }
      if (src.localName === 'input') { el.setAttribute('value', src.value); if (src.checked) el.setAttribute('checked', ''); else el.removeAttribute('checked'); }
      if (src.localName === 'textarea') el.textContent = src.value;
    }
    el.setAttribute('style', styleText(cs, parentCS, defaultsFor(src), root));
    // ::before / ::after become generated rules
    for (const p of ['::before', '::after']) {
      const ps = getComputedStyle(src, p), content = ps.getPropertyValue('content');
      if (!content || content === 'none' || content === 'normal') continue;
      const cls = 'snp' + ctx.n++, decl = [];
      for (let i = 0; i < ps.length; i++) if (!SKIP.test(ps[i])) decl.push(`${ps[i]}:${ps.getPropertyValue(ps[i])}`);
      ctx.rules.push(`.${cls}${p}{${decl.join(';')}}`);
      el.setAttribute('class', ((el.getAttribute('class') || '') + ' ' + cls).trim());
    }
    if (src.localName !== 'canvas' && src.localName !== 'video' && src.localName !== 'textarea') {
      for (const ch of src.childNodes) { const c = clone(ch, cs, ctx, false); if (c) el.appendChild(c); }
      // a scrolled box: shift its children by the scroll offset
      if (src.scrollTop || src.scrollLeft) {
        for (const ch of el.children) {
          const t = ch.style.getPropertyValue('translate'), m = /(-?[\d.]+)px(?:\s+(-?[\d.]+)px)?/.exec(t || '');
          const x = (m ? +m[1] : 0) - src.scrollLeft, y = (m && m[2] ? +m[2] : 0) - src.scrollTop;
          ch.style.setProperty('translate', `${x}px ${y}px`);
        }
      }
    }
    return el;
  }

  // the flat colour behind a stage: the first ancestor with a solid background
  function backdrop(el) {
    for (let e = el; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; if (c && c !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(c)) return c; }
    return '#ffffff';
  }

  /**
   * IX.snap(stage, { transparent, scale }) → Promise<Blob> (PNG)
   * transparent: drop the stage's own background (the grid lines and paper)
   * key: also remove a light paper the card paints itself (default true)
   */
  async function snap(stage, opt = {}) {
    const scale = opt.scale || 2, r = stage.getBoundingClientRect(), w = Math.round(r.width), h = Math.round(r.height);
    const ctx = { n: 0, rules: [] };
    const root = clone(stage, null, ctx, true);
    root.style.setProperty('margin', '0'); root.style.setProperty('box-shadow', 'none'); root.style.setProperty('border', '0');
    root.style.setProperty('position', 'relative'); root.style.setProperty('left', '0'); root.style.setProperty('top', '0');
    root.style.setProperty('width', w + 'px'); root.style.setProperty('height', h + 'px');
    if (opt.transparent) { root.style.setProperty('background', 'transparent'); }
    else {
      const img = getComputedStyle(stage).backgroundImage, sz = getComputedStyle(stage).backgroundSize;
      root.style.setProperty('background-color', backdrop(stage)); // the stage paints its own paper
      if (img && img !== 'none') { root.style.setProperty('background-image', img); root.style.setProperty('background-size', sz); }
    }
    const wrap = document.createElementNS(XHTML, 'div');
    wrap.setAttribute('style', `width:${w}px;height:${h}px;margin:0;padding:0;overflow:hidden`);
    const st = document.createElementNS(XHTML, 'style');
    st.textContent = (await fonts()) + '\n' + ctx.rules.join('\n') + '\n*,*::before,*::after{animation:none!important;transition:none!important}';
    wrap.appendChild(st); wrap.appendChild(root);
    const svg = `<svg xmlns="${SVGNS}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><foreignObject x="0" y="0" width="${w}" height="${h}">${new XMLSerializer().serializeToString(wrap)}</foreignObject></svg>`;
    const im = new Image();
    im.decoding = 'sync';
    im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    await im.decode();
    const c = document.createElement('canvas'); c.width = w * scale; c.height = h * scale;
    const g = c.getContext('2d');
    g.drawImage(im, 0, 0, c.width, c.height);
    // Safari loads images inside foreignObject late: a second pass after a beat
    if (/^((?!chrome|android).)*safari/i.test(navigator.userAgent)) { await new Promise((res) => setTimeout(res, 120)); g.clearRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height); }
    if (opt.transparent && opt.key !== false) keyOut(g, c.width, c.height);
    const blob = await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('PNG encode failed'))), 'image/png'));
    blob.w = c.width; blob.h = c.height;
    return blob;
  }

  /* Some cards paint their own paper (a canvas cleared to the card colour, or a
     full-size slide). When the border is such a light, neutral paper, remove that
     colour everywhere, then un-blend the pixels along its edges (colour-to-alpha)
     so text and shapes keep their anti-aliasing. Dark or coloured scenes are
     artwork and stay as they are. */
  function keyOut(g, W, H) {
    const im = g.getImageData(0, 0, W, H), d = im.data;
    // sample a ring just inside the edge (a grid line can sit right on it)
    const step = Math.max(1, Math.floor(Math.min(W, H) / 300)), ins = Math.min(3, W >> 3, H >> 3), ring = [];
    for (let x = 0; x < W; x += step) ring.push((ins * W + x) * 4, ((H - 1 - ins) * W + x) * 4);
    for (let y = 0; y < H; y += step) ring.push((y * W + ins) * 4, (y * W + W - 1 - ins) * 4);
    const solid = ring.filter((i) => d[i + 3] >= 250);
    if (solid.length < ring.length * 0.6) return; // the border is already mostly see-through
    const key = (i) => (d[i] >> 2) << 12 | (d[i + 1] >> 2) << 6 | (d[i + 2] >> 2);
    const counts = new Map(); solid.forEach((i) => counts.set(key(i), (counts.get(key(i)) || 0) + 1));
    // the paper is the brightest colour that covers a fair share of the border
    let bk = -1, bl = -1;
    counts.forEach((v, k) => { if (v < solid.length * 0.12) return; const l = (k >> 12) + ((k >> 6) & 63) + (k & 63); if (l > bl) { bl = l; bk = k; } });
    if (bk < 0) return;
    let br = 0, bg = 0, bb = 0, n = 0;
    solid.forEach((i) => { if (key(i) === bk) { br += d[i]; bg += d[i + 1]; bb += d[i + 2]; n++; } });
    br /= n; bg /= n; bb /= n;
    const dist = (i) => Math.max(Math.abs(d[i] - br), Math.abs(d[i + 1] - bg), Math.abs(d[i + 2] - bb));
    const cover = solid.filter((i) => dist(i) <= 40).length / solid.length;
    const lum = (0.2126 * br + 0.7152 * bg + 0.0722 * bb) / 255, chroma = Math.max(br, bg, bb) - Math.min(br, bg, bb);
    // only a light, near-neutral paper that wraps the picture; scenes (night, water, colour fields) stay
    if (cover < 0.6 || lum < 0.88 || chroma > 16) return;
    // 1 · paper, its grid lines and faint shadows go, wherever they are (inside letters too)
    const HARD = 34, gone = new Uint8Array(W * H);
    for (let p = 0, i = 0; p < W * H; p++, i += 4) if (d[i + 3] === 0 || dist(i) <= HARD) { gone[p] = 1; d[i + 3] = 0; }
    // 2 · pixels that touch the removed paper were blended with it: un-blend them (colour-to-alpha)
    const bgc = [br, bg, bb], R = 2;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const p = y * W + x; if (gone[p]) continue;
      let edge = false;
      for (let dy = -R; dy <= R && !edge; dy++) { const yy = y + dy; if (yy < 0 || yy >= H) continue; for (let dx = -R; dx <= R; dx++) { const xx = x + dx; if (xx >= 0 && xx < W && gone[yy * W + xx]) { edge = true; break; } } }
      if (!edge) continue;
      const i = p * 4; let a = 0;
      for (let k = 0; k < 3; k++) { const c = d[i + k], b = bgc[k]; const ak = c > b ? (c - b) / (255 - b || 1) : c < b ? (b - c) / (b || 1) : 0; if (ak > a) a = ak; }
      a = Math.min(1, a);
      if (a < 0.02) { d[i + 3] = 0; continue; }
      for (let k = 0; k < 3; k++) d[i + k] = Math.round(clamp255((d[i + k] - bgc[k]) / a + bgc[k]));
      d[i + 3] = Math.round(a * d[i + 3]);
    }
    g.putImageData(im, 0, 0);
  }
  const clamp255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);

  window.IX = window.IX || {};
  IX.snap = snap;
})();
