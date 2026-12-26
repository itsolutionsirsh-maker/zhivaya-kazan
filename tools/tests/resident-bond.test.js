'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
function setup(){
  const city=vm.createContext({clock:{day:50},cityWeekday:d=>(d+1)%7});
  city.window=city;
  for(const file of ['resident-notes','resident-episodes','resident-chapters','resident-director']){
    const js=fs.readFileSync(path.join(__dirname,'../../site/js',file+'.js'),'utf8');
    vm.runInContext(js,city,{filename:file+'.js'});
  }
  return {director:city.residentDirector,ids:city.residentNotes.ids};
}
function saved(d,bond,phase='done'){
  const p={phase};
  d.restore(p,JSON.parse(JSON.stringify({bond})),50);
  return p;
}
test('legacy bonds retain friends, past meetings, trust and boundaries on the five-scale profile',()=>{
  const {director:d}=setup();
  for(const [visits,n,stage] of [[1,2,'Друзья'],[2,3,'Близкие друзья']]){
    const p=saved(d,{visits,warm:3,interest:2,trust:3,dates:1});
    const profile=d.profile('caliya',p);
    assert.equal(profile.stage,stage);
    assert.deepEqual(Object.fromEntries(profile.scores),{Симпатия:3,Доверие:3,Дружба:n,Обида:0,Интерес:2});
    assert.ok(profile.memories.some(s=>s.includes('Свиданий')));
    assert.equal(d.dateEligible(p),true);
  }
  const hurt=saved(d,{visits:2,trust:3,warm:3},'hurt');
  assert.equal(hurt.bond.hurt,2);
  assert.equal(d.status(hurt),'В ссоре');
  assert.equal(d.dateEligible(hurt),false);
  assert.ok(d.invitation('caliya',hurt,50,false));
  assert.doesNotMatch(d.context('caliya',hurt),/доверяешь|отвечай тепло/i);
  const ancient={phase:'done',metAt:12,lastArc:{key:'a',choice:1}};
  assert.equal(d.profile('caliya',ancient).scores.length,5);
  assert.equal(ancient.bond.visits,1);
});
test('each resident keeps an individual weekly plan and can decline without harming the relationship',()=>{
  const {director:d,ids}=setup(),preferences=new Set(),answers=new Set();
  for(const id of ids){
    const p=saved(d,{visits:2,trust:3,warm:3,interest:2});
    const likes=d.profile(id,p).preferences;
    assert.ok(likes&&d.context(id,p).includes(likes));
    preferences.add(likes);
    const before=JSON.stringify(p);
    const replies=Array.from({length:7},(_,i)=>d.invitation(id,p,1+i,false));
    assert.equal(replies.filter(Boolean).length,1);
    const busy=replies.findIndex(Boolean)+1;
    answers.add(replies[busy-1]);
    assert.equal(d.invitation(id,p,busy+7,true),replies[busy-1]);
    assert.equal(d.invitation(id,p,busy+1,true),'');
    assert.equal(JSON.stringify(p),before);
  }
  assert.equal(preferences.size,ids.length);
  assert.equal(answers.size,ids.length);
  assert.match(d.invitation('caliya',saved(d,{}),2,false),/Баумана/);
});
test('date comfort varies by character, trust and actual meetings',()=>{
  const {director:d}=setup();
  const p=saved(d,{visits:1,warm:2,interest:2,trust:2});
  assert.equal(d.invitation('caliya',p,4,true),'');
  assert.match(d.invitation('ctimur',p,4,true),/как друзья/);
  assert.equal(d.invitation('ctimur',p,4,false),'');
  d.mark(p,'table',4);
  assert.equal(d.invitation('ctimur',p,4,true),'');
  d.mark(p,'letdown',4);
  assert.ok(d.invitation('ctimur',p,4,true));
  assert.equal(d.invitation('ctimur',p,4,false),'');
  assert.equal(d.invitation('ctimur',saved(d,{trust:3,warm:3,visits:5,interest:0}),4,true).length>0,true);
});
test('words cannot farm trust or erase a quarrel and a decline need not be permanent',()=>{
  const {director:d}=setup();
  let p={phase:'done'};
  for(let i=0;i<10;i++)for(const e of ['support','respect','confide'])d.mark(p,e,15);
  assert.equal(p.bond.trust,1);
  assert.equal(p.bond.friendship,1);
  assert.equal(p.bond.history.length,3);
  p=saved(d,p.bond);
  d.mark(p,'support',15);
  assert.equal(p.bond.trust,1);
  d.mark(p,'confide',16);
  assert.equal(p.bond.interest,1);
  assert.equal(p.bond.friendship,2);
  for(const e of ['pressure','letdown','pressure'])d.mark(p,e,17);
  assert.equal(p.bond.trust,0);
  assert.equal(p.bond.interest,0);
  assert.equal(p.bond.friendship,1);
  assert.equal(p.bond.hurt,2);
  assert.match(d.context('caliya',p),/игрок на тебя давил, затем игрок тебя подвёл/);
  assert.ok(d.invitation('caliya',p,18,false));
  assert.equal(d.invitation('caliya',p,19,false),'');
  for(let i=0;i<5;i++)d.mark(p,'apology',19);
  assert.equal(p.bond.hurt,1);
  assert.equal(p.bond.trust,0);
  d.mark(p,'reconcile',20);
  assert.equal(p.bond.hurt,0);
  assert.equal(p.bond.trust,0);
  d.mark(p,'respect',21);
  assert.equal(p.bond.warm,1);
  assert.equal(p.bond.history.length,8);
  assert.ok(d.profile('caliya',p).memories.includes('Вы помирились'));
  const copy=saved(d,p.bond);
  assert.equal(JSON.stringify(copy.bond.history),JSON.stringify(p.bond.history));
  copy.muted=true;
  d.mark(copy,'support',22);
  assert.equal(copy.bond.trust,0);
});
test('only bounded known events and days survive loading, free text cannot enter emotional memory',()=>{
  const {director:d}=setup();
  const p=saved(d,{friendship:1234,hurt:-1,history:[
    {day:1,event:'__proto__'},{day:1,event:'constructor'},{day:3,event:['pressure']},
    {day:8,event:'support',text:'secret'},{day:8,event:'support'},
    {day:5,event:'pressure'},{day:51,event:'respect'},null
  ]});
  assert.equal(p.bond.friendship,3);
  assert.equal(p.bond.hurt,0);
  assert.equal(JSON.stringify(p.bond.history),'[{"event":"support","day":8}]');
  for(let i=9;i<=41;i++)d.mark(p,'support',i);
  assert.equal(p.bond.history.length,8);
  assert.equal(p.bond.history[0].day,34);
  d.mark(p,'secret',42);
  assert.doesNotMatch(JSON.stringify([p,d.context('caliya',p),d.profile('caliya',p)]),/secret|__proto__/);
});
