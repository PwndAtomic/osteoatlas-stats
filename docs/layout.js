// Layout for the statistics dashboard: the sections (every <h3> in <main>) become tabs, on a narrow screen the tabs turn into a dropdown,
// a second dropdown switches between "tabs" and "everything on one page", and every card can be folded by clicking its title.
// It only shows and hides what is already on the page (no element is moved or rebuilt), so index.html, usage.js and recent.js keep working as before.
// Sections that usage.js or recent.js add later get their own tab automatically. The choice is kept on this device (localStorage).
(function () {
  'use strict';
  var main = document.querySelector('main');
  if (!main) return;
  var K_TAB = 'osteo.stats.tab', K_VIEW = 'osteo.stats.view';
  var get = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
  var put = function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage not available */ } };
  var active = get(K_TAB) || '';
  var view = get(K_VIEW) === 'all' ? 'all' : 'tabs';
  var labels = [];
  var built = 0;

  var bar = document.createElement('div');
  bar.className = 'tabbar';
  var tabsBox = document.createElement('div');
  tabsBox.className = 'tabs';
  tabsBox.setAttribute('role', 'tablist');
  var pick = document.createElement('select');
  pick.className = 'pick';
  pick.setAttribute('aria-label', 'Onderdeel');
  var mode = document.createElement('select');
  mode.className = 'mode';
  mode.setAttribute('aria-label', 'Weergave');
  [['tabs', 'Tabbladen'], ['all', 'Alles op één pagina']].forEach(function (o) {
    var op = document.createElement('option');
    op.value = o[0];
    op.textContent = o[1];
    mode.appendChild(op);
  });
  mode.value = view;
  bar.appendChild(tabsBox);
  bar.appendChild(pick);
  bar.appendChild(mode);

  function always(c) {
    return c.tagName === 'FOOTER' || c.tagName === 'NOSCRIPT' || c.id === 'blockedCard' || !!(c.querySelector && c.querySelector('#dl'));
  }

  function tag() {
    var cur = null;
    Array.prototype.forEach.call(main.children, function (c) {
      if (c === bar) return;
      if (c.tagName === 'H3') {
        cur = c.textContent.trim();
        if (labels.indexOf(cur) < 0) labels.push(cur);
        c.setAttribute('data-tab', cur);
      } else if (always(c) || cur === null) {
        c.setAttribute('data-tab', '*');
      } else {
        c.setAttribute('data-tab', cur);
      }
    });
  }

  function build() {
    if (built === labels.length) return;
    built = labels.length;
    tabsBox.textContent = '';
    pick.textContent = '';
    labels.forEach(function (l) {
      var b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.textContent = l;
      b.addEventListener('click', function () { choose(l); });
      tabsBox.appendChild(b);
      var op = document.createElement('option');
      op.value = l;
      op.textContent = l;
      pick.appendChild(op);
    });
    if (!bar.parentNode) {
      var first = main.querySelector(':scope > h3');
      if (first) main.insertBefore(bar, first);
    }
  }

  function apply() {
    if (labels.length && labels.indexOf(active) < 0) active = labels[0];
    Array.prototype.forEach.call(tabsBox.children, function (b, i) { b.setAttribute('aria-selected', labels[i] === active ? 'true' : 'false'); });
    pick.value = active;
    mode.value = view;
    bar.classList.toggle('all', view === 'all');
    Array.prototype.forEach.call(main.children, function (c) {
      if (c === bar) return;
      var t = c.getAttribute('data-tab');
      c.classList.toggle('tab-off', view === 'tabs' && !!t && t !== '*' && t !== active);
    });
  }

  function choose(l) {
    active = l;
    put(K_TAB, l);
    apply();
    window.scrollTo({ top: 0 });
  }

  function folds() {
    Array.prototype.forEach.call(main.querySelectorAll('.card > h2:first-child'), function (h) {
      if (h.hasAttribute('data-fold')) return;
      h.setAttribute('data-fold', '');
      h.setAttribute('tabindex', '0');
      h.setAttribute('role', 'button');
      h.setAttribute('aria-expanded', 'true');
    });
  }
  function toggle(h) {
    var card = h.parentNode;
    var closed = card.classList.toggle('collapsed');
    h.setAttribute('aria-expanded', closed ? 'false' : 'true');
  }
  main.addEventListener('click', function (e) {
    var h = e.target.closest ? e.target.closest('h2[data-fold]') : null;
    if (h && main.contains(h)) toggle(h);
  });
  main.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var h = e.target.closest ? e.target.closest('h2[data-fold]') : null;
    if (h && e.target === h) { e.preventDefault(); toggle(h); }
  });

  pick.addEventListener('change', function () { choose(pick.value); });
  mode.addEventListener('change', function () { view = mode.value === 'all' ? 'all' : 'tabs'; put(K_VIEW, view); apply(); });

  var queued = 0;
  function refresh() {
    queued = 0;
    tag();
    build();
    folds();
    apply();
  }
  function schedule() { if (!queued) queued = window.requestAnimationFrame(refresh); }
  new MutationObserver(schedule).observe(main, { childList: true });
  refresh();
})();
