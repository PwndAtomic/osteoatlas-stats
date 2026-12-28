// The usage part of the dashboard: which screens are opened, the funnels of quiz and flashcards, which layers and structures, searches that found nothing,
// errors per platform and version, performance classes, the version overview, the ratings (stars) and shares, and the release downloads. It builds its own sections below the page
// and reads the same /stats of the Worker (every 15 seconds) and the public release list of GitHub.
(function () {
  'use strict';
  var base = String(window.STATS_URL || '').replace(/\/$/, '');
  var repo = String(window.RELEASES_REPO || '');
  var fmt = function (n) { return Number(n || 0).toLocaleString('nl-NL'); };
  var main = document.querySelector('main');
  var footer = main && main.querySelector('footer');
  if (!main || !base) return;

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function card(title) { var c = el('div', 'card'); c.appendChild(el('h2', '', title)); var box = el('div'); c.appendChild(box); return { card: c, box: box }; }
  function section(title) { var h = el('h3', '', title); var g = el('div', 'grid'); main.insertBefore(h, footer); main.insertBefore(g, footer); return g; }

  var SCREEN = {
    ct_slices: 'CT-doorsneden', ct_doorsneden: 'CT-doorsneden', quiz: 'Quiz', flashcards: 'Flashcards', study: 'Study+', atlas: 'Atlas', course: 'Cursus', cursus: 'Cursus', ear: 'Oor', oor: 'Oor',
    settings: 'Instellingen', instellingen: 'Instellingen', shortcuts: 'Sneltoetsen', sneltoetsen: 'Sneltoetsen', about: 'Over', over: 'Over', credits: 'Bronnen'
  };
  var FEATURE = {
    share_view: 'Gezichtspunt gedeeld', note_add: 'Notitie gemaakt', pin_add: 'Pin geplaatst', whatsnew: 'Wat is nieuw geopend', keys_open: 'Sneltoetsenoverzicht geopend', search: 'Zoekopdrachten', search_empty: 'Zoekopdrachten zonder resultaat'
  };
  var LAYER = { skeleton: 'Skelet', joints: 'Gewrichten', ligaments: 'Banden', muscles: 'Spieren', nerves: 'Zenuwen', vessels: 'Vaten', organs: 'Organen', insertions: 'Aanhechtingen', bodyregions: 'Lichaamsgebieden', reference: 'Referentie' };
  var ERRK = { err_model: 'Modelfout', err_js: 'Programmafout', err_load: 'Laadfout' };
  var PF = { web: 'Website', ios: 'iPhone-app', android: 'Android-app', desktop: 'Windows-app' };

  function list(box, obj, names, limit) {
    box.textContent = '';
    var keys = Object.keys(obj || {}), sum = 0;
    keys.forEach(function (k) { sum += Number(obj[k]) || 0; });
    keys.sort(function (a, b) { return obj[b] - obj[a]; });
    keys = keys.slice(0, limit || 10);
    if (!keys.length) { box.textContent = '-'; return; }
    keys.forEach(function (k) {
      var pct = sum ? Math.round((obj[k] / sum) * 100) : 0;
      var row = el('div', 'row');
      row.style.backgroundImage = 'linear-gradient(90deg, var(--bar) ' + pct + '%, transparent ' + pct + '%)';
      row.appendChild(el('span', '', (names && names[k]) || k));
      var v = el('span', 'v', fmt(obj[k])); v.appendChild(el('span', 'p', pct + '%')); row.appendChild(v);
      box.appendChild(row);
    });
  }
  function prefixed(ev, pre) { var o = {}; Object.keys(ev || {}).forEach(function (k) { if (k.indexOf(pre) === 0) o[k.slice(pre.length)] = ev[k]; }); return o; }
  function pctOf(a, b) { return b ? Math.round((a / b) * 100) + '%' : '-'; }
  function ver(a, b) { var x = a.split('.').map(Number), y = b.split('.').map(Number); for (var i = 0; i < Math.max(x.length, y.length); i++) { var p = x[i] || 0, q = y[i] || 0; if (p !== q) return p - q; } return 0; }
  function plainRow(box, label, value, extra) {
    var row = el('div', 'row'); row.appendChild(el('span', '', label));
    var v = el('span', 'v', String(value)); if (extra) v.appendChild(el('span', 'p', extra)); row.appendChild(v); box.appendChild(row);
  }

  var g1 = section('Gebruik per onderdeel');
  var cScreens = card('Geopende schermen (totaal)'), cScreensToday = card('Geopende schermen (vandaag)'), cFeat = card('Hulpmiddelen en functies');
  [cScreens, cScreensToday, cFeat].forEach(function (c) { g1.appendChild(c.card); });
  var cFunnelQ = card('Trechter: quiz'), cFunnelF = card('Trechter: flashcards');
  [cFunnelQ, cFunnelF].forEach(function (c) { g1.appendChild(c.card); });

  var g2 = section('Lagen en structuren');
  var cLayers = card('Lagen die worden aangezet (sessies)'), cStruct = card('Meest bekeken structuren'), cEmpty = card('Zoektermen zonder resultaat');
  [cLayers, cStruct, cEmpty].forEach(function (c) { g2.appendChild(c.card); });

  var g3 = section('Fouten en prestaties');
  var cErr = card('Fouten per soort'), cErrBy = card('Fouten per platform en versie'), cFps = card('Beeldsnelheid (klasse per sessie)'), cLoad = card('Laadsnelheid per laag');
  [cErr, cErrBy, cFps, cLoad].forEach(function (c) { g3.appendChild(c.card); });
  var errNote = el('div', 'lab'); cErr.card.appendChild(errNote);

  var g4 = section('Versies en downloads');
  var cLiveV = card('Nu online per versie'), cAllV = card('Alle sessies per versie'), cAdopt = card('Wie draait de nieuwste versie'), cDl = card('Downloads van de releases');
  [cLiveV, cAllV, cAdopt, cDl].forEach(function (c) { g4.appendChild(c.card); });

  var g5 = section('Beoordelingen en delen');
  var cStars = card('Sterren van gebruikers'), cReply = card('Reactie op de vraag'), cShare = card('Delen van de app');
  [cStars, cReply, cShare].forEach(function (c) { g5.appendChild(c.card); });

  function render(d) {
    var ev = d.events || {}, today = d.eventsToday || {};
    list(cScreens.box, prefixed(ev, 'scr_'), SCREEN, 12);
    list(cScreensToday.box, prefixed(today, 'scr_'), SCREEN, 12);
    var f = {}; Object.keys(FEATURE).forEach(function (k) { if (ev[k]) f[k] = ev[k]; });
    list(cFeat.box, f, FEATURE, 12);

    function funnel(c, start, done, quit, label) {
      c.box.textContent = '';
      var s = ev[start] || 0, dn = ev[done] || 0, q = ev[quit] || 0;
      [[label + ' gestart', s, '100%'], ['Afgemaakt', dn, pctOf(dn, s)], ['Voortijdig gestopt', q, pctOf(q, s)]].forEach(function (r) {
        var row = el('div', 'row'); row.appendChild(el('span', '', r[0])); var v = el('span', 'v', fmt(r[1])); v.appendChild(el('span', 'p', r[2])); row.appendChild(v); c.box.appendChild(row);
      });
      c.box.appendChild(el('div', 'lab', 'Afgemaakt wordt herkend aan het resultaatscherm; dat is een benadering.'));
    }
    funnel(cFunnelQ, 'qz_start', 'qz_done', 'qz_quit', 'Quiz');
    funnel(cFunnelF, 'fl_start', 'fl_done', 'fl_quit', 'Flashcards');

    list(cLayers.box, prefixed(ev, 'lay_'), LAYER, 12);
    list(cStruct.box, d.structs, null, 15);
    list(cEmpty.box, d.emptySearch, null, 15);

    var kinds = {}; Object.keys(ERRK).forEach(function (k) { if (ev[k]) kinds[k] = ev[k]; });
    list(cErr.box, kinds, ERRK, 5);
    errNote.textContent = 'Vandaag: ' + fmt(d.errorsToday) + ' fouten.';
    var by = {};
    Object.keys(d.errs || {}).forEach(function (k) { var p = k.split('|'); by[(ERRK[p[0]] || p[0]) + ' \u00b7 ' + (PF[p[1]] || p[1]) + ' ' + p[2]] = d.errs[k]; });
    list(cErrBy.box, by, null, 12);
    list(cFps.box, prefixed(ev, 'fps_'), { fp60: 'Soepel (50 fps of meer)', fp30: 'Redelijk (25 tot 50)', fp15: 'Traag (onder 25)' }, 4);

    cLoad.box.textContent = '';
    var ld = {};
    Object.keys(ev).forEach(function (k) { var m = /^ld_([a-z]+)_(fast|ok|slow)$/.exec(k); if (m) (ld[m[1]] = ld[m[1]] || {})[m[2]] = ev[k]; });
    var layers = Object.keys(ld);
    if (!layers.length) cLoad.box.textContent = '-';
    layers.sort().forEach(function (l) {
      var o = ld[l], n = (o.fast || 0) + (o.ok || 0) + (o.slow || 0);
      var row = el('div', 'row'); row.appendChild(el('span', '', LAYER[l] || l));
      var v = el('span', 'v', 'snel ' + pctOf(o.fast || 0, n) + ' \u00b7 traag ' + pctOf(o.slow || 0, n)); v.appendChild(el('span', 'p', fmt(n) + 'x')); row.appendChild(v); cLoad.box.appendChild(row);
    });
    if (layers.length) cLoad.box.appendChild(el('div', 'lab', 'Snel is onder 2 s, traag is langer dan 8 s.'));

    var ldv = (d.liveDetail && d.liveDetail.version) || {};
    list(cLiveV.box, ldv, null, 8); list(cAllV.box, d.version, null, 10);
    var versions = Object.keys(d.version || {}).sort(ver), newest = versions[versions.length - 1];
    cAdopt.box.textContent = '';
    if (newest) {
      var liveN = 0, liveNew = 0; Object.keys(ldv).forEach(function (k) { liveN += ldv[k]; if (k === newest) liveNew = ldv[k]; });
      var tot = 0; Object.keys(d.version).forEach(function (k) { tot += d.version[k]; });
      [['Nieuwste versie', newest, ''], ['Nu online op de nieuwste', fmt(liveNew) + ' van ' + fmt(liveN), pctOf(liveNew, liveN)], ['Alle sessies op de nieuwste', fmt(d.version[newest]) + ' van ' + fmt(tot), pctOf(d.version[newest], tot)]].forEach(function (r) {
        var row = el('div', 'row'); row.appendChild(el('span', '', r[0])); var v = el('span', 'v', String(r[1])); if (r[2]) v.appendChild(el('span', 'p', r[2])); row.appendChild(v); cAdopt.box.appendChild(row);
      });
      cAdopt.box.appendChild(el('div', 'lab', 'Blijven mensen lang op een oudere versie, dan komt de update-melding niet aan of wordt hij weggeklikt.'));
    } else cAdopt.box.textContent = '-';

    // ratings and shares: the app sends rate_1 ... rate_5 (the final star), rate_shown (the popup came up) and share_app (the Share button)
    var STAR_ORDER = [5, 4, 3, 2, 1], ratedTotal = 0, starSum = 0, ratedToday = 0;
    STAR_ORDER.forEach(function (n) { var c = Number(ev['rate_' + n]) || 0; ratedTotal += c; starSum += c * n; ratedToday += Number(today['rate_' + n]) || 0; });
    cStars.box.textContent = '';
    if (!ratedTotal) cStars.box.textContent = '-';
    else {
      STAR_ORDER.forEach(function (n) {
        var c = Number(ev['rate_' + n]) || 0, pct = Math.round((c / ratedTotal) * 100);
        var row = el('div', 'row');
        row.style.backgroundImage = 'linear-gradient(90deg, var(--bar) ' + pct + '%, transparent ' + pct + '%)';
        row.appendChild(el('span', '', new Array(n + 1).join('\u2605')));
        var v = el('span', 'v', fmt(c)); v.appendChild(el('span', 'p', pct + '%')); row.appendChild(v); cStars.box.appendChild(row);
      });
      cStars.box.appendChild(el('div', 'lab', 'Gemiddeld ' + (starSum / ratedTotal).toFixed(1).replace('.', ',') + ' van 5 sterren, uit ' + fmt(ratedTotal) + ' beoordelingen.'));
    }
    cReply.box.textContent = '';
    var shown = Number(ev.rate_shown) || 0;
    plainRow(cReply.box, 'Popup uit zichzelf getoond', fmt(shown));
    plainRow(cReply.box, 'Beoordelingen in totaal', fmt(ratedTotal), pctOf(ratedTotal, shown));
    plainRow(cReply.box, 'Beoordelingen vandaag', fmt(ratedToday));
    cReply.box.appendChild(el('div', 'lab', 'Ook beoordelingen via Instellingen en Over tellen mee, dus het percentage kan boven 100% uitkomen. Alleen sessies met de anonieme statistieken aan tellen mee.'));
    cShare.box.textContent = '';
    plainRow(cShare.box, 'App gedeeld (totaal)', fmt(ev.share_app));
    plainRow(cShare.box, 'App gedeeld (vandaag)', fmt(today.share_app));
    plainRow(cShare.box, 'Gezichtspunt gedeeld (totaal)', fmt(ev.share_view));
  }

  function loadStats() {
    fetch(base + '/stats', { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.json(); }).then(render).catch(function () { /* the main script shows the error */ });
  }

  function loadDownloads() {
    if (!repo) { cDl.box.textContent = 'Zet RELEASES_REPO in config.js.'; return; }
    fetch('https://api.github.com/repos/' + repo + '/releases?per_page=30', { headers: { Accept: 'application/vnd.github+json' } })
      .then(function (r) { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then(function (rel) {
        cDl.box.textContent = '';
        if (!rel.length) { cDl.box.textContent = 'Nog geen releases.'; return; }
        var total = { apk: 0, exe: 0, ipa: 0 };
        var head = el('div', 'row'); ['Versie', 'APK', 'EXE', 'IPA'].forEach(function (h, i) { head.appendChild(el('span', i ? 'v' : '', h)); }); head.style.color = 'var(--mute)'; cDl.box.appendChild(head);
        rel.forEach(function (r) {
          var c = { apk: 0, exe: 0, ipa: 0 };
          (r.assets || []).forEach(function (a) { var m = /\.(apk|exe|ipa)$/i.exec(a.name); if (m) { c[m[1].toLowerCase()] += a.download_count || 0; total[m[1].toLowerCase()] += a.download_count || 0; } });
          var row = el('div', 'row'); row.appendChild(el('span', '', r.tag_name));
          ['apk', 'exe', 'ipa'].forEach(function (k) { row.appendChild(el('span', 'v', fmt(c[k]))); });
          cDl.box.appendChild(row);
        });
        var sum = el('div', 'row'); sum.appendChild(el('strong', '', 'Totaal'));
        ['apk', 'exe', 'ipa'].forEach(function (k) { sum.appendChild(el('strong', 'v', fmt(total[k]))); });
        cDl.box.appendChild(sum);
        cDl.box.appendChild(el('div', 'lab', 'Bron: de downloadtellers van GitHub, per bestand (APK, EXE: installer en portable, IPA).'));
      })
      .catch(function (e) { cDl.box.textContent = 'Kan de downloads niet ophalen (' + e.message + ').'; });
  }

  loadStats(); loadDownloads();
  setInterval(function () { if (!document.hidden) loadStats(); }, 15000);
  setInterval(function () { if (!document.hidden) loadDownloads(); }, 600000);
})();
