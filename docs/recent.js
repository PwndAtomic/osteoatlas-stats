// The list of recent connections of the dashboard: when, from where, with what, how long and what was done, plus filters, search, sorting, a CSV download,
// the busiest hours (weekday and hour) and the average session length per platform. It builds its own sections below the page and reads /recent and /stats of the Worker.
// Only coarse data: a line has no session code, no address and no position, and the Worker keeps lines for 14 days (at most 200).
(function () {
  'use strict';
  var base = String(window.STATS_URL || '').replace(/\/$/, '');
  var main = document.querySelector('main');
  var footer = main && main.querySelector('footer');
  if (!main || !base) return;

  var fmt = function (n) { return Number(n || 0).toLocaleString('nl-NL'); };
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  var PF = { web: 'Website', ios: 'iPhone-app', android: 'Android-app', desktop: 'Windows-app' };
  var DV = { phone: 'Telefoon', tablet: 'Tablet', desktop: 'Computer' };
  var OS = { windows: 'Windows', macos: 'macOS', ios: 'iOS', android: 'Android', linux: 'Linux', other: 'Anders' };
  var BR = { chrome: 'Chrome', safari: 'Safari', firefox: 'Firefox', edge: 'Edge', samsung: 'Samsung Internet', opera: 'Opera', other: 'Anders' };
  var MODE = { browser: 'In de browser', installed: 'Geïnstalleerd' };
  var VP = { xs: 'smal (onder 480 px)', sm: '480 tot 768 px', md: '768 tot 1100 px', lg: '1100 tot 1600 px', xl: '1600 px of breder' };
  var REF = { direct: 'Rechtstreeks', github: 'GitHub', google: 'Google', bing: 'Bing', duckduckgo: 'DuckDuckGo', social: 'Sociale media', other: 'Andere site' };
  var LOAD = { fast: 'snel', ok: 'gewoon', slow: 'traag' };
  var QUAL = { eco: 'Zuinig', low: 'Laag', medium: 'Gemiddeld', high: 'Hoog' };
  var VIS = { v1: 'eerste bezoek', v2_5: '2 tot 5 bezoeken', v6: '6 bezoeken of meer' };
  var CONN = { c2g: '2G', c3g: '3G', c4g: '4G of sneller', unknown: 'onbekend' };
  var SCREEN = { ct_slices: 'CT-doorsneden', ct_doorsneden: 'CT-doorsneden', quiz: 'Quiz', flashcards: 'Flashcards', study: 'Study+', atlas: 'Atlas', course: 'Cursus', cursus: 'Cursus', ear: 'Oor', oor: 'Oor', settings: 'Instellingen', instellingen: 'Instellingen', shortcuts: 'Sneltoetsen', sneltoetsen: 'Sneltoetsen', about: 'Over', over: 'Over', credits: 'Bronnen' };
  var DAYS = ['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za'];
  var PF_COL = { web: '#59d2e0', ios: '#b48cff', android: '#7be08c', desktop: '#ffb347', other: '#93a0b5' };

  var countryNames = null;
  try { countryNames = new Intl.DisplayNames(['nl'], { type: 'region' }); } catch (e) { countryNames = null; }
  function country(cc) { try { return (countryNames && cc && countryNames.of(cc)) || cc || ''; } catch (e) { return cc || ''; } }
  function place(r) { var parts = []; if (r.n) parts.push(r.n); var reg = r.r ? r.r.slice(3) : ''; if (reg && reg !== r.n) parts.push(reg); if (r.c) parts.push(country(r.c)); return parts.join(', ') || 'Onbekend'; }
  function span(sec) { sec = Math.max(0, Math.round(sec)); if (sec >= 3600) return Math.floor(sec / 3600) + ' u ' + Math.floor((sec % 3600) / 60) + ' m'; if (sec >= 60) return Math.floor(sec / 60) + ' m ' + (sec % 60) + ' s'; return sec + ' s'; }
  function ago(ms, now) { var s = Math.max(0, Math.round((now - ms) / 1000)); if (s < 60) return s + ' sec geleden'; if (s < 3600) return Math.round(s / 60) + ' min geleden'; if (s < 86400) return Math.round(s / 3600) + ' uur geleden'; return Math.round(s / 86400) + ' dagen geleden'; }
  function when(ms, utc) { try { return new Date(ms).toLocaleString('nl-NL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: utc ? 'UTC' : undefined }); } catch (e) { return new Date(ms).toISOString(); } }
  function median(a) { if (!a.length) return 0; var b = a.slice().sort(function (x, y) { return x - y; }); return b[Math.floor(b.length / 2)]; }

  // ---- pure helpers (also used by the test)
  var PERIOD = { open: 0, h1: 3600000, h24: 86400000, d7: 7 * 86400000, d14: 14 * 86400000 };
  function filterRows(rows, f, now) {
    var q = String(f.q || '').toLowerCase().trim();
    var out = rows.filter(function (r) {
      if (f.platform && r.p !== f.platform) return false;
      if (f.period === 'open') { if (!r.open) return false; }
      else if (PERIOD[f.period] && now - r.e > PERIOD[f.period]) return false;
      if (f.errors && !r.nr) return false;
      if (q) {
        var hay = [place(r), r.c, r.n, r.v, PF[r.p], DV[r.dv], (r.sc || []).map(function (s) { return SCREEN[s] || s; }).join(' '), (r.x && r.x.browser) || '', (r.x && r.x.os) || ''].join(' ').toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
    var by = { new: function (a, b) { return b.t - a.t; }, long: function (a, b) { return b.d - a.d; }, busy: function (a, b) { return (b.ne + b.ns) - (a.ne + a.ns); } };
    return out.sort(by[f.sort] || by['new']);
  }
  function summary(rows) {
    var d = rows.map(function (r) { return r.d; }), n = rows.length, sum = d.reduce(function (a, b) { return a + b; }, 0);
    var places = {}; rows.forEach(function (r) { if (r.c || r.n) places[(r.c || '') + '|' + (r.n || '')] = 1; });
    return { n: n, avg: n ? sum / n : 0, med: median(d), max: d.length ? Math.max.apply(null, d) : 0, act: n ? rows.reduce(function (a, r) { return a + r.a; }, 0) / n : 0, short: rows.filter(function (r) { return r.d < 30; }).length, errs: rows.filter(function (r) { return r.nr > 0; }).length, places: Object.keys(places).length };
  }
  function csvCell(v) { var s = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
  function toCsv(rows) {
    var head = ['start_utc', 'eind_utc', 'duur_s', 'actief_pct', 'land', 'regio', 'plaats', 'platform', 'apparaat', 'taal', 'versie', 'browser', 'systeem', 'modus', 'scherm', 'via', 'laadsnelheid', 'kwaliteit', 'bezoeken', 'gebeurtenissen', 'structuren', 'fouten', 'schermen', 'open'];
    var lines = [head.join(',')];
    rows.forEach(function (r) {
      var x = r.x || {};
      lines.push([new Date(r.t).toISOString(), new Date(r.e).toISOString(), r.d, r.a, r.c, r.r, r.n, r.p, r.dv, r.g, r.v, x.browser, x.os, x.mode, x.viewport, x.ref, x.load, x.quality, x.visits, r.ne, r.ns, r.nr, (r.sc || []).join(' '), r.open ? 'ja' : 'nee'].map(csvCell).join(','));
    });
    return lines.join('\n');
  }
  window.__recent = { filterRows: filterRows, summary: summary, toCsv: toCsv, place: place };

  // ---- the page
  var style = el('style');
  style.textContent = '.rc-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0}.rc-bar select,.rc-bar input[type=search]{background:var(--card);color:var(--text);border:1px solid var(--line);border-radius:9px;padding:6px 10px;font:inherit;font-size:13px}.rc-bar input[type=search]{min-width:180px;flex:1}.rc-bar label{font-size:13px;color:var(--mute);display:flex;gap:6px;align-items:center}'
    + '.rc-row{display:grid;grid-template-columns:1.1fr 2fr 1.2fr .7fr .8fr .6fr 1.4fr .8fr;gap:8px;padding:6px;border-bottom:1px solid var(--line);font-size:13px;align-items:center;cursor:pointer}.rc-row.head{cursor:default;color:var(--mute);font-size:11px;text-transform:uppercase;letter-spacing:.06em}.rc-row:hover:not(.head){background:var(--bar)}'
    + '.rc-row>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.rc-det{padding:8px 12px 12px;border-bottom:1px solid var(--line);font-size:13px;color:var(--mute);display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:4px 16px}.rc-det b{color:var(--text);font-weight:600}'
    + '.rc-badge{display:inline-block;padding:0 7px;border-radius:999px;background:var(--bar);font-size:11px;margin-right:4px}.rc-badge.err{background:rgba(255,120,100,.2);color:#ff9b8c}.rc-dot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px}'
    + '.rc-heat{display:grid;grid-template-columns:34px repeat(24,minmax(0,1fr));gap:2px;font-size:10px;color:var(--mute)}.rc-heat i{display:block;height:18px;border-radius:3px;background:var(--line)}.rc-heat span{line-height:18px}'
    + '@media (max-width:760px){.rc-row{grid-template-columns:1.4fr 2fr .8fr .8fr}.rc-row .rc-h{display:none}}';
  document.head.appendChild(style);

  var h = el('h3', '', 'Recente verbindingen'); var g = el('div'); main.insertBefore(h, footer); main.insertBefore(g, footer);
  var tiles = el('div', 'grid'); g.appendChild(tiles);
  var card = el('div', 'card wide'); g.appendChild(card);
  var bar = el('div', 'rc-bar'); card.appendChild(bar);
  function select(opts, val) { var s = el('select'); opts.forEach(function (o) { var op = el('option', '', o[1]); op.value = o[0]; s.appendChild(op); }); s.value = val; return s; }
  var selPeriod = select([['d14', 'Laatste 14 dagen'], ['d7', 'Laatste 7 dagen'], ['h24', 'Laatste 24 uur'], ['h1', 'Laatste uur'], ['open', 'Alleen nu open']], 'h24');
  var selPf = select([['', 'Alle platforms'], ['web', 'Website'], ['ios', 'iPhone-app'], ['android', 'Android-app'], ['desktop', 'Windows-app']], '');
  var selSort = select([['new', 'Nieuwste eerst'], ['long', 'Langste eerst'], ['busy', 'Meeste activiteit eerst']], 'new');
  var q = el('input'); q.type = 'search'; q.placeholder = 'Zoek op plaats, land, versie, scherm...';
  var lbErr = el('label'); var cbErr = el('input'); cbErr.type = 'checkbox'; lbErr.appendChild(cbErr); lbErr.appendChild(document.createTextNode('Alleen met fouten'));
  var lbUtc = el('label'); var cbUtc = el('input'); cbUtc.type = 'checkbox'; lbUtc.appendChild(cbUtc); lbUtc.appendChild(document.createTextNode('Tijden in UTC'));
  var btn = el('button', 'btn', 'Download CSV'); btn.type = 'button';
  [selPeriod, selPf, selSort, q, lbErr, lbUtc, btn].forEach(function (x) { bar.appendChild(x); });
  var head = el('div', 'rc-row head'); ['Start', 'Plaats', 'Platform', 'Versie', 'Duur', 'Actief', 'Gedaan', 'Status'].forEach(function (t, i) { head.appendChild(el('span', i === 2 || i === 5 || i === 6 ? 'rc-h' : '', t)); }); card.appendChild(head);
  var list = el('div'); card.appendChild(list);
  var note = el('div', 'lab'); card.appendChild(note);
  note.textContent = 'Een regel verschijnt als een sessie is afgelopen (90 seconden zonder teken van leven) en blijft 14 dagen bewaard, hoogstens 200 regels. Er staat geen sessiecode, adres of positie in; plaats en land komen van het netwerk en zijn een schatting. Klik op een regel voor meer.';

  var h2 = el('h3', '', 'Drukte en duur'); var g2 = el('div', 'grid w2'); main.insertBefore(h2, footer); main.insertBefore(g2, footer);
  var cHeat = el('div', 'card'); cHeat.appendChild(el('h2', '', 'Nieuwe sessies per weekdag en uur (jouw tijd)')); var heat = el('div', 'rc-heat'); cHeat.appendChild(heat); var heatNote = el('div', 'lab'); cHeat.appendChild(heatNote); g2.appendChild(cHeat);
  var cDur = el('div', 'card'); cDur.appendChild(el('h2', '', 'Gemiddelde sessieduur per platform')); var durBox = el('div'); cDur.appendChild(durBox); g2.appendChild(cDur);

  var data = { rows: [], now: Date.now() };
  var open = {};

  function tile(label, value) { var c = el('div', 'card'); c.appendChild(el('div', 'big sm', value)); c.appendChild(el('div', 'lab', label)); return c; }
  function current() { return filterRows(data.rows, { period: selPeriod.value, platform: selPf.value, sort: selSort.value, q: q.value, errors: cbErr.checked }, data.now); }

  function render() {
    var rows = current(), s = summary(rows), now = data.now, utc = cbUtc.checked;
    tiles.textContent = '';
    [['Verbindingen in deze selectie', fmt(s.n)], ['Gemiddelde duur', span(s.avg)], ['Middelste duur', span(s.med)], ['Langste', span(s.max)], ['Gemiddeld actief bediend', Math.round(s.act) + '%'], ['Korte bezoeken (onder 30 s)', fmt(s.short)], ['Met fouten', fmt(s.errs)], ['Verschillende plaatsen', fmt(s.places)]].forEach(function (t) { tiles.appendChild(tile(t[0], t[1])); });
    list.textContent = '';
    if (!rows.length) list.appendChild(el('div', 'lab', 'Geen verbindingen in deze selectie.'));
    rows.slice(0, 200).forEach(function (r, i) {
      var key = r.t + '|' + r.p + '|' + r.n;
      var row = el('div', 'rc-row');
      var st = el('span', '', when(r.t, utc)); st.title = ago(r.t, now); row.appendChild(st);
      row.appendChild(el('span', '', place(r)));
      var pf = el('span', 'rc-h'); var dot = el('i', 'rc-dot'); dot.style.background = PF_COL[r.p] || PF_COL.other; pf.appendChild(dot); pf.appendChild(document.createTextNode((PF[r.p] || r.p || '?') + (r.dv ? ' \u00b7 ' + (DV[r.dv] || r.dv) : ''))); row.appendChild(pf);
      row.appendChild(el('span', '', r.v || '-'));
      row.appendChild(el('span', '', span(r.d)));
      row.appendChild(el('span', 'rc-h', r.a + '%'));
      var did = el('span', 'rc-h'); (r.sc || []).slice(0, 3).forEach(function (sc) { did.appendChild(el('span', 'rc-badge', SCREEN[sc] || sc)); }); if (r.nr) did.appendChild(el('span', 'rc-badge err', r.nr + (r.nr === 1 ? ' fout' : ' fouten'))); if (!(r.sc || []).length && !r.nr) did.textContent = r.ns ? r.ns + ' structuren' : '-'; row.appendChild(did);
      var state = el('span'); var pill = el('span', 'state ' + (r.open ? 'on' : 'off'), r.open ? 'open' : 'afgesloten'); state.appendChild(pill); row.appendChild(state);
      row.addEventListener('click', function () { open[key] = !open[key]; render(); });
      list.appendChild(row);
      if (open[key]) {
        var x = r.x || {}, det = el('div', 'rc-det');
        [['Begin', when(r.t, utc) + (utc ? ' UTC' : '')], ['Einde', r.open ? 'nog open' : when(r.e, utc)], ['Duur', span(r.d)], ['Actief bediend', r.a + '% van de tijd'],
          ['Browser', BR[x.browser] || '-'], ['Systeem', OS[x.os] || '-'], ['Gebruikt als', MODE[x.mode] || '-'], ['Schermbreedte', VP[x.viewport] || '-'], ['Verbinding', CONN[x.conn] || '-'],
          ['Gekomen via', REF[x.ref] || '-'], ['Laadsnelheid', LOAD[x.load] || '-'], ['Kwaliteitsstand', QUAL[x.quality] || '-'], ['Eerder bezocht', VIS[x.visits] || '-'], ['Taal van de app', r.g || '-'],
          ['Geopende schermen', (r.sc || []).map(function (s) { return SCREEN[s] || s; }).join(', ') || '-'], ['Handelingen', fmt(r.ne)], ['Structuren bekeken', fmt(r.ns)], ['Fouten', fmt(r.nr)]
        ].forEach(function (p) { var d = el('div'); d.appendChild(el('b', '', p[0] + ': ')); d.appendChild(document.createTextNode(p[1])); det.appendChild(d); });
        list.appendChild(det);
      }
    });
    if (rows.length > 200) list.appendChild(el('div', 'lab', 'De eerste 200 regels van ' + fmt(rows.length) + ' staan hier.'));
  }

  function renderHeat(hw, durBy) {
    heat.textContent = '';
    var arr = Array.isArray(hw) && hw.length === 168 ? hw : new Array(168).fill(0);
    var shift = Math.round(-new Date().getTimezoneOffset() / 60), loc = new Array(168).fill(0), max = 1;
    arr.forEach(function (v, i) { var j = ((i + shift) % 168 + 168) % 168; loc[j] += v; });
    loc.forEach(function (v) { if (v > max) max = v; });
    heat.appendChild(el('span', '', ''));
    for (var hh = 0; hh < 24; hh++) heat.appendChild(el('span', '', hh % 3 === 0 ? String(hh) : ''));
    var order = [1, 2, 3, 4, 5, 6, 0];
    order.forEach(function (d) {
      heat.appendChild(el('span', '', DAYS[d]));
      for (var k = 0; k < 24; k++) { var v = loc[d * 24 + k], c = el('i'); if (v) { c.style.background = 'var(--acc)'; c.style.opacity = String(0.18 + 0.82 * (v / max)); } c.title = DAYS[d] + ' ' + k + ':00: ' + v + ' nieuwe sessies'; heat.appendChild(c); }
    });
    var total = loc.reduce(function (a, b) { return a + b; }, 0), best = 0; loc.forEach(function (v, i) { if (v > loc[best]) best = i; });
    heatNote.textContent = total ? 'Drukste moment: ' + DAYS[Math.floor(best / 24)] + ' rond ' + (best % 24) + ':00 (' + loc[best] + ' van ' + fmt(total) + ' sessies). Telt sinds deze functie bestaat.' : 'Nog geen gegevens: dit vult zich met nieuwe sessies.';
    durBox.textContent = '';
    var keys = Object.keys(durBy || {}).filter(function (k) { return durBy[k].n; });
    if (!keys.length) durBox.textContent = '-';
    keys.sort(function (a, b) { return durBy[b].sum / durBy[b].n - durBy[a].sum / durBy[a].n; });
    var top = keys.length ? durBy[keys[0]].sum / durBy[keys[0]].n : 1;
    keys.forEach(function (k) { var avg = durBy[k].sum / durBy[k].n / 1000, pct = Math.round((avg * 1000 / top) * 100); var row = el('div', 'row'); row.style.backgroundImage = 'linear-gradient(90deg, var(--bar) ' + pct + '%, transparent ' + pct + '%)'; row.appendChild(el('span', '', PF[k] || k)); var v = el('span', 'v', span(avg)); v.appendChild(el('span', 'p', fmt(durBy[k].n) + ' sessies')); row.appendChild(v); durBox.appendChild(row); });
  }

  function loadRecent() {
    fetch(base + '/recent', { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then(function (d) { data = { rows: d.rows || [], now: d.now || Date.now() }; render(); })
      .catch(function () { note.textContent = 'De recente verbindingen konden niet worden geladen (is de nieuwste Worker uitgerold?).'; });
  }
  function loadStats() {
    fetch(base + '/stats', { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then(function (d) { renderHeat(d.hw, d.durBy); }).catch(function () { /* the main script shows the error */ });
  }

  [selPeriod, selPf, selSort, cbErr, cbUtc].forEach(function (x) { x.addEventListener('change', render); });
  q.addEventListener('input', render);
  btn.addEventListener('click', function () {
    var blob = new Blob(['\ufeff' + toCsv(current())], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'vesalio-verbindingen.csv'; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  });
  loadRecent(); loadStats();
  setInterval(function () { if (!document.hidden) loadRecent(); }, 15000);
  setInterval(function () { if (!document.hidden) loadStats(); }, 60000);
})();
