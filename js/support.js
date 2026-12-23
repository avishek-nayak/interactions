/* ─────────────────────────────────────────────────────────────
   Interactions · support
   "Support my endurance journey": one link, shown in two places:
   · a floating vertical tab on the right edge of every page
   · a quick-link button under the share options (js/app.js)
   Set the address once, here. An https:// link opens in a new tab;
   until one is set it goes to the contact page with "Support" chosen.
   ───────────────────────────────────────────────────────────── */
(function () {
  const SUPPORT = {
    url: 'contact.html?r=Support',            // ← put your support page here (https://…)
    label: 'Support my endurance journey',
    short: 'Support my journey',
    // a bicycle: the journey in one icon
    icon: (n = 16) => `<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="5.5" cy="16" r="3.5"/><circle cx="18.5" cy="16" r="3.5"/><path d="M5.5 16l4-7h6l3 7M9.5 9L12 16h-6.5M12 16l3.5-7M14 6h2.5"/></svg>`,
  };
  SUPPORT.external = /^https?:\/\//.test(SUPPORT.url);
  SUPPORT.attrs = () => `href="${SUPPORT.url}"${SUPPORT.external ? ' target="_blank" rel="noopener"' : ''}`;
  window.IX_SUPPORT = SUPPORT;

  function tab() {
    if (document.querySelector('.support-tab')) return;
    const a = document.createElement('a');
    a.className = 'support-tab';
    a.href = SUPPORT.url;
    if (SUPPORT.external) { a.target = '_blank'; a.rel = 'noopener'; }
    a.setAttribute('aria-label', SUPPORT.label);
    a.innerHTML = `<span class="st-ic">${SUPPORT.icon(15)}</span><span class="st-l">${SUPPORT.label}</span><span class="st-l st-s">${SUPPORT.short}</span>`;
    document.body.appendChild(a);
    document.body.classList.add('has-support');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', tab); else tab();
})();
