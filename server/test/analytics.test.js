import test from 'node:test';
import assert from 'node:assert/strict';
import {DAY,cluster,dashboard,distance,filters,metrics,score,comparison} from '../src/services/analytics.service.js';
import {context,recommend} from '../src/services/context.service.js';
import {transition,investigate} from '../src/services/investigation.service.js';

const now=Date.parse('2026-12-16T08:00:00Z');
const make=(i,extra={})=>({_id:String(i),reportedAt:new Date(now-i*DAY),animalType:'cow',
  status:'verified',location:{coordinates:[77+i*.001,28]},...extra});
test('IST day boundaries and bounded filters',()=>{
  const f=filters({from:'2026-12-14',to:'2026-12-14'},now);
  assert.equal(f.from,Date.parse('2026-12-13T18:30Z'));
  assert.equal(f.to-f.from,DAY);
  assert.throws(()=>filters({days:'91'}));
  assert.throws(()=>filters({from:'2026-02-30',to:'2026-03-10'},now));
  assert.equal(metrics([make(1)],now).peak.name,'13');
});
test('Haversine, density expansion, duplicate and opposite road exclusion',()=>{
  assert.ok(Math.abs(distance([0,0],[1,0])-111195)<1);
  const one=make(1,{roadDirection:'north'}),two=make(2),three=make(3,{roadDirection:'south'});
  assert.equal(cluster([one,two,two,three],220,3).length,0);
  assert.equal(cluster([one,two,make(3),make(4),make(20)],110,3)[0].rows.length,4);
  assert.equal(cluster([one,two,make(3,{status:'rejected'})]).length,0);
  assert.equal(cluster([one,two,two]).length,0);
});
test('confirmed history, pending recurrence, distinct reports and medians',()=>{
  const a=make(1,{reportCount:3,isRecurring:true,expiresAt:new Date(0)});
  const d=metrics([a,a,make(2,{status:'pending',isRecurring:true}),make(3,{status:'rejected'}),
    make(4,{status:'resolved',resolvedAt:new Date(now-4*DAY+120000)})],now);
  assert.deepEqual([d.confirmed,d.reportCount,d.pending,d.active,d.recurring,d.recurrenceRate,d.medianMinutes],[2,5,1,0,1,50,2]);
  assert.equal(metrics([],now).averageMinutes,null);
});
test('priority breakdown and cautious rules',()=>{
  const s=score([make(1,{isRecurring:true})],now);
  assert.equal(s.total,19);
  const suggestions=recommend({peak:{count:1}},['fence'],null,0);
  assert.ok(!suggestions.some(x=>x.action.includes('repair')));
  assert.ok(recommend({peak:{count:2}},[],{confirmedCauses:['damaged_fencing']},2).some(x=>x.action.includes('repair')));
});
test('Overpass failure is contained and coordinates rounded',async t=>{
  t.after(()=>delete process.env.OVERPASS_ENABLED);
  process.env.OVERPASS_ENABLED='true';
  let query;
  const result=await context({coordinates:[77.123456,28.987654]},false,async(_,opts)=>{
    query=opts.body.get('data');throw Error();
  });
  assert.match(query,/28.988,77.123/);
  assert.match(result.message,/unavailable/);
});
test('half-open equal windows, no invented baseline or incomplete result',()=>{
  const at=now-7*DAY;
  const cases=[make(14),make(8),make(7),make(0)];
  assert.equal(comparison(cases,at,7,now).change,-50);
  assert.equal(comparison([],at,7,now).change,null);
  assert.equal(comparison(cases,at,14,now).after,null);
});
test('only recorded findings can be confirmed, closure locks the record',()=>{
  const row={history:[],suspectedCauses:[],confirmedCauses:[]};
  const run=action=>transition(row,{action,cause:'damaged_fencing',notes:'field visit'},'officer',now);
  assert.throws(()=>run('confirm'));
  run('inspect');run('confirm');run('close');
  assert.equal(row.history.length,3);
  assert.throws(()=>run('inspect'));
});
test('historical demo works disconnected, stays separate by officer and range',async()=>{
  const f=filters({mode:'demo'},now);
  const d=await dashboard(f);
  assert.equal(d.hotspots.length,4);
  const site=d.hotspots[0];
  assert.equal(site.dominant,'cow');
  await investigate(site,f,'a',{action:'open',notes:'demo'});
  assert.equal((await investigate(site,f,'b')).record,null);
  assert.equal((await dashboard(filters({mode:'demo',species:'cow',days:'7'},now))).overview.confirmed,6); // Day seven's morning is outside the rolling window.
});
