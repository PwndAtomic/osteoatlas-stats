import { period, summarize, metric, ranks, csv, shiftDay, change, ratio, number } from './analytics-core.mjs';

const root = document.querySelector('#analytics-content');
const base = String(window.STATS_URL || '').replace(/\/$/, '');
if (root && base) init();

function init() {
  const fmt = (n, decimals = 0) => n == null ? '—' : Number(n).toLocaleString('nl-BE', { maximumFractionDigits: decimals });
  const pct = n => n == null ? '—' : fmt(n * 100, 1) + '%';
  const date = k => new Intl.DateTimeFormat('nl-BE', { day:'numeric', month:'short', timeZone:'UTC' }).format(new Date(k + 'T00:00:00Z'));
  const PF = { web:'Website', ios:'iPhone', android:'Android', desktop:'Windows', other:'Overig' };
  const labels = { sessions:'Nieuwe sessies', peak:'Piek tegelijk online', beats:'Heartbeats', active:'Actieve heartbeats (%)', errors:'Geregistreerde foutmeldingen' };
  const e = (tag, cls, txt) => { const x = document.createElement(tag); if (cls) x.className = cls; if (txt != null) x.textContent = txt; return x; };
  const make = (parent, tag, cls, text) => parent.appendChild(e(tag, cls, text));
  root.replaceChildren();
  const toolbar = make(root,'div','ana-toolbar');
  function select(label, options) {
    const l = make(toolbar,'label','',label), s = make(l,'select','');
    for (const [v,t] of options) { const opt = make(s,'option','',t); opt.value=v; }
    return s;
  }
  const size = select('Periode', [['7','7 dagen'],['14','14 dagen'],['30','30 dagen'],['60','60 dagen']]);
  const end = make(make(toolbar,'label','','Tot en met (UTC)'),'input',''); end.type='date';
  const field = select('Grafiek',Object.entries(labels));
  const refresh = make(toolbar,'button','btn','Vernieuwen'); refresh.type='button';
  const download = make(toolbar,'button','btn','CSV exporteren'); download.type='button'; download.disabled=true;
  const status = make(root,'p','ana-status','Historische cijfers laden…'); status.setAttribute('role','status');
  const content = make(root,'div','');
  let data, selected, rows=[], busy=false;
  const dayTotal = (o) => Object.values(o || {}).reduce((a,b)=>a+number(b),0);
  const eventLabel = k => k.replace(/^scr_/,'').replace(/^lay_/,'').replace(/_/g,' ');
  function panel(parent,title) { const p = make(parent,'section','ana-panel'); make(p,'h2','',title); return p; }
  function ranking(p, entries, total, names = {}) {
    if (!entries.length) { make(p,'p','ana-empty','Geen geregistreerde gegevens in deze periode.'); return; }
    entries.slice(0,10).forEach(([k,v])=>{ const r=make(p,'div','ana-rank'); const part=ratio(v,total);
      r.style.backgroundImage='linear-gradient(90deg, var(--bar) '+((part||0)*100)+'%, transparent '+((part||0)*100)+'%)';
      make(r,'span','',names[k] || eventLabel(k)); make(r,'span','',fmt(v)+' · '+pct(part)); });
  }
  function table(p, cols, values) {
    const t=make(make(p,'div','ana-table-wrap'),'table','ana-table'), head=make(make(t,'thead'),'tr');
    cols.forEach(v=>make(head,'th','',v).scope='col');
    const body=make(t,'tbody'); values.forEach(r=>{const tr=make(body,'tr');r.forEach(v=>make(tr,'td','',v));});
  }
  function render() {
    if(!data) return;
    if(!end.value || end.value > data.today) end.value=shiftDay(data.today,-1);
    if(end.min && end.value < end.min) end.value=end.min;
    const n=Number(size.value); const last=end.value;
    rows=period(data,last,n); const previous=period(data,shiftDay(last,-n),n);
    const a=summarize(rows), b=summarize(previous);
    const comparable=last < data.today && a.knownDays===n && b.knownDays===n;
    if(!rows.some(r=>r.day===selected)) selected=last;
    status.textContent=date(rows[0].day)+' – '+date(last)+' · '+fmt(a.reportedDays)+' van '+n+' dagen met registratie · '+(last===data.today?'Vandaag is onvolledig. ': '')+'Bijgewerkt '+new Date(data.updated).toLocaleTimeString('nl-BE');
    download.disabled=false; content.replaceChildren();
    const kpis=make(content,'div','grid ana-kpis');
    const delta= (x,y) => !comparable ? 'Vergelijking niet beschikbaar' : y===0 ? (x===0?'Geen verschil':'Vorige periode: 0') : (x>=y?'+':'')+pct(change(x,y))+' t.o.v. vorige periode';
    function kpi(l,v,sub) {const c=make(kpis,'div','ana-kpi');make(c,'div','lab',l);make(c,'div','ana-value',v);make(c,'div','lab',sub);}
    kpi('Nieuwe sessies',a.knownDays?fmt(a.sessions):'—',delta(a.sessions,b.sessions));
    kpi('Gemiddeld per dag',fmt(a.average,1),'Dagen binnen beschikbare historie');
    kpi('Piek tegelijk online',a.knownDays?fmt(a.peak):'—',comparable?'Vorige periode: '+fmt(b.peak):'Hoogste dagpiek');
    kpi('Actieve heartbeats',pct(a.active),fmt(a.beats)+' ontvangen heartbeats');
    kpi('Foutmeldingen',a.eventDays?fmt(a.errors):'—',a.eventDays+' dagen met eventgegevens');
    kpi('Fouten per 1.000 heartbeats',fmt(a.errorRate,1),'Alleen dagen met eventgegevens');
    const chart=panel(make(content,'div','wide'),labels[field.value]);
    const wrap=make(chart,'div','ana-plot-wrap'), plot=make(wrap,'div','ana-plot');
    plot.style.setProperty('--days',String(n));
    const vals=rows.map(r=>metric(r,field.value)); const max=field.value==='active'?100:Math.max(1,...vals.filter(v=>v!=null));
    const detail=make(chart,'div','ana-detail'); detail.setAttribute('aria-live','polite');
    function showDay(r) {
      selected=r.day;
      detail.textContent=date(r.day)+': '+(!r.known?'Buiten beschikbare historie.':!r.recorded?'Geen registratie.':fmt(r.sessions)+' sessies · piek '+fmt(r.peak)+' · '+pct(ratio(r.act,r.beats))+' actief · '+(r.ev===null?'foutgegevens niet beschikbaar':fmt(metric(r,'errors'))+' fouten'));
      plot.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.day===r.day)));
    }
    rows.forEach((r,i)=>{
      const v=vals[i], btn=make(plot,'button','ana-col'); btn.type='button';btn.dataset.day=r.day;
      btn.title=date(r.day)+': '+fmt(v,1);btn.setAttribute('aria-label',btn.title);
      const bar=make(btn,'span','ana-bar'+(v===null||!r.recorded?' missing':''));bar.style.height=(v==null?2:Math.max(2,Math.min(138,v/max*138)))+'px';
      make(btn,'span','ana-tick', (i===0||i===n-1||n<=14||i%7===0)?r.day.slice(8):'');
      btn.addEventListener('click',()=>showDay(r));
    });
    showDay(rows.find(r=>r.day===selected)||rows[rows.length-1]);
    make(chart,'p','lab','Klik op een dag voor details. Grijze balken: geen registratie of geen beschikbare metriek.');
    const grid=make(content,'div','ana-grid');
    const compare=panel(grid,'Platformen · vergelijking');
    table(compare,['Platform','Geselecteerd','Vorige','Verschil'],[...new Set([...Object.keys(PF),...Object.keys(a.pf),...Object.keys(b.pf)])].map(k=>{
      const x=number(a.pf[k]),y=number(b.pf[k]);return [PF[k]||k,a.knownDays?fmt(x):'—',comparable?fmt(y):'—',comparable?(x>=y?'+':'')+fmt(x-y):'—'];
    }));
    const ver=panel(grid,'Versies in deze periode');ranking(ver,ranks(a.ver),dayTotal(a.ver));
    make(ver,'p','lab','Aandelen van sessies met een bekende versie, niet van unieke gebruikers.');
    const screens=panel(grid,'Meest geopende schermen');const sr=ranks(a.ev).filter(([k])=>k.startsWith('scr_'));ranking(screens,sr,dayTotal(Object.fromEntries(sr)));
    const layers=panel(grid,'Meest geactiveerde lagen');const lr=ranks(a.ev).filter(([k])=>k.startsWith('lay_'));ranking(layers,lr,dayTotal(Object.fromEntries(lr)));
    const learning=panel(grid,'Studieactiviteit');
    table(learning,['Onderdeel','Gestart','Afgerond','Gestopt'],[['Quiz','qz'],['Flashcards','fl']].map(([label,p])=>[label,...['start','done','quit'].map(k=>a.eventDays?fmt(number(a.ev[p+'_'+k])):'—')]));
    make(learning,'p','lab','Afgerond en gestart zijn losse gebeurtenissen; geen conversie per persoon.');
    const perf=panel(grid,'Prestaties en fouten');
    const er=ranks(a.ev).filter(([k])=>k.startsWith('err_'));ranking(perf,er,a.errors,{err_js:'JavaScript',err_model:'Model',err_load:'Laden'});
    const fps=ranks(a.ev).filter(([k])=>k.startsWith('fps_'));const slow=ranks(a.ev).filter(([k])=>/^ld_.*_slow$/.test(k));const loads=ranks(a.ev).filter(([k])=>/^ld_.*_(fast|ok|slow)$/.test(k));
    make(perf,'p','lab','Lage FPS: '+pct(ratio(number(a.ev.fps_fp15),dayTotal(Object.fromEntries(fps))))+' · trage laadbeurten: '+pct(ratio(dayTotal(Object.fromEntries(slow)),dayTotal(Object.fromEntries(loads)))));
    const daily=panel(make(content,'div','wide'),'Dagoverzicht');
    table(daily,['Dag (UTC)','Sessies','Piek','Actief','Fouten'],rows.slice().reverse().map(r=>[date(r.day),r.known?fmt(r.sessions):'—',r.known?fmt(r.peak):'—',pct(ratio(r.act,r.beats)),fmt(metric(r,'errors'))]));
    make(content,'p','lab','Historie: maximaal '+data.keepDays+' kalenderdagen. Events: maximaal '+data.eventDays+' dagen; ontbrekende eventgegevens zijn niet gelijk aan nul. Sessies zijn geen unieke personen; actieve heartbeats zijn een benadering.');
  }
  async function load() {
    if(busy)return; busy=true; refresh.disabled=true;
    const ctl=new AbortController();const timeout=setTimeout(()=>ctl.abort(),15000);
    try {
      const r=await fetch(base+'/analytics',{cache:'no-store',signal:ctl.signal}); if(!r.ok)throw Error('HTTP '+r.status);
      const next=await r.json(); if(!Array.isArray(next.days)||!/^\d{4}-\d{2}-\d{2}$/.test(next.today))throw Error('Ongeldig antwoord');
      data=next; end.max=data.today; end.min=shiftDay(data.today,-data.keepDays+1);
      if(!end.value)end.value=shiftDay(data.today,-1); render();
    } catch (err) { status.textContent='Historische analyse niet beschikbaar ('+err.message+'). '+(data?'De laatste geladen cijfers blijven staan.':'Probeer opnieuw zodra de Worker is bijgewerkt.'); }
    finally {clearTimeout(timeout);busy=false;refresh.disabled=false;}
  }
  [size,end,field].forEach(x=>x.addEventListener('change',render));refresh.addEventListener('click',load);
  download.addEventListener('click',()=>{if(!rows.length)return;const url=URL.createObjectURL(new Blob(['\ufeff'+csv(rows)],{type:'text/csv;charset=utf-8'}));const a=e('a');a.href=url;a.download='vesalio-historie-'+end.value+'.csv';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),4000);});
  load();setInterval(()=>{if(!document.hidden)load();},60000);
}
