// The address of the Worker (without a slash at the end).
window.STATS_URL = 'https://osteoatlas-stats.pwndatomic.workers.dev';
// The repository whose release downloads are counted on the dashboard.
window.RELEASES_REPO = 'PwndAtomic/Vesalio';
// The usage sections (screens, funnels, layers, errors, performance, versions, downloads) are in usage.js;
// the list of recent connections, the busiest hours and the session length per platform are in recent.js;
// the tabs, the dropdowns and the folding cards are in layout.js and layout.css.
(function () {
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
