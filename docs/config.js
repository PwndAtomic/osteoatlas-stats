// The address of the Worker (without a slash at the end).
window.STATS_URL = 'https://osteoatlas-stats.pwndatomic.workers.dev';
// The repository whose release downloads are counted on the dashboard.
// Still the Vesalio releases: PwndAtomic/anatavio has no release yet. When the first Anatavio release is published, change this to 'PwndAtomic/anatavio'.
window.RELEASES_REPO = 'PwndAtomic/Vesalio';
// The name shown on the dashboard. The numbers are the same as before: the Worker does not store the name of the app, so Vesalio and Anatavio are counted together.
window.APP_NAME = 'Anatavio';
// The usage sections (screens, funnels, layers, errors, performance, versions, downloads) are in usage.js;
// the list of recent connections, the busiest hours and the session length per platform are in recent.js;
// the tabs, the dropdowns and the folding cards are in layout.js and layout.css.
(function () {
  var name = String(window.APP_NAME || '').trim();
  if (name) {
    document.title = name + ' statistieken';
    var h = document.querySelector('main h1');
    if (h) h.textContent = name + ' statistieken';
  }
  var css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = 'layout.css';
  document.head.appendChild(css);
  ['usage.js', 'recent.js', 'layout.js'].forEach(function (f) {
    var s = document.createElement('script');
    s.src = f;
    s.defer = true;
    document.head.appendChild(s);
  });
})();
