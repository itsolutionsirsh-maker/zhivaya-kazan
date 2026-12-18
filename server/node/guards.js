// Личная охрана: 500 настоящих ₽ за 24 часа. Срок копится на аккаунте и переживает рестарт.
// Повтор того же платежа Platega срок не удлиняет. Новый оплаченный счёт добавляет ещё сутки.
'use strict';
const fs=require('node:fs'),crypto=require('node:crypto');
const PRICE=require('../../site/js/spend-catalog.js').GUARD.price;
const DAY=86400000,PASS=10*60*1000,ASK=90000;
const rules=require('../../site/js/guard-rules.js');
const NOTE='Охрана не пропустила';

function Guards({file,gateway,changed=()=>{},now=Date.now}){
  let orders=new Map(),leases=new Map(),storageError=false;
  const pending=new Map(),passes=new Map(),issuing=new Map(),checking=new Map(),lastCheck=new Map();
  if(file)try{
    const j=JSON.parse(fs.readFileSync(file,'utf8'));
    orders=new Map((Array.isArray(j.orders)?j.orders:[]).map(r=>[r.id,r]));
    leases=new Map((Array.isArray(j.leases)?j.leases:[]).map(r=>[r.k,r]));
  }catch(e){if(e.code!=='ENOENT')storageError=true;}
  function save(){
    if(storageError)throw Error('unreadable guard orders');
    if(!file)return;
    const data={orders:[...orders.values()],leases:[...leases.values()]};
    fs.writeFileSync(file+'.tmp',JSON.stringify(data));fs.renameSync(file+'.tmp',file);
  }
  function putOrder(r){orders.set(r.id,r);save();return r;}
  function putLease(r){leases.set(r.k,r);save();return r;}
  function leaseOf(k){return k?leases.get(k)||null:null;}
  function active(k){const r=leaseOf(k);return !!(r&&r.until>now());}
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
  function clearPasses(account){if(account)passes.delete(account);}
  function screen(target,from){
    if(!target||!from||same(target,from))return 'open';
    if(!active(target.account))return 'open';
    if(admitted(target,from))return 'open';
    return leaseOf(target.account).mode==='shut'?'shut':'ask';
  }
  function consider(target,from,kind){
    const gate=screen(target,from);
    if(gate==='open')return {ok:true};
    if(gate==='shut')return {ok:false,note:NOTE};
    const prior=[...pending.values()].find(q=>q.exp>now()&&q.kind===kind&&same(q.to,target)&&same(q.from,from));
    if(prior)return {ok:false,ask:{id:prior.id,kind,name:from.name||'Игрок',from:from.id}};
    const id=crypto.randomUUID();
    pending.set(id,{id,to:target,from,kind,exp:now()+ASK});
    return {ok:false,ask:{id,kind,name:from.name||'Игрок',from:from.id}};
  }
  function answer(account,id,askId,choice){
    const q=pending.get(askId);
    if(!q||q.exp<=now()||!(q.to.account&&q.to.account===account||q.to.id===id))return {err:'expired'};
    pending.delete(askId);
    if(choice==='in'){admit(q.to,q.from);return {ok:true,admit:true,from:q.from,kind:q.kind,until:now()+PASS};}
    return {ok:true,admit:false,from:q.from,note:NOTE};
  }
  function purge(){for(const [id,q] of pending)if(q.exp<=now())pending.delete(id);}
  function view(k){
    const r=leaseOf(k),on=active(k);
    return {on,until:on?r.until:0,mode:r&&r.mode==='shut'?'shut':'ask',now:now()};
  }
  function setMode(k,mode){
    if(mode!=='ask'&&mode!=='shut')return {err:'mode'};
    if(!active(k))return {err:'off'};
    const r=leaseOf(k);r.mode=mode;putLease(r);
    if(mode==='shut')clearPasses(k);
    return {ok:1,mode};
  }
  function drop(k){
    const r=leaseOf(k)||{k,until:0,mode:'ask',epoch:0};
    r.until=0;r.epoch=(r.epoch||0)+1;putLease(r);clearPasses(k);
  }
  function stamp(meta,accountKey){
    const out=Object.assign({},meta||{});
    delete out.gd;
    if(active(accountKey))out.gd=1;
    return out;
  }
  function extend(k){
    const r=leaseOf(k)||{k,until:0,mode:'ask',epoch:0};
    r.until=Math.max(now(),r.until||0)+DAY;
    if(r.mode!=='shut')r.mode='ask';
    putLease(r);return r;
  }
  function result(r){return {ok:1,id:r.id,status:r.status,until:active(r.k)?leaseOf(r.k).until:r.status==='paid'?leaseOf(r.k)&&leaseOf(r.k).until:undefined,url:r.status==='pending'?r.url:undefined,mode:view(r.k).mode};}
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
    if(!live||live.payload&&live.payload!==id||!row.tx&&live.payload!==id)return;
    const r=orders.get(id);if(r.tx&&r.tx!==tx)return;
    const details=live.paymentDetails||{};
    if(live.status==='CHARGEBACKED'){
      if(r.status==='chargeback')return;
      const paid=r.status==='paid'&&r.applied;
      const next={...r,tx,status:'chargeback',applied:true,url:null};
      putOrder(next);
      if(paid){const lease=leaseOf(r.k);if(lease&&(lease.epoch||0)===(r.epoch||0)){lease.until=Math.max(now(),lease.until-DAY);putLease(lease);}}
      changed(r.k);return;
    }
    if(r.applied||r.status==='chargeback')return;
    if(live.status==='CANCELED'){putOrder({...r,tx,status:'canceled',url:null});return;}
    if(live.status==='CONFIRMED'&&details.currency==='RUB'&&+details.amount===PRICE){
      const lease=leaseOf(r.k);
      if((lease&&lease.epoch||0)!==(r.epoch||0)){putOrder({...r,tx,status:'void',applied:true,url:null});return;}
      putOrder({...r,tx,status:'paid',applied:true,url:null});
      extend(r.k);changed(r.k);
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
    const prior=orders.get(id);
    if(prior&&prior.status!=='creating')return result(prior);
    if(issuing.has(id))return issuing.get(id);
    const job=(async()=>{
      const lease=leaseOf(account.k)||{k:account.k,until:0,mode:'ask',epoch:0};
      const r=prior||putOrder({id,k:account.k,status:'creating',at:now(),applied:false,epoch:lease.epoch||0});
      const made=await gateway.invoice(account.k,{rub:PRICE,title:'Личная охрана в Казани на 24 часа'},id,urls,ip,email);
      if(made.err)return made;
      const latest=orders.get(id);
      if(latest.status!=='creating')return result(latest);
      return result(putOrder({...r,tx:made.transactionId,url:made.url,status:'pending'}));
    })();
    issuing.set(id,job);
    try{return await job;}finally{issuing.delete(id);}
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
  return {checkout,status,view,setMode,drop,stamp,screen,consider,answer,purge,admitted,forCallback,callback,recover,holdAll:rules.holdAll,active,PRICE,DAY};
}
module.exports={Guards,PRICE,DAY,NOTE};
