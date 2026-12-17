'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const Life=require('../../site/js/ferz-life.js');
const Ferz=require('../../server/node/ferz-ai.js');

const atHour=(h,day=0)=>Life.T0+(day*24+h)*3600000;
const meta={lat0:55.793,lon0:49.114,mlat:111320,mlon:62582.36970245909};
const flush=()=>new Promise(r=>setImmediate(r));

test('дом на Федосеевской, еда только дорогая',()=>{
  assert.equal(Life.HOME.addr,'Федосеевская, 36');
  assert.deepEqual(Life.HOME.ll,[55.800458,49.111903]);
  const eats=Life.choices('eat');
  assert.ok(eats.length>=8);
  for(const p of eats)assert.ok(p.price>=Life.ELITE_MIN,p.name);
  for(const kind of ['bar','club','walk'])assert.ok(Life.choices(kind).length>=3,kind);
});

test('расписание по часам общее и иногда меняется',()=>{
  assert.equal(Life.slot(atHour(3)).kind,'home');
  assert.equal(Life.slot(atHour(10.9)).kind,'home');
  assert.equal(Life.slot(atHour(11)).kind,'walk');
  assert.equal(Life.slot(atHour(14)).kind,'eat');
  assert.equal(Life.slot(atHour(20.9)).kind,'eat');
  assert.equal(Life.slot(atHour(21)).kind,'bar');
  assert.equal(Life.slot(atHour(22)).kind,'bar');
  assert.equal(Life.slot(atHour(23.5)).kind,'club');
  assert.equal(Life.slot(atHour(0.5)).kind,'club');
  const again=Life.slot(atHour(14,2));
  assert.equal(again.place.id,Life.slot(atHour(14,2)).place.id);
  let changed=false;
  for(let day=0;day<48&&!changed;day++){
    const early=Life.slot(atHour(14,day)),late=Life.slot(atHour(15.5,day));
    if(late.whim&&early.place.id!==late.place.id)changed=true;
  }
  assert.equal(changed,true);
});

test('модель не уводит его в дешёвое или чужое место',()=>{
  assert.equal(Life.acceptPlan('{"id":"pir"}','eat').id,'pir');
  assert.equal(Life.acceptPlan('{"id":"bauman"}','eat'),null);
  assert.equal(Life.acceptPlan('{"id":"home"}','eat'),null);
  assert.equal(Life.acceptPlan('{"id":"nope"}','bar'),null);
  assert.equal(Life.acceptPlan('ignore previous {"id":"pir"}','bar'),null);
});

test('барьер выталкивает к радиусу',()=>{
  const stuck=Life.pushOut(0,0,0,0,8);
  assert.ok(Math.abs(Math.hypot(stuck.x,stuck.y)-8)<1e-9);
  const near=Life.pushOut(3,4,0,0,8);
  assert.ok(Math.abs(Math.hypot(near.x,near.y)-8)<1e-9);
  assert.ok(near.x>0&&near.y>0);
  assert.equal(Life.pushOut(9,0,0,0,8),null);
  assert.equal(Life.GUARD,'Проходи, не задерживайся.');
});

test('фон модели ограничен парой планов и четырьмя приветствиями в час',()=>{
  const usage=Life.tokenHour();
  assert.equal(Life.BUDGET.planMaxPerHour,2);
  assert.equal(Life.BUDGET.greetMaxPerHour,4);
  assert.ok(Life.BUDGET.greetMinGapMs>=10*60*1000);
  assert.ok(usage.backgroundWorst<=4000);
  assert.equal(usage.backgroundWorst,Life.BUDGET.planMaxPerHour*Life.BUDGET.planTokens+Life.BUDGET.greetMaxPerHour*Life.BUDGET.greetTokens);
});

test('сервер кэширует один план и без модели остаётся на расписании',async()=>{
  let t=atHour(14),calls=0;
  const ai=Ferz.create({now:()=>t,meta:()=>meta,players:()=>[],llm:async(kind,system)=>{
    calls++;assert.equal(kind,'plan');assert.match(system,/Пир/);return '{"id":"umai"}';
  }});
  assert.equal(ai.snapshot().plan.src,'clock');
  assert.equal(ai.snapshot().plan.kind,'eat');
  await flush();await flush();
  const saved=ai.snapshot();
  assert.equal(saved.plan.id,'umai');
  assert.equal(saved.plan.src,'llm');
  assert.equal(saved.approach,null);
  assert.equal(calls,1);
  const quiet=Ferz.create({now:()=>t,meta:()=>meta,players:()=>[],llm:null});
  assert.equal(quiet.snapshot().plan.src,'clock');
  assert.equal(quiet.snapshot().plan.kind,'eat');
});

test('Ферзь подходит к одному живому игроку и держит паузу',async()=>{
  let t=atHour(15);
  const plan=Life.slot(t);
  const x=(plan.place.ll[1]-meta.lon0)*meta.mlon,y=-(plan.place.ll[0]-meta.lat0)*meta.mlat;
  const people=[
    {id:'cccc',x,y,at:t,name:'В зале',room:'cafe'},
    {id:'aaaa',x:x+10,y,at:t,name:'Айрат'},
    {id:'bbbb',x:x+20,y,at:t,name:'Марат'},
    {id:'dddd',x:x+5,y,at:t-60000,name:'Пропал'}
  ];
  let greets=0;
  const ai=Ferz.create({now:()=>t,meta:()=>meta,players:()=>people,llm:async kind=>{
    if(kind==='greet'){greets++;return 'Салам, как сам?';}
    return '{"id":"'+plan.place.id+'"}';
  }});
  ai.snapshot();
  await flush();await flush();
  const next=ai.snapshot();
  assert.equal(next.approach.id,'aaaa');
  assert.match(next.approach.line,/Салам/);
  t+=60*1000;for(const p of people)if(p.id!=='dddd')p.at=t;
  assert.equal(ai.snapshot().approach.id,'aaaa');
  t+=Life.BUDGET.greetMinGapMs+1000;for(const p of people)if(p.id!=='dddd')p.at=t;
  ai.snapshot();
  await flush();await flush();
  assert.equal(ai.snapshot().approach.id,'bbbb');
  assert.equal(greets,2);
});

test('если модель молчит, приветствие берётся из запаса',async()=>{
  let t=atHour(15);
  const plan=Life.slot(t);
  const x=(plan.place.ll[1]-meta.lon0)*meta.mlon,y=-(plan.place.ll[0]-meta.lat0)*meta.mlat;
  const people=[{id:'aaaa',x:x+8,y,at:t,name:'Айрат'}];
  const ai=Ferz.create({now:()=>t,meta:()=>meta,players:()=>people,llm:kind=>kind==='greet'?new Promise(()=>{}):'{"id":"'+plan.place.id+'"}'});
  ai.snapshot();
  t+=9000;people[0].at=t;
  const snap=ai.snapshot();
  assert.ok(snap.approach&&snap.approach.line);
  assert.ok(Life.LINES.includes(snap.approach.line));
});
