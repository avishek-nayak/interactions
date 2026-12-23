/* ─────────────────────────────────────────────────────────────
   Interactions · support
   "Support my endurance journey": a small window with a UPI QR code,
   the UPI ID to copy and, on phones, a button that opens a UPI app.
   It opens from two places:
   · a floating vertical tab on the right edge of every page
   · the support row under the share options (js/app.js)
   Everything is set here, once: the UPI ID, the QR image and the words.
   ───────────────────────────────────────────────────────────── */
(function () {
  const SUPPORT = {
    upi: 'avisheknayak.13@kotakbank',          // shown and copied; also used for the "Open UPI app" link
    qr: 'img/support-qr.png',                 // the QR code to scan
    label: 'Support my endurance journey',
    short: 'Support my journey',
    title: 'Pay as you wish',
    note: 'This goes into funding my endurance journey.',
    // a bicycle: the journey in one icon
    icon: (n = 16) => `<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="5.5" cy="16" r="3.5"/><circle cx="18.5" cy="16" r="3.5"/><path d="M5.5 16l4-7h6l3 7M9.5 9L12 16h-6.5M12 16l3.5-7M14 6h2.5"/></svg>`,
  };
  // the payment link a UPI app understands; the payer picks the amount
  SUPPORT.payLink = () => `upi://pay?pa=${encodeURIComponent(SUPPORT.upi)}&cu=INR&tn=${encodeURIComponent('Endurance journey')}`;

  const ic = {
    close: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    copy: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>',
    check: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    out: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 5h5v5M19 5l-8 8M17 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h4"/></svg>',
  };

  let el = null, back = null;
  const isOpen = () => !!el && !el.hidden;

  function build() {
    el = document.createElement('div');
    el.className = 'sp-back';
    el.hidden = true;
    el.innerHTML = `
      <div class="sp" role="dialog" aria-modal="true" aria-labelledby="spTitle">
        <header class="sp-h"><span class="sp-ic">${SUPPORT.icon(16)}</span><h3 id="spTitle">${SUPPORT.label}</h3><button class="sp-x" aria-label="Close">${ic.close}</button></header>
        <div class="sp-body">
          <figure class="sp-qr"><img src="${SUPPORT.qr}" width="220" height="220" alt="UPI QR code for ${SUPPORT.upi}"><figcaption>Scan with any UPI app</figcaption></figure>
          <div class="sp-txt"><b>${SUPPORT.title}</b><p>${SUPPORT.note}</p></div>
          <div class="sp-id"><span class="sp-idt"><span class="sp-k">UPI ID</span><code>${SUPPORT.upi}</code></span><button class="b sp-copy">${ic.copy}<span>Copy</span></button></div>
          <a class="b b-primary sp-pay" href="${SUPPORT.payLink()}">${ic.out}Open UPI app</a>
          <p class="sp-thanks">Any amount helps. Thank you for riding along.</p>
        </div>
      </div>`;
    document.body.appendChild(el);
    el.addEventListener('click', (e) => { if (e.target === el || e.target.closest('.sp-x')) close(); });
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
      if (e.key !== 'Tab') return;
      const f = [...el.querySelectorAll('button, a[href]')].filter((x) => x.offsetParent);
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    });
    const cp = el.querySelector('.sp-copy');
    cp.onclick = async () => {
      let ok = false;
      try { await navigator.clipboard.writeText(SUPPORT.upi); ok = true; } catch (e) {
        const r = document.createRange(); r.selectNodeContents(el.querySelector('.sp-id code'));
        const s = getSelection(); s.removeAllRanges(); s.addRange(r);
        try { ok = document.execCommand('copy'); } catch (e2) {}
      }
      cp.innerHTML = ok ? `${ic.check}<span>Copied</span>` : `${ic.copy}<span>Select & copy</span>`;
      cp.classList.toggle('done', ok);
      clearTimeout(cp._t); cp._t = setTimeout(() => { cp.innerHTML = `${ic.copy}<span>Copy</span>`; cp.classList.remove('done'); }, 1800);
    };
  }
  function open(from) {
    if (!el) build();
    back = from || document.activeElement;
    el.hidden = false;
    document.documentElement.classList.add('sp-on');
    setTimeout(() => el.querySelector('.sp-copy').focus({ preventScroll: true }), 30);
  }
  function close() {
    if (!isOpen()) return;
    el.hidden = true;
    document.documentElement.classList.remove('sp-on');
    if (back && back.isConnected && back.focus) back.focus({ preventScroll: true });
  }
  Object.assign(SUPPORT, { open, close, isOpen });
  window.IX_SUPPORT = SUPPORT;

  function tab() {
    if (document.querySelector('.support-tab')) return;
    const b = document.createElement('button');
    b.className = 'support-tab';
    b.type = 'button';
    b.setAttribute('aria-haspopup', 'dialog');
    b.setAttribute('aria-label', SUPPORT.label);
    b.innerHTML = `<span class="st-ic">${SUPPORT.icon(15)}</span><span class="st-l">${SUPPORT.label}</span><span class="st-l st-s">${SUPPORT.short}</span>`;
    b.onclick = () => open(b);
    document.body.appendChild(b);
    document.body.classList.add('has-support');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', tab); else tab();
})();
