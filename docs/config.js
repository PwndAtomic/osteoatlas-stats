// The address of the Worker (without a slash at the end).
window.STATS_URL = 'https://osteoatlas-stats.pwndatomic.workers.dev';
// The repository whose release downloads are counted on the dashboard.
window.RELEASES_REPO = 'PwndAtomic/Vesalio';
// The usage sections (screens, funnels, layers, errors, performance, versions, downloads) are in usage.js.
(function () {
  var s = document.createElement('script');
  s.src = 'usage.js';
  s.defer = true;
  document.head.appendChild(s);
})();
