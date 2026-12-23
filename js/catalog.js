/* ─────────────────────────────────────────────────────────────
   Interactions · catalogue
   Everything the library knows *about* a card, shared by the library
   (app.js) and the playground (embed.html):
   · collections: the main library is grouped by the file a card lives in,
     the named sections keep their own titles
   · tags: what triggers it (hover, click, drag, scroll, typing, or it plays
     itself) and what it is built with (DOM & CSS, Canvas, WebGL, SVG, GSAP,
     audio), read from its description, stack and source
   · developer views: the card as JSON, the CSS rules it uses, its build
     source, an embed snippet, and a tiny syntax highlighter
   ───────────────────────────────────────────────────────────── */
(function () {
  const IX = window.IX;
  const slug = (s) => String(s).toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const pad = (n) => String(n).padStart(3, '0');

  /* main-library collections, by source file */
  const LIB = {
    '01-cards': ['Cards & feedback', 'Hover lifts and glows, and the small confirmations of an interface: checkmarks, toggles, progress, ratings and counters.'],
    '02-text': ['Text effects', 'Ways to make a word or a link react: sweeps, highlights, scrambles, retypes and pops.'],
    '03-forms': ['Forms & inputs', 'Fields that help while you type: floating labels, counters, inline validation, reveal and undo.'],
    '04-fields': ['Cursor & particles', 'Things that follow, swarm or spark around the pointer, mostly drawn on a canvas.'],
    '07-colorfield': ['Cursor & particles'],
    '05-physics-audio': ['Physics & sound', 'Pendulums, ropes and blobs on real springs, plus visuals that react to sound.'],
    '06-scroll-time-ai': ['Scroll, time & AI', 'Scroll-driven reveals, live clocks and countdowns, and the states of an AI answer.'],
    '08-motion-lab': ['Motion lab', 'Springs, velocity and FLIP: drag, throw, swipe, reorder and expand with physics that feels right.'],
    '09-santalarch': ['Editorial motion', 'Quiet reveals for reading pages: rising words, wiping underlines, masks and parallax columns.'],
    '10-enerblock': ['Site chrome & transitions', 'Preloaders, page transitions, headers, menus, cursors: the parts of a site around the content.'],
  };

  const TRIGGERS = [
    ['hover', 'Hover', /\b(hover|hovers|hovering|cursor|mouse|pointer)\b/i],
    ['click', 'Click', /\b(click|clicks|clicking|tap|taps|press|presses|pressing|toggle|toggles|pick|picks|choose|shuffle|switch|buttons?|check in)\b/i],
    ['drag', 'Drag', /\b(drag|drags|dragging|swipe|swipes|throw|throws|fling|grab)\b/i],
    ['scroll', 'Scroll', /\b(scroll|scrolls|scrolling|wheel|scrub|scrubs)\b/i],
    ['type', 'Typing', /\b(type|types|typing|keyboard|password|input)\b/i],
  ];
  const AMBIENT = ['ambient', 'Plays itself'];
  const TECHS = [
    ['dom', 'DOM & CSS'],
    ['canvas', 'Canvas'],
    ['webgl', 'WebGL & 3D'],
    ['svg', 'SVG'],
    ['gsap', 'GSAP'],
    ['audio', 'Audio'],
  ];

  function techOf(def) {
    const s = def.build.toString() + ' ' + (def.stack || '');
    const t = new Set();
    if (/webgl|three\.js/i.test(s) || /\bTHREE\b|glPass|sbGL|Three\.js/.test(s)) t.add('webgl');
    if (/IX\.canvas\(|canvas\(s|getContext\(['"]2d|Canvas 2D|Canvas\b/.test(s) && !/^\s*$/.test(s)) t.add('canvas');
    if (/<svg|createElementNS|\bSVG\b/.test(s)) t.add('svg');
    if (/gsap|GSAP|\blazy\(/.test(s)) t.add('gsap');
    if (/AudioContext|getUserMedia|\bAudio\b/.test(s)) t.add('audio');
    if (!t.has('canvas') && !t.has('webgl')) t.add('dom');
    else if (/innerHTML\s*=\s*`[\s\S]{0,400}class=/.test(s) && !t.has('webgl')) t.add('dom');
    return [...t];
  }
  // the description says how you use it; the listeners in the source fill the gaps
  const LISTEN = {
    hover: /addEventListener\(\s*['"](pointerenter|mouseenter|mouseover)/,
    click: /addEventListener\(\s*['"]click|\.onclick\s*=/,
    type: /addEventListener\(\s*['"](input|keydown|keyup)|\.oninput\s*=|<input|<textarea/,
  };
  function triggersOf(def) {
    const text = def.name + '. ' + def.desc, src = def.build.toString();
    const t = TRIGGERS.filter(([k, , re]) => re.test(text) || (LISTEN[k] && LISTEN[k].test(src))).map(([k]) => k);
    return t.length ? t : [AMBIENT[0]];
  }

  /* build the catalogue once, after every demo file has loaded */
  IX.catalog = function () {
    if (IX._cat) return IX._cat;
    const sections = IX.sections || {};
    const cols = [], byKey = {};
    const colFor = (def) => {
      let title, intro, group, tags = [];
      if (def.section) {
        const m = sections[def.section] || {};
        title = m.title || def.section; intro = m.intro || ''; tags = m.tags || []; group = 'series';
      } else {
        const f = ((def._src || '').match(/([^/]+)\.js$/) || [])[1] || '';
        const L = LIB[f] || ['Library'];
        title = L[0]; intro = L[1] || ''; group = 'library';
      }
      const key = slug(title);
      if (!byKey[key]) { byKey[key] = { key, title, intro, tags, group, items: [] }; cols.push(byKey[key]); }
      else if (!byKey[key].intro && intro) byKey[key].intro = intro;
      return byKey[key];
    };
    const items = IX.list.map((def, i) => {
      const col = colFor(def);
      const triggers = triggersOf(def), techs = techOf(def);
      const it = { i, n: i + 1, num: pad(i + 1), def, col, triggers, techs, slug: slug(def.name) };
      col.items.push(it);
      return it;
    });
    const label = {};
    TRIGGERS.forEach(([k, l]) => (label[k] = l)); label[AMBIENT[0]] = AMBIENT[1];
    TECHS.forEach(([k, l]) => (label[k] = l));
    return (IX._cat = {
      items, cols, byKey, label,
      triggers: [...TRIGGERS.map(([k, l]) => [k, l]), AMBIENT],
      techs: TECHS,
    });
  };
  IX.slug = slug;

  /* ── the card as JSON ── */
  IX.cardJSON = function (it, P) {
    const cs = (it.def.controls || []).filter((c) => c.type !== 'group');
    const params = {};
    cs.forEach((c) => { if ('value' in c) params[c.key] = P ? P[c.key] : c.value; });
    const cat = IX.catalog();
    return {
      id: it.n,
      name: it.def.name,
      slug: it.slug,
      collection: it.col.title,
      triggers: it.triggers.map((k) => cat.label[k]),
      builtWith: it.def.stack || it.techs.map((k) => cat.label[k]).join(' · '),
      file: it.def._src || null,
      params,
      controls: cs.map((c) => {
        const o = { key: c.key, type: c.type, label: c.label };
        if (c.type === 'range') Object.assign(o, { min: c.min, max: c.max, step: c.step || 1 }, c.unit ? { unit: c.unit } : {});
        if (c.type === 'choice') o.options = c.options;
        if (c.type === 'button') o.call = `act("${c.key}")`;
        return o;
      }),
    };
  };

  /* check params from edited JSON against the card's controls; returns { ok, bad } */
  IX.checkParams = function (def, params) {
    const ok = {}, bad = [];
    const cs = {};
    (def.controls || []).forEach((c) => { if ('value' in c) cs[c.key] = c; });
    Object.entries(params || {}).forEach(([k, v]) => {
      const c = cs[k];
      if (!c) { bad.push(`“${k}” is not a parameter of this card`); return; }
      if (c.type === 'range') {
        const n = Number(v);
        if (!isFinite(n)) { bad.push(`${k} needs a number`); return; }
        ok[k] = Math.min(c.max, Math.max(c.min, n));
        if (ok[k] !== n) bad.push(`${k} was kept between ${c.min} and ${c.max}`);
      } else if (c.type === 'toggle') {
        if (typeof v !== 'boolean') { bad.push(`${k} needs true or false`); return; }
        ok[k] = v;
      } else if (c.type === 'choice') {
        if (!c.options.includes(v)) { bad.push(`${k} must be one of: ${c.options.join(', ')}`); return; }
        ok[k] = v;
      } else ok[k] = String(v);
    });
    return { ok, bad };
  };

  /* ── the CSS a built card uses: rules that mention its classes, the keyframes
        they run, and the tokens they read ── */
  IX.cardCSS = function (stage) {
    const sheet = IX._cssEl && IX._cssEl.sheet;
    if (!sheet || !stage) return '';
    const cls = new Set();
    stage.querySelectorAll('[class]').forEach((el) => { const c = el.getAttribute('class'); if (typeof c === 'string') c.split(/\s+/).forEach((x) => x && cls.add(x)); });
    if (!cls.size) return '';
    const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const res = [...cls].map((c) => new RegExp('\\.' + esc(c) + '(?![\\w-])'));
    const hit = (sel) => res.some((r) => r.test(sel));
    const out = [], frames = new Set(), wantFrames = new Set();
    const fmt = (r) => {
      const body = r.style.cssText.split(/;\s*/).filter(Boolean).map((d) => '  ' + d.trim() + ';').join('\n');
      return `${r.selectorText} {\n${body}\n}`;
    };
    const walk = (rules, into) => {
      for (const r of rules) {
        if (r.type === 1 && hit(r.selectorText)) {
          into.push(fmt(r));
          const an = (r.style.animationName || '') + ',' + (r.style.animation || '');
          an.split(/[\s,]+/).forEach((w) => w && wantFrames.add(w));
        } else if (r.cssRules && r.type !== 7) {
          const inner = []; walk(r.cssRules, inner);
          if (inner.length) {
            const head = r.cssText.slice(0, r.cssText.indexOf('{')).trim();
            into.push(`${head} {\n${inner.map((x) => x.replace(/^/gm, '  ')).join('\n')}\n}`);
          }
        } else if (r.type === 7) frames.add(r);
      }
    };
    walk(sheet.cssRules, out);
    frames.forEach((r) => { if (wantFrames.has(r.name)) out.push(r.cssText.replace(/\{\s*/g, '{\n  ').replace(/\}\s*/g, '\n}\n').replace(/;\s*/g, ';\n  ').replace(/\n\s*\n/g, '\n').trim()); });
    if (!out.length) return '';
    const css = out.join('\n\n');
    const vars = [...new Set(css.match(/var\(--[\w-]+/g) || [])].map((v) => v.slice(4));
    const root = getComputedStyle(document.documentElement);
    const tokens = vars.map((v) => [v, root.getPropertyValue(v).trim()]).filter(([, val]) => val);
    return (tokens.length ? `/* tokens this card reads */\n:root {\n${tokens.map(([k, v]) => `  ${k}: ${v};`).join('\n')}\n}\n\n` : '') + css;
  };

  /* ── the card's markup, as it is in the page right now, indented ── */
  const VOID = /^(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/i;
  IX.cardHTML = function (stage) {
    if (!stage) return '';
    const out = [];
    const attrs = (el) => [...el.attributes].filter((a) => a.name !== 'inert').map((a) => {
      let v = a.value;
      if (a.name === 'd' && v.length > 80) v = v.slice(0, 77) + '…';
      if (a.name === 'style' && v.length > 120) v = v.slice(0, 117) + '…';
      return v === '' ? ` ${a.name}` : ` ${a.name}="${v.replace(/"/g, '&quot;')}"`;
    }).join('');
    let n = 0;
    const walk = (node, d) => {
      if (n > 400) return;
      const pad = '  '.repeat(d);
      for (const c of node.childNodes) {
        if (++n > 400) { out.push(pad + '<!-- … more -->'); return; }
        if (c.nodeType === 3) { const t = c.textContent.replace(/\s+/g, ' ').trim(); if (t) out.push(pad + t.replace(/</g, '&lt;')); continue; }
        if (c.nodeType !== 1) continue;
        const tag = c.tagName.toLowerCase();
        if (tag === 'canvas') { out.push(`${pad}<canvas${attrs(c).replace(/ (width|height)="\d+"/g, '')}></canvas>   <!-- drawn by the script -->`); continue; }
        if (tag === 'script' || tag === 'style') continue;
        const open = `${pad}<${tag}${attrs(c)}>`;
        if (VOID.test(tag)) { out.push(open); continue; }
        const kids = [...c.childNodes].filter((x) => x.nodeType === 1 || (x.nodeType === 3 && x.textContent.trim()));
        if (!kids.length) out.push(`${open}</${tag}>`);
        else if (kids.length === 1 && kids[0].nodeType === 3 && kids[0].textContent.length < 60) out.push(`${open}${kids[0].textContent.trim().replace(/</g, '&lt;')}</${tag}>`);
        else { out.push(open); walk(c, d + 1); out.push(`${pad}</${tag}>`); }
      }
    };
    walk(stage, 0);
    return out.join('\n');
  };

  /* ── the build function's source ── */
  IX.cardJS = function (it) {
    const def = it.def;
    const helpers = [...new Set((def.build.toString().match(/IX\.(\w+)/g) || []))].join(', ');
    const head = `// ${def._src || ''} · #${it.num} ${def.name}\n// build(stage, P, api) runs once; it returns { start, stop, update, act }.\n` +
      (helpers ? `// helpers from js/core.js: ${helpers}\n` : '') +
      `// Some cards also call helpers defined at the top of their file.\n\n`;
    return head + 'build' + def.build.toString().replace(/^build\s*/, '').replace(/^function\s*/, '');
  };

  /* ── embed snippet ── */
  IX.embedHTML = function (it, P, base) {
    const params = IX.cardJSON(it, P).params;
    const p = Object.keys(params).length ? ', ' + JSON.stringify(params, null, 2).replace(/\n/g, '\n  ') : '';
    const btns = (it.def.controls || []).filter((c) => c.type === 'button').map((c) => `ix.act('${c.key}')`);
    return `<!-- ${it.def.name} · from Interactions (#${it.num}) -->
<link rel="stylesheet" href="${base}css/embed.css">
<script src="${base}js/core.js"><\/script>
<script src="${base}${it.def._src}"><\/script>

<div id="ix" style="width: 480px; aspect-ratio: 1 / .86"></div>
<script>
  const ix = IX.mount('#ix', ${JSON.stringify(it.def.name)}${p});
  // change a parameter: ix.set('key', value)${btns.length ? `\n  // run an action: ${btns.join(' · ')}` : ''}
  // pause and resume: ix.stop() · ix.start()
<\/script>`;
  };

  /* ── tiny highlighter for json / css / js / html ── */
  const E = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  const RX = {
    json: /("(?:\\.|[^"\\])*")(\s*:)?|(-?\b\d+(?:\.\d+)?(?:e[+-]?\d+)?\b)|\b(true|false|null)\b/g,
    js: /(\/\*[\s\S]*?\*\/|\/\/[^\n]*)|(`(?:\\[\s\S]|[^`\\])*`|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*")|(\b\d+(?:\.\d+)?\b)|\b(const|let|var|function|return|if|else|for|while|do|new|this|true|false|null|undefined|typeof|of|in|break|continue|switch|case|default|class|async|await|try|catch|finally)\b/g,
    css: /(\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(-?\b\d+(?:\.\d+)?(?:px|%|s|ms|deg|em|rem|vh|vw|fr)?\b)|([\w-]+)(?=\s*:[^:{]*;)/g,
    html: /(<!--[\s\S]*?-->)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\\n])*')|(<\/?[\w-]+)|\b(const|IX|return)\b/g,
  };
  IX.hl = function (code, lang) {
    const re = RX[lang] || RX.js;
    let out = '', last = 0, m;
    re.lastIndex = 0;
    while ((m = re.exec(code))) {
      out += E(code.slice(last, m.index));
      const t = m[0];
      if (lang === 'json') {
        if (m[1]) out += `<span class="${m[2] ? 'p' : 's'}">${E(m[1])}</span>${m[2] || ''}`;
        else if (m[3]) out += `<span class="m">${E(t)}</span>`;
        else out += `<span class="k">${E(t)}</span>`;
      } else if (lang === 'css') {
        if (m[1]) out += `<span class="c">${E(t)}</span>`;
        else if (m[2]) out += `<span class="s">${E(t)}</span>`;
        else if (m[3]) out += `<span class="m">${E(t)}</span>`;
        else out += `<span class="p">${E(t)}</span>`;
      } else if (lang === 'html') {
        if (m[1]) out += `<span class="c">${E(t)}</span>`;
        else if (m[2]) out += `<span class="s">${E(t)}</span>`;
        else if (m[3]) out += `<span class="p">${E(t)}</span>`;
        else out += `<span class="k">${E(t)}</span>`;
      } else {
        if (m[1]) out += `<span class="c">${E(t)}</span>`;
        else if (m[2]) out += `<span class="s">${E(t)}</span>`;
        else if (m[3]) out += `<span class="m">${E(t)}</span>`;
        else out += `<span class="k">${E(t)}</span>`;
      }
      last = m.index + t.length;
      if (t.length === 0) re.lastIndex++;
    }
    return out + E(code.slice(last));
  };

  /* the whole library as one JSON file */
  IX.catalogueJSON = function () {
    const cat = IX.catalog();
    return {
      name: 'Interactions',
      count: cat.items.length,
      generated: new Date().toISOString().slice(0, 10),
      collections: cat.cols.map((c) => ({ key: c.key, title: c.title, count: c.items.length })),
      interactions: cat.items.map((it) => Object.assign(IX.cardJSON(it), { description: it.def.desc })),
    };
  };
})();
