/* ─────────────────────────────────────────────────────────────
   Interactions · app
   Builds the browse tree, the filter bar, the card grid, the right panel
   (controls, live values, developer views) and search.
   Only one interaction plays at a time; nothing runs before play.

   Finding things:
   · collections (left tree, or the select on phones)
   · filters: what triggers it × what it is built with × saved
   · search in the nav suggests as you type; Enter opens the top match
   · links: #181-letter-vortex opens a card, #c-glyph-works a collection,
     #saved, #random, #catalogue, #intro
   · keys: / search · j k next/previous · p play · s save · r random
   ───────────────────────────────────────────────────────────── */
(function () {
  const { icon } = IX;
  const cat = IX.catalog();
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
  IX.injectCSS();

  const grid = $('#grid'), tree = $('#tree'), right = $('#right'), canvasEl = $('#canvas'), rpBody = $('#rpBody'), rpCount = $('#rpCount');
  const chipsEl = $('#fbar'), fcount = $('#fcount'), colSelect = $('#colSelect'), sortSel = $('#sortSel'), emptyEl = $('#empty');
  const total = cat.items.length;
  $('#count').textContent = total;
  $$('[data-n]').forEach((e) => (e.textContent = total));
  $$('[data-cols]').forEach((e) => (e.textContent = cat.cols.length));
  $('#footCount').textContent = `${total} interactions · updated monthly`;
  $('#searchInput').placeholder = `Search ${total} interactions, tags, collections`;

  let selected = -1, playing = -1;

  /* ── model ── */
  const items = cat.items.map((c) => {
    const P = {};
    (c.def.controls || []).forEach((x) => { if ('value' in x) P[x.key] = x.value; });
    return Object.assign(c, { P, inst: null, built: false, reads: null, cell: null, stage: null, li: null });
  });

  // saved cards are remembered by name, so renumbering never loses them
  const saved = new Set(JSON.parse(store.get('ix-saved') || '[]'));
  const isSaved = (it) => saved.has(it.def.name);
  function toggleSave(i) {
    const it = items[i];
    if (isSaved(it)) saved.delete(it.def.name); else saved.add(it.def.name);
    store.set('ix-saved', JSON.stringify([...saved]));
    const on = isSaved(it);
    $$(`#ix-${it.num} .save, .rp-save`).forEach((b) => { if (b.closest('#right') && selected !== i) return; b.setAttribute('aria-pressed', on); });
    toast(on ? `Saved ${it.def.name}` : `Removed ${it.def.name} from saved`);
    renderTreeCounts();
    if (state.saved) apply();
  }

  /* ── filter state ── */
  const state = { col: 'all', trig: new Set(), tech: new Set(), saved: false, q: '', sort: 'num' };

  /* ── left: browse tree ── */
  const chev = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
  const heart = (n = 16) => `<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>`;
  const colRow = (key, title, count, withItems) => `
    <div class="col" data-col="${key}">
      <button class="col-b" data-col="${key}"><span class="tw" data-tw="${key}" ${withItems ? '' : 'style="visibility:hidden"'}>${chev}</span><span>${esc(title)}</span><span class="c" data-c="${key}">${count}</span></button>
      ${withItems ? `<div class="col-items"></div>` : ''}
    </div>`;
  const group = (g) => cat.cols.filter((c) => c.group === g);
  tree.innerHTML =
    colRow('all', 'All interactions', total, false) +
    colRow('saved', 'Saved', saved.size, true) +
    `<p class="tree-g lbl">Library</p>` + group('library').map((c) => colRow(c.key, c.title, c.items.length, true)).join('') +
    `<p class="tree-g lbl">Series &amp; studies</p>` + group('series').map((c) => colRow(c.key, c.title, c.items.length, true)).join('');
  const liHTML = (it) => `<button class="li" data-i="${it.i}"><span class="n">${it.num}</span><span>${esc(it.def.name)}</span><span class="d"></span></button>`;
  cat.cols.forEach((c) => { $(`.col[data-col="${c.key}"] .col-items`, tree).innerHTML = c.items.map(liHTML).join(''); });
  items.forEach((it) => (it.li = $(`.col[data-col="${it.col.key}"] .li[data-i="${it.i}"]`, tree)));
  function renderSavedList() {
    const box = $('.col[data-col="saved"] .col-items', tree);
    const list = items.filter(isSaved);
    box.innerHTML = list.length ? list.map(liHTML).join('') : '<p class="rp-empty" style="padding:6px 16px 10px 42px;font-size:13px">Tap the heart on any card to keep it here.</p>';
    if (selected > -1) $$(`.li[data-i="${selected}"]`, box).forEach((b) => b.classList.add('sel'));
  }
  renderSavedList();
  tree.addEventListener('click', (e) => {
    const tw = e.target.closest('[data-tw]');
    if (tw) { e.stopPropagation(); tw.closest('.col').classList.toggle('open'); return; }
    const li = e.target.closest('.li'); if (li) { select(+li.dataset.i, true); return; }
    const cb = e.target.closest('.col-b');
    if (cb) {
      const key = cb.dataset.col, colEl = cb.closest('.col');
      if (state.col === key && key !== 'all') { colEl.classList.toggle('open'); return; }
      setCol(key, true);
      if (key !== 'all') colEl.classList.add('open');
    }
  });
  function renderTreeCounts() {
    $('[data-c="saved"]', tree).textContent = saved.size;
    renderSavedList();
  }

  /* collection select (phones) */
  colSelect.innerHTML = `<option value="all">All interactions (${total})</option><option value="saved">Saved</option>` +
    `<optgroup label="Library">${group('library').map((c) => `<option value="${c.key}">${esc(c.title)} (${c.items.length})</option>`).join('')}</optgroup>` +
    `<optgroup label="Series &amp; studies">${group('series').map((c) => `<option value="${c.key}">${esc(c.title)} (${c.items.length})</option>`).join('')}</optgroup>`;
  colSelect.onchange = () => setCol(colSelect.value, true);

  function setCol(key, push) {
    state.col = key;
    state.saved = key === 'saved';
    $$('.col', tree).forEach((c) => c.classList.toggle('on', c.dataset.col === key));
    colSelect.value = key;
    apply(true);
    if (push) setHash(key === 'all' ? '' : key === 'saved' ? 'saved' : 'c-' + key);
  }

  /* ── filter chips ── */
  const chip = (g, k, l) => `<button class="chip" data-g="${g}" data-k="${k}" aria-pressed="false">${esc(l)}<span class="c"></span></button>`;
  $('#fTrig').innerHTML = `<span class="fbar-k">Trigger</span>${cat.triggers.map(([k, l]) => chip('trig', k, l)).join('')}`;
  $('#fTech').innerHTML = `<span class="fbar-k">Built with</span>${cat.techs.map(([k, l]) => chip('tech', k, l)).join('')}`;
  chipsEl.addEventListener('click', (e) => {
    const b = e.target.closest('.chip'); if (!b) return;
    if (b.dataset.g === 'clear') { clearFilters(); return; }
    toggleFacet(b.dataset.g, b.dataset.k);
  });
  function toggleFacet(g, k, only) {
    const set = state[g];
    if (only) { set.clear(); set.add(k); } else if (set.has(k)) set.delete(k); else set.add(k);
    apply(true);
  }
  function clearFilters() {
    state.trig.clear(); state.tech.clear(); state.q = ''; $('#searchInput').value = ''; syncSearchUI();
    if (state.col !== 'all') setCol('all', true); else apply(true);
  }
  sortSel.onchange = () => { state.sort = sortSel.value; applySort(); apply(true); };

  /* ── search index ── */
  const lev = (a, b) => {
    if (Math.abs(a.length - b.length) > 2) return 9;
    const m = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) m[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return m[a.length][b.length];
  };
  const words = (s) => s.toLowerCase().match(/[a-z0-9]+/g) || [];
  items.forEach((it) => {
    it.nw = words(it.def.name);
    it.dw = words(it.def.desc);
    it.tw = words([it.col.title, it.def.stack || '', ...it.triggers.map((k) => cat.label[k]), ...it.techs.map((k) => cat.label[k])].join(' '));
  });
  const tokMatch = (t, ws) => ws.some((w) => {
    if (w.startsWith(t)) return true;
    if (t.length >= 3 && w.includes(t)) return true;
    if (t.length >= 4) { const lim = t.length >= 7 ? 2 : 1; return lev(t, w) <= lim || lev(t, w.slice(0, t.length)) <= lim; }
    return false;
  });
  // 0 = no match; higher = better (name beats tags beats description)
  function score(it, toks) {
    if (!toks.length) return 1;
    let s = 0;
    for (const t of toks) {
      if (/^\d+$/.test(t) && it.num.endsWith(t.padStart(3, '0'))) { s += 50; continue; }
      if (tokMatch(t, it.nw)) s += it.nw.some((w) => w.startsWith(t)) ? 12 : 8;
      else if (tokMatch(t, it.tw)) s += 5;
      else if (tokMatch(t, it.dw)) s += 2;
      else return 0;
    }
    if (it.def.name.toLowerCase().startsWith(toks.join(' '))) s += 20;
    return s;
  }

  /* ── grid ── */
  const headHTML = (c) => `<section class="sec-head" data-col="${c.key}">
      <span class="lbl">${c.group === 'library' ? 'Library' : 'Series'} · ${c.items.length} interactions</span>
      <h2>${esc(c.title)}</h2>
      ${c.intro ? `<p>${esc(c.intro)}</p>` : ''}
      ${(c.tags || []).length ? `<div class="tags" aria-label="Built with">${c.tags.map((t) => `<span class="info">${esc(t)}</span>`).join('')}</div>` : ''}
    </section>`;
  let prevCol = '';
  grid.innerHTML = items.map((it) => {
    const head = it.col.key !== prevCol ? headHTML(it.col) : '';
    prevCol = it.col.key;
    const tg = [...it.triggers.filter((k) => k !== 'ambient').slice(0, 1), ...it.techs.filter((k) => k !== 'dom').slice(0, 1)].map((k) => cat.label[k]).join(' · ');
    return head + `
    <article class="cell" id="ix-${it.num}" data-i="${it.i}">
      <header class="cell-h"><span class="n">${it.num}</span><h3>${esc(it.def.name)}</h3>${tg ? `<span class="tg">${esc(tg)}</span>` : ''}<button class="save" aria-pressed="${isSaved(it)}" aria-label="Save ${esc(it.def.name)}" title="Save (S)">${heart(15)}</button></header>
      <div class="sw"><div class="stage" inert></div><div class="cover" aria-hidden="true"></div></div>
      <footer class="cell-f"><p>${esc(it.def.desc)}</p><button class="png" title="Copy as PNG (shift-click to download)" aria-label="Copy ${esc(it.def.name)} as PNG">${icon('copy', 15)}</button><button class="play" aria-label="Play ${esc(it.def.name)}">${icon('play', 16)}</button></footer>
    </article>`;
  }).join('');
  items.forEach((it) => { it.cell = $('#ix-' + it.num, grid); it.stage = $('.stage', it.cell); });

  grid.addEventListener('click', (e) => {
    const cell = e.target.closest('.cell'); if (!cell) return;
    const i = +cell.dataset.i;
    if (e.target.closest('.play')) { toggle(i); return; }
    const pb = e.target.closest('.png'); if (pb) { copyPng(i, pb, e.shiftKey); return; }
    if (e.target.closest('.save')) { toggleSave(i); return; }
    if (i !== selected) select(i, false);
  });

  function applySort() {
    const order = state.sort === 'az' ? [...items].sort((a, b) => a.def.name.localeCompare(b.def.name))
      : state.sort === 'new' ? [...items].reverse() : null;
    items.forEach((it) => (it.cell.style.order = ''));
    if (order) order.forEach((it, k) => (it.cell.style.order = k + 1));
  }

  /* apply every filter to the grid, the tree, the chips and the counts */
  let lastShown = [];
  function passes(it, skip) {
    if (state.col === 'saved') { if (!isSaved(it)) return false; }
    else if (state.col !== 'all' && it.col.key !== state.col) return false;
    if (skip !== 'trig' && state.trig.size && !it.triggers.some((k) => state.trig.has(k))) return false;
    if (skip !== 'tech' && state.tech.size && !it.techs.some((k) => state.tech.has(k))) return false;
    return true;
  }
  function apply(toTop) {
    const toks = words(state.q);
    lastShown = [];
    items.forEach((it) => {
      it.sc = score(it, toks);
      const ok = it.sc > 0 && passes(it);
      it.cell.hidden = !ok;
      if (ok) lastShown.push(it);
      else if (playing === it.i) stop(it.i);
    });
    // tree: hide rows that don't match search or filters (but not by collection)
    items.forEach((it) => {
      const ok = it.sc > 0 && (!state.trig.size || it.triggers.some((k) => state.trig.has(k))) && (!state.tech.size || it.techs.some((k) => state.tech.has(k)));
      $$(`.li[data-i="${it.i}"]`, tree).forEach((b) => (b.hidden = !ok));
      it.treeOk = ok;
    });
    const filtered = toks.length || state.trig.size || state.tech.size;
    cat.cols.forEach((c) => { const n = c.items.filter((x) => x.treeOk).length; $(`[data-c="${c.key}"]`, tree).textContent = filtered ? `${n}` : c.items.length; $(`.col[data-col="${c.key}"]`, tree).style.opacity = n ? '' : '.45'; });
    $('[data-c="all"]', tree).textContent = filtered ? items.filter((x) => x.treeOk).length : total;
    // collection headers while browsing in number order; a dense grid while filtering or searching
    $$('.sec-head', grid).forEach((h) => (h.hidden = filtered || state.sort !== 'num' || !lastShown.some((x) => x.col.key === h.dataset.col)));
    // chips: how many you would see with that chip on
    $$('.chip[data-k]', chipsEl).forEach((b) => {
      const g = b.dataset.g, k = b.dataset.k, on = state[g].has(k);
      b.setAttribute('aria-pressed', on);
      const n = items.filter((it) => it.sc > 0 && passes(it, g) && (g === 'trig' ? it.triggers : it.techs).includes(k)).length;
      $('.c', b).textContent = n;
      b.disabled = !n && !on; b.style.opacity = !n && !on ? '.4' : '';
    });
    // the card's own tags in the right panel show which of them are filtering now
    $$('.rp-tags .chip', right).forEach((b) => b.setAttribute('aria-pressed', state[b.dataset.g].has(b.dataset.k)));
    $('.chip[data-g="clear"]', chipsEl).hidden = !(filtered || state.col !== 'all');
    const of = lastShown.length === total ? `${total} interactions` : `${lastShown.length} of ${total}`;
    fcount.textContent = of;
    emptyEl.hidden = lastShown.length > 0;
    if (!lastShown.length) {
      emptyEl.innerHTML = state.col === 'saved' && !saved.size
        ? `<p>Nothing saved yet. Tap the heart on any card and it waits for you here.</p><button class="b b-sm" data-clear>Browse everything</button>`
        : `<p>No interactions match ${state.q ? `“${esc(state.q.trim())}”` : 'these filters'}.</p><button class="b b-primary b-sm" data-clear>Clear search and filters</button>`;
      $('[data-clear]', emptyEl).onclick = clearFilters;
    }
    if (toTop) canvasEl.scrollTop = 0;
  }

  /* lazy build: create each demo when it comes near the viewport */
  const build = (it) => {
    if (it.built) return;
    it.built = true;
    const api = {
      read(o) { it.reads = Object.assign(it.reads || {}, o); if (selected === it.i) paintReads(); },
      set(k, v) { it.P[k] = v; if (selected === it.i) { syncControl(k, v); refreshJSON(); } },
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
    $$(`.li[data-i="${it.i}"]`, tree).forEach((b) => b.classList.toggle('on', on));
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

  /* ── toast + clipboard helpers ── */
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
  async function copyText(text, what) {
    try { await navigator.clipboard.writeText(text); toast(`Copied ${what}`); }
    catch (e) {
      const ta = document.createElement('textarea'); ta.value = text; ta.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); toast(`Copied ${what}`); } catch (e2) { toast('Copy failed: select the text instead'); }
      ta.remove();
    }
  }

  /* ── copy as PNG ──
     Cards 001–146 come out on a transparent background; from 147 on the
     card keeps its paper and grid. Clipboard first, a download otherwise. */
  const TRANSPARENT_UPTO = 146;
  const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  async function copyPng(i, btn, forceSave) {
    const it = items[i];
    if (btn.classList.contains('busy')) return;
    build(it);
    const transparent = it.n <= TRANSPARENT_UPTO, name = `${it.num}-${it.slug}.png`;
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
      toast(`${how} ${it.num} ${it.def.name} as PNG · ${size(b)}`);
      btn.classList.add('done');
      if (btn.classList.contains('png')) btn.innerHTML = icon('check', 15);
    } catch (e) {
      console.error(e);
      toast(`Could not copy ${it.def.name}`);
    }
    btn.classList.remove('busy');
    setTimeout(() => { btn.classList.remove('done'); if (btn.classList.contains('png')) btn.innerHTML = html; }, 1600);
  }

  /* ── share sheet: a picture of the card, its link, and where to send it ──
     X and LinkedIn are plain links opened by the click itself, so no popup
     blocker (Brave's Shields included) has anything to stop.
     Instagram has no web share link at all: on a phone the story image goes
     to the system share sheet (pick Instagram, then Stories); on a computer a
     QR hands the card to the phone, or the story image can be saved. */
  const NET = {
    x: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M5 4l14 16M19 4L5 20"/></svg>',
    linkedin: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="M8 10.5V16M8 7.6v.1M11.5 16v-5.5M11.5 13c0-1.6 1-2.6 2.4-2.6 1.4 0 2.1 1 2.1 2.6V16"/></svg>',
    instagram: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17" cy="7" r=".6" fill="currentColor"/></svg>',
  };
  const TOUCH = matchMedia('(pointer: coarse)').matches;
  let shareEl = null, shareFor = -1, shareURL = '', shareReturn = null, storyFile = null;
  const shareOpen = () => !!shareEl && !shareEl.hidden;
  const linkFor = (it) => location.origin + location.pathname + `#${it.num}-${it.slug}`;
  // the link the desktop QR carries: it opens this card on the phone with the share sheet up
  const phoneLinkFor = (it) => location.origin + location.pathname + `?share=ig#${it.num}-${it.slug}`;
  const canShareFile = (f) => { try { return !!(f && navigator.canShare && navigator.canShare({ files: [f] })); } catch (e) { return false; } };
  // the same picture as Copy PNG, always on the card's paper so it reads anywhere
  async function snapForShare(it) {
    build(it);
    if (!it.started) { play(it.i); await new Promise((r) => setTimeout(r, 700)); }
    await frame();
    return IX.snap(it.stage, { transparent: false });
  }
  // a 1080 × 1920 story: the card, its name and what it does, the link at the foot
  async function makeStory(it, blob) {
    const W = 1080, H = 1920, c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = W; c.height = H;
    const F = "'Karla', system-ui, -apple-system, 'Segoe UI', sans-serif";
    try { await Promise.all([document.fonts.load(`400 80px ${F}`), document.fonts.load(`500 30px ${F}`)]); } catch (e) {}
    g.fillStyle = '#161616'; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(238, 236, 231, .07)';
    for (let y = 44; y < H; y += 48) for (let x = 44; x < W; x += 48) g.fillRect(x, y, 2, 2);
    g.fillStyle = '#ff0909'; g.fillRect(80, 150, 72, 6);
    g.fillStyle = '#a8a49b'; g.font = `500 30px ${F}`; g.textBaseline = 'alphabetic';
    g.fillText(`${it.num}  ·  ${it.col.title.toUpperCase()}`, 80, 220);
    const pic = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = URL.createObjectURL(blob); });
    let iw = 920, ih = Math.round(iw * pic.naturalHeight / pic.naturalWidth);
    if (ih > 980) { ih = 980; iw = Math.round(ih * pic.naturalWidth / pic.naturalHeight); }
    const ix = (W - iw) / 2, iy = 280, r = 28;
    g.save(); g.beginPath(); g.roundRect ? g.roundRect(ix, iy, iw, ih, r) : g.rect(ix, iy, iw, ih); g.clip();
    g.drawImage(pic, ix, iy, iw, ih); g.restore();
    g.strokeStyle = 'rgba(255, 255, 255, .12)'; g.lineWidth = 2;
    g.beginPath(); g.roundRect ? g.roundRect(ix, iy, iw, ih, r) : g.rect(ix, iy, iw, ih); g.stroke();
    URL.revokeObjectURL(pic.src);
    const wrap = (text, max, lines) => {
      const out = []; let line = '';
      for (const w of text.split(/\s+/)) {
        const t = line ? line + ' ' + w : w;
        if (g.measureText(t).width > max && line) { out.push(line); line = w; } else line = t;
      }
      if (line) out.push(line);
      if (out.length > lines) { out.length = lines; out[lines - 1] = out[lines - 1].replace(/\s*\S*$/, '') + '…'; }
      return out;
    };
    let y = iy + ih + 130;
    g.fillStyle = '#eeece7'; g.font = `400 84px ${F}`;
    for (const l of wrap(it.def.name, 920, 2)) { g.fillText(l, 80, y); y += 96; }
    y += 10;
    g.fillStyle = '#a8a49b'; g.font = `400 38px ${F}`;
    for (const l of wrap(it.def.desc, 920, 4)) { g.fillText(l, 80, y); y += 56; }
    g.fillStyle = '#77736b'; g.font = `400 28px ui-monospace, 'SF Mono', Menlo, Consolas, monospace`;
    const link = linkFor(it).replace(/^https?:\/\//, '');
    g.fillText(link.length > 56 ? link.slice(0, 55) + '…' : link, 80, H - 150);
    return new Promise((res) => c.toBlob(res, 'image/png'));
  }
  function loadQR() {
    if (window.qrcode) return Promise.resolve();
    return new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'js/vendor/qrcode.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
  }
  function drawQR(cv, text) {
    const q = window.qrcode(0, 'M'); q.addData(text); q.make();
    const n = q.getModuleCount(), quiet = 3, cell = Math.max(3, Math.floor(260 / (n + quiet * 2)));
    cv.width = cv.height = (n + quiet * 2) * cell;
    const g = cv.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.fillStyle = '#111';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) g.fillRect((c + quiet) * cell, (r + quiet) * cell, cell, cell);
  }
  function openShare(i, from) {
    const it = items[i], S = window.IX_SUPPORT;
    shareFor = i; storyFile = null; shareReturn = from || document.activeElement;
    if (shareURL) { URL.revokeObjectURL(shareURL); shareURL = ''; }
    const url = linkFor(it);
    if (!shareEl) {
      shareEl = document.createElement('div');
      shareEl.className = 'sh-back';
      shareEl.addEventListener('click', (e) => { if (e.target === shareEl || e.target.closest('.sh-x')) closeShare(); });
      shareEl.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeShare(); return; }
        if (e.key !== 'Tab') return;
        const f = [...shareEl.querySelectorAll('button, a[href], input')].filter((x) => x.offsetParent);
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      });
      document.body.appendChild(shareEl);
    }
    const short = `${it.def.name}, a web interaction you can play with and take apart`;
    const xHref = `https://x.com/intent/tweet?text=${encodeURIComponent(short)}&url=${encodeURIComponent(url)}`;
    const liHref = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`;
    const ext = 'target="_blank" rel="noopener noreferrer"';
    shareEl.innerHTML = `
      <div class="sh" role="dialog" aria-modal="true" aria-labelledby="shTitle">
        <header class="sh-h"><h3 id="shTitle">Share this interaction</h3><button class="sh-x" aria-label="Close">${icon('close', 16)}</button></header>
        <div class="sh-body">
          <figure class="sh-prev">
            <div class="sh-img"><img alt="Preview of ${esc(it.def.name)}"><span class="sh-load">Taking a picture…</span></div>
            <figcaption><span class="n">${it.num} · ${esc(it.col.title)}</span><b>${esc(it.def.name)}</b><p>${esc(it.def.desc)}</p></figcaption>
          </figure>
          <div class="sh-url"><input readonly value="${esc(url)}" aria-label="Link to this interaction"><button class="b b-primary" data-sh="copy">${icon('copy', 14)}Copy link</button></div>
          <p class="sh-k">Share on</p>
          <div class="sh-grid">
            <a class="sh-net" data-sh="x" href="${esc(xHref)}" ${ext}>${NET.x}X</a>
            <a class="sh-net" data-sh="linkedin" href="${esc(liHref)}" ${ext}>${NET.linkedin}LinkedIn</a>
            <button class="sh-net" data-sh="instagram" aria-expanded="false">${NET.instagram}Instagram<small>story</small></button>
          </div>
          <div class="sh-ig" hidden>
            <div class="sh-ig-qr"${TOUCH ? ' hidden' : ''}><canvas aria-label="QR code that opens this card on your phone"></canvas></div>
            <div class="sh-ig-t">
              <b>Share it as an Instagram story</b>
              <p>${TOUCH
                ? 'This browser can’t hand a picture to Instagram. Save the story image, post it from Instagram, then add the link with the Link sticker.'
                : 'Instagram only takes stories from its phone app. Scan this to open the card on your phone, then tap Instagram there. Or save the story image and post it yourself.'}</p>
              <div class="sh-ig-acts">
                <button class="b b-sm" data-ig="save">${icon('download', 14)}Save story image</button>
                <button class="b b-sm" data-ig="copy">${icon('copy', 14)}Copy link</button>
                ${TOUCH ? `<a class="b b-sm" href="https://www.instagram.com/" ${ext}>Open Instagram</a>` : ''}
              </div>
              <small>Add the card’s link to your story with Instagram’s Link sticker.</small>
            </div>
          </div>
          ${S ? `<button class="sh-support" aria-haspopup="dialog"><span class="ic">${S.icon(17)}</span><span><b>${esc(S.label)}</b><small>${esc(S.title)}, by UPI</small></span><span class="ar">${icon('right', 16)}</span></button>` : ''}
        </div>
      </div>`;
    shareEl.hidden = false;
    document.body.style.overflow = 'hidden';
    const inp = $('.sh-url input', shareEl);
    inp.onfocus = () => inp.select();
    $('[data-sh="copy"]', shareEl).onclick = () => { copyText(url, 'the link'); inp.select(); };
    const igBtn = $('[data-sh="instagram"]', shareEl), ig = $('.sh-ig', shareEl);
    const showIg = () => {
      ig.hidden = false; igBtn.setAttribute('aria-expanded', 'true'); igBtn.classList.add('on');
      if (!TOUCH) loadQR().then(() => drawQR($('.sh-ig-qr canvas', shareEl), phoneLinkFor(it))).catch(() => { $('.sh-ig-qr', shareEl).hidden = true; });
      ig.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    };
    igBtn.onclick = () => {
      if (TOUCH && canShareFile(storyFile)) {
        // straight to the phone's share sheet, inside this tap; the link goes to the clipboard for the sticker
        if (navigator.clipboard) navigator.clipboard.writeText(url).catch(() => {});
        navigator.share({ files: [storyFile] })
          .then(() => toast('Link copied: add it to your story with the Link sticker'))
          .catch((e) => { if (!e || e.name !== 'AbortError') showIg(); });
        return;
      }
      if (TOUCH && !storyFile && $('.sh-load', shareEl) && !$('.sh-load', shareEl).hidden) { toast('One moment: the picture is still being made'); return; }
      if (!ig.hidden && !TOUCH) { ig.hidden = true; igBtn.setAttribute('aria-expanded', 'false'); igBtn.classList.remove('on'); return; }
      showIg();
    };
    $('[data-ig="copy"]', shareEl).onclick = () => copyText(url, 'the link: paste it in the Link sticker');
    $('[data-ig="save"]', shareEl).onclick = async (e) => {
      const b = e.currentTarget;
      if (!storyFile) { b.classList.add('busy'); try { await storyReady; } catch (er) {} b.classList.remove('busy'); }
      if (storyFile) save(storyFile, storyFile.name); else toast('No story image for this one');
    };
    const sup = $('.sh-support', shareEl);
    if (sup) sup.onclick = () => { const from = shareReturn; closeShare(); S.open(from); };
    setTimeout(() => { const c = $('[data-sh="copy"]', shareEl); c && c.focus({ preventScroll: true }); }, 30);
    // the picture, then the story made from it
    const img = $('.sh-img img', shareEl), load = $('.sh-load', shareEl);
    const storyReady = snapForShare(it).then(async (blob) => {
      if (shareFor !== i || !shareOpen()) return;
      shareURL = URL.createObjectURL(blob);
      img.onload = () => { img.classList.add('on'); load.hidden = true; };
      img.src = shareURL;
      const story = await makeStory(it, blob);
      if (shareFor === i && story) storyFile = new File([story], `${it.num}-${it.slug}-story.png`, { type: 'image/png' });
    }).catch((e) => { console.error(e); load.textContent = 'No preview for this one'; });
  }
  function closeShare() {
    if (!shareOpen()) return;
    shareEl.hidden = true; shareFor = -1; storyFile = null;
    document.body.style.overflow = '';
    if (shareURL) { URL.revokeObjectURL(shareURL); shareURL = ''; }
    if (shareReturn && shareReturn.focus) shareReturn.focus({ preventScroll: true });
  }

  /* ── selection + right panel ── */
  function select(i, scroll, flash) {
    if (selected > -1) { items[selected].cell.classList.remove('is-sel'); $$(`.li[data-i="${selected}"]`, tree).forEach((b) => b.classList.remove('sel')); }
    selected = i;
    const it = items[i];
    build(it);
    it.cell.classList.add('is-sel');
    const lis = $$(`.li[data-i="${i}"]`, tree);
    lis.forEach((b) => b.classList.add('sel'));
    // open its collection in the tree and bring the row into view
    const colEl = $(`.col[data-col="${it.col.key}"]`, tree);
    if (colEl) colEl.classList.add('open');
    const pb = tree.closest('.panel-body'), li = it.li;
    if (li && li.offsetParent) {
      const top = li.getBoundingClientRect().top - pb.getBoundingClientRect().top + pb.scrollTop;
      if (top - 60 < pb.scrollTop || top + li.offsetHeight > pb.scrollTop + pb.clientHeight) pb.scrollTo({ top: top - pb.clientHeight / 3, behavior: 'smooth' });
    }
    if (scroll) {
      if (it.cell.hidden) { clearFilters(); }
      it.cell.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
    if (flash) { it.cell.classList.remove('flash'); void it.cell.offsetWidth; it.cell.classList.add('flash'); }
    renderPanel(it);
    setHash(`${it.num}-${it.slug}`);
    right.classList.add('show');
    fitDrawer(it, true);
  }

  // phones: the right panel is a bottom drawer under the selected card's demo
  const appEl = right.parentElement;
  function fitDrawer(it, lift) {
    if (window.innerWidth > 860 || !it) return;
    const navH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-h')) || 56;
    const fb = $('#fbar').getBoundingClientRect().height;
    const cell = it.cell.getBoundingClientRect(), stage = $('.stage', it.cell).getBoundingClientRect();
    const H = window.innerHeight, top = navH + fb + 6;
    const h = Math.round(Math.min(H * 0.5, Math.max(150, H - (top + stage.bottom - cell.top) - 2)));
    appEl.style.setProperty('--drawer-h', h + 'px');
    if (lift && (cell.top < navH + fb || stage.bottom > H - h - 2)) canvasEl.scrollBy({ top: cell.top - top, behavior: 'smooth' });
  }
  addEventListener('resize', () => { if (selected > -1 && right.classList.contains('show')) fitDrawer(items[selected], false); });

  const thoughtOpen = () => store.get('ix-thought') !== '0';
  const devOpen = () => store.get('ix-dev') !== '0';
  function renderPanel(it) {
    const d = it.def, cs = d.controls || [];
    rpCount.textContent = `${it.num} / ${String(total).padStart(3, '0')}`;
    const FILTER_IC = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4"/></svg>';
    const tagBtns = [...it.triggers.map((k) => ['trig', k]), ...it.techs.map((k) => ['tech', k])].map(([g, k]) => `<button class="chip chip-sm" data-g="${g}" data-k="${k}" aria-pressed="${state[g].has(k)}" title="Show every ${cat.label[k]} interaction">${FILTER_IC}${esc(cat.label[k])}</button>`).join('');
    rpBody.innerHTML = `
      <div class="rp-head">
        <div class="n">${it.num} · <button data-goto-col="${it.col.key}">${esc(it.col.title)}</button></div>
        <h2>${esc(d.name)}</h2>
        <p>${esc(d.desc)}</p>
        <div class="rp-tags">${tagBtns}</div>
        <div class="rp-acts">
          <button class="b b-sm rp-play"></button>
          <button class="b b-sm rp-png" title="Copy as PNG (shift-click to download)">${icon('copy', 14)}PNG</button>
          <button class="b b-sm rp-save" aria-pressed="${isSaved(it)}" aria-label="Save">${heart(14)}<span>Save</span></button>
          <button class="b b-sm rp-link" title="Share this interaction" aria-label="Share" aria-haspopup="dialog">${icon('share', 14)}</button>
        </div>
      </div>
      ${d.thought ? `<section class="rp-sec rp-thought${thoughtOpen() ? '' : ' shut'}"><h4><button class="rp-tg" data-store="ix-thought" aria-expanded="${thoughtOpen()}" aria-controls="rp-tb">Thought<span class="rp-tg-n">${d.thought.length}</span>${icon('chev', 14)}</button></h4><div class="rp-tb" id="rp-tb"><div><ol>${d.thought.map(([k, v], j) => `<li><span class="n">${String(j + 1).padStart(2, '0')}</span><div><b>${esc(k)}</b><p>${esc(v)}</p></div></li>`).join('')}</ol>${d.stack ? `<p class="rp-stack"><span>Built with</span>${esc(d.stack)}</p>` : ''}</div></div></section>` : ''}
      <section class="rp-sec"><h4>Controls</h4>${cs.length ? cs.map(ctlHTML).join('') : '<p class="rp-none">This interaction has no extra controls.</p>'}</section>
      <section class="rp-sec rp-read" hidden><h4>Live values</h4><dl></dl></section>
      <section class="rp-sec rp-dev${devOpen() ? '' : ' shut'}"><h4><button class="rp-tg" data-store="ix-dev" aria-expanded="${devOpen()}" aria-controls="rp-db">Developer<span class="rp-tg-n">JSON · HTML · CSS · JS</span>${icon('chev', 14)}</button></h4><div class="rp-tb" id="rp-db"><div class="dev"></div></div></section>`;
    paintPlayBtn(it);
    $('.rp-play', right).onclick = () => toggle(it.i);
    $('.rp-png', right).onclick = (e) => copyPng(it.i, e.currentTarget, e.shiftKey);
    $('.rp-save', right).onclick = () => toggleSave(it.i);
    $('.rp-link', right).onclick = (e) => openShare(it.i, e.currentTarget);
    $('[data-goto-col]', right).onclick = (e) => setCol(e.currentTarget.dataset.gotoCol, true);
    // a card tag filters by that tag alone; pressed again, it lets go
    $$('.rp-tags .chip', right).forEach((b) => (b.onclick = () => { const g = b.dataset.g, k = b.dataset.k; toggleFacet(g, k, !(state[g].has(k) && state[g].size === 1)); }));
    $$('.rp-tg', right).forEach((tg) => (tg.onclick = () => {
      const open = tg.getAttribute('aria-expanded') !== 'true';
      tg.setAttribute('aria-expanded', open); tg.closest('.rp-sec').classList.toggle('shut', !open);
      store.set(tg.dataset.store, open ? '1' : '0');
    }));
    // wire controls
    cs.forEach((c) => {
      const root = right.querySelector(`.ctl[data-k="${c.key}"]`);
      if (!root) return;
      if (c.type === 'range') {
        const inp = $('input', root), out = $('output', root);
        inp.value = it.P[c.key]; fillRange(inp);
        inp.oninput = () => { const v = +inp.value; it.P[c.key] = v; out.textContent = fmt(c, v); fillRange(inp); it.inst && it.inst.update && it.inst.update(c.key, v); refreshJSON(); };
      } else if (c.type === 'choice') {
        root.querySelectorAll('.seg button').forEach((b) => (b.onclick = () => {
          root.querySelectorAll('.seg button').forEach((x) => x.classList.toggle('on', x === b));
          it.P[c.key] = b.dataset.v; it.inst && it.inst.update && it.inst.update(c.key, b.dataset.v); refreshJSON();
        }));
      } else if (c.type === 'toggle') {
        const b = $('.tgl', root);
        b.onclick = () => { const v = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', v); it.P[c.key] = v; it.inst && it.inst.update && it.inst.update(c.key, v); refreshJSON(); };
      } else if (c.type === 'text') {
        const inp = $('input', root);
        inp.oninput = () => { it.P[c.key] = inp.value; it.inst && it.inst.update && it.inst.update(c.key, inp.value); refreshJSON(); };
      }
    });
    right.querySelectorAll('.btn[data-act]').forEach((b) => (b.onclick = () => { if (playing !== it.i) play(it.i); it.inst && it.inst.act && it.inst.act(b.dataset.act); }));
    if (it.reads) paintReads();
    renderDev(it);
  }

  const fmt = (c, v) => {
    const dec = c.step && c.step < 1 ? (String(c.step).split('.')[1] || '').length : 0;
    return Number(v).toFixed(dec) + (c.unit ? (c.unit === '×' || c.unit === 's' ? c.unit : ' ' + c.unit) : '');
  };
  const fillRange = (inp) => inp.style.setProperty('--fill', ((inp.value - inp.min) / (inp.max - inp.min || 1)) * 100 + '%');

  function ctlHTML(c) {
    const it = items[selected], v = it.P[c.key];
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
    const root = right.querySelector(`.ctl[data-k="${k}"]`);
    if (!c || !root) return;
    if (c.type === 'range') { const inp = $('input', root); inp.value = v; fillRange(inp); $('output', root).textContent = fmt(c, v); }
    if (c.type === 'choice') root.querySelectorAll('.seg button').forEach((b) => b.classList.toggle('on', b.dataset.v === String(v)));
    if (c.type === 'toggle') { const b = $('.tgl', root); if (b) b.setAttribute('aria-checked', String(!!v)); }
    if (c.type === 'text') { const inp = $('input', root); if (inp && document.activeElement !== inp) inp.value = v; }
  }

  function paintPlayBtn(it) {
    const b = $('.rp-play', right); if (!b) return;
    const on = playing === it.i;
    b.classList.toggle('on', on);
    b.classList.toggle('b-primary', !on);
    b.innerHTML = `${icon(on ? 'pause' : 'play', 14)}${on ? 'Stop' : 'Play'}`;
  }

  let readRaf = 0;
  function paintReads() {
    if (readRaf) return;
    readRaf = requestAnimationFrame(() => {
      readRaf = 0;
      const it = items[selected], sec = $('.rp-read', right);
      if (!it || !it.reads || !sec) return;
      sec.hidden = false;
      $('dl', sec).innerHTML = Object.entries(it.reads).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('');
    });
  }

  /* ── developer views: JSON (editable), CSS, JS, Embed ── */
  const base = location.href.split('#')[0].replace(/[^/]*$/, '');
  const TABS = [['json', 'JSON'], ['html', 'HTML'], ['css', 'CSS'], ['js', 'JS'], ['embed', 'Embed']];
  function renderDev(it) {
    const box = $('.dev', right); if (!box) return;
    const tab = store.get('ix-devtab') || 'json';
    box.innerHTML = `<div class="dev-tabs" role="tablist">${TABS.map(([k, l]) => `<button role="tab" data-tab="${k}" aria-selected="${k === tab}">${l}</button>`).join('')}</div><div class="dev-body"></div>`;
    $$('[data-tab]', box).forEach((b) => (b.onclick = () => { store.set('ix-devtab', b.dataset.tab); $$('[data-tab]', box).forEach((x) => x.setAttribute('aria-selected', x === b)); showTab(it, b.dataset.tab); }));
    showTab(it, tab);
  }
  const jsonText = (it) => JSON.stringify(IX.cardJSON(it, it.P), null, 2);
  function showTab(it, tab) {
    const body = $('.dev-body', right); if (!body) return;
    body.dataset.tab = tab;
    const acts = (list) => `<div class="dev-acts">${list}</div>`;
    if (tab === 'json') {
      body.innerHTML = `<p class="dev-note">Edit <code>params</code> and press Apply (or ${navigator.platform.includes('Mac') ? '⌘' : 'Ctrl'}+Enter): the card updates live, and the controls above follow.</p>
        <textarea class="code" spellcheck="false" aria-label="Card JSON">${esc(jsonText(it))}</textarea><p class="dev-err" aria-live="polite"></p>
        ${acts(`<button class="b b-sm b-primary" data-d="apply">Apply</button><button class="b b-sm" data-d="copy">Copy</button><button class="b b-sm" data-d="dl">Download .json</button><button class="b b-sm b-ghost" data-d="reset">Reset</button>`)}`;
      const ta = $('textarea', body), err = $('.dev-err', body);
      const applyJSON = () => {
        let obj;
        try { obj = JSON.parse(ta.value); } catch (e) { ta.classList.add('bad'); err.textContent = 'That isn’t valid JSON: ' + e.message.replace(/^JSON\.parse: /, ''); return; }
        const { ok, bad } = IX.checkParams(it.def, obj.params || {});
        Object.entries(ok).forEach(([k, v]) => { if (it.P[k] === v) return; it.P[k] = v; syncControl(k, v); it.inst && it.inst.update && it.inst.update(k, v); });
        ta.classList.toggle('bad', bad.length > 0);
        err.textContent = bad.join(' · ');
        ta.value = jsonText(it);
        if (!bad.length) toast(`Applied ${Object.keys(ok).length} parameter${Object.keys(ok).length === 1 ? '' : 's'}`);
        if (playing !== it.i) play(it.i);
      };
      ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); applyJSON(); } });
      ta.addEventListener('input', () => ta.classList.remove('bad'));
      $('[data-d="apply"]', body).onclick = applyJSON;
      $('[data-d="copy"]', body).onclick = () => copyText(ta.value, 'the JSON');
      $('[data-d="dl"]', body).onclick = () => save(new Blob([ta.value], { type: 'application/json' }), `${it.num}-${it.slug}.json`);
      $('[data-d="reset"]', body).onclick = () => {
        (it.def.controls || []).forEach((c) => { if ('value' in c && it.P[c.key] !== c.value) { it.P[c.key] = c.value; syncControl(c.key, c.value); it.inst && it.inst.update && it.inst.update(c.key, c.value); } });
        ta.value = jsonText(it); err.textContent = ''; ta.classList.remove('bad'); toast('Back to the defaults');
      };
    } else if (tab === 'html') {
      build(it);
      const text = IX.cardHTML(it.stage) || '<!-- this card builds its markup when it plays: press play, then look again -->';
      body.innerHTML = `<p class="dev-note">The card’s markup as it is in the page right now (it changes as the card plays). Pair it with the CSS tab.</p>
        <pre class="code">${IX.hl(text, 'html')}</pre>${acts(`<button class="b b-sm" data-d="copy">Copy HTML</button><button class="b b-sm" data-d="dl">Download .html</button><button class="b b-sm b-ghost" data-d="re">Refresh</button>`)}`;
      $('[data-d="copy"]', body).onclick = () => copyText(text, 'the HTML');
      $('[data-d="dl"]', body).onclick = () => save(new Blob([text], { type: 'text/html' }), `${it.num}-${it.slug}.html`);
      $('[data-d="re"]', body).onclick = () => showTab(it, 'html');
    } else if (tab === 'css') {
      build(it);
      const css = IX.cardCSS(it.stage);
      const canvasOnly = !css;
      const text = css || `/* ${it.def.name} draws everything on a <canvas>, so there is no CSS to copy.\n   The stage it draws in: */\n.stage {\n  position: relative;\n  aspect-ratio: 1 / .86;\n  overflow: hidden;\n}\n.stage > canvas {\n  position: absolute;\n  inset: 0;\n  width: 100%;\n  height: 100%;\n}`;
      body.innerHTML = `<p class="dev-note">${canvasOnly ? 'Canvas card: the drawing happens in the JS tab.' : `The rules this card uses, the keyframes they run and the tokens they read, taken from the live page.`}</p>
        <pre class="code">${IX.hl(text, 'css')}</pre>${acts(`<button class="b b-sm" data-d="copy">Copy CSS</button><button class="b b-sm" data-d="dl">Download .css</button>`)}`;
      $('[data-d="copy"]', body).onclick = () => copyText(text, 'the CSS');
      $('[data-d="dl"]', body).onclick = () => save(new Blob([text], { type: 'text/css' }), `${it.num}-${it.slug}.css`);
    } else if (tab === 'js') {
      const text = IX.cardJS(it);
      body.innerHTML = `<p class="dev-note">The card’s <code>build()</code> function, as it runs here. It lives in <code>${esc(it.def._src || '')}</code>.</p>
        <pre class="code">${IX.hl(text, 'js')}</pre>${acts(`<button class="b b-sm" data-d="copy">Copy JS</button><button class="b b-sm" data-d="dl">Download .js</button>`)}`;
      $('[data-d="copy"]', body).onclick = () => copyText(text, 'the JS');
      $('[data-d="dl"]', body).onclick = () => save(new Blob([text], { type: 'text/javascript' }), `${it.num}-${it.slug}.js`);
    } else {
      const text = IX.embedHTML(it, it.P, base);
      const pg = `embed.html?id=${it.n}&p=${encodeURIComponent(JSON.stringify(IX.cardJSON(it, it.P).params))}`;
      body.innerHTML = `<p class="dev-note">Put this card in any page with your current settings. <code>IX.mount</code> returns a handle to change it later.</p>
        <pre class="code">${IX.hl(text, 'html')}</pre>${acts(`<button class="b b-sm" data-d="copy">Copy snippet</button><a class="b b-sm b-primary" href="${pg}">Open in playground</a>`)}`;
      $('[data-d="copy"]', body).onclick = () => copyText(text, 'the embed snippet');
    }
  }
  // keep the JSON tab in step with the controls (unless you are typing in it)
  let jsonRaf = 0;
  function refreshJSON() {
    if (jsonRaf) return;
    jsonRaf = requestAnimationFrame(() => {
      jsonRaf = 0;
      const body = $('.dev-body', right);
      if (!body || body.dataset.tab !== 'json' || selected < 0) return;
      const ta = $('textarea', body);
      if (ta && document.activeElement !== ta) ta.value = jsonText(items[selected]);
    });
  }

  // small screens: the right panel is a bottom drawer; tap its header to tuck it away
  right.addEventListener('click', (e) => { if (e.target.closest('.panel-head') && window.innerWidth <= 860) right.classList.remove('show'); });
  rpBody.innerHTML = `<p class="rp-empty">Pick any card to see its controls, the thinking behind it, and its JSON, CSS and JS. Press play on a card to try it.</p>`;

  /* ── search: always in the nav; suggests as you type ── */
  const input = $('#searchInput'), qs = $('#qs'), clearBtn = $('#searchClear');
  let qsIdx = 0, qsList = [];
  const mark = (name, toks) => {
    let out = esc(name);
    toks.filter((t) => t.length > 1 && !/^\d+$/.test(t)).forEach((t) => { out = out.replace(new RegExp(`\\b(${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'ig'), '<mark>$1</mark>'); });
    return out;
  };
  function syncSearchUI() { clearBtn.hidden = !input.value; }
  function renderQS() {
    const toks = words(state.q);
    if (!toks.length || document.activeElement !== input) { qs.hidden = true; input.setAttribute('aria-expanded', 'false'); return; }
    qsList = items.filter((it) => it.sc > 0).sort((a, b) => b.sc - a.sc || a.i - b.i).slice(0, 8);
    qsIdx = Math.min(qsIdx, Math.max(0, qsList.length - 1));
    const n = items.filter((it) => it.sc > 0).length;
    qs.innerHTML = qsList.length
      ? `<div class="qs-h"><span>Top matches</span><span>${n} found</span></div>` + qsList.map((it, k) => `<button class="qs-i${k === qsIdx ? ' on' : ''}" role="option" aria-selected="${k === qsIdx}" data-i="${it.i}" id="qs-${k}"><span class="n">${it.num}</span><span><b>${mark(it.def.name, toks)}</b><small>${esc(it.col.title)} · ${esc(it.def.desc)}</small></span><span class="t">${esc(it.triggers.map((x) => cat.label[x]).slice(0, 2).join(' · '))}</span></button>`).join('') +
        `<div class="qs-f"><span><kbd>↑</kbd> <kbd>↓</kbd> move</span><span><kbd>Enter</kbd> open</span><span><kbd>Esc</kbd> close</span></div>`
      : `<p class="qs-none">Nothing matches “${esc(state.q.trim())}”. Try a trigger like “drag” or a technique like “canvas”.</p>`;
    qs.hidden = false; input.setAttribute('aria-expanded', 'true');
    input.setAttribute('aria-activedescendant', qsList.length ? 'qs-' + qsIdx : '');
  }
  function openResult(it) {
    state.q = ''; input.value = ''; syncSearchUI(); apply(false); qs.hidden = true; input.blur();
    select(it.i, true, true);
  }
  input.addEventListener('input', () => { state.q = input.value; qsIdx = 0; syncSearchUI(); apply(true); renderQS(); });
  input.addEventListener('focus', renderQS);
  input.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== input) { qs.hidden = true; input.setAttribute('aria-expanded', 'false'); } }, 150));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!qsList.length) return; qsIdx = (qsIdx + (e.key === 'ArrowDown' ? 1 : -1) + qsList.length) % qsList.length; renderQS(); }
    else if (e.key === 'Enter') { e.preventDefault(); const it = qsList[qsIdx] || lastShown[0]; if (it) openResult(it); }
    else if (e.key === 'Escape') { if (input.value) { input.value = ''; state.q = ''; syncSearchUI(); apply(true); } qs.hidden = true; input.blur(); }
  });
  qs.addEventListener('mousedown', (e) => e.preventDefault());
  qs.addEventListener('click', (e) => { const b = e.target.closest('.qs-i'); if (b) openResult(items[+b.dataset.i]); });
  clearBtn.onclick = () => { input.value = ''; state.q = ''; syncSearchUI(); apply(true); input.focus(); };

  /* ── surprise me ── */
  function surprise() {
    const pool = lastShown.length ? lastShown : items;
    let it = pool[Math.floor(Math.random() * pool.length)];
    if (pool.length > 1 && it.i === selected) it = pool[(pool.indexOf(it) + 1) % pool.length];
    select(it.i, true, true);
    play(it.i);
  }
  $('#surprise').onclick = surprise;

  /* ── keyboard ── */
  document.addEventListener('keydown', (e) => {
    if (shareOpen() || (window.IX_SUPPORT && IX_SUPPORT.isOpen())) return;
    const t = document.activeElement;
    const typing = /INPUT|TEXTAREA|SELECT/.test(t.tagName) || t.isContentEditable;
    if (typing || e.altKey || (e.target.closest && e.target.closest('.stage'))) {
      if (!typing && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); input.focus(); input.select(); }
      return;
    }
    if (e.key === '/' || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) { e.preventDefault(); input.focus(); input.select(); return; }
    if (e.metaKey || e.ctrlKey) return;
    const k = e.key.toLowerCase();
    if (k === 'j' || k === 'k') {
      const vis = state.sort === 'num' ? lastShown : [...lastShown].sort((a, b) => (+a.cell.style.order) - (+b.cell.style.order));
      if (!vis.length) return;
      let at = vis.findIndex((x) => x.i === selected);
      at = at < 0 ? 0 : (at + (k === 'j' ? 1 : -1) + vis.length) % vis.length;
      select(vis[at].i, true);
    } else if (k === 'p' && selected > -1) toggle(selected);
    else if (k === 's' && selected > -1) toggleSave(selected);
    else if (k === 'r') surprise();
  });

  /* ── links (#...) ── */
  let quietHash = false;
  function setHash(h) {
    quietHash = true;
    history.replaceState(null, '', h ? '#' + h : location.pathname + location.search);
    setTimeout(() => (quietHash = false), 0);
  }
  function route() {
    const h = decodeURIComponent(location.hash.slice(1));
    if (!h) return false;
    let m;
    if ((m = h.match(/^(\d{1,3})(?:-|$)/))) { const it = items[+m[1] - 1]; if (it) { select(it.i, true, true); return true; } }
    if ((m = h.match(/^c-(.+)$/)) && cat.byKey[m[1]]) { setCol(m[1], false); return true; }
    if (h === 'saved') { setCol('saved', false); return true; }
    if (h === 'all') { setCol('all', false); return true; }
    if (h === 'random') { setHash(''); surprise(); return true; }
    if (h === 'catalogue') { setHash(''); save(new Blob([JSON.stringify(IX.catalogueJSON(), null, 2)], { type: 'application/json' }), 'interactions-catalogue.json'); toast(`Downloaded the catalogue: ${total} interactions`); return false; }
    if (h === 'intro') { setHash(''); showIntro(); return true; }
    if ((m = h.match(/^q=(.+)$/))) { input.value = state.q = m[1]; syncSearchUI(); apply(true); return true; }
    const it = items.find((x) => x.slug === h); if (it) { select(it.i, true, true); return true; }
    return false;
  }
  addEventListener('hashchange', () => { if (!quietHash) route(); });

  /* ── nav menu (phones) ── */
  const navMenu = $('#navMenu'), navLinks = $('#navLinks');
  navMenu.onclick = () => { const o = navLinks.classList.toggle('open'); navMenu.setAttribute('aria-expanded', o); };

  /* ── collapsible side panels ── */
  const app = $('.app');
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

  /* ── one-time intro ── */
  const intro = $('#intro');
  let introOn = false, introLoop = null, introSilk = null;
  // the intro's page: card 141, Silk page, hanging from two corners in a 1.5 breeze
  function silkIn() {
    const box = $('#introSilk');
    if (!box || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (introSilk) { introSilk.start(); return; }
    try { introSilk = IX.mount(box, 'Silk page', { hang: 'Two corners', wind: 1.5 }); } catch (e) { console.error(e); return; }
    // fade in once Three.js has loaded and the sheet is drawn
    let n = 0;
    const iv = setInterval(() => { if (box.querySelector('canvas') || ++n > 150) { box.classList.add('ready'); clearInterval(iv); } }, 100);
    // dragging the silk on a phone must not count as the swipe that closes the intro
    ['touchstart', 'touchmove'].forEach((t) => box.addEventListener(t, (e) => e.stopPropagation(), { passive: true }));
  }
  function showIntro() {
    if (introOn) return;
    introOn = true; intro.hidden = false; intro.classList.remove('out');
    $$('.rise', intro).forEach((el) => { el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; });
    introLoop = dotField($('#introCv'));
    silkIn();
  }
  function hideIntro() {
    if (!introOn) return;
    introOn = false; store.set('ix-intro', '1');
    intro.classList.add('out');
    const done = () => { intro.hidden = true; if (introLoop) introLoop.stop(); if (introSilk) introSilk.stop(); };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) done(); else setTimeout(done, 950);
    input.blur();
  }
  $$('[data-intro-close]', intro).forEach((b) => (b.onclick = hideIntro));
  intro.addEventListener('wheel', (e) => { if (e.deltaY > 20) hideIntro(); }, { passive: true });
  let ty = 0;
  intro.addEventListener('touchstart', (e) => (ty = e.touches[0].clientY), { passive: true });
  intro.addEventListener('touchmove', (e) => { if (ty - e.touches[0].clientY > 40) hideIntro(); }, { passive: true });
  document.addEventListener('keydown', (e) => { if (introOn && (e.key === 'Escape' || (e.key === 'Enter' && !e.target.closest('a')) || e.key === 'ArrowDown' || e.key === ' ')) { e.preventDefault(); hideIntro(); } }, true);

  // the intro's backdrop: a field of dots that swell around the pointer and a slow light that drifts across
  function dotField(cv) {
    const g = cv.getContext('2d');
    let w = 0, h = 0, d = 1, mx = -999, my = -999, raf = 0, t0 = performance.now();
    const fit = () => { d = Math.min(2, devicePixelRatio || 1); w = cv.clientWidth; h = cv.clientHeight; cv.width = w * d; cv.height = h * d; g.setTransform(d, 0, 0, d, 0, 0); };
    const mv = (e) => { const r = cv.getBoundingClientRect(); mx = e.clientX - r.left; my = e.clientY - r.top; };
    fit(); addEventListener('resize', fit); intro.addEventListener('pointermove', mv);
    const S = 26;
    // dot colour follows the theme (--dot is "r, g, b")
    let dot = '237,235,230';
    const readDot = () => { dot = getComputedStyle(document.documentElement).getPropertyValue('--dot').trim() || dot; };
    readDot(); addEventListener('ix-prefs', readDot);
    const tick = (now) => {
      const t = (now - t0) / 1000;
      g.clearRect(0, 0, w, h);
      const lx = w * (0.5 + 0.42 * Math.sin(t * 0.21)), ly = h * (0.45 + 0.3 * Math.sin(t * 0.33 + 1));
      for (let y = S / 2; y < h; y += S) for (let x = S / 2; x < w; x += S) {
        const dm = Math.hypot(x - mx, y - my), dl = Math.hypot(x - lx, y - ly);
        const near = Math.max(0, 1 - dm / 150), glow = Math.max(0, 1 - dl / (Math.max(w, h) * 0.45));
        const r = 0.8 + near * 2.6 + glow * 0.6;
        g.fillStyle = `rgba(${dot},${0.07 + glow * 0.16 + near * 0.55})`;
        g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill();
      }
      raf = requestAnimationFrame(tick);
    };
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) raf = requestAnimationFrame(tick); else tick(t0);
    return { stop() { cancelAnimationFrame(raf); removeEventListener('resize', fit); removeEventListener('ix-prefs', readDot); intro.removeEventListener('pointermove', mv); } };
  }

  /* ── start ── */
  applySort();
  apply(false);
  const routed = route();
  // arriving from the Instagram QR on a computer: the card is up, so open its share sheet
  if (new URLSearchParams(location.search).has('share')) {
    history.replaceState(null, '', location.pathname + location.hash);
    const m = decodeURIComponent(location.hash.slice(1)).match(/^(\d{1,3})(?:-|$)/);
    if (m && items[+m[1] - 1]) setTimeout(() => openShare(+m[1] - 1), 400);
  }
  if (!routed && store.get('ix-intro') !== '1') showIntro();
  $$('.col[data-col="all"]', tree).forEach((c) => c.classList.toggle('on', state.col === 'all'));
})();
