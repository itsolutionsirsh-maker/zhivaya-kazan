const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('fs'),os=require('os'),path=require('path');
const {Platega,readShop,opId,RATE,verifyMerchant}=require('../../server/node/platega.js');
const {Wallet,jsonBackend,LIM}=require('../../server/node/wallet.js');

test('витрина читает id, название и рубли',()=>{
  const items=readShop("{id:'cap-wool', kind:'hat', title:'Вязаная шапка', stars:15, rub:30, text:'На ночной остановке.'}");
  assert.deepEqual(items,[{id:'cap-wool',title:'Вязаная шапка',rub:30}]);
});
test('пополнение даёт игровые 1 к 100, повтор колбэка не удваивает, одежду с этого счёта не покупают',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'platega-'));
  const file=path.join(dir,'p.json');
  let payload='';
  const fetch=async(url)=>{
    if(String(url).includes('/v2/transaction/process'))return {ok:true,json:async()=>({transactionId:'tx-1',url:'https://pay.platega.io/?id=tx-1',status:'PENDING'})};
    return {ok:true,json:async()=>({id:'tx-1',status:'CONFIRMED',paymentDetails:{amount:100,currency:'RUB'},payload})};
  };
  const pay=Platega({merchantId:'merch',secret:'sekret',shop:[{id:'cap-wool',title:'Шапка',rub:30}],file,fs,fetch,now:()=>1000});
  const made=await pay.create('acc1','top-100',{ok:'https://kazan.lifegorod.com/?pay=back',fail:'https://kazan.lifegorod.com/?pay=fail'},'1.2.3.4','qa@example.com');
  assert.equal(made.ok,1);payload=made.id;
  assert.equal((await pay.callback({'x-merchantid':'merch','x-secret':'no'},{id:'tx-1',payload,status:'CONFIRMED',amount:1})).code,401);
  assert.equal(pay.balance('acc1'),0);
  const done=await pay.callback({'x-merchantid':'merch','x-secret':'sekret'},{id:'tx-1',payload});
  assert.equal(done.moves[0].game,10000);assert.equal(done.moves[0].rub,100);assert.equal(pay.balance('acc1'),0);
  pay.ack('acc1',done.moves[0]);
  const again=await pay.callback({'x-merchantid':'merch','x-secret':'sekret'},{id:'tx-1',payload});
  assert.deepEqual(again.moves,[]);assert.equal(pay.balance('acc1'),0);
  assert.equal(pay.spend('acc1','cap-wool').err,'funds');
  assert.equal((await pay.pull('acc1')).length,0);
});
test('чужая сумма не зачисляется, без денег вещь не отдаём',async()=>{
  const pay=Platega({merchantId:'m',secret:'s',shop:[{id:'coat',title:'Пальто',rub:160}],fetch:async(url)=>({ok:true,json:async()=>String(url).includes('process')?{transactionId:'tx',url:'https://pay.platega.io/x'}:{id:'tx',status:'CONFIRMED',paymentDetails:{amount:10,currency:'RUB'}}}),now:()=>1});
  const made=await pay.create('a','top-100',{ok:'https://a',fail:'https://b'},'127.0.0.1','qa@example.com');
  const r=await pay.callback({'x-merchantid':'m','x-secret':'s'},{payload:made.id,id:'tx'});
  assert.equal(r.ok,1);assert.equal(pay.balance('a'),0);
  assert.equal(pay.spend('a','coat').err,'funds');
  assert.equal((await pay.create('a','top-50',{ok:'https://a',fail:'https://b'})).err,'no_top');
});
test('возврат на сайт сам дожимает оплату и только один раз',async()=>{
  let payload='',status='PENDING';
  const fetch=async(url)=>{
    if(String(url).includes('/v2/transaction/process'))return {ok:true,json:async()=>({transactionId:'tx-2',url:'https://pay.platega.io/x',status:'PENDING'})};
    return {ok:true,json:async()=>({id:'tx-2',status,paymentDetails:{amount:1000,currency:'RUB'},payload})};
  };
  const pay=Platega({merchantId:'m',secret:'s',shop:[],fetch,now:()=>1});
  const made=await pay.create('acc','top-1000',{ok:'https://a/?pay=back',fail:'https://a/?pay=fail'},'127.0.0.1','qa@example.com');
  payload=made.id;
  assert.equal((await pay.pull('acc')).length,0);
  status='CONFIRMED';
  const rows=await pay.pull('acc');
  assert.equal(rows.length,1);assert.equal(rows[0].game,115000);assert.equal(rows[0].rub,1000);
  pay.ack('acc',rows[0]);
  assert.equal((await pay.pull('acc')).length,0);
});
test('карта зачисляет вместе с бонусом один раз и при полном возврате снимает весь итог',()=>{
  const w=Wallet(jsonBackend(null,null),{now:()=>1});
  w.commit('p',{});
  const id=opId('pay','550e8400-e29b-41d4-a716-446655440000');
  const game=Platega().item('top-1000').game;
  const g=w.grant('p',game,id,'Пополнение 1000 ₽','pay');
  assert.equal(g.amt,115000);assert.equal(g.bal,LIM.start+115000);
  assert.equal(w.grant('p',game,id,'ещё','pay').dup,1);
  assert.equal(w.info('p').bal,LIM.start+115000);
  const back=w.grant('p',-game,opId('cb','550e8400-e29b-41d4-a716-446655440000'),'Возврат 1000 ₽','pay');
  assert.equal(back.bal,LIM.start);
});

const auth={'x-merchantid':'fixture','x-secret':'fixture-secret'};
const urls={ok:'https://game.example/ok',fail:'https://game.example/fail'};
function gateway(extra={}){
  const calls=[],txs=new Map();let n=0;
  const fetch=async(url,init)=>{
    calls.push({url,init});
    const path=new URL(url).pathname;
    if(path==='/v2/transaction/process'){
      const body=JSON.parse(init.body),id='test-tx-'+(++n);
      txs.set(id,{id,status:'PENDING',payload:body.payload,paymentDetails:body.paymentDetails});
      return {ok:true,json:async()=>({transactionId:id,redirect:'https://form.example/'+id,expiresIn:'00:01:00'})};
    }
    const tx=txs.get(decodeURIComponent(path.split('/').pop()));
    return {ok:!!tx,json:async()=>({...tx})};
  };
  const opts={merchantId:'fixture',secret:'fixture-secret',fetch,...extra};
  const pay=Platega(opts);
  return {pay,opts,txs,calls,make:(k='A',rub=100)=>pay.create(k,'top-'+rub,urls,'tg','123456789@telegram.org')};
}

test('порог действует на один платёж целиком, сумма у провайдера остаётся в настоящих рублях',async()=>{
  assert.equal(RATE,100);
  const g=gateway();
  for(const [rub,game] of [[100,10000],[299,29900],[300,31500],[499,52395],[500,55000],
    [999,109890],[1000,115000],[2999,344885],[3000,360000],[10000,1200000]]){
    const item=g.pay.item('top-'+rub);
    assert.equal(item.game,game);assert.equal(item.rub,rub);
    const order=await g.make('A',rub);
    assert.equal(order.game,game);
    const request=JSON.parse(g.calls.at(-1).init.body);
    assert.deepEqual(request.paymentDetails,{amount:rub,currency:'RUB'});
    const tx=g.txs.get('test-tx-'+g.txs.size);
    tx.status='CONFIRMED';
    const rows=await g.pay.pull('A',order.id);
    assert.equal(rows.length,1);assert.equal(rows[0].rub,rub);assert.equal(rows[0].game,game);
    g.pay.ack('A',rows[0]);
    assert.equal(g.pay.status('A',order.id).game,game);
  }
  for(const n of [99,100.01,10000.01,10001])assert.equal((await g.make('A',n)).err,'no_top');
});

test('устаревший итог из вкладки не создаёт и не открывает счёт, даже если ссылка ещё действует',async()=>{
  const g=gateway();
  const buy=game=>g.pay.create('A','top-500',urls,'','qa@example.org',1,game);
  assert.equal((await buy(50000)).err,'quote');assert.equal(g.calls.length,0);
  const first=await buy(55000);
  assert.equal(first.game,55000);assert.equal(g.calls.length,1);
  assert.equal((await buy(999999)).err,'quote');assert.deepEqual(await buy(55000),first);
  assert.equal(g.calls.length,1);
});

test('двойной клик создаёт одну ссылку v2, истёкший счёт заменяется, клиентский IP опционален',async()=>{
  let t=1;const g=gateway({now:()=>t});
  const [a,b]=await Promise.all([g.make(),g.make()]);assert.deepEqual(a,b);assert.equal(g.calls.length,1);
  assert.equal(g.calls[0].url,'https://api.payplatform.cc/v2/transaction/process');
  const req=g.calls[0].init,body=JSON.parse(req.body);
  assert.equal(req.method,'POST');assert.equal(req.redirect,'error');assert.equal(req.headers['X-Secret'],auth['x-secret']);
  assert.equal(body.payload,a.id);assert.equal(body.metadata.user_email,'123456789@telegram.org');assert.equal(body.metadata.clientIp,undefined);
  assert.equal(a.url,'https://form.example/test-tx-1');
  assert.deepEqual(await g.make(),a);t+=61000;
  assert.notEqual((await g.make()).id,a.id);assert.equal(g.calls.length,2);
  assert.equal((await g.make('A',100.01)).err,'no_top');assert.equal((await g.make('A',10001)).err,'no_top');
});

test('игрок повторяет пополнение без почты и меняет адрес для нового счёта',async()=>{
  const g=gateway(),born=7;
  const create=(k,email,rub=100)=>g.pay.create(k,'top-'+rub,urls,'',email,born);
  assert.equal(g.pay.hasEmail('A',born),false);
  assert.equal((await create('A','')).err,'email');
  const first=await create('A','  Player+one@Example.COM  ');
  assert.equal(g.pay.hasEmail('A',born),true);
  assert.deepEqual(await create('A',undefined),first);
  for(const bad of ['typo','a@.example.com','x@a..com',['other@example.com']])assert.equal((await create('A',bad)).err,'email');
  assert.equal(g.pay.hasEmail('B',born),false);assert.equal((await create('B','')).err,'email');
  assert.equal(g.calls.length,1);
  await create('A','',300);
  assert.equal(JSON.parse(g.calls[1].init.body).metadata.user_email,'player+one@example.com');
  const second=await create('A','new@example.org');
  assert.notEqual(first.id,second.id);assert.equal(JSON.parse(g.calls[2].init.body).metadata.user_email,'new@example.org');
  assert.deepEqual(await create('A',''),second);
  assert.equal(JSON.stringify(second).includes('@'),false);
});

test('ошибка создания или сохранения счёта оставляет прежнюю почту в памяти и на диске',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'platega-mail-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file=path.join(dir,'orders.json'),g=gateway();let providerOk=true,diskOk=true;
  const opts={...g.opts,file,fs:{...fs,renameSync:(...args)=>{if(!diskOk)throw new Error('test disk');fs.renameSync(...args);}},
    fetch:(...args)=>providerOk?g.opts.fetch(...args):Promise.resolve({ok:false,json:async()=>({})})};
  const p=Platega(opts),buy=(mail,rub=100)=>p.create('A','top-'+rub,urls,'',mail,7);
  providerOk=false;assert.equal((await buy('first@example.org')).err,'platega');assert.equal(p.hasEmail('A',7),false);
  providerOk=true;const first=await buy('first@example.org');assert.equal(first.ok,1);
  providerOk=false;assert.equal((await buy('changed@example.net')).err,'platega');
  providerOk=true;diskOk=false;await assert.rejects(buy('changed@example.net'),/test disk/);
  diskOk=true;assert.deepEqual(await buy(''),first);
  const restored=Platega(opts);await restored.create('A','top-200',urls,'','',7);
  assert.equal(JSON.parse(g.calls.at(-1).init.body).metadata.user_email,'first@example.org');
});

test('удаление во время ответа провайдера защищает почту нового владельца того же имени',async()=>{
  const g=gateway();let finish;
  const p=Platega({...g.opts,fetch:async(...args)=>{
    if(JSON.parse(args[1].body).metadata.user_email==='waiting@example.org')await new Promise(r=>{finish=r;});
    return g.opts.fetch(...args);
  }});
  const create=(mail,born=1)=>p.create('name','top-100',urls,'',mail,born);
  const prior=await create('old@example.org');
  assert.equal(p.hasEmail('name',2),false);assert.equal((await create('',2)).err,'email');
  const inFlight=create('waiting@example.org');
  p.forgetEmail('name');assert.equal(p.hasEmail('name',1),false);
  assert.equal((await create('')).err,'email');
  const fresh=await create('new@example.org');assert.notEqual(prior.id,fresh.id);
  finish();assert.equal((await inFlight).err,'auth');
  assert.deepEqual(await create(''),fresh);
});

test('старая почта доступна владельцу, технический Telegram-адрес не становится контактной почтой',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'platega-old-mail-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file=path.join(dir,'orders.json');
  fs.writeFileSync(file,JSON.stringify({orders:[{k:'player',kind:'top',at:7000}],bal:{},mail:{player:'saved@example.com',tg:'123456789@telegram.org',other:'broken'}}));
  const g=gateway({fs,file});
  assert.equal(g.pay.hasEmail('player',6),true);assert.equal(g.pay.hasEmail('player',7),false);
  assert.equal(g.pay.hasEmail('other'),false);assert.equal(g.pay.hasEmail('tg'),false);
  assert.equal((await g.pay.create('tg','top-100',urls,'','')).err,'email');
  await g.make('tg');assert.equal(g.pay.hasEmail('tg'),false);
  const order=await g.pay.create('player','top-100',urls,'','',6);
  assert.equal(order.ok,1);assert.equal(JSON.parse(g.calls.at(-1).init.body).metadata.user_email,'saved@example.com');
  await g.pay.create('player','top-200',urls,'','1234@telegram.org',6);
  assert.deepEqual(await g.pay.create('player','top-100',urls,'','',6),order);
  g.pay.forgetEmail('player');const restored=Platega(g.opts);
  assert.equal(restored.hasEmail('player',6),false);
  assert.equal((await restored.create('player','top-100',urls,'','',6)).err,'email');
});

test('чужой заказ, другая валюта и подменённый номер транзакции не проводят деньги',async()=>{
  const g=gateway(),a=await g.make(),b=await g.make('B'),tx=g.txs.get('test-tx-1');
  assert.equal(g.pay.status('B',a.id),null);
  assert.deepEqual(await g.pay.pull('B',a.id),[]);assert.equal(g.calls.length,2);
  tx.status='CONFIRMED';
  assert.equal((await g.pay.callback(auth,{id:tx.id,payload:b.id})).err,'payload');
  tx.paymentDetails.currency='USD';assert.deepEqual((await g.pay.callback(auth,tx)).moves,[]);
  tx.paymentDetails.currency='RUB';tx.id='another';
  assert.equal((await g.pay.callback(auth,{id:'test-tx-1',payload:a.id})).code,503);
  assert.equal(g.pay.status('A',a.id).status,'pending');
});

test('обе ссылки пополнения возвращают к своему заказу и сохраняют остальные параметры',async()=>{
  const g=gateway(),urls={ok:'https://game.example/play?pay=back&order=old#map',fail:'http://game.example/play?pay=fail&from=web'};
  const made=await g.pay.create('A','top-100',urls,'','qa@example.com');
  const body=JSON.parse(g.calls[0].init.body),ok=new URL(body.return),fail=new URL(body.failedUrl);
  assert.deepEqual(ok.searchParams.getAll('order'),[made.id]);assert.equal(ok.searchParams.get('pay'),'back');assert.equal(ok.hash,'#map');
  assert.equal(fail.searchParams.get('order'),made.id);assert.equal(fail.searchParams.get('pay'),'fail');assert.equal(fail.searchParams.get('from'),'web');
  await g.pay.invoice('A',{rub:500,title:'Статуя'},'statue-fixture',urls,'','qa@example.com');
  const statue=JSON.parse(g.calls[1].init.body);assert.equal(statue.return,urls.ok);assert.equal(statue.failedUrl,urls.fail);
  assert.equal(statue.description,'Статуя');assert.deepEqual(statue.paymentDetails,{amount:500,currency:'RUB'});
  await g.pay.create('A','top-200',{ok:'fixture-ok',fail:'fixture-fail'},'','qa@example.com');
  const stub=JSON.parse(g.calls[2].init.body);assert.equal(stub.return,'fixture-ok');assert.equal(stub.failedUrl,'fixture-fail');
});

test('оплата переживает перезапуск между колбэком и зачислением, включая одновременную сверку',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'platega-recover-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const g=gateway({file:path.join(dir,'pay.json'),fs}),a=await g.make('A',3000),tx=g.txs.get('test-tx-1');
  const restored=Platega(g.opts);
  assert.deepEqual(await restored.create('A','top-3000',urls,'','123456789@telegram.org'),a);
  assert.equal(g.calls.length,1);assert.equal(a.game,360000);
  tx.status='CONFIRMED';
  const [hook,poll]=await Promise.all([restored.callback(auth,tx),restored.pull('A',a.id)]);
  assert.deepEqual(hook.moves,poll);assert.equal(poll.length,1);
  const reopened=Platega(g.opts);assert.equal(reopened.status('A',a.id).status,'pending');
  assert.deepEqual(await reopened.pull('A',a.id),poll);
  const w=Wallet(jsonBackend(null,null));w.commit('A',{});
  for(const m of [...hook.moves,...poll])w.grant('A',m.game,opId('pay',m.id),'test','pay');
  assert.equal(w.info('A').bal,LIM.start+360000);
  reopened.ack('B',poll[0]);assert.equal((await reopened.pull('A',a.id)).length,1);
  reopened.ack('A',poll[0]);assert.equal(reopened.status('A',a.id).status,'paid');
  const saved=Platega(g.opts);assert.deepEqual(await saved.pull('A',a.id),[]);
  assert.deepEqual((await saved.callback(auth,tx)).moves,[]);
});

test('отмена, позднее подтверждение, частичные и полный возвраты учитываются один раз',async()=>{
  const g=gateway(),a=await g.make(),tx=g.txs.get('test-tx-1');
  const fire=async(state,extra={})=>{
    tx.status=state;
    const r=await g.pay.callback(auth,{id:tx.id,amount:100,currency:'RUB',status:state,payload:a.id,...extra});
    for(const m of r.moves)g.pay.ack('A',m);
    return r.moves;
  };
  assert.deepEqual(await fire('CANCELED'),[]);assert.equal(g.pay.status('A',a.id).status,'canceled');
  assert.equal((await fire('CONFIRMED'))[0].game,10000);
  assert.deepEqual(await fire('DISPUTED'),[]);assert.deepEqual(await fire('CONFIRMED'),[]);
  const part=(amount,result='Succeeded')=>fire('PARTIALLY_REFUNDED',{refundedAmount:amount,refundStatus:result});
  assert.deepEqual(await part(10,'Declined'),[]);
  const first=(await part(10.03))[0];assert.equal(first.game,1003);assert.equal(first.back,1);
  assert.deepEqual(await part(10.03),[]);
  const second=(await part(50))[0];assert.equal(second.game,3997);assert.notEqual(first.id,second.id);
  assert.deepEqual(await part(20),[]);assert.equal(g.pay.status('A',a.id).game,5000);
  const full=(await fire('CHARGEBACKED'))[0];assert.equal(full.game,5000);assert.equal(full.id,a.id);assert.equal(full.back,1);
  assert.deepEqual(await fire('CHARGEBACKED'),[]);assert.deepEqual(await fire('CONFIRMED'),[]);
  assert.deepEqual(g.pay.status('A',a.id),{id:a.id,status:'chargeback',rub:100,game:0});
});

test('накопительные возвраты до копейки пересчитывают ступень и округляют бонус только на остатке',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'platega-bonus-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const g=gateway({fs,file:path.join(dir,'pay.json')}),a=await g.make('A',3100),tx=g.txs.get('test-tx-1');
  let pay=g.pay;
  const fire=async cents=>{
    tx.status=cents===310000?'CHARGEBACKED':'PARTIALLY_REFUNDED';
    const r=await pay.callback(auth,{id:tx.id,status:tx.status,payload:a.id,amount:3100,currency:'RUB',
      refundStatus:'Succeeded',refundedAmount:cents/100});
    return r.moves;
  };
  // Первым пришёл частичный возврат. Кредит и корректировка должны попасть в очередь один раз.
  const [credit,back]=await fire(10000);
  assert.equal(credit.rub,3100);assert.equal(credit.game,372000);
  assert.equal(back.rub,100);assert.equal(back.game,12000);assert.equal(back.back,1);
  pay.ack('A',credit);
  pay=Platega(g.opts);
  assert.deepEqual(await fire(10000),[back]);
  pay.ack('A',back);
  assert.equal(pay.status('A',a.id).game,360000);
  const ids=new Set([opId('cb',back.id)]);
  let prev=10000,remaining=360000;
  // В каждой паре накопительный возврат в копейках и оставшиеся игровые рубли.
  for(const [cents,game] of [[10001,344999],[209990,115012],[210000,115000],[210001,109999],
    [260000,55000],[260001,52499],[279990,31511],[280000,31500],[280001,29999],[300001,9999],
    [309999,1],[310000,0]]){
    const rows=await fire(cents);assert.equal(rows.length,1);
    const m=rows[0],op=opId('cb',m.id);
    assert.ok(op&&!ids.has(op));ids.add(op);
    assert.equal(m.back,1);assert.equal(m.rub,(cents-prev)/100);
    assert.equal(m.game,remaining-game);
    pay.ack('A',m);pay=Platega(g.opts);
    assert.deepEqual(await fire(cents),[]);assert.deepEqual(await fire(prev),[]);
    const status=pay.status('A',a.id);
    assert.equal(status.game,game);assert.equal(status.rub,3100);
    assert.equal(status.status,game?'partial':'chargeback');
    prev=cents;remaining=game;
  }
});

test('счета до введения бонусов не получают надбавку и не подменяют новую покупку',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'platega-prior-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file=path.join(dir,'pay.json'),g=gateway({fs,file,now:()=>10});
  const old=await g.make('A',1000),tx=g.txs.get('test-tx-1');
  const {emailTag,expiresAt}=JSON.parse(fs.readFileSync(file,'utf8')).orders[0];
  // Только поля предыдущего формата, в том числе действующий адрес и срок платежа.
  const pending={id:old.id,k:'A',kind:'top',item:'top-1000',rub:1000,tx:tx.id,status:'pending',
    at:10,url:old.url,emailTag,expiresAt};
  const paid={id:'old-paid',k:'A',kind:'top',item:'top-1000',rub:1000,tx:'paid-tx',status:'paid',
    at:1,game:100000,refundedGame:0};
  fs.writeFileSync(file,JSON.stringify({orders:[pending,paid],bal:{},mail:{}}));
  const pay=Platega(g.opts),fresh=await pay.create('A','top-1000',urls,'','123456789@telegram.org');
  assert.notEqual(fresh.id,old.id);assert.equal(fresh.game,115000);
  assert.equal(pay.status('A',old.id).game,100000);
  tx.status='CONFIRMED';
  const [move]=await pay.pull('A',old.id);
  assert.equal(move.game,100000);assert.equal(move.rub,1000);pay.ack('A',move);
  assert.equal(pay.status('A',old.id).game,100000);
  g.txs.set(paid.tx,{...tx,id:paid.tx,payload:paid.id});
  assert.deepEqual(await pay.pull('A',paid.id),[]);
  assert.equal(pay.status('A',paid.id).game,100000);
  for(const row of [pending,paid]){
    const live=g.txs.get(row.tx);live.status='PARTIALLY_REFUNDED';
    const event={id:row.tx,payload:row.id,status:live.status,amount:1000,currency:'RUB',
      refundStatus:'Succeeded',refundedAmount:500};
    const [back]=(await pay.callback(auth,event)).moves;
    assert.equal(back.game,50000);assert.equal(back.rub,500);pay.ack('A',back);
    assert.equal(pay.status('A',row.id).game,50000);
  }
});

test('ранний полный возврат не списывает деньги игрока и позднее подтверждение не воскрешает заказ',async()=>{
  const g=gateway(),a=await g.make(),tx=g.txs.get('test-tx-1');tx.status='CHARGEBACKED';
  assert.deepEqual((await g.pay.callback(auth,tx)).moves,[]);
  tx.status='CONFIRMED';assert.deepEqual((await g.pay.callback(auth,tx)).moves,[]);
  assert.equal(g.pay.status('A',a.id).status,'chargeback');
});

test('оплаченный до обновления заказ сохраняет сумму и не зачисляется заново спустя месяцы',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'platega-legacy-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file=path.join(dir,'pay.json'),row={id:'legacy-order',k:'A',kind:'top',item:'top-50',rub:50,game:5000,tx:'legacy',status:'paid',at:1};
  fs.writeFileSync(file,JSON.stringify({orders:[row],bal:{},mail:{}}));
  const g=gateway({fs,file}),live={id:'legacy',payload:row.id,status:'CONFIRMED',paymentDetails:{amount:50,currency:'RUB'}};
  g.txs.set(row.tx,live);
  assert.deepEqual(await g.pay.pull('A',row.id),[]);assert.deepEqual((await g.pay.callback(auth,live)).moves,[]);
  assert.equal(g.pay.status('A',row.id).game,5000);
  let tSec=1;const w=Wallet(jsonBackend(null,null),{now:()=>tSec});w.commit('A',{});
  const grant=(id,amount)=>w.grant('A',amount,id,'test','pay');
  grant(opId('pay',row.id),5000);tSec+=(LIM.keepDays+1)*86400;w.prune();
  assert.equal(grant(opId('pay',row.id),5000).dup,1);
  live.status='CHARGEBACKED';const [back]=await g.pay.pull('A',row.id);
  assert.equal(back.game,5000);assert.equal(back.back,1);
  grant(opId('cb',back.id),-back.game);g.pay.ack('A',back);
  assert.equal(w.info('A').bal,LIM.start);assert.deepEqual((await g.pay.callback(auth,live)).moves,[]);
});

test('проверка пары ключей читает только балансы и скрывает значения из результата',async()=>{
  const response=(status,body)=>async(url,init)=>{
    assert.equal(url,'https://api.payplatform.cc/balance/all');assert.equal(init.method||'GET','GET');
    assert.equal(init.redirect,'error');assert.equal(init.body,undefined);
    return {ok:status===200,status,json:async()=>body};
  };
  assert.equal(await verifyMerchant('fixture','key',response(200,[{amount:123,currency:'RUB'}])),'ok');
  assert.equal(await verifyMerchant('fixture','key',response(200,{amount:0,currency:'RUB'})),'ok');
  assert.equal(await verifyMerchant('fixture','key',response(401,{})),'auth');
  assert.equal(await verifyMerchant('fixture','key',response(502,{})),'unavailable');
  assert.equal(await verifyMerchant('fixture','key',response(200,{unexpected:'data'})),'unavailable');
});
