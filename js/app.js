/* ─────────────────────────────────────────────────────────────
   Interactions · app
   Builds the index, the canvas grid, the right panel and search.
   Only one interaction plays at a time; nothing runs before play.
   ───────────────────────────────────────────────────────────── */
(function () {
  const { list, icon } = IX;
  const sections = IX.sections || {};
  const $ = (s, r = document) => r.querySelector(s);
  const pad = (i) => String(i + 1).padStart(3, '0');
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // demo styles
  const st = document.createElement('style');
  st.textContent = IX._css.join('\n');
  document.head.appendChild(st);

  const grid = $('#grid'), listEl = $('#list'), right = $('#right'), canvasEl = $('#canvas'), rpBody = $('#rpBody'), rpCount = $('#rpCount');
  $('#count').textContent = list.length;

  let selected = -1, playing = -1;

  /* ── model ── */
  const items = list.map((def, i) => {
    const P = {};
    (def.controls || []).forEach((c) => { if ('value' in c) P[c.key] = c.value; });
    return { def, i, P, sec: def.section || '', inst: null, built: false, reads: null, cell: null, stage: null, li: null };
  });

  /* ── left index ── */
  // a named section (e.g. "xyz") gets its own header row; everything else stays one flat list
  const secCount = (sec) => items.filter((x) => x.sec === sec).length;
  const secTitle = (sec) => (sections[sec] && sections[sec].title) || sec;
  let prevSec = '';
  listEl.innerHTML = items.map((it) => {
    const head = it.sec && it.sec !== prevSec ? `<li class="list-sec" data-sec="${esc(it.sec)}"><span class="nm">${esc(secTitle(it.sec))}</span><span class="c">${secCount(it.sec)}</span></li>` : '';
    prevSec = it.sec;
    return head + `<li><button class="li" data-i="${it.i}"><span class="n">${pad(it.i)}</span><span>${esc(it.def.name)}</span><span class="d"></span></button></li>`;
  }).join('');
  items.forEach((it) => (it.li = listEl.querySelector(`.li[data-i="${it.i}"]`)));
  listEl.addEventListener('click', (e) => { const b = e.target.closest('.li'); if (b) select(+b.dataset.i, true); });

  /* ── canvas cells ── */
  const secHead = (sec) => {
    const m = sections[sec] || {};
    return `<section class="sec-head" data-sec="${esc(sec)}">
      <span class="lbl">Section · ${secCount(sec)} builds</span>
      <h2>${esc(secTitle(sec))}</h2>
      ${m.intro ? `<p>${esc(m.intro)}</p>` : ''}
      ${(m.tags || []).length ? `<div class="tags">${m.tags.map((t) => `<span>${esc(t)}</span>`).join('')}</div>` : ''}
    </section>`;
  };
  prevSec = '';
  grid.innerHTML = items.map((it) => {
    const head = it.sec && it.sec !== prevSec ? secHead(it.sec) : '';
    prevSec = it.sec;
    return head + `
    <article class="cell" id="ix-${pad(it.i)}" data-i="${it.i}">
      <header class="cell-h"><span class="n">${pad(it.i)}</span><h3>${esc(it.def.name)}</h3></header>
      <div class="sw"><div class="stage" inert></div><div class="cover" aria-hidden="true"></div></div>
      <footer class="cell-f"><p>${esc(it.def.desc)}</p><button class="png" title="Copy as PNG (shift-click to download)" aria-label="Copy ${esc(it.def.name)} as PNG">${icon('copy', 15)}</button><button class="play" aria-label="Play ${esc(it.def.name)}">${icon('play', 16)}</button></footer>
    </article>`;
  }).join('');
  items.forEach((it) => { it.cell = grid.querySelector('#ix-' + pad(it.i)); it.stage = $('.stage', it.cell); });

  grid.addEventListener('click', (e) => {
    const cell = e.target.closest('.cell'); if (!cell) return;
    const i = +cell.dataset.i;
    if (e.target.closest('.play')) { toggle(i); return; }
    const pb = e.target.closest('.png');
    if (pb) { copyPng(i, pb, e.shiftKey); return; }
    if (i !== selected) select(i, false);
  });

  /* lazy build: create each demo when it comes near the viewport */
  const build = (it) => {
    if (it.built) return;
    it.built = true;
    const api = {
      read(o) { it.reads = Object.assign(it.reads || {}, o); if (selected === it.i) paintReads(it); },
      set(k, v) { it.P[k] = v; if (selected === it.i) syncControl(k, v); },
    };
    try { it.inst = it.def.build(it.stage, it.P, api) || {}; }
    catch (err) { console.error(it.def.name, err); it.stage.innerHTML = '<p style="color:var(--muted);font-size:13px">Could not load this demo.</p>'; it.inst = {}; }
  };
  const io = new IntersectionObserver((ents) => ents.forEach((e) => { if (e.isIntersecting) { build(items[+e.target.dataset.i]); io.unobserve(e.target); } }), { root: canvasEl, rootMargin: '600px 0px' });
  items.forEach((it) => io.observe(it.cell));

  /* columns: 4 when there is room, otherwise 3 (2 / 1 only on small screens) */
  const fitCols = () => {
    const w = canvasEl.clientWidth;
    const cols = w >= 1180 ? 4 : w >= 640 ? 3 : w >= 420 ? 2 : 1;
    document.documentElement.style.setProperty('--cols', cols);
  };
  new ResizeObserver(fitCols).observe(canvasEl);
  fitCols();

  /* ── play / stop ── */
  function setPlayUI(it, on) {
    it.cell.classList.toggle('is-playing', on);
    it.stage.inert = !on;
    it.li.classList.toggle('on', on);
    const b = $('.play', it.cell);
    b.innerHTML = icon(on ? 'pause' : 'play', 16);
    b.setAttribute('aria-label', (on ? 'Stop ' : 'Play ') + it.def.name);
    if (selected === it.i) paintPlayBtn(it);
  }
  function play(i) {
    if (playing === i) return;
    if (playing > -1) stop(playing);
    const it = items[i];
    build(it);
    playing = i;
    it.started = true;
    setPlayUI(it, true);
    try { it.inst.start && it.inst.start(); } catch (e) { console.error(e); }
    if (selected !== i) select(i, false);
  }
  function stop(i) {
    const it = items[i];
    try { it.inst && it.inst.stop && it.inst.stop(); } catch (e) { console.error(e); }
    setPlayUI(it, false);
    if (playing === i) playing = -1;
  }
  const toggle = (i) => (playing === i ? stop(i) : play(i));

  /* ── copy as PNG ──
     Cards 001–146 come out on a transparent background; from 147 on the
     card keeps its paper and grid. Clipboard first, a download otherwise. */
  const TRANSPARENT_UPTO = 146;
  const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  let toastEl = null, toastT = 0;
  function toast(msg) {
    if (!toastEl) { toastEl = document.createElement('div'); toastEl.className = 'ix-toast'; toastEl.setAttribute('role', 'status'); document.body.appendChild(toastEl); }
    toastEl.textContent = msg; toastEl.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('on'), 2400);
  }
  function save(blob, name) {
    const a = document.createElement('a'), u = URL.createObjectURL(blob);
    a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 4000);
  }
  async function copyPng(i, btn, forceSave) {
    const it = items[i];
    if (btn.classList.contains('busy')) return;
    build(it);
    const transparent = it.i + 1 <= TRANSPARENT_UPTO, name = `${pad(it.i)}-${slug(it.def.name)}.png`;
    const html = btn.innerHTML;
    btn.classList.add('busy');
    // a card that has never run may have an empty stage: run it for a moment first
    const make = (async () => {
      if (!it.started) { play(i); await new Promise((r) => setTimeout(r, 700)); }
      await frame();
      // a card may redraw itself without its paper for a transparent export (inst.snapClear returns an undo)
      const undo = transparent && it.inst && it.inst.snapClear ? it.inst.snapClear() : null;
      try { return await IX.snap(it.stage, { transparent, key: !undo }); } finally { if (undo) undo(); }
    })();
    const size = (b) => `${b.w} × ${b.h}${transparent ? ' · transparent' : ''}`;
    let how = 'Copied';
    try {
      const canClip = !forceSave && window.isSecureContext && navigator.clipboard && navigator.clipboard.write && window.ClipboardItem;
      if (canClip) {
        try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': make })]); }
        catch (err) {
          // older clipboards want a finished blob instead of a promise
          try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': await make })]); }
          catch (err2) { save(await make, name); how = 'Saved'; }
        }
      } else { save(await make, name); how = 'Saved'; }
      const b = await make;
      toast(`${how} ${pad(it.i)} ${it.def.name} as PNG · ${size(b)}`);
      btn.classList.add('done');
      if (btn.classList.contains('png')) btn.innerHTML = icon('check', 15);
    } catch (e) {
      console.error(e);
      toast(`Could not copy ${it.def.name}`);
    }
    btn.classList.remove('busy');
    setTimeout(() => { btn.classList.remove('done'); if (btn.classList.contains('png')) btn.innerHTML = html; }, 1600);
  }

  /* ── selection + right panel ── */
  function select(i, scroll) {
    if (selected > -1) { items[selected].cell.classList.remove('is-sel'); items[selected].li.classList.remove('sel'); }
    selected = i;
    const it = items[i];
    build(it);
    it.cell.classList.add('is-sel');
    it.li.classList.add('sel');
    // scroll only the index list (scrollIntoView would also shift the clipped panel)
    const pb = listEl.closest('.panel-body'), li = it.li.parentElement, head = it.sec ? 80 : 40;
    if (li.offsetTop - head < pb.scrollTop) pb.scrollTop = li.offsetTop - head;
    else if (li.offsetTop + li.offsetHeight > pb.scrollTop + pb.clientHeight) pb.scrollTop = li.offsetTop + li.offsetHeight - pb.clientHeight;
    if (scroll) it.cell.scrollIntoView({ block: 'center', behavior: 'smooth' });
    renderPanel(it);
    right.classList.add('show');
    requestAnimationFrame(() => fitDrawer(it, true));
  }

  // phones: the right panel is a bottom drawer. Give it the room under the selected card's demo
  // (it repeats the card's caption and play button, so it may cover that row) and lift the card
  // so the whole demo sits above it.
  const appEl = right.parentElement;
  function fitDrawer(it, lift) {
    if (window.innerWidth > 860 || !it) return;
    const navH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-h')) || 56;
    const cell = it.cell.getBoundingClientRect(), stage = $('.stage', it.cell).getBoundingClientRect();
    const H = window.innerHeight, top = navH + 6; // where the card's top lands after the lift
    const h = Math.round(Math.min(H * 0.5, Math.max(150, H - (top + stage.bottom - cell.top) - 2)));
    appEl.style.setProperty('--drawer-h', h + 'px');
    if (lift && (cell.top < navH || stage.bottom > H - h - 2)) canvasEl.scrollBy({ top: cell.top - top, behavior: 'smooth' });
  }
  addEventListener('resize', () => { if (selected > -1 && right.classList.contains('show')) fitDrawer(items[selected], false); });

  const thoughtOpen = () => { try { return localStorage.getItem('ix-thought') !== '0'; } catch (e) { return true; } };
  function renderPanel(it) {
    const d = it.def, cs = d.controls || [];
    rpCount.textContent = `${pad(it.i)} / ${pad(items.length - 1)}`;
    rpBody.innerHTML = `
      <div class="rp-head">
        <div class="n">${pad(it.i)}</div>
        <h2>${esc(d.name)}</h2>
        <p>${esc(d.desc)}</p>
        <div class="rp-acts"><button class="rp-play"></button><button class="rp-png" title="Shift-click to download">${icon('copy', 14)}Copy PNG</button></div>
      </div>
      ${d.thought ? `<section class="rp-sec rp-thought${thoughtOpen() ? '' : ' shut'}"><h4><button class="rp-tg" aria-expanded="${thoughtOpen()}" aria-controls="rp-tb">Thought<span class="rp-tg-n">${d.thought.length}</span>${IX.icon('chev', 14)}</button></h4><div class="rp-tb" id="rp-tb"><div><ol>${d.thought.map(([k, v], j) => `<li><span class="n">${String(j + 1).padStart(2, '0')}</span><div><b>${esc(k)}</b><p>${esc(v)}</p></div></li>`).join('')}</ol>${d.stack ? `<p class="rp-stack"><span>Built with</span>${esc(d.stack)}</p>` : ''}</div></div></section>` : ''}
      <section class="rp-sec"><h4>Controls</h4>${cs.length ? cs.map(ctlHTML).join('') : '<p class="rp-none">This interaction has no extra controls.</p>'}</section>
      <section class="rp-sec rp-read" hidden><h4>Live values</h4><dl></dl></section>`;
    paintPlayBtn(it);
    $('.rp-play', right).onclick = () => toggle(it.i);
    $('.rp-png', right).onclick = (e) => copyPng(it.i, e.currentTarget, e.shiftKey);
    // Thought collapses; the choice is remembered across cards and visits
    const tg = $('.rp-tg', right);
    if (tg) tg.onclick = () => {
      const open = tg.getAttribute('aria-expanded') !== 'true';
      tg.setAttribute('aria-expanded', open); tg.closest('.rp-thought').classList.toggle('shut', !open);
      try { localStorage.setItem('ix-thought', open ? '1' : '0'); } catch (e) {}
    };
    // wire controls
    cs.forEach((c) => {
      const root = right.querySelector(`[data-k="${c.key}"]`);
      if (!root) return;
      if (c.type === 'range') {
        const inp = $('input', root), out = $('output', root);
        inp.value = it.P[c.key];
        inp.oninput = () => { const v = +inp.value; it.P[c.key] = v; out.textContent = fmt(c, v); it.inst && it.inst.update && it.inst.update(c.key, v); };
      } else if (c.type === 'choice') {
        root.querySelectorAll('.seg button').forEach((b) => (b.onclick = () => {
          root.querySelectorAll('.seg button').forEach((x) => x.classList.toggle('on', x === b));
          it.P[c.key] = b.dataset.v; it.inst && it.inst.update && it.inst.update(c.key, b.dataset.v);
        }));
      } else if (c.type === 'toggle') {
        const b = $('.tgl', root);
        b.onclick = () => { const v = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', v); it.P[c.key] = v; it.inst && it.inst.update && it.inst.update(c.key, v); };
      } else if (c.type === 'text') {
        const inp = $('input', root);
        inp.oninput = () => { it.P[c.key] = inp.value; it.inst && it.inst.update && it.inst.update(c.key, inp.value); };
      }
    });
    right.querySelectorAll('.btn[data-act]').forEach((b) => (b.onclick = () => { if (playing !== it.i) play(it.i); it.inst && it.inst.act && it.inst.act(b.dataset.act); }));
    if (it.reads) paintReads(it);
  }

  const fmt = (c, v) => {
    const dec = c.step && c.step < 1 ? (String(c.step).split('.')[1] || '').length : 0;
    return Number(v).toFixed(dec) + (c.unit ? (c.unit === '×' || c.unit === 's' ? c.unit : ' ' + c.unit) : '');
  };

  function ctlHTML(c) {
    const it = items[selected], v = it.P[c.key];
    // property-panel helpers: a group header, and an optional one-line hint under any control
    if (c.type === 'group') return `<div class="ctl-g">${esc(c.label)}${c.hint ? `<span>${esc(c.hint)}</span>` : ''}</div>`;
    const hint = c.hint ? `<p class="ctl-h">${esc(c.hint)}</p>` : '';
    if (c.type === 'range') return `<div class="ctl" data-k="${c.key}"><div class="ctl-l"><label>${esc(c.label)}</label><output>${fmt(c, v)}</output></div><input type="range" min="${c.min}" max="${c.max}" step="${c.step || 1}" aria-label="${esc(c.label)}">${hint}</div>`;
    if (c.type === 'choice') return `<div class="ctl" data-k="${c.key}"><div class="ctl-l"><label>${esc(c.label)}</label></div><div class="seg" role="radiogroup">${c.options.map((o) => `<button data-v="${esc(o)}" class="${o === v ? 'on' : ''}">${esc(o)}</button>`).join('')}</div>${hint}</div>`;
    if (c.type === 'toggle') return `<div class="ctl" data-k="${c.key}"><button class="tgl" role="switch" aria-checked="${!!v}">${esc(c.label)}<i></i></button>${hint}</div>`;
    if (c.type === 'text') return `<div class="ctl" data-k="${c.key}"><div class="ctl-l"><label>${esc(c.label)}</label></div><input class="ctl-text" type="text" value="${esc(v)}" aria-label="${esc(c.label)}"></div>`;
    if (c.type === 'button') return `<button class="btn" data-act="${c.key}" style="margin:0 6px 6px 0">${esc(c.label)}</button>`;
    return '';
  }

  function syncControl(k, v) {
    const it = items[selected], c = (it.def.controls || []).find((x) => x.key === k);
    const root = right.querySelector(`[data-k="${k}"]`);
    if (!c || !root) return;
    if (c.type === 'range') { $('input', root).value = v; $('output', root).textContent = fmt(c, v); }
    if (c.type === 'choice') root.querySelectorAll('.seg button').forEach((b) => b.classList.toggle('on', b.dataset.v === String(v)));
    if (c.type === 'toggle') { const b = $('.tgl', root); if (b) b.setAttribute('aria-checked', String(!!v)); }
  }

  function paintPlayBtn(it) {
    const b = $('.rp-play', right); if (!b) return;
    const on = playing === it.i;
    b.classList.toggle('on', on);
    b.innerHTML = `${icon(on ? 'pause' : 'play', 14)}${on ? 'Stop' : 'Play'}`;
  }

  let readRaf = 0;
  function paintReads() {
    if (readRaf) return;
    // one repaint per frame, always for whichever card is selected when it runs
    readRaf = requestAnimationFrame(() => {
      readRaf = 0;
      const it = items[selected], sec = $('.rp-read', right);
      if (!it || !it.reads || !sec) return;
      sec.hidden = false;
      $('dl', sec).innerHTML = Object.entries(it.reads).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('');
    });
  }

  // small screens: the right panel is a bottom drawer; tap its header to tuck it away
  right.addEventListener('click', (e) => { if (e.target.closest('.panel-head') && window.innerWidth <= 860) right.classList.remove('show'); });

  rpBody.innerHTML = `<p class="rp-empty">Select an interaction from the index or the canvas. Its details and any extra controls show up here.</p>`;

  /* ── search: opens inside the nav bar and filters the cards ── */
  const navSearch = $('#navSearch'), input = $('#searchInput'), openBtn = $('#searchOpen'), clearBtn = $('#searchClear');
  const countEl = $('#count'), emptyEl = $('#empty');
  let isOpen = false;

  const lev = (a, b) => {
    if (Math.abs(a.length - b.length) > 2) return 9;
    const m = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) m[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return m[a.length][b.length];
  };
  const words = (s) => s.toLowerCase().match(/[a-z0-9]+/g) || [];
  const index = items.map((it) => ({ it, nw: words(it.def.name), dw: words(it.def.desc), sw: words((it.sec ? secTitle(it.sec) : '') + ' ' + (it.def.stack || '')), num: pad(it.i) }));

  // typo-tolerant match of one token against a word list
  const tokMatch = (t, ws) => ws.some((w) => {
    if (w.startsWith(t)) return true;
    if (t.length >= 3 && w.includes(t)) return true;
    if (t.length >= 3) { const lim = t.length >= 6 ? 2 : 1; return lev(t, w) <= lim || lev(t, w.slice(0, t.length)) <= lim; }
    return false;
  });

  function filter(q) {
    const toks = words(q);
    let shown = 0;
    index.forEach((e) => {
      const ok = !toks.length || toks.every((t) => (/^\d+$/.test(t) && e.num.endsWith(t.padStart(3, '0'))) || tokMatch(t, e.nw) || tokMatch(t, e.dw) || tokMatch(t, e.sw));
      e.it.cell.hidden = !ok;
      e.it.li.parentElement.hidden = !ok;
      if (ok) shown++;
      else if (playing === e.it.i) stop(e.it.i);
    });
    document.querySelectorAll('.list-sec, .sec-head').forEach((h) => { h.hidden = !items.some((x) => x.sec === h.dataset.sec && !x.cell.hidden); });
    countEl.textContent = toks.length ? `${shown} / ${items.length}` : items.length;
    emptyEl.hidden = shown > 0;
    emptyEl.textContent = shown ? '' : `No interactions match “${q.trim()}”.`;
    canvasEl.scrollTop = 0;
  }

  function openSearch() {
    if (isOpen) { input.focus(); return; }
    isOpen = true;
    navSearch.classList.add('open');
    openBtn.setAttribute('aria-expanded', 'true');
    // elastic: the field wipes open from the icon and the text springs into place
    const keys = IX.springKeys(0, 1, { k: 240, c: 16, frames: 48 });
    navSearch.animate(keys.map((q) => ({ clipPath: `inset(0 0 0 ${Math.max(0, (1 - q) * 100)}%)` })), { duration: 800, easing: 'linear' });
    input.animate(keys.map((q) => ({ transform: `translateX(${(1 - q) * 60}px)` })), { duration: 800, easing: 'linear' });
    setTimeout(() => input.focus(), 20);
  }
  function closeSearch() {
    if (!isOpen) return;
    isOpen = false;
    openBtn.setAttribute('aria-expanded', 'false');
    const a = navSearch.animate([{ clipPath: 'inset(0 0 0 0)' }, { clipPath: 'inset(0 0 0 100%)' }], { duration: 260, easing: 'cubic-bezier(.6,0,.8,.4)' });
    a.onfinish = () => navSearch.classList.remove('open');
    input.value = '';
    filter('');
    openBtn.focus();
  }

  openBtn.onclick = () => (isOpen ? closeSearch() : openSearch());
  clearBtn.onclick = closeSearch;
  input.addEventListener('input', () => filter(input.value));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeSearch();
    if (e.key === 'Enter') { const first = items.find((it) => !it.cell.hidden); if (first) select(first.i, true); }
  });
  document.addEventListener('keydown', (e) => {
    const typing = /INPUT|TEXTAREA/.test(document.activeElement.tagName);
    if (!typing && (e.key === '/' || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k'))) { e.preventDefault(); openSearch(); }
  });

  /* ── collapsible side panels ── */
  const app = $('.app');
  const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
  ['left', 'right'].forEach((side) => {
    const cls = side + '-closed';
    if (store.get('ix-' + cls) === '1') app.classList.add(cls);
    document.querySelectorAll(`[data-collapse="${side}"]`).forEach((b) => (b.onclick = (e) => {
      e.stopPropagation();
      const closed = app.classList.toggle(cls);
      store.set('ix-' + cls, closed ? '1' : '0');
      syncCollapse();
    }));
  });
  function syncCollapse() {
    ['left', 'right'].forEach((side) => {
      const closed = app.classList.contains(side + '-closed');
      document.body.classList.toggle(side + '-closed', closed);
      document.querySelectorAll(`[data-collapse="${side}"]`).forEach((b) => b.setAttribute('aria-expanded', String(!closed)));
    });
  }
  syncCollapse();
})();
