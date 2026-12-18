// Личная охрана: первые сутки 100 настоящих ₽, дальше 500 настоящих ₽ за 24 часа. Срок копится на аккаунте и переживает рестарт.
// Повтор того же платежа Platega срок не удлиняет. Новый оплаченный счёт добавляет ещё сутки.
'use strict';
const fs=require('node:fs'),crypto=require('node:crypto');
const {chargedKop,orderReturnUrl}=require('./platega');
const CATALOG=require('../../site/js/spend-catalog.js').GUARD;
const PRICE=CATALOG.price,FIRST=CATALOG.firstPrice>0?CATALOG.firstPrice:CATALOG.price;
// Пробные сутки за FIRST настоящих ₽ — один раз на аккаунт, независимо от статуи.
// Отметка intro хранится в guards.json и переживает рестарт, окончание суток и удаление аккаунта.
const DAY=86400000,PASS=10*60*1000,ASK=90000;
const rules=require('../../site/js/guard-rules.js');
const NOTE='Охрана не пропустила';

function Guards({file,gateway,changed=()=>{},now=Date.now}){
  let orders=new Map(),leases=new Map(),intros=new Set(),storageError=false;
  const pending=new Map(),passes=new Map(),placeOrder=require('./day-order.js').dayOrders(),checking=new Map(),lastCheck=new Map();
  if(file)try{
    const j=JSON.parse(fs.readFileSync(file,'utf8'));
    orders=new Map((Array.isArray(j.orders)?j.orders:[]).map(r=>[r.id,r]));
    leases=new Map((Array.isArray(j.leases)?j.leases:[]).map(r=>[r.k,r]));
    intros=new Set(Array.isArray(j.intro)?j.intro:[]);
  }catch(e){if(e.code!=='ENOENT')storageError=true;}
  function save(){
    if(storageError)throw Error('unreadable guard orders');
    if(!file)return;
    const data={orders:[...orders.values()],leases:[...leases.values()],intro:[...intros]};
    fs.writeFileSync(file+'.tmp',JSON.stringify(data));fs.renameSync(file+'.tmp',file);
  }
  function putOrder(r){orders.set(r.id,r);save();return r;}
  function putLease(r){leases.set(r.k,r);save();return r;}
  function leaseOf(k){return k?leases.get(k)||null:null;}
  function active(k){const r=leaseOf(k);return !!(r&&r.until>now());}
  // Пробные сутки уже использованы: есть отметка, оплаченный (или возвращённый) счёт охраны или запись о сроке.
  function introUsed(k){
    if(!k)return false;
    if(intros.has(k)||leases.has(k))return true;
    for(const r of orders.values())if(r.k===k&&(r.status==='paid'||r.status==='chargeback'||r.status==='void'&&r.applied))return true;
    return false;
  }
  function introAvailable(k){return !!k&&!introUsed(k);}
  function priceFor(k){return introAvailable(k)?FIRST:PRICE;}
  // Без входа показываем пробную цену: своих пробных суток гость ещё не тратил.
  function offer(k){const intro=!k||!introUsed(k);return {intro,price:intro?FIRST:PRICE,firstPrice:FIRST,dayPrice:PRICE};}
  function whoKey(w){return w&&(w.account||('id:'+w.id))||'';}
  function same(a,b){if(!a||!b)return false;if(a.account&&b.account)return a.account===b.account;return a.id&&a.id===b.id;}
  function admitted(owner,visitor){
    const bag=passes.get(whoKey(owner));if(!bag)return false;
    const until=bag.get(whoKey(visitor));return until>now();
  }
  function admit(owner,visitor){
    const key=whoKey(owner);let bag=passes.get(key);if(!bag){bag=new Map();passes.set(key,bag);}
    bag.set(whoKey(visitor),now()+PASS);
  }
  function clearPasses(account){
    if(!account)return;
    passes.delete(account);
    // Старое приглашение не должно открыть проход даже после возврата в «Спрашивать».
    for(const [id,q] of pending)if(q.to.account===account)pending.delete(id);
  }
  function screen(target,from){
    if(!target||!from||same(target,from))return 'open';
    if(!active(target.account))return 'open';
    if(leaseOf(target.account).mode==='shut')return 'shut';
    return admitted(target,from)?'open':'ask';
  }
  function consider(target,from,kind){
    const gate=screen(target,from);
    if(gate==='open')return {ok:true};
    if(gate==='shut')return {ok:false,note:NOTE};
    const prior=[...pending.values()].find(q=>q.exp>now()&&q.kind===kind&&same(q.to,target)&&same(q.from,from));
    const id=prior?prior.id:crypto.randomUUID(),exp=prior?prior.exp:Math.min(now()+ASK,leaseOf(target.account).until);
    if(!prior)pending.set(id,{id,to:target,from,kind,exp});
    return {ok:false,ask:{id,kind,name:from.name||'Игрок',from:from.id,exp}};
  }
  function answer(account,id,askId,choice){
    const q=pending.get(askId);
    if(!q||q.to.account!==account||q.exp<=now()||!active(account)||leaseOf(account).mode==='shut')return {err:'expired'};
    pending.delete(askId);
    if(choice==='in'){admit(q.to,q.from);return {ok:true,admit:true,from:q.from,kind:q.kind,until:now()+PASS};}
    return {ok:true,admit:false,from:q.from,note:NOTE};
  }
  function purge(){for(const [id,q] of pending)if(q.exp<=now())pending.delete(id);}
  function view(k){
    const r=leaseOf(k),on=active(k);
    return {on,until:on?r.until:0,mode:r&&r.mode==='shut'?'shut':'ask',now:now(),...offer(k)};
  }
  function setMode(k,mode){
    if(mode!=='ask'&&mode!=='shut')return {err:'mode'};
    if(!active(k))return {err:'off'};
    const r=leaseOf(k);r.mode=mode;putLease(r);
    if(mode==='shut')clearPasses(k);
    return {ok:1,mode};
  }
  function drop(k){
    const had=introUsed(k);
    const r=leaseOf(k)||{k,until:0,mode:'ask',epoch:0};
    if(had)intros.add(k);
    r.until=0;r.epoch=(r.epoch||0)+1;putLease(r);clearPasses(k);
  }
  function stamp(meta,accountKey){
    const out=Object.assign({},meta||{});
    delete out.gd;
    if(active(accountKey))out.gd=1;
    return out;
  }
  // Смены идут без промежутков. Только у первой могут остаться неполные сутки.
  function shifts(lease,t){
    if(!lease||lease.until<=t)return [];
    const count=Math.ceil((lease.until-t)/DAY);
    // У старых покупок сохранился общий срок и порядок выставления счетов.
    const ids=lease.shifts||[...orders.values()].filter(r=>r.k===lease.k&&r.status==='paid'&&
      (r.epoch||0)===(lease.epoch||0)).map(r=>r.id);
    return ids.slice(-count);
  }
  // Заказ, первая скидка и срок должны пережить перезапуск вместе.
  function settle(next,lease){
    const {id,k}=next,prior=orders.get(id),prev=leaseOf(k),used=intros.has(k);
    orders.set(id,next);
    if(lease)leases.set(k,lease);
    if(next.status==='paid')intros.add(k);
    try{save();}catch(e){
      orders.set(id,prior);
      if(prev)leases.set(k,prev);else leases.delete(k);
      if(!used)intros.delete(k);
      throw e;
    }
    changed(k);
  }
  function result(r){return {ok:1,id:r.id,status:r.status,paid:r.rub||undefined,until:active(r.k)?leaseOf(r.k).until:r.status==='paid'?leaseOf(r.k)&&leaseOf(r.k).until:undefined,url:r.status==='pending'?r.url:undefined,mode:view(r.k).mode,...offer(r.k)};}
  function forCallback(body){
    if(typeof body.payload==='string'){
      if(body.payload.startsWith('guard-'))return body.payload;
      return null;
    }
    if(typeof body.id==='string')for(const r of orders.values())if(r.tx===body.id)return r.id;
    return null;
  }
  async function reconcile(id,tx){
    const row=orders.get(id);
    if(!row||!tx||row.tx&&row.tx!==tx)return;
    const live=await gateway.remote(tx);
    if(!live||live.id!=null&&live.id!==tx||live.payload&&live.payload!==id||
      (!row.tx||!live.id)&&live.payload!==id)return;
    const r=orders.get(id);if(r.tx&&r.tx!==tx)return;
    const lease=leaseOf(r.k),t=now();
    if(live.status==='CHARGEBACKED'){
      if(r.status==='chargeback')return;
      const ids=shifts(lease,t),i=ids.indexOf(id);
      let updated;
      if(i!==-1&&r.status==='paid'&&r.applied&&(lease.epoch||0)===(r.epoch||0)){
        ids.splice(i,1);
        updated={...lease,shifts:ids,until:i===0?t+ids.length*DAY:lease.until-DAY};
      }
      settle({...r,tx,status:'chargeback',applied:true,url:null},updated);return;
    }
    if(r.applied||r.status==='chargeback')return;
    if(live.status==='CANCELED'){putOrder({...r,tx,status:'canceled',url:null});return;}
    // Сумма сверяется с ценой, которую сервер сам записал при выставлении счёта. Старые счета без цены были по PRICE.
    const expected=r.rub>0?r.rub:PRICE;
    if(live.status==='CONFIRMED'&&chargedKop(live,expected)!==null){
      if((lease&&lease.epoch||0)!==(r.epoch||0)){putOrder({...r,tx,status:'void',applied:true,url:null});return;}
      // Второй счёт по пробной цене, оплаченный после того, как пробные сутки уже использованы, срок не добавляет.
      if(expected<PRICE&&introUsed(r.k)){putOrder({...r,tx,status:'underpaid',applied:true,url:null});return;}
      const next=lease||{k:r.k,mode:'ask',epoch:0,until:0};
      settle({...r,tx,status:'paid',applied:true,url:null},
        {...next,until:Math.max(t,next.until)+DAY,shifts:[...shifts(next,t),id]});
    }
  }
  async function callback(headers,body,id){
    if(!gateway.authenticated(headers))return 401;
    const row=orders.get(id);if(!row)return 200;
    try{await reconcile(id,row.tx||body.id);return 200;}catch(e){return 503;}
  }
  async function checkout(account,body,urls,ip){
    if(!gateway.on()||storageError)return {err:'off'};
    const {request,email}=body;
    if(typeof request!=='string'||!/^[a-f0-9-]{36}$/i.test(request))return {err:'request'};
    if(typeof email!=='string'||email.length>80||!/^\S+@\S+\.\S+$/.test(email))return {err:'email'};
    const id='guard-'+crypto.createHash('sha256').update(account.k+'|'+request).digest('hex').slice(0,32);
    return placeOrder({account,body,id,rows:orders,now,priceFor,offer,first:FIRST,regular:PRICE,result,status,
      match:()=>true,
      create:async(rub,emailTag)=>{
      const lease=leaseOf(account.k)||{k:account.k,until:0,mode:'ask',epoch:0};
      if(rub!==priceFor(account.k))return {err:'quote',...offer(account.k)};
      const r=putOrder({id,k:account.k,emailTag,status:'creating',at:now(),applied:false,epoch:lease.epoch||0,rub});
      const made=await gateway.invoice(account.k,{rub,title:'Личная охрана в Казани на 24 часа'},id,
        {ok:orderReturnUrl(urls.ok,id),fail:orderReturnUrl(urls.fail,id)},ip,email);
      if(made.err)return made;
      const latest=orders.get(id);
      if(latest.status!=='creating')return result(latest);
      return result(putOrder({...r,tx:made.transactionId,url:made.url,expiresAt:made.expiresAt,status:'pending'}));
    }});
  }
  async function status(k,id){
    let r=orders.get(id);if(!r||r.k!==k)return {err:'unknown'};
    if(r.status==='pending'&&r.tx){
      if(!checking.has(id))checking.set(id,reconcile(id,r.tx).finally(()=>checking.delete(id)));
      await checking.get(id);r=orders.get(id);
    }
    return result(r);
  }
  async function recover(){
    if(!gateway.on())return;
    const t=now();
    for(const r of [...orders.values()].filter(r=>r.status==='pending'&&r.tx&&t-(lastCheck.get(r.id)??-Infinity)>=60000).slice(0,6)){
      lastCheck.set(r.id,t);
      try{await status(r.k,r.id);}catch{}
    }
  }
  return {checkout,status,view,setMode,drop,stamp,screen,consider,answer,purge,admitted,forCallback,callback,recover,holdAll:rules.holdAll,active,offer,introAvailable,priceFor,PRICE,FIRST,DAY};
}
module.exports={Guards,PRICE,FIRST,DAY,NOTE};
