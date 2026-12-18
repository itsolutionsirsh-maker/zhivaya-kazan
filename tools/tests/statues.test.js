'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {Statues,PRICE,DAY}=require('../../server/node/statues'),{roadIndex,statueMap}=require('../../server/node/statue-map');
const {Platega}=require('../../server/node/platega');
const buyer={k:'account-a',name:'Алия',color:'#2F9E6B'},spot={x:22,y:33,pose:'wave',request:'dce9a5d8-2786-49f9-a2e4-e0cabb843972',email:'qa@example.com'};
function fixture(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zk-statue-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  let clock=1700000000000,issued=0,live={},posted,price,changes=0,blocked=null;
  const gateway=Platega({merchantId:'test',secret:'test-secret',fetch:async(url,opts)=>{
    if(opts.method==='POST'){issued++;posted=JSON.parse(opts.body);price=posted.paymentDetails;
      return {ok:true,json:async()=>({transactionId:'test-tx',redirect:'https://example.test/checkout'})};}
    return {ok:true,json:async()=>({...live})};
  }});
  const options={file:path.join(dir,'orders.json'),checkPoint:async()=>blocked,gateway,now:()=>clock,changed:()=>changes++};
  let shop=Statues(options);
  return {get shop(){return shop;},buy:(b=spot)=>shop.checkout(buyer,b,{ok:'https://example.test/back',fail:'https://example.test/fail'},'127.0.0.1'),
    fire:(id,headers={'x-merchantid':'test','x-secret':'test-secret'})=>shop.callback(headers,{id:'test-tx',payload:id},id),
    reload(){shop=Statues(options);}, live(id,status='CONFIRMED',amount=100,currency='RUB'){live={payload:id,status,paymentDetails:{amount,currency}};},
    jump:n=>clock+=n,block:v=>blocked=v,get issued(){return issued;},get price(){return price;},get changes(){return changes;}};
}
test('carriageway footprint includes lanes, junctions and service roads; pedestrian streets stay open',()=>{
  const base={meta:{bbox:[-1000,-1000,1000,1000]},nodes:[[-500,0],[500,0],[0,500],[500,500]],roads:[{p:[0,1],c:6,l:3},{p:[2,3],c:9}]};
  const idx=roadIndex(base);assert.equal(idx.check(0,0),'road');assert.equal(idx.check(0,5),'road');
  assert.equal(idx.check(0,6),null);assert.equal(idx.check(25,50),null);assert.equal(idx.check(120,50),'bounds');
  idx.add({nodes:[[0,-500]],roads:[{p:[0,-3],c:8}]},true);assert.equal(idx.check(0,30),'road');assert.equal(idx.check(4,30),null);
});
test('chunked map checks segments crossing a distant chunk and refuses an incomplete map',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zk-statue-map-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  fs.writeFileSync(path.join(dir,'base.json'),JSON.stringify({meta:{bbox:[-50000,-50000,50000,50000],chunks:{'2_0':[]}},nodes:[[0,0]],roads:[]}));
  const check=statueMap(()=>dir,null);await assert.rejects(check(1,1));
  fs.writeFileSync(path.join(dir,'c_2_0.json'),JSON.stringify({nodes:[[45000,0]],roads:[{p:[-1,0],c:8}]}));
  assert.equal(await check(1,1),'road');assert.equal(await check(1,10),null);
});
test('preview and checkout reject road before provider; simultaneous retry gives one 100 RUB intro invoice',async t=>{
  const f=fixture(t);f.block('road');assert.deepEqual(await f.buy(),{err:'road'});assert.equal(f.issued,0);f.block(null);
  const [a,b]=await Promise.all([f.buy({...spot,rub:1}),f.buy()]);assert.deepEqual(a,b);assert.equal(f.issued,1);assert.deepEqual(f.price,{amount:100,currency:'RUB'});
  assert.equal((await f.buy({...spot,x:24})).err,'point');assert.equal((await f.shop.status('account-b',a.id)).err,'unknown');assert.deepEqual(f.shop.snapshot().items,[]);
});
test('public lease survives restart, has no personal billing data and expires exactly 24h after confirmation',async t=>{
  const f=fixture(t),a=await f.buy();f.jump(3600000);
  assert.equal(await f.fire(a.id,{}),401);
  for(const [status,n,c] of [['PENDING',100,'RUB'],['CONFIRMED',99,'RUB'],['CONFIRMED',500,'USD']]){
    f.live(a.id,status,n,c);await f.fire(a.id);assert.equal(f.shop.snapshot().items.length,0);
  }
  f.live('wrong');await f.fire(a.id);assert.equal(f.shop.snapshot().items.length,0);
  f.live(a.id);await f.fire(a.id);const s=f.shop.snapshot(),end=s.now+DAY;
  assert.deepEqual(s.items,[{id:a.id,x:22,y:33,name:'Алия',color:'#2F9E6B',pose:'wave',until:end}]);assert.equal(f.changes,1);
  f.reload();f.jump(DAY-1);await f.fire(a.id);assert.equal(f.shop.snapshot().items[0].until,end);f.jump(1);assert.equal(f.shop.snapshot().items.length,0);
});
test('missed callback recovers while buyer is offline; canceled or reversed payment grants no active monument',async t=>{
  const f=fixture(t),a=await f.buy();f.live(a.id);f.reload();await f.shop.recover();assert.equal(f.shop.snapshot().items.length,1);
  f.live(a.id,'CHARGEBACKED');await f.fire(a.id);assert.deepEqual(f.shop.snapshot().items,[]);
  f.live(a.id);await f.fire(a.id);assert.deepEqual(f.shop.snapshot().items,[]);
  const g=fixture(t),b=await g.buy();g.live(b.id,'CANCELED');assert.equal((await g.shop.status(buyer.k,b.id)).status,'canceled');assert.deepEqual(g.shop.snapshot().items,[]);
});
