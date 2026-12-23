/* ─────────────────────────────────────────────────────────────
   Interactions · version
   MAJOR.MINOR.PATCH (date), counted by hand:
   · MAJOR  +1 each time new interactions are added
   · MINOR  +1 each time a feature is added (copy, share, themes…)
   · PATCH  +1 each time something that didn't work is fixed
   The numbers only go up; none of them resets the others.
   Bump the number and the date here; every footer shows it.
   ───────────────────────────────────────────────────────────── */
(function () {
  const V = { major: 16, minor: 4, patch: 12, date: '2026-12-23' };
  V.text = `${V.major}.${V.minor}.${V.patch}`;
  window.IX_VERSION = V;
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const fill = () => document.querySelectorAll('[data-version]').forEach((el) => {
    el.textContent = `Version ${V.text} (${V.date})`;
    el.title = `${plural(V.major, 'interaction release', 'interaction releases')} · ${plural(V.minor, 'feature', 'features')} · ${plural(V.patch, 'fix', 'fixes')}`;
    el.setAttribute('aria-label', `Version ${V.text}, ${V.date}: ${el.title}`);
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fill); else fill();
})();
