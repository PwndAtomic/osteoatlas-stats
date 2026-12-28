import assert from 'node:assert/strict';
import { Stats } from '../src/stats.js';
import worker from '../src/index.js';
import { period, summarize, metric, ranks, csv, shiftDay, change } from '../../docs/analytics-core.mjs';

const map=new Map();
const storage={async get(k){return map.get(k)},async put(k,v){map.set(k,structuredClone(v))}};
const real=Date.now;
let now=Date.UTC(2026,11,28,12);
Date.now=()=>now;
try {
  const obj=new Stats({storage});
  const ping=(sid,ev)=>obj.fetch(new Request('https://stats.internal/ping',{method:'POST',body:JSON.stringify({sid,first:true,platform:'web',version:'1.8.3',act:true,ev})}));
  const read=async()=> (await obj.fetch(new Request('https://stats.internal/analytics'))).json();
  await ping('TESTTEST1',{scr_atlas:3,err_js:2});
  const day=await read();
  assert.equal(day.today,'2026-12-28');
  assert.equal(day.days[0].sessions,1);
  assert.equal(day.days[0].ev.err_js,2);
  assert.equal(day.days[0].pf.web,1);
  assert.equal(day.days[0].ver['1.8.3'],1);
  assert.ok(!JSON.stringify(day).includes('TESTTEST1'));
  now+=31*86400000;
  await ping('TESTTEST2',undefined);
  const two=await read();
  assert.equal(two.days[0].ev,null,'events older than 30 calendar days hidden');
  assert.equal(two.days[1].ev,null,'missing events are unknown');
  assert.equal(two.days.length,2);
  now+=120*86400000;
  assert.equal((await read()).days.length,0,'history bounded by calendar date even without new pings');
  const env={STATS:{idFromName:()=>1,get:()=>({fetch:r=>obj.fetch(r)})}};
  const response=await worker.fetch(new Request('https://worker.example/analytics',{headers:{Origin:'https://pwndatomic.github.io'}}),env,{waitUntil(){}});
  assert.equal(response.status,200);assert.equal(response.headers.get('access-control-allow-origin'),'https://pwndatomic.github.io');
  assert.equal((await response.json()).keepDays,120);
  console.log('ok   aggregate route, privacy, retention, routing and CORS');
} finally {Date.now=real}

const data={today:'2026-12-28',days:[
  {day:'2026-12-24',sessions:3,peak:2,beats:10,act:5,pf:{ios:3},ver:{'1.8.3':3},ev:{qz_start:2,err_js:1}},
  {day:'2026-12-26',sessions:5,peak:4,beats:20,act:15,pf:{web:4,ios:1},ver:{'1.8.3':4,'1.8.2':1},ev:{err_model:2,qz_done:1}},
  {day:'2026-12-27',sessions:2,peak:1,beats:5,act:2,pf:{web:2},ev:null}
]};
const rows=period(data,'2026-12-27',5);
assert.equal(rows.length,5);assert.equal(rows[0].known,false);
assert.equal(rows[2].known,true);assert.equal(rows[2].recorded,false);
const s=summarize(rows);
assert.equal(s.sessions,10); assert.equal(s.peak,4); assert.equal(s.knownDays,4); assert.equal(s.reportedDays,3);
assert.equal(s.active,22/35);assert.equal(s.average,2.5);
assert.equal(s.errors,3);assert.equal(s.eventDays,2);assert.equal(s.errorRate,100);
assert.equal(s.pf.web,6);assert.equal(s.ver['1.8.3'],7);
assert.equal(metric(rows[0],'sessions'),null);assert.equal(metric(rows[2],'sessions'),0);
assert.equal(metric(rows[4],'errors'),null);assert.equal(metric(rows[3],'active'),75);
assert.equal(change(10,0),null);assert.equal(change(10,5),1);
assert.deepEqual(ranks(s.pf),[['web',6],['ios',4]]);
assert.equal(shiftDay('2027-01-01',-1),'2026-12-31');
assert.equal(csv(rows).split('\r\n').length,6);
assert.match(csv(rows),/2026-12-23,0,0,,,,,,,,,,/);
assert.match(csv(rows),/2026-12-27,1,1,2,1,5,2,,2/);
console.log('ok   period boundaries, unknowns, comparison, weighted ratios, rankings and CSV');
