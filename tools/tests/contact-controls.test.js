'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path'), os=require('node:os');
const {create,identity,HOUR}=require('../../server/node/contacts.js');

function setup(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'kazan-contacts-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  let at=HOUR*10;
  const players=new Map(), events=[];
  function player(id,account){const p={id,acc:account?{k:account}:null,meta:{n:id},x:0,y:0,ix:0,iy:0,room:null,positionAt:1};players.set(id,p);return p;}
  const options={file:path.join(dir,'contacts.json'),now:()=>at,lookup:id=>players.get(id),canAsk:()=>true,notify:(p,d)=>events.push({p:p.id,...d})};
  let controls=create(options);
  const a=player('a','sender'), b=player('b','receiver'), c=player('c','third');
  function req(p,d){events.length=0;controls.request(p,d);return events.slice();}
  function ask(src=a,dst=b,kind='hello'){const out=req(src,{k:'ask',kind,to:dst.id});return out.find(e=>e.k==='invite')||out.at(-1);}
  function answer(id,choice='decline',p=b){return req(p,{k:'answer',id,choice});}
  return {a,b,c,req,ask,answer,player,advance:n=>at+=n,restart:()=>controls=create(options),controls:()=>controls};
}
test('Два явных отказа на разные приглашения дают ровно час для одной пары',t=>{
  const f=setup(t),{a,b,c}=f;
  const q=f.ask();assert.equal(q.k,'invite');
  assert.equal(f.ask(a,b,'meet').code,'pending');
  assert.equal(f.answer(q.id,'decline',c).at(-1).code,'expired');
  assert.ok(f.answer(q.id).some(e=>e.code==='declined'));
  assert.equal(f.answer(q.id).at(-1).code,'expired');
  f.advance(1000);f.restart();
  assert.ok(f.answer(f.ask(a,b,'meet').id).some(e=>e.code==='paused'));
  f.restart();f.advance(HOUR-1);
  assert.equal(f.ask().code,'unavailable');
  assert.equal(f.ask(a,c).k,'invite');assert.equal(f.ask(c,b).k,'invite');
  assert.equal(f.ask(b,a).k,'invite');
  f.advance(1);assert.equal(f.ask().k,'invite');
});
test('Истёкшее приглашение, старый отказ и принятый запрос не приближают паузу',t=>{
  const f=setup(t);
  const q=f.ask();f.advance(90000);assert.equal(f.answer(q.id).at(-1).code,'expired');
  f.answer(f.ask().id);f.advance(HOUR);
  assert.ok(f.answer(f.ask().id).some(e=>e.code==='declined'));
  assert.equal(f.answer(f.ask().id,'accept').filter(e=>e.k==='accepted').length,2);
  assert.ok(f.answer(f.ask().id).some(e=>e.code==='declined'));
});
test('Блокировка с первого приглашения переживает перезапуск, новый телефон и смену имени',t=>{
  const f=setup(t);
  const q=f.ask();assert.ok(f.answer(q.id,'block').some(e=>e.code==='blocked'));
  f.advance(HOUR*240);f.restart();
  const a=f.player('a2','sender'), b=f.player('b2','receiver');
  assert.equal(f.ask(a,b).code,'unavailable');assert.equal(f.ask(b,a).code,'unavailable');
  assert.equal(f.ask(a,f.c).k,'invite');
  const rows=f.req(b,{k:'list'})[0].rows;assert.equal(rows.length,1);
  assert.deepEqual(Object.keys(rows[0]).sort(),['id','name']);
  f.req(f.c,{k:'unblock',id:rows[0].id});assert.equal(f.ask(a,b).code,'unavailable');
  f.req(b,{k:'unblock',id:rows[0].id});assert.equal(f.ask(a,b).k,'invite');
});
test('Защита гостя переносится в аккаунт, когда он входит на том же устройстве',t=>{
  const f=setup(t), guest=f.player('guest'), other=f.player('other');
  f.req(guest,{k:'block',to:other.id});
  guest.acc={k:'guest-account'};other.acc={k:'other-account'};
  f.controls().signIn(guest);f.controls().signIn(other);f.restart();
  const second=f.player('new-phone','guest-account'), actor=f.player('other-phone','other-account');
  assert.equal(f.ask(actor,second).code,'unavailable');
  assert.equal(f.req(second,{k:'list'})[0].rows.length,1);
  other.acc=null;assert.equal(f.ask(other,second).code,'unavailable');
});
test('Встретиться можно только рядом на улице или в одном зале',t=>{
  const f=setup(t);f.a.x=100;assert.equal(f.ask().code,'far');
  f.a.room='cafe';assert.equal(f.ask().code,'far');
  f.b.room='cafe';f.a.ix=8;assert.equal(f.ask().code,'far');
  f.a.ix=1;const q=f.ask();assert.equal(q.k,'invite');
  f.a.room='bar';assert.ok(f.answer(q.id,'accept').some(e=>e.code==='expired'));
  assert.equal(f.controls().denied(identity(f.a),identity(f.b)),false);
});
