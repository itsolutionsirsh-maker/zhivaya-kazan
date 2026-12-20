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

test('statue panel shows pay button immediately on open, auto-previews nearby spot and handles guests',async()=>{
  const vm=require('node:vm');
  const script=fs.readFileSync(path.join(__dirname,'../../site/js/statues.js'),'utf8');
  const showcase=require('../../site/js/statue-showcase.js');
  const spend=require('../../site/js/spend-catalog.js');

  function makeEl(id){
    const listeners=new Map();
    const el={
      id,hidden:false,disabled:false,value:'',textContent:'',src:'',alt:'',
      className:'',attributes:{},
      validity:{get valid(){return !el.value||/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(el.value);}},
      setAttribute(k,v){this.attributes[k]=v;},
      addEventListener(ev,fn){if(!listeners.has(ev))listeners.set(ev,[]);listeners.get(ev).push(fn);},
      click(){for(const fn of listeners.get('click')||[])fn({target:this});},
      input(v){this.value=v;for(const fn of listeners.get('input')||[])fn({target:this});},
      focus(){this.focused=true;},
      reportValidity(){return !!this.value&&this.validity.valid;},
      querySelector(sel){return nodes[sel.replace(/^#/,'')]||null;}
    };
    return el;
  }

  const nodes={};
  for(const id of ['menuModal','statueBtn','statueTitle','statueClose','statueNote','statueSetup','statuePose','statueMailRow','statueEmail','statueShowcase','statueFace','statuePlace','statuePitch','statueOwn','statuePrice','statuePay']){
    nodes[id]=makeEl(id);
  }
  nodes.statueMailRow.hidden=true;
  nodes.statueShowcase.hidden=true;
  nodes.statuePay.hidden=true;

  let calls=[],loginOpened=0,previewResp=()=>({ok:1,intro:true});
  const g={
    document:{
      createElement(){return makeEl('statuePanel');},
      body:{append(p){nodes.statuePanel=p;}},
      addEventListener(){},
      hidden:false
    },
    location:{protocol:'https:',search:'',assign(u){g.assigned=u;}},
    URLSearchParams,
    crypto:{randomUUID:()=>'00000000-0000-4000-8000-000000000001'},
    sessionStorage:{getItem:()=>null,setItem(){}},
    setInterval(){},setTimeout(){},
    fetch:async()=>({ok:false}),
    $(sel){return nodes[sel.replace(/^#/,'')]||makeEl(sel);},
    scene:'city',
    player:{x:10,y:20,bus:false,state:'walk',busy:false,name:'Алия',clothes:'#2F9E6B'},
    cam:{free:false,z:5.5},
    cityPlatform:{id:'web'},
    citySpend:spend,
    statueShowcase:showcase,
    Net:{acct:true,pay:true,mode:'http'},
    acct:{token:'tok-1'},
    openAccount(){loginOpened++;},
    setHint(){},
    async acctCall(ep,body){
      calls.push({ep,body});
      if(body.action==='offer')return {ok:1,intro:true};
      if(body.action==='preview')return previewResp(body);
      if(body.action==='buy')return {ok:1,id:'statue-1',status:'pending',paid:body.expectedRub,url:'https://pay.example/statue'};
      return {ok:1};
    }
  };
  g.window=g;
  vm.runInNewContext(script,g,{filename:'statues.js'});

  // 1) Logged-in open: pay button is visible immediately before server responds, then enabled after auto-preview.
  calls=[];
  nodes.statueBtn.click();
  assert.equal(nodes.statuePanel.hidden,false);
  assert.equal(nodes.statuePay.hidden,false,'pay button must be visible immediately on open');
  assert.equal(nodes.statueMailRow.hidden,false,'email input must be visible immediately on open');
  assert.match(nodes.statuePay.textContent,/100 настоящих ₽/);
  await new Promise(r=>setImmediate(r));
  assert.equal(nodes.statuePay.disabled,false,'pay button enabled after auto-preview finds open spot');
  assert.ok(calls.some(c=>c.body.action==='preview'&&c.body.x===10&&c.body.y===20));

  // Clicking pay with empty email focuses email and does not issue buy
  nodes.statuePay.click();
  await new Promise(r=>setImmediate(r));
  assert.equal(calls.some(c=>c.body.action==='buy'),false);
  assert.equal(nodes.statueEmail.focused,true);

  // With valid email, buy succeeds with intro price 100
  nodes.statueEmail.input('player@mail.ru');
  nodes.statuePay.click();
  await new Promise(r=>setImmediate(r));
  const buyCall=calls.find(c=>c.body.action==='buy');
  assert.ok(buyCall,'buy request sent');
  assert.equal(buyCall.body.expectedRub,100);
  assert.equal(g.assigned,'https://pay.example/statue');

  // 2) If player stands on road, autoPreview falls back to nearby offset; if all blocked, pay button stays visible but disabled
  calls=[];
  previewResp=b=>b.x===10&&b.y===20?{err:'road'}:{ok:1,intro:false};
  nodes.statueClose.click();
  nodes.statueBtn.click();
  await new Promise(r=>setImmediate(r));
  await new Promise(r=>setImmediate(r));
  assert.equal(nodes.statuePay.hidden,false);
  assert.equal(nodes.statuePay.disabled,false);
  assert.match(nodes.statuePay.textContent,/500 настоящих ₽/,'updates to 500 when intro is false');

  calls=[];
  previewResp=()=>({err:'road'});
  nodes.statueClose.click();
  nodes.statueBtn.click();
  for(let i=0;i<10;i++)await new Promise(r=>setImmediate(r));
  assert.equal(nodes.statuePay.hidden,false,'pay button stays visible even when spot is blocked');
  assert.equal(nodes.statuePay.disabled,true,'pay button disabled until user picks open spot');

  // 3) Guest user (not logged in): pay button is immediately visible and enabled as login CTA
  g.acct=null;
  previewResp=()=>({ok:1,intro:true});
  nodes.statueClose.click();
  nodes.statueBtn.click();
  await new Promise(r=>setImmediate(r));
  assert.equal(nodes.statuePay.hidden,false,'guest sees CTA button immediately');
  assert.equal(nodes.statuePay.disabled,false,'guest CTA is clickable');
  assert.equal(nodes.statuePay.textContent,'Войти для покупки');
  nodes.statuePay.click();
  assert.equal(loginOpened,1,'clicking guest CTA opens account login');
});
