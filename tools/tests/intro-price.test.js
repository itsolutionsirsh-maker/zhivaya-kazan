'use strict';
// Первые сутки именной статуи и личной охраны — 100 настоящих ₽, продление и следующие сутки — 500.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const spend=require('../../site/js/spend-catalog.js');
const showcase=require('../../site/js/statue-showcase.js');
const {Statues,DAY}=require('../../server/node/statues.js');
const {Guards}=require('../../server/node/guards.js');
const {Platega}=require('../../server/node/platega.js');
const root=path.join(__dirname,'../..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const A={k:'account-a',name:'Алия',color:'#2F9E6B'},B={k:'account-b',name:'Марат',color:'#26765F'};
const uuid=n=>'dce9a5d8-2786-49f9-a2e4-'+String(n).padStart(12,'0');

// Общая подделка Platega: запоминает сумму каждого счёта и отдаёт статус по номеру транзакции.
function provider(){
  const invoices=[],live=new Map();
  const gateway=Platega({merchantId:'test',secret:'test-secret',fetch:async(url,opts)=>{
    if(opts&&opts.method==='POST'){
      const body=JSON.parse(opts.body),tx='tx-'+body.payload;
      invoices.push({id:body.payload,amount:body.paymentDetails.amount});
      return {ok:true,json:async()=>({transactionId:tx,redirect:'https://example.test/checkout'})};
    }
    const tx=decodeURIComponent(url.split('/transaction/')[1]);
    return {ok:true,json:async()=>({...(live.get(tx)||{})})};
  }});
  return {gateway,invoices,live,last:()=>invoices[invoices.length-1].amount,
    confirm(id,amount,status='CONFIRMED',currency='RUB'){live.set('tx-'+id,{payload:id,status,paymentDetails:{amount,currency}});}};
}
const headers={'x-merchantid':'test','x-secret':'test-secret'};

function statues(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zk-intro-statue-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const p=provider();let clock=1700000000000;
  const options={file:path.join(dir,'statues.json'),checkPoint:async()=>null,gateway:p.gateway,now:()=>clock};
  let api=Statues(options);
  const buy=(who,n,extra={})=>api.checkout(who,{x:22+n,y:33,pose:'classic',request:uuid(n),email:'qa@example.com',...extra},{ok:'https://example.test/back',fail:'https://example.test/fail'},'127.0.0.1');
  return {p,file:options.file,get api(){return api;},buy,jump:n=>{clock+=n;},reload(){api=Statues(options);},
    async pay(id,amount,status,currency){p.confirm(id,amount,status,currency);await api.callback(headers,{id:'tx-'+id,payload:id},id);}};
}
function guards(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zk-intro-guard-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const p=provider();let clock=1700000000000;
  const options={file:path.join(dir,'guards.json'),gateway:p.gateway,now:()=>clock};
  let api=Guards(options);
  const buy=(who,n,extra={})=>api.checkout(who,{request:uuid(n),email:'qa@example.com',...extra},{ok:'https://example.test/back',fail:'https://example.test/fail'},'127.0.0.1');
  return {p,file:options.file,get api(){return api;},buy,jump:n=>{clock+=n;},reload(){api=Guards(options);},
    async pay(id,amount,status,currency){p.confirm(id,amount,status,currency);await api.callback(headers,{id:'tx-'+id,payload:id},id);}};
}

test('каталог: у статуи и охраны первые сутки 100, обычные сутки 500; «На что хватит» учитывает пробные сутки',()=>{
  assert.equal(spend.STATUE.firstPrice,100);assert.equal(spend.STATUE.price,500);
  assert.equal(spend.GUARD.firstPrice,100);assert.equal(spend.GUARD.price,500);
  assert.equal(require('../../server/node/statues.js').FIRST,100);
  assert.equal(require('../../server/node/guards.js').FIRST,100);
  assert.equal(spend.dayOffer(spend.STATUE,true),'100 настоящих ₽ за первые сутки, продление 500 настоящих ₽');
  assert.equal(spend.dayOffer(spend.GUARD,false),'500 настоящих ₽ / сутки');
  const trial=Object.fromEntries(spend.afford(0,100,{intro:{statue:true,guard:true}}).map(r=>[r.id,r]));
  assert.equal(trial.statue.price,100);assert.equal(trial.statue.fit,true);
  assert.match(trial.guard.label,/100 настоящих ₽ за первые сутки, продление 500 настоящих ₽/);
  for(const [amount,count] of [[99,0],[100,1],[500,1],[599,1],[600,2],[1099,2],[1100,3]]){
    const services=spend.afford(0,amount,{intro:{statue:true,guard:true}}).filter(r=>r.unit==='real');
    assert.deepEqual(services.map(r=>r.count),[count,count]);
  }
  const mixed=Object.fromEntries(spend.afford(0,100,{intro:{statue:false,guard:true}}).map(r=>[r.id,r]));
  assert.equal(mixed.statue.fit,false);assert.equal(mixed.guard.fit,true);
  const plain=Object.fromEntries(spend.afford(0,100).map(r=>[r.id,r]));
  assert.equal(plain.statue.price,500);assert.equal(plain.statue.fit,false);
});

test('интерфейс: подсказка статуи, карточки, меню и окно пополнения знают пробную цену',()=>{
  const demo=showcase.PLACES[0];
  showcase.setIntro(true);
  assert.match(showcase.tip(demo),/100 настоящих ₽ за первые сутки, продление 500 настоящих ₽/);
  showcase.setIntro(false);
  assert.match(showcase.tip(demo),/500 настоящих ₽ \/ сутки/);
  assert.doesNotMatch(showcase.tip(demo),/100/);
  showcase.setIntro(true);
  const statuesJs=read('site/js/statues.js'),guardsJs=read('site/js/guards.js'),payJs=read('site/js/pay.js');
  assert.match(statuesJs,/action:'offer'/);
  assert.match(statuesJs,/за первые сутки/);
  assert.match(statuesJs,/id="statuePrice"/);
  assert.match(guardsJs,/d\.intro/);
  assert.match(guardsJs,/за первые сутки/);
  assert.match(payJs,/action:'offer'/);
  assert.match(payJs,/sources\.intro/);
  assert.match(read('server/node/server.js'),/body\.action==='offer'/);
  assert.match(read('site/zhivaya-kazan.html'),/Личная охрана · 100 настоящих ₽ за первые сутки/);
});

test('статуя: первая покупка 100 ₽, цена клиента не важна; продление и повтор после истечения — 500 ₽',async t=>{
  const f=statues(t);
  assert.equal(f.api.offer(A.k).intro,true);assert.equal(f.api.offer(A.k).price,100);
  const a=await f.buy(A,1,{rub:1,price:1});
  assert.equal(f.p.last(),100);assert.equal(a.price,100);
  await f.pay(a.id,500);assert.equal(f.api.snapshot().items.length,0,'500 ₽ по счёту на 100 ₽ не принимаются');
  await f.pay(a.id,100,'CONFIRMED','USD');assert.equal(f.api.snapshot().items.length,0);
  await f.pay(a.id,100);assert.equal(f.api.snapshot().items.length,1);
  await f.pay(a.id,100);assert.equal(f.api.snapshot().items.length,1,'повторный webhook ничего не меняет');
  assert.equal(f.api.offer(A.k).intro,false);assert.equal(f.api.offer(A.k).price,500);
  const b=await f.buy(A,2);
  assert.equal(f.p.last(),500,'пока статуя стоит, следующая — 500');
  await f.pay(b.id,100);assert.equal(f.api.snapshot().items.some(i=>i.id===b.id),false);
  await f.pay(b.id,500);assert.equal(f.api.snapshot().items.some(i=>i.id===b.id),true);
  f.jump(2*DAY);assert.equal(f.api.snapshot().items.length,0);
  f.reload();
  assert.equal(f.api.offer(A.k).intro,false,'после рестарта и истечения пробные сутки не возвращаются');
  await f.buy(A,3);assert.equal(f.p.last(),500);
  assert.equal(f.api.offer(B.k).intro,true,'другой аккаунт получает свои пробные сутки');
});

test('статуя: два старых счёта по 100 ₽ до обновления — второй после оплаты первого не ставит статую',async t=>{
  const f=statues(t);
  const a=await f.buy(A,1);
  const list=JSON.parse(fs.readFileSync(f.file));
  const b={...list[0],id:'statue-legacy2',tx:'tx-statue-legacy2',x:24};
  fs.writeFileSync(f.file,JSON.stringify([...list,b]));f.reload();
  await f.pay(b.id,100);assert.equal(f.api.snapshot().items.length,1);
  await f.pay(a.id,100);
  assert.deepEqual(f.api.snapshot().items.map(i=>i.id),[b.id]);
  assert.equal((await f.api.status(A.k,a.id)).status,'underpaid');
  await f.pay(a.id,100);assert.equal(f.api.snapshot().items.length,1,'повторный webhook второго счёта тоже не ставит');
  f.reload();await f.pay(a.id,100);assert.equal(f.api.snapshot().items.length,1);
});

test('статуя: старые оплаченные статуи без отметки считаются использованными пробными сутками',async t=>{
  const f=statues(t);
  fs.writeFileSync(f.file,JSON.stringify([{id:'statue-old',k:A.k,name:'Алия',color:'#2F9E6B',pose:'classic',x:1,y:1,status:'paid',started:1600000000000}]));
  f.reload();
  assert.equal(f.api.offer(A.k).intro,false);
  await f.buy(A,5);assert.equal(f.p.last(),500);
  assert.equal(f.api.snapshot().items.length,0,'служебная запись не становится статуей');
});

test('охрана: первая покупка 100 ₽, продление активной и повтор после истечения — 500 ₽',async t=>{
  const f=guards(t);
  assert.equal(f.api.view(A.k).intro,true);assert.equal(f.api.view(A.k).price,100);
  const a=await f.buy(A,1,{rub:5,price:5});
  assert.equal(f.p.last(),100);
  await f.pay(a.id,500);assert.equal(f.api.active(A.k),false);
  await f.pay(a.id,100);assert.equal(f.api.active(A.k),true);
  const until=f.api.view(A.k).until;
  await f.pay(a.id,100);assert.equal(f.api.view(A.k).until,until,'повторный webhook срок не удлиняет');
  assert.equal(f.api.view(A.k).intro,false);
  const b=await f.buy(A,2);assert.equal(f.p.last(),500,'продление активной охраны — 500');
  await f.pay(b.id,100);assert.equal(f.api.view(A.k).until,until);
  await f.pay(b.id,500);assert.equal(f.api.view(A.k).until,until+DAY);
  f.jump(3*DAY);assert.equal(f.api.active(A.k),false);
  f.reload();
  assert.equal(f.api.view(A.k).intro,false);
  const c=await f.buy(A,3);assert.equal(f.p.last(),500,'после истечения снова 500');
  await f.pay(c.id,500);assert.equal(f.api.active(A.k),true);
  assert.equal(f.api.view(B.k).intro,true);
});

test('охрана: два старых счёта по 100 ₽ — второй не добавляет сутки; удаление аккаунта не возвращает пробную цену',async t=>{
  const f=guards(t);
  const a=await f.buy(A,1);
  const data=JSON.parse(fs.readFileSync(f.file));
  const b={...data.orders[0],id:'guard-legacy2',tx:'tx-guard-legacy2'};
  data.orders.push(b);fs.writeFileSync(f.file,JSON.stringify(data));f.reload();
  await f.pay(a.id,100);
  const until=f.api.view(A.k).until;
  await f.pay(b.id,100);
  assert.equal(f.api.view(A.k).until,until);
  assert.equal((await f.api.status(A.k,b.id)).status,'underpaid');
  f.api.drop(A.k);
  f.reload();
  assert.equal(f.api.view(A.k).intro,false);
});

for(const setup of [statues,guards]){
  test(setup.name+': два окна, перезагрузка, другой адрес и отмена пробного счёта',async t=>{
    const f=setup(t),same={x:23,expectedRub:100};
    const [a,b]=await Promise.all([f.buy(A,1,same),f.buy(A,2,same)]);
    assert.equal(a.status,'pending');assert.equal(b.err,'issuing');
    assert.equal(f.p.invoices.length,1);
    f.reload();assert.equal((await f.buy(A,2,same)).id,a.id);
    assert.equal((await f.buy(A,3,{...same,email:'other@example.com'})).err,'trial_pending');
    if(setup===statues)assert.equal((await f.buy(A,4)).err,'trial_pending');
    assert.equal(f.p.invoices.length,1);
    f.p.confirm(a.id,100,'CANCELED');
    const fresh=await f.buy(A,5,same);assert.equal(fresh.status,'pending');
    assert.notEqual(fresh.id,a.id);assert.equal(f.p.invoices.length,2);
    f.p.confirm(fresh.id,100);
    const settled=await f.buy(A,6,same);
    assert.equal(settled.status,'paid');assert.equal(settled.id,fresh.id);
    assert.equal((await f.buy(A,7,same)).err,'quote');
    assert.equal(f.p.invoices.length,2);
    const full=await f.buy(A,8,{expectedRub:500});assert.equal(full.paid,500);
    assert.equal(f.p.invoices.length,3);
  });
}

test('статуя и охрана независимы: пробная статуя не отнимает пробную охрану и наоборот',async t=>{
  const s=statues(t),g=guards(t);
  const a=await s.buy(A,1);await s.pay(a.id,100);
  assert.equal(s.api.offer(A.k).intro,false);
  assert.equal(g.api.view(A.k).intro,true);
  const b=await g.buy(A,2);assert.equal(g.p.last(),100);
  await g.pay(b.id,100);
  const c=await s.buy(B,3);assert.equal(s.p.last(),100,'у B статуя ещё пробная');
  const d=await g.buy(B,4);await g.pay(d.id,100);
  assert.equal(g.api.view(B.k).intro,false);
  assert.equal(s.api.offer(B.k).intro,true,'охрана B не отнимает пробную статую B');
  await s.pay(c.id,100);
  assert.equal(s.api.snapshot().items.some(i=>i.id===c.id),true);
  assert.equal(s.api.offer(B.k).intro,false);
});
