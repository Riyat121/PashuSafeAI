import test from 'node:test';
import assert from 'node:assert/strict';
import {Livestock} from '../src/models/livestock.model.js';
import {tag,linked,decide,ownerAt,registry,lookup,update,profile,list,hotspotLivestock,transfer,mask} from '../src/services/livestock.service.js';
import {dashboard,filters} from '../src/services/analytics.service.js';

test('opaque animal identifiers, sparse unique tags and private owner list',()=>{
  const a=new Livestock(),b=new Livestock();
  assert.notEqual(a.animalId,b.animalId);
  assert.notEqual(a.qrRef,b.qrRef);
  assert.ok(Livestock.schema.indexes().some(([k,o])=>k.earTagId&&o.unique&&o.sparse));
  assert.equal(tag(' test-1 '),'TEST-1');
  assert.equal(tag(''),undefined);
  assert.throws(()=>tag({}));
  assert.ok(!JSON.stringify(mask({contactNumber:'0000000000',district:'private'})).includes('0000000000'));
});
test('demo QR lookup is registry scoped and rejects arbitrary codes',async()=>{
  const ctx=registry('demo','qr');
  const record=ctx.demo.animals[0];
  const info=await lookup(ctx,{qr:record.qrRef});
  assert.equal(info.animalId,record.animalId);
  assert.ok(!info.currentOwner&&!info.contactNumber);
  await assert.rejects(lookup(ctx,{qr:'https://invalid.test'}),{statusCode:400});
  assert.throws(()=>registry('other','a'));
});
test('only one confirmation per incident, reject and correction retain audit',()=>{
  const a={species:'cow',decisions:[]},r={_id:'one',status:'verified',animalType:'cow'};
  const act=action=>decide(a,r,{method:'ear_tag',action,notes:'Reviewed'},'test');
  act('reject');assert.equal(linked(a).length,0);
  act('confirm');assert.throws(()=>act('confirm'));
  act('correct');assert.equal(linked(a).length,0);
  r.status='pending';assert.throws(()=>act('confirm'));
  assert.equal(a.decisions.length,3);
});
test('effective times select the historical owner, verification required',()=>{
  const a={ownershipHistory:[]};
  const move=(_id,t,verificationStatus='verified')=>transfer(a,{_id,verificationStatus},null,'Reviewed','test',new Date(t));
  move('a',10);
  assert.throws(()=>move('b',15,'pending'));
  move('b',20);
  assert.equal(ownerAt(a,new Date(9)),undefined);
  assert.equal(ownerAt(a,new Date(19)),'a');
  assert.equal(ownerAt(a,new Date(20)),'b');
});
test('movement, distinct cases, transfer and dispute remain isolated by officer',async()=>{
  const c=registry('demo','workflow');
  const d=await list(c,{});
  assert.deepEqual(d.stats,{registered:8,owners:5,unidentified:2,pending:1,reclaimed:1,repeat:2});
  const a=await profile(c,'PS-DEMO-101');
  assert.equal(a.repeat.total,5);
  assert.equal(a.places.length,1);
  assert.ok(a.history.every((r,i)=>!i||r.reportedAt>a.history[i-1].reportedAt));
  assert.notEqual(a.history[0].ownerName,a.history.at(-1).ownerName);
  const change=()=>update(c,a.animalId,{action:'follow',incidentId:a.history.at(-1)._id,version:0,
    status:'disputed',notes:'Disputed contact'});
  await change();
  await assert.rejects(change(),{statusCode:409});
  assert.equal((await profile(c,a.animalId)).ownershipStatus,'disputed');
  assert.equal((await profile(registry('demo','different'),a.animalId)).followUps.length,0);
});
test('hotspot associations expose only profile references, counts and locality',async()=>{
  const site=(await dashboard(filters({mode:'demo'}))).hotspots[0];
  const result=await hotspotLivestock(registry('demo','site'),site.ids);
  assert.equal(result.unidentified,1);
  assert.equal(result.rows.find(r=>r.animalId==='PS-DEMO-101').count,5);
  assert.doesNotMatch(JSON.stringify(result),/owner|phone|contact/i);
});
