/* ─────────────────────────────────────────────────────────────
   Interactions · appearance
   Theme (dark, the default, or light) and site font (Karla, the default,
   or one of six). Loaded in <head> on every page so the saved choice is
   on <html> before the first paint; then an "Aa" button joins the nav.
   Demos keep Karla on their light artboards, whatever the site font.
   Choices live in localStorage: ix-theme, ix-font.
   ───────────────────────────────────────────────────────────── */
(function () {
  const root = document.documentElement;
  const THEMES = [['dark', 'Dark'], ['light', 'Light']];
  // [key, name, family for the preview, kind]
  const FONTS = [
    ['karla', 'Karla', "'Karla', sans-serif", 'Sans · default'],
    ['outfit', 'Outfit', "'Outfit', sans-serif", 'Geometric sans'],
    ['sora', 'Sora', "'Sora', sans-serif", 'Wide sans'],
    ['syne', 'Syne', "'Syne', sans-serif", 'Display sans'],
    ['jetbrains-mono', 'JetBrains Mono', "'JetBrains Mono', monospace", 'Monospace'],
    ['cormorant-garamond', 'Cormorant Garamond', "'Cormorant Garamond', serif", 'Display serif'],
    ['eb-garamond', 'EB Garamond', "'EB Garamond', serif", 'Book serif'],
  ];
  const BG = { dark: '#181818', light: '#ffffff' };
  const get = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const put = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} };

  const state = {
    theme: THEMES.some(([k]) => k === get('ix-theme')) ? get('ix-theme') : 'dark',
    font: FONTS.some(([k]) => k === get('ix-font')) ? get('ix-font') : 'karla',
  };
  function apply() {
    if (state.theme === 'dark') delete root.dataset.theme; else root.dataset.theme = state.theme;
    if (state.font === 'karla') delete root.dataset.font; else root.dataset.font = state.font;
    const m = document.querySelector('meta[name=theme-color]');
    if (m) m.content = BG[state.theme];
    window.dispatchEvent(new CustomEvent('ix-prefs', { detail: Object.assign({}, state) }));
  }
  apply();

  window.IXPrefs = {
    get: () => Object.assign({}, state),
    set(k, v) { state[k] = v; put('ix-' + k, (k === 'theme' && v === 'dark') || (k === 'font' && v === 'karla') ? null : v); apply(); sync(); },
    themes: THEMES, fonts: FONTS,
  };

  /* ── the menu ── */
  let btn = null, pop = null;
  const icon = {
    dark: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>',
    light: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/></svg>',
  };
  function build() {
    const nav = document.querySelector('.nav');
    if (!nav || btn) return;
    btn = document.createElement('button');
    btn.className = 'prefs-b';
    btn.type = 'button';
    btn.setAttribute('aria-haspopup', 'dialog');
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-controls', 'ixPrefs');
    btn.setAttribute('aria-label', 'Appearance: theme and font');
    btn.title = 'Appearance';
    btn.innerHTML = '<span class="prefs-aa" aria-hidden="true">Aa</span>';
    const menu = nav.querySelector('.nav-menu');
    nav.insertBefore(btn, menu || null);

    pop = document.createElement('div');
    pop.className = 'prefs';
    pop.id = 'ixPrefs';
    pop.hidden = true;
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', 'Appearance');
    pop.innerHTML = `
      <p class="prefs-h">Theme</p>
      <div class="prefs-seg" role="radiogroup" aria-label="Theme">${THEMES.map(([k, l]) => `<button type="button" role="radio" data-theme-k="${k}">${icon[k]}${l}</button>`).join('')}</div>
      <p class="prefs-h">Site font</p>
      <div class="prefs-fonts" role="radiogroup" aria-label="Site font">${FONTS.map(([k, l, fam, kind]) => `<button type="button" role="radio" data-font-k="${k}"><span class="pf-name" style="font-family:${fam}">${l}</span><span class="pf-kind">${kind}</span><span class="pf-aa" style="font-family:${fam}" aria-hidden="true">Ag</span></button>`).join('')}</div>
      <p class="prefs-note">The demos keep Karla on their light artboards, so they look the way they were designed.</p>
      <button type="button" class="prefs-reset">Back to dark &amp; Karla</button>`;
    document.body.appendChild(pop);

    btn.addEventListener('click', (e) => { e.stopPropagation(); toggle(pop.hidden); });
    pop.addEventListener('click', (e) => {
      const t = e.target.closest('[data-theme-k]'), f = e.target.closest('[data-font-k]');
      if (t) IXPrefs.set('theme', t.dataset.themeK);
      else if (f) IXPrefs.set('font', f.dataset.fontK);
      else if (e.target.closest('.prefs-reset')) { IXPrefs.set('theme', 'dark'); IXPrefs.set('font', 'karla'); }
    });
    // arrow keys move within a radio group
    pop.addEventListener('keydown', (e) => {
      const g = e.target.closest('[role=radiogroup]');
      if (!g || !/Arrow(Up|Down|Left|Right)/.test(e.key)) return;
      e.preventDefault();
      const items = [...g.querySelectorAll('[role=radio]')], i = items.indexOf(e.target.closest('[role=radio]'));
      const n = items[(i + (/Down|Right/.test(e.key) ? 1 : -1) + items.length) % items.length];
      n.focus(); n.click();
    });
    document.addEventListener('click', (e) => { if (!pop.hidden && !pop.contains(e.target)) toggle(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !pop.hidden) { e.stopPropagation(); toggle(false); btn.focus(); } }, true);
    window.addEventListener('resize', () => { if (!pop.hidden) place(); });
    sync();
  }
  function place() {
    const r = btn.getBoundingClientRect(), w = Math.min(320, innerWidth - 16);
    pop.style.width = w + 'px';
    pop.style.top = r.bottom + 'px';
    pop.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w)) + 'px';
  }
  function toggle(open) {
    pop.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
    btn.classList.toggle('on', open);
    if (open) { place(); const c = pop.querySelector('[aria-checked=true]'); c && c.focus({ preventScroll: true }); }
  }
  function sync() {
    if (!pop) return;
    pop.querySelectorAll('[data-theme-k]').forEach((b) => { const on = b.dataset.themeK === state.theme; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; });
    pop.querySelectorAll('[data-font-k]').forEach((b) => { const on = b.dataset.fontK === state.font; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; });
    pop.querySelector('.prefs-reset').hidden = state.theme === 'dark' && state.font === 'karla';
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
})();
