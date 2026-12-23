/* Interactions · content pages: the nav menu on small screens */
(function () {
  const m = document.getElementById('navMenu'), l = document.getElementById('navLinks');
  if (m && l) m.onclick = () => { const o = l.classList.toggle('open'); m.setAttribute('aria-expanded', o); };
})();
