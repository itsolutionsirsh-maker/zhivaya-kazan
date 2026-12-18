'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const rules=require('../../site/js/guard-rules.js');
const spend=require('../../site/js/spend-catalog.js');
const {Guards,PRICE,DAY,NOTE}=require('../../server/node/guards.js');
const {Platega}=require('../../server/node/platega.js');

function shop(t,amount){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zk-guard-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  let clock=1700000000000,issued=0,live={},price;
  const gateway=Platega({merchantId:'test',secret:'test-secret',fetch:async(url,opts)=>{
    if(opts&&opts.method==='POST'){issued++;const body=JSON.parse(opts.body);price=body.paymentDetails;
      return {ok:true,json:async()=>({transactionId:'guard-tx-'+issued,redirect:'https://example.test/checkout'})};}
    return {ok:true,json:async()=>({...live})};
  }});
  const options={file:path.join(dir,'guards.json'),gateway,now:()=>clock,changed(){}};
  let api=Guards(options);
  const buyer={k:'account-a',name:'Амир'};
  const buy=(request='dce9a5d8-2786-49f9-a2e4-e0cabb843972')=>api.checkout(buyer,{request,email:'qa@example.com'},{ok:'https://example.test/back',fail:'https://example.test/fail'},'127.0.0.1');
  return {get api(){return api;},buy,jump:n=>{clock+=n;},reload(){api=Guards(options);},
    live(id,status='CONFIRMED',sum=amount||price&&price.amount||PRICE){live={payload:id,status,paymentDetails:{amount:sum,currency:'RUB'}};},
    fire:(id,headers={'x-merchantid':'test','x-secret':'test-secret'})=>api.callback(headers,{id:'ignored',payload:id},id),
    get issued(){return issued;},get price(){return price;},get clock(){return clock;}};
}

test('каталог ставит охрану рядом со статуей: 500 настоящих рублей в сутки',()=>{
  assert.equal(spend.GUARD.price,500);
  assert.equal(PRICE,spend.GUARD.price);
  const rows=spend.afford(55000,500);
  const ids=rows.map(row=>row.id);
  assert.equal(ids.indexOf('guard'),ids.indexOf('statue')+1);
  const guard=rows.find(row=>row.id==='guard');
  assert.equal(guard.fit,true);
  assert.equal(guard.mark,'хватит на 1 сутки');
  assert.match(guard.label,/Личная охрана/);
  assert.match(guard.label,/настоящих ₽/);
  assert.equal(spend.afford(10000,100).find(row=>row.id==='guard').fit,false);
});

test('оплата на 500 ₽ включает 24 часа, повтор того же платежа не продлевает, новый счёт добавляет ещё сутки',async t=>{
  const f=shop(t),a=await f.buy();
  assert.equal(f.issued,1);
  assert.deepEqual(f.price,{amount:100,currency:'RUB'});
  assert.equal(a.status,'pending');
  assert.equal(await f.fire(a.id,{}),401);
  f.live(a.id,'CONFIRMED',499);await f.fire(a.id);assert.equal(f.api.view('account-a').on,false);
  f.live(a.id,'CONFIRMED',100);await f.fire(a.id);
  const first=f.api.view('account-a');
  assert.equal(first.on,true);
  assert.equal(first.until,f.clock+DAY);
  assert.equal(first.mode,'ask');
  await f.fire(a.id);
  assert.equal(f.api.view('account-a').until,first.until);
  f.jump(3600000);
  const b=await f.buy('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee');
  f.live(b.id);await f.fire(b.id);
  assert.equal(f.api.view('account-a').until,first.until+DAY);
  f.reload();
  assert.equal(f.api.view('account-a').until,first.until+DAY);
  assert.equal(f.api.stamp({gd:1,n:'Чужой'},'account-a').gd,1);
  assert.equal(f.api.stamp({gd:1,n:'Чужой'},'account-a').n,'Чужой');
  assert.equal('gd' in f.api.stamp({gd:1,n:'Чужой'},'nobody'),false);
  f.jump(DAY);
  assert.equal(f.api.active('account-a'),true);
  f.jump(DAY);
  assert.equal(f.api.active('account-a'),false);
  assert.equal('gd' in f.api.stamp({gd:1},'account-a'),false);
});

test('удаление аккаунта гасит срок, и уже выставленный старый счёт сутки не возвращает',async t=>{
  const f=shop(t),a=await f.buy();
  f.live(a.id);await f.fire(a.id);
  const pending=await f.buy('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee');
  f.api.drop('account-a');
  assert.equal(f.api.active('account-a'),false);
  await f.fire(a.id);
  f.live(pending.id);await f.fire(pending.id);
  assert.equal(f.api.active('account-a'),false);
});

test('периметр держит подходящего на радиусе, отпускает уходящего и не запирает дверь',()=>{
  const guard={x:0,y:0};
  const into=rules.holdApproach({from:{x:6,y:0},to:{x:1,y:0},guard});
  assert.equal(into.held,true);
  assert.ok(Math.abs(into.x-rules.RADIUS)<1e-9);
  assert.equal(into.y,0);
  const away=rules.holdApproach({from:{x:1,y:0},to:{x:2,y:0},guard});
  assert.equal(away.held,false);
  assert.equal(away.x,2);
  const closer=rules.holdApproach({from:{x:1,y:0},to:{x:0.4,y:0},guard});
  assert.equal(closer.held,true);
  assert.ok(Math.abs(closer.x-1)<1e-9);
  const slide=rules.holdApproach({from:{x:rules.RADIUS,y:0},to:{x:rules.RADIUS-0.2,y:0.6},guard});
  assert.equal(slide.held,true);
  assert.ok(Math.abs(Math.hypot(slide.x,slide.y)-rules.RADIUS)<1e-6);
  assert.equal(rules.holdApproach({from:{x:6,y:0},to:{x:1,y:0},guard,door:true}).held,false);
  assert.equal(rules.holdApproach({from:{x:6,y:0},to:{x:1,y:0},guard,admitted:true}).held,false);
  const wall=rules.holdApproach({from:{x:6,y:0},to:{x:1,y:0},guard,blocked:(x,y)=>Math.abs(x-rules.RADIUS)<0.05});
  assert.equal(wall.held,false);
  assert.equal(wall.x,1);
  const door=rules.holdApproach({from:{x:2,y:7},to:{x:1.2,y:8},guard:{x:0,y:9},exit:true});
  assert.equal(door.held,false);
  assert.equal(door.y,8);
  const ownerFree=rules.holdAll({x:6,y:0},{x:1,y:0},[]);
  assert.equal(ownerFree.held,false);
  assert.equal(ownerFree.x,1);
});

test('диалог: спрашивают, отказ вежливый, впуск открывает следующий шаг, «никого» режет сразу',async t=>{
  const f=shop(t);
  const owner={id:'own',account:'account-a',name:'Амир'},guest={id:'gst',account:'account-b',name:'Лена'};
  assert.equal(f.api.screen(owner,guest),'open');
  assert.deepEqual(f.api.consider(owner,owner,'hello'),{ok:true});
  const order=await f.buy();
  f.live(order.id);await f.fire(order.id);
  const ask=f.api.consider(owner,guest,'hello');
  assert.equal(ask.ok,false);
  assert.equal(ask.ask.name,'Лена');
  assert.equal(f.api.consider(owner,guest,'hello').ask.id,ask.ask.id);
  assert.equal(f.api.answer('account-b','gst',ask.ask.id,'in').err,'expired');
  const refused=f.api.answer('account-a','own',ask.ask.id,'no');
  assert.equal(refused.admit,false);
  assert.equal(refused.note,NOTE);
  const again=f.api.consider(owner,guest,'dm');
  const allowed=f.api.answer('account-a','own',again.ask.id,'in');
  assert.equal(allowed.admit,true);
  assert.equal(f.api.screen(owner,guest),'open');
  assert.equal(f.api.consider(guest,owner,'dm').ok,true);
  assert.equal(f.api.setMode('account-a','shut').mode,'shut');
  assert.equal(f.api.screen(owner,guest),'shut');
  assert.equal(f.api.consider(owner,guest,'taxi').note,NOTE);
  assert.equal(f.api.consider(guest,owner,'taxi').ok,true);
});

test('после закрытия доступа или окончания смены старый запрос уже нельзя принять',async t=>{
  const f=shop(t),order=await f.buy();
  f.live(order.id);await f.fire(order.id);
  const owner={id:'own',account:'account-a'},visitor={id:'other',account:'account-b'};
  const first=f.api.consider(owner,visitor,'hello').ask;
  f.jump(5000);
  assert.equal(f.api.consider(owner,visitor,'hello').ask.exp,first.exp);
  assert.equal(f.api.answer('account-c',owner.id,first.id,'in').err,'expired');
  f.api.setMode(owner.account,'shut');
  assert.equal(f.api.answer(owner.account,owner.id,first.id,'in').err,'expired');
  assert.equal(f.api.screen(owner,visitor),'shut');
  assert.equal(f.api.admitted(owner,visitor),false);
  f.api.setMode(owner.account,'ask');
  assert.equal(f.api.answer(owner.account,owner.id,first.id,'in').err,'expired');
  f.jump(DAY-6000);
  const last=f.api.consider(owner,visitor,'hello').ask;
  assert.equal(last.exp,f.clock+1000);
  f.jump(1000);
  assert.equal(f.api.answer(owner.account,owner.id,last.id,'in').err,'expired');
});

test('панель охраны убирает просроченные запросы, сохраняет предупреждение и не переносит нажатие на другого игрока',()=>{
  const nodes={},clock={now:()=>now},timers=[];
  let now=10000;
  function node(){return {hidden:true,textContent:'',setAttribute(){},addEventListener(k,f){this[k]=f;}};}
  const document={createElement:node,body:{append(...els){for(const e of els)nodes[e.id]=e;}},
    getElementById:id=>nodes[id]??=node(),addEventListener(){}};
  const ctx={window:{},document,location:{protocol:'file:'},Net:{mode:'http'},Date:clock,
    crypto:require('node:crypto'),setInterval:f=>timers.push(f)};
  require('node:vm').runInNewContext(fs.readFileSync(path.join(__dirname,'../../site/js/guards.js'),'utf8'),ctx);
  const guards=ctx.window.cityGuards,mine=()=>guards.applyMine({now,on:true,until:100000,mode:'ask'});
  const ask=(id,exp)=>guards.receive({k:'ask',kind:'hello',id,name:id,exp});
  mine();guards.open();
  nodes.guardNote.textContent='Ошибка оплаты';
  ask('Лена',now+2000);ask('Саша',now+4000);
  assert.match(nodes.guardAskText.textContent,/Лена/);
  now+=2000;nodes.guardIn.click();
  assert.equal(guards.take().length,0);
  assert.match(nodes.guardAskText.textContent,/Саша/);
  now+=2000;timers.forEach(f=>f());mine();
  assert.equal(nodes.guardAsk.hidden,true);
  assert.equal(nodes.guardNote.textContent,'Ошибка оплаты');
  ask('Камиль',now+1000);
  assert.equal(nodes.guardAsk.hidden,false);
  nodes.guardShutMode.click();
  assert.equal(nodes.guardAsk.hidden,true);
  ask('Запоздалый',now+1000);
  assert.equal(nodes.guardAsk.hidden,true);
  nodes.guardAskMode.click();
  assert.equal(nodes.guardAsk.hidden,true);
  ask('Новый',now+1000);nodes.guardIn.click();
  assert.equal(guards.take().filter(x=>x.k==='answer'&&x.id==='Новый').length,1);
});

test('страница и сервер показывают охрану из каталога и не берут флаг с клиента',()=>{
  const root=path.join(__dirname,'../..');
  const html=fs.readFileSync(path.join(root,'site/zhivaya-kazan.html'),'utf8');
  const server=fs.readFileSync(path.join(root,'server/node/server.js'),'utf8');
  const net=fs.readFileSync(path.join(root,'site/js/net.js'),'utf8');
  assert.match(html,/Личная охрана · 100 настоящих ₽ за первые сутки/);
  assert.match(html,/id="guardBtn"/);
  assert.match(html,/id="shopGuard"/);
  assert.match(html,/js\/guard-rules\.js\?v=/);
  assert.match(html,/js\/guards\.js\?v=/);
  assert.match(html,/js\/spend-catalog\.js\?v=/);
  assert.match(server,/guards\.stamp\(/);
  assert.match(server,/guardClamp\(/);
  assert.match(server,/payload\.startsWith\('guard-'\)|guards\.forCallback/);
  assert.doesNotMatch(net,/gd\s*:/);
});
