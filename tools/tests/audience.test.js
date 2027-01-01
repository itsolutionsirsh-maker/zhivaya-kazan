'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const Audience=require('../../server/node/audience');
const Room=require('../../site/js/venue-room');
const {topics}=require('../../server/node/activity-signals');
let sqlite;
try{sqlite=require('node:sqlite');}catch{}
const check=sqlite?test:test.skip;
function setup(t){
  const db=new sqlite.DatabaseSync(':memory:');
  let time=Date.parse('2027-01-01T09:00:00+03:00')/1000;
  t.after(()=>db.close());
  const errors=[];
  const open=()=>Audience.create({db,clock:()=>time,testAccounts:'Dev-Account',log:(...a)=>errors.push(a)});
  t.after(()=>assert.deepEqual(errors,[]));
  const a=open();
  const one={id:'browser-a-private'},two={id:'browser-b-private'};
  const pulse=(p=one,more={})=>a.beat(p,{sid:'a'.repeat(16),active:true,src:'web:vk_kzn',stage:'city',...more});
  return {a,db,open,one,two,pulse,after:n=>time+=n};
}
test('Без SQLite аналитика отключена, игра может продолжаться',()=>{
  const a=Audience.create();a.beat({},{});a.end({});a.prune();
  assert.equal(a.stats().err,'no_sqlite');
});
check('Игроки · только активный ввод, тесты, исключения аккаунтов и старые клиенты',t=>{
  const {one,two,a,pulse,after}=setup(t);
  a.beat(one);pulse(one,{active:false});a.beat(one,{sid:'?',active:true});
  pulse(two,{test:true});pulse(two,{test:true});
  pulse({id:'3'},{src:'web:vk:smoke_390'});
  pulse({id:'4',acc:{k:'dev-account'}});
  pulse(one);after(1);one.acc={k:'dev-account'};a.auth(one);pulse(one);
  const r=a.stats(30);
  assert.deepEqual([r.accounts,r.guests,r.sessions,r.online,r.excluded],[0,0,0,0,4]);
  assert.deepEqual(r.sources,[]);
});
check('Игроки · вход в текущем сеансе, два устройства, выход и удаление аккаунта',t=>{
  const {a,one,two,pulse,after,db}=setup(t);
  const k='private-account';
  pulse(one,{steps:['start','choice','meeting','unknown']});
  after(5);one.acc={k};a.auth(one);
  pulse(one,{src:'web:later'});after(1);
  two.acc={k};pulse(two,{src:'tg:other',steps:['finish']});
  const r=a.stats(1);
  assert.deepEqual([r.accounts,r.guests,r.sessions,r.online],[1,0,2,1]);
  assert.deepEqual(r.sources.map(x=>[x.src,x.n,x.accounts,x.start,x.choice,x.finish,x.meeting]),
    [['web:vk_kzn',1,1,1,1,1,0]]);
  assert.ok(!JSON.stringify(db.prepare('SELECT * FROM audience_runs').all()).includes(k));
  one.acc=null;a.auth(one);pulse(one);
  assert.equal(a.stats().guests,1);
  a.event(two,'topic','travel');a.forget(k);
  assert.equal(a.stats().accounts,0);assert.equal(a.stats().topics.length,0);
  assert.equal(a.stats().guests,1);
});
check('Игроки · активные секунды, пауза, переподключение, последний экран и граница дня',t=>{
  const {a,one,pulse,after}=setup(t);
  pulse();
  for(let i=0;i<36;i++){after(5);pulse();}
  after(5);pulse(one,{active:false});after(95);pulse(one,{stage:'npc'});
  assert.equal(a.stats().activeSec,180);
  after(5);pulse(one,{stage:'payment'});a.end(one);
  after(6);pulse(one,{stage:'payment'});
  assert.equal(a.stats().sessions,1);assert.equal(a.stats().engaged,1);
  assert.equal(a.stats().activeSec,185);
  assert.deepEqual(a.stats().exits,[]);
  after(121);assert.equal(a.stats().online,0);
  assert.equal(a.stats().exits[0].label,'Пополнение');
  pulse();assert.equal(a.stats().sessions,2);
  after(15*3600-417);pulse(); // 23:59:55
  after(5);pulse();
  assert.equal(a.stats(1).sessions,1);
  assert.equal(a.stats(1).today,'2027-01-02');
  assert.equal(a.stats(1).activeSec,0);
  assert.equal(a.stats(7).guests,1);
});
check('Игроки · D1 и D7 считаются только за закрытые дни, первый источник сохраняется',t=>{
  const {a,one,two,pulse,after}=setup(t);
  pulse(one);pulse(two);after(86400);pulse(one,{src:'tg:second'});
  assert.deepEqual(a.stats().d1,{n:0,base:0});
  after(86400);assert.deepEqual(a.stats().d1,{n:1,base:2});
  after(5*86400);pulse(one);assert.deepEqual(a.stats().d7,{n:0,base:0});
  after(86400);const r=a.stats(30);
  assert.deepEqual(r.d7,{n:1,base:2});
  assert.equal(r.sources.length,1);assert.equal(r.sources[0].src,'web:vk_kzn');
  assert.deepEqual(r.sources[0].d7,r.d7);
  assert.equal(a.stats(7).sources.length,0);
  assert.equal(a.stats(1,-1).guests,1);
  after(91*86400);a.prune();pulse(one);
  assert.equal(a.stats().sources[0].n,1);
});
check('Игроки · только публичная комната, разрешённые рубрики, повторный вход и перезапуск',t=>{
  const {a,one,pulse,after,db,open}=setup(t);
  const venue={kind:'cafe',name:'Дом чая'},at={x:0,y:3};
  one.room=Room.key('home',at,'secret');pulse(one,{src:'tg:ref_1234567',venue:{name:'secret',kind:'home'}});
  one.room=Room.key('cafe',at,venue.name);
  pulse(one,{venue:{...venue,name:'secret'}});
  for(let i=0;i<3;i++){after(5);pulse(one,{venue,story:'wedding'});}
  one.room=null;pulse(one);
  one.room=Room.key('cafe',at,venue.name);pulse(one,{venue});
  a.event(one,'story','wedding');
  a.event(one,'topic','secret');a.event(one,'story','__proto__');
  for(const name of topics)a.event(one,'topic',name);
  a.end(one);
  const b=open(),r=b.stats();
  assert.equal(r.topics.length,topics.length);
  assert.equal(r.stories.length,1);assert.equal(r.stories[0].n,1);
  assert.deepEqual(r.venues.map(x=>[x.label,x.n,x.people]),[['Дом чая',2,1]]);
  assert.equal(r.sources[0].src,'web');
  const saved=JSON.stringify(['audience_runs','audience_counts'].map(tbl=>db.prepare('SELECT * FROM '+tbl).all()));
  assert.doesNotMatch(saved,/secret|1234567|browser-a-private|aaaaaaaaaaaaaaaa/);
  b.beat(one,{active:true,sid:'a'.repeat(16),venue});
  assert.equal(b.stats().sessions,1);assert.equal(b.stats().venues[0].n,2);
});
check('Игроки · пары взаимны и не повторяются после перезапуска в пределах суток',t=>{
  const {a,one,two,pulse,open,after}=setup(t);
  pulse();pulse(two);
  a.message(one,two);a.pair(one,two,'meeting');a.pair(two,one,'meeting');
  a.pair(one,two,'conversation');a.pair(one,one,'conversation');
  assert.equal(a.stats().sources[0].meeting,2);
  a.end(one);a.end(two);
  const b=open();
  for(const p of [one,two])b.beat(p,{active:true,sid:'a'.repeat(16)});
  b.pair(two,one,'meeting');b.pair(two,one,'conversation');
  assert.deepEqual([b.stats().meetings,b.stats().conversations,b.stats().messages],[1,1,1]);
  after(86400);
  for(const p of [one,two])b.beat(p,{active:true,sid:'a'.repeat(16)});
  b.pair(one,two,'meeting');
  assert.equal(b.stats().meetings,2);
});
