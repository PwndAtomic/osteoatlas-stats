// Diagnose page: (1) the error log, where and what went wrong, and (2) every usage event sorted into a category, so nothing is left out.
// It reads GET /stats of the Worker (errLog, events, eventsToday) and shows only numbers and the cleaned texts the Worker keeps.
(function () {
  'use strict';
  var base = String(window.STATS_URL || '').replace(/\/$/, '');
  var root = document.getElementById('root');
  var statusEl = document.getElementById('status');
  var fmt = function (n) { return Number(n || 0).toLocaleString('nl-NL'); };
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  var KIND = { js: 'Programmafout', promise: 'Belofte geweigerd', net: 'Netwerkverzoek mislukt', model: 'Model niet geladen', csp: 'Geblokkeerd door beveiliging (CSP)', res: 'Bestand niet geladen' };
  var WHERE = {
    js: 'bestand:regel van het script', promise: 'bestand:regel van het script', net: 'adres dat mislukte', model: 'adres van het model', csp: 'geblokkeerde regel (directive)', res: 'adres dat niet laadde'
  };
  var CATS = [
    ['Schermen en onderdelen', /^scr_/, 'Geopende schermen'],
    ['Lagen en laden', /^(lay|ld)_/, 'Lagen aangezet en laadsnelheid'],
    ['Quiz en flashcards', /^(qz|fl)_/, 'Gestart, afgemaakt, gestopt'],
    ['Zoeken', /^search/, 'Zoekopdrachten'],
    ['Knoppen en gereedschap', /^ui_/, 'Welke knoppen worden gebruikt (eerste klik per sessie)'],
    ['Rondleiding', /^tour/, 'Gestart, klaar, overgeslagen'],
    ['Notities, pins, delen', /^(note|pin|share)_/, 'Eigen gebruik en delen'],
    ['Beoordelingen', /^rate_/, 'Sterren en popup'],
    ['Prestaties', /^fps_/, 'Beeldsnelheid'],
    ['Fouten (tellers)', /^err_/, 'Aantal fouten per soort']
  ];
  function category(name) { for (var i = 0; i < CATS.length; i++) if (CATS[i][1].test(name)) return CATS[i][0]; return 'Overig'; }

  function ago(ms) {
    var s = Math.max(0, Math.round((Date.now() - ms) / 1000));
    if (s < 90) return s + ' s geleden';
    if (s < 5400) return Math.round(s / 60) + ' min geleden';
    if (s < 129600) return Math.round(s / 3600) + ' uur geleden';
    return Math.round(s / 86400) + ' dagen geleden';
  }
  function top(o, n) {
    var keys = Object.keys(o || {}).sort(function (a, b) { return o[b] - o[a]; }).slice(0, n || 3);
    return keys.length ? keys.map(function (k) { return k + ' (' + o[k] + ')'; }).join(', ') : '-';
  }

  function errors(d) {
    var log = d.errLog || [];
    root.appendChild(el('h2', '', 'Fouten: waar en wat'));
    var c = el('div', 'card');
    if (!log.length) {
      c.appendChild(el('div', '', 'Geen fouten met uitleg ontvangen. Dit vult zich zodra een bezoeker met de nieuwe versie (en de statistieken aan) een fout krijgt.'));
      c.appendChild(el('div', 'lab', 'De simpele teller staat in de gewone dashboard: ' + fmt(d.errorsToday) + ' fouten vandaag.'));
      root.appendChild(c); return;
    }
    var t = el('table'), head = el('tr');
    ['Soort', 'Waar', 'Wat', 'Aantal', 'Laatst', 'Platform en versie', 'Scherm', 'Laatste knop'].forEach(function (h) { head.appendChild(el('th', '', h)); });
    t.appendChild(head);
    log.forEach(function (g) {
      var r = el('tr');
      r.appendChild(el('td', 'bad', KIND[g.k] || g.k));
      r.appendChild(el('td', '', g.w || '-'));
      r.appendChild(el('td', '', g.m || '-'));
      r.appendChild(el('td', 'n', fmt(g.n)));
      r.appendChild(el('td', '', ago(g.l)));
      r.appendChild(el('td', '', top(g.p, 2) + ' \u00b7 ' + top(g.v, 2)));
      r.appendChild(el('td', '', top(g.s, 2)));
      r.appendChild(el('td', '', top(g.a, 2)));
      t.appendChild(r);
    });
    c.appendChild(t);
    var legend = Object.keys(WHERE).map(function (k) { return (KIND[k] || k) + ': Waar = ' + WHERE[k]; }).join(' | ');
    c.appendChild(el('div', 'lab', legend));
    c.appendChild(el('div', 'lab', 'Een regel is een groep van dezelfde fout; er worden hoogstens 80 groepen bewaard (de oudste verdwijnt eerst). Alleen aantallen, geen sessiecode, geen adres van de bezoeker.'));
    root.appendChild(c);
  }

  function categories(d) {
    var ev = d.events || {}, today = d.eventsToday || {};
    var groups = {};
    Object.keys(ev).forEach(function (k) { var c = category(k); (groups[c] = groups[c] || []).push(k); });
    root.appendChild(el('h2', '', 'Alle gebeurtenissen per categorie'));
    var grid = el('div', 'grid');
    var order = CATS.map(function (c) { return c[0]; }).concat(['Overig']);
    order.forEach(function (name) {
      var keys = groups[name];
      if (!keys || !keys.length) return;
      keys.sort(function (a, b) { return ev[b] - ev[a]; });
      var sum = 0, sumToday = 0;
      keys.forEach(function (k) { sum += ev[k]; sumToday += today[k] || 0; });
      var c = el('div', 'card');
      c.appendChild(el('strong', '', name + ': ' + fmt(sum) + ' (vandaag ' + fmt(sumToday) + ')'));
      var info = CATS.filter(function (x) { return x[0] === name; })[0];
      if (info) c.appendChild(el('div', 'lab', info[2]));
      keys.slice(0, 25).forEach(function (k) {
        var row = el('div', 'row'); row.appendChild(el('span', '', k));
        row.appendChild(el('span', 'v', fmt(ev[k]) + (today[k] ? ' \u00b7 vandaag ' + fmt(today[k]) : '')));
        c.appendChild(row);
      });
      if (keys.length > 25) c.appendChild(el('div', 'lab', '+ ' + (keys.length - 25) + ' meer'));
      grid.appendChild(c);
    });
    root.appendChild(grid);
    root.appendChild(el('div', 'lab', 'Alles wat niet in een categorie past staat onder Overig, zodat er niets wegvalt. Eigen computers kun je uitsluiten met ?owner=1 achter het adres van de site (en ?owner=0 om het weer aan te zetten).'));
  }

  function load() {
    if (!base) { statusEl.textContent = 'Zet STATS_URL in config.js.'; return; }
    fetch(base + '/stats', { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.json(); }).then(function (d) {
      root.textContent = '';
      errors(d); categories(d);
      statusEl.textContent = 'Bijgewerkt om ' + new Date(d.updated || Date.now()).toLocaleTimeString('nl-NL') + ' \u00b7 nu online: ' + fmt(d.live) + ' \u00b7 sessies totaal: ' + fmt(d.total);
    }).catch(function (e) { statusEl.textContent = ''; root.textContent = ''; root.appendChild(el('div', 'err', 'Kan de gegevens niet ophalen (' + e.message + ').')); });
  }
  load();
  setInterval(function () { if (!document.hidden) load(); }, 20000);
})();
