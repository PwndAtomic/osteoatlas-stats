import assert from 'node:assert/strict';
class Element {
  constructor(tag){this.tag=tag;this.children=[];this.dataset={};this.listeners={};this.attributes={};this.style={setProperty(){}};this.value='';this._text='';}
  appendChild(x){this.children.push(x);if(this.tag==='select'&&x.tag==='option'&&this.children.length===1){Object.defineProperty(x,'value',{get:()=>this.value,set:v=>{this.value=v},configurable:true});}return x;}
  replaceChildren(){this.children=[];this._text='';}
  set textContent(s){this._text=String(s);this.children=[];}
  get textContent(){return this._text+this.children.map(x=>x.textContent).join(' ');}
  setAttribute(n,v){this.attributes[n]=v;}
  addEventListener(n,f){this.listeners[n]=f;}
  querySelectorAll(s){return walk(this,x=>x.tag===s);}
  click(){this.listeners.click?.();}
  remove(){}
}
function walk(el,fn){return [...el.children.flatMap(x=>[...(fn(x)?[x]:[]),...walk(x,fn)])]}
const root=new Element('div');
globalThis.window={STATS_URL:'https://w.example'};
globalThis.document={querySelector:()=>root,createElement:t=>new Element(t),body:new Element('body'),hidden:false};
const realInterval=globalThis.setInterval;globalThis.setInterval=()=>{};
const data={today:'2026-12-28',updated:Date.UTC(2026,11,28),keepDays:120,eventDays:30,days:[{day:'2026-12-21',sessions:1,peak:1,beats:2,act:1,pf:{web:1},ev:{err_js:1}},{day:'2026-12-27',sessions:2,peak:2,beats:4,act:3,pf:{web:2},ver:{'1.8.3':2},ev:{scr_atlas:3,qz_start:1}}]};
const realFetch=globalThis.fetch;globalThis.fetch=async()=>({ok:true,json:async()=>data});
try{
  await import('../../docs/analytics.mjs');
  await new Promise(r=>setTimeout(r,10));
  assert.match(root.textContent,/Nieuwe sessies/);
  assert.match(root.textContent,/Platformen · vergelijking/);
  const selects=walk(root,x=>x.tag==='select');
  const columns=()=>walk(root,x=>x.className==='ana-col');
  assert.equal(columns().length,7);
  selects[0].value='30';selects[0].listeners.change();
  assert.equal(columns().length,30);
  selects[1].value='errors';selects[1].listeners.change();
  columns().at(-1).click();
  assert.equal(columns().at(-1).attributes['aria-pressed'],'true');
  assert.match(walk(root,x=>x.className==='ana-detail')[0].textContent,/2 sessies/);
  const date=walk(root,x=>x.type==='date')[0];date.value='2026-12-28';date.listeners.change();
  assert.match(root.textContent,/Vandaag is onvolledig/);
  assert.match(root.textContent,/Vergelijking niet beschikbaar/);
  console.log('ok   dashboard render, period selector, metric selector, date and day detail');
} finally {globalThis.fetch=realFetch;globalThis.setInterval=realInterval;}
