'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{randomUUID}=require('node:crypto');
const {Platega}=require('../../server/node/platega');
const {Guards,DAY}=require('../../server/node/guards');
const {Statues}=require('../../server/node/statues');
const auth={'x-merchantid':'test','x-secret':'fixture'},urls={ok:'https://example.test/back',fail:'https://example.test/fail'};
const actor={k:'qa',name:'Тест',color:'#123456'},email='qa@example.test';

function fixture(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zk-pay-amounts-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const live=new Map();
  let time=1700000000000;
  const now=()=>time;
  const options={fs,file:path.join(dir,'pay.json'),now,merchantId:'test',secret:'fixture',fetch:async(url,request)=>{
    if(request.method==='POST'){
      const {payload,paymentDetails}=JSON.parse(request.body),id='tx-'+payload;
      live.set(id,{id,payload,status:'CONFIRMED',paymentDetails});
      return {ok:true,json:async()=>({transactionId:id,redirect:'https://example.test/checkout'})};
    }
    return {ok:true,json:async()=>live.get(url.split('/').pop())};
  }};
  const f={now,jump:ms=>time+=ms,tx:id=>live.get('tx-'+id),dir};
  f.reload=()=>{
    f.pay=Platega(options);
    f.guards=Guards({now,gateway:f.pay,file:path.join(dir,'guards.json')});
    f.statues=Statues({now,gateway:f.pay,file:path.join(dir,'statues.json'),checkPoint:async()=>null});
  };
  f.reload();
  f.buy=kind=>f[kind].checkout(actor,{request:randomUUID(),email,x:22,y:33},urls,'');
  f.event=(kind,id)=>f[kind].callback(auth,f.tx(id),id);
  return f;
}

for(const kind of ['guards','statues']){
  test(kind+': сумма с комиссией, проверка получателя и восстановление покупки после перезапуска',async t=>{
    const f=fixture(t),{id}=await f.buy(kind),tx=f.tx(id),original=tx.id;
    for(const [amount,currency,ref,payload] of [[99.99,'RUB',original,id],[120.01,'RUB',original,id],
      [108,'USD',original,id],[108,'RUB','other',id],[108,'RUB',original,'other']]){
      Object.assign(tx,{paymentDetails:{amount,currency},id:ref,payload});
      await f.event(kind,id);
      assert.equal((await f[kind].status(actor.k,id)).status,'pending');
    }
    Object.assign(tx,{id:original,payload:id,paymentDetails:{amount:'108.23',currency:'RUB'}});
    f.reload();await f[kind].recover();
    const first=await f[kind].status(actor.k,id);
    assert.equal(first.status,'paid');assert.equal(first.until,f.now()+DAY);
    await f.event(kind,id);
    assert.equal((await f[kind].status(actor.k,id)).until,first.until);
    const renewal=await f.buy(kind);
    assert.equal(f.tx(renewal.id).paymentDetails.amount,500);
    f.tx(renewal.id).paymentDetails.amount=600;
    await f.event(kind,renewal.id);
    assert.equal((await f[kind].status(actor.k,renewal.id)).status,'paid');
  });
}

test('карта: комиссия не меняет бонус, частичные возвраты используют исходную сумму и не дублируются',async t=>{
  const f=fixture(t),{id}=await f.pay.create(actor.k,'top-300',urls,'',email),tx=f.tx(id);
  for(const amount of [294,299.99,300.001,360.01,'0x12c',[300]]){
    tx.paymentDetails.amount=amount;assert.deepEqual(await f.pay.pull(actor.k,id),[]);
  }
  tx.paymentDetails.amount=325;
  const [credit]=await f.pay.pull(actor.k,id);
  assert.equal(credit.game,31500);assert.equal(credit.rub,300);f.pay.ack(actor.k,credit);
  f.reload();
  tx.status='PARTIALLY_REFUNDED';
  const refund=async (amount,refundedAmount,refundableAmount)=>(
    await f.pay.callback(auth,{id:tx.id,payload:id,status:tx.status,currency:'RUB',refundStatus:'Succeeded',
      amount,refundedAmount,refundableAmount})).moves;
  assert.deepEqual(await refund(326,100,226),[]);
  assert.deepEqual(await refund(325,100,224),[]);
  assert.deepEqual(await refund(325,100.001),[]);
  const [back]=await refund(325,100,225);
  assert.equal(back.game,11500);assert.equal(back.back,1);f.pay.ack(actor.k,back);
  assert.deepEqual(await refund(325,100,225),[]);
  const [more]=await refund(300,100.01,199.99);
  assert.equal(more.game,1);f.pay.ack(actor.k,more);
  tx.status='CHARGEBACKED';
  const [full]=await f.pay.pull(actor.k,id);
  assert.equal(full.game,19999);f.pay.ack(actor.k,full);
  assert.equal(f.pay.status(actor.k,id).game,0);
});

test('охрана: возврат за истёкшую смену не затрагивает новую, за активную сохраняет оплаченные продления',async t=>{
  const f=fixture(t);
  const buy=async()=>{const {id}=await f.buy('guards');await f.event('guards',id);return id;};
  const back=async id=>{f.tx(id).status='CHARGEBACKED';await f.event('guards',id);};
  const first=await buy();f.jump(2*DAY);
  const active=await buy(),future=await buy();await buy();
  const until=f.now()+3*DAY;
  f.reload();await back(first);assert.equal(f.guards.view(actor.k).until,until);
  f.jump(DAY/2);await back(active);assert.equal(f.guards.view(actor.k).until,f.now()+2*DAY);
  f.reload();await back(active);assert.equal(f.guards.view(actor.k).until,f.now()+2*DAY);
  await back(future);assert.equal(f.guards.view(actor.k).until,f.now()+DAY);
});

test('охрана: сбой записи не оставляет оплаченный заказ без смены',async t=>{
  const f=fixture(t),{id}=await f.buy('guards');
  const temp=path.join(f.dir,'guards.json.tmp');
  fs.mkdirSync(temp);
  assert.equal(await f.event('guards',id),503);
  assert.equal(f.guards.active(actor.k),false);
  fs.rmdirSync(temp);
  assert.equal(await f.event('guards',id),200);
  f.reload();assert.equal(f.guards.view(actor.k).until,f.now()+DAY);
});
