'use strict';
const fs=require('node:fs'),crypto=require('node:crypto');
const {chargedKop,orderReturnUrl}=require('./platega');
const CATALOG=require('../../site/js/spend-catalog.js').STATUE;
const PRICE=CATALOG.price,FIRST=CATALOG.firstPrice>0?CATALOG.firstPrice:CATALOG.price,DAY=86400000;
// Пробные сутки за FIRST настоящих ₽ — один раз на аккаунт. Факт хранится в том же statues.json
// отдельной записью {intro:k} и переживает рестарт и окончание суток. Старые оплаченные статуи тоже считаются.
function Statues({file,checkPoint,gateway,changed=()=>{},now=Date.now}){
  let rows=new Map(),intros=new Set(),storageError=false;
  if(file)try{
    const list=JSON.parse(fs.readFileSync(file,'utf8'));
    rows=new Map(list.filter(r=>!r.intro).map(r=>[r.id,r]));
    intros=new Set(list.filter(r=>r.intro).map(r=>r.intro));
  }catch(e){if(e.code!=='ENOENT')storageError=true;}
  const placeOrder=require('./day-order.js').dayOrders(),checking=new Map(),lastCheck=new Map();
  const displayed=new Map([...rows].filter(([,r])=>r.status==='paid'&&r.started+DAY>now()));
  function flush(nextRows,nextIntros){
    if(storageError)throw Error('unreadable statue orders');
    if(file){fs.writeFileSync(file+'.tmp',JSON.stringify([...nextRows.values(),...[...nextIntros].map(k=>({intro:k}))]));fs.renameSync(file+'.tmp',file);}
    rows=nextRows;intros=nextIntros;
  }
  // Пробные сутки уже использованы: есть отметка или любая оплаченная (в том числе до этой правки или после возврата) статуя.
  function introUsed(k){
    if(!k)return false;
    if(intros.has(k))return true;
    for(const r of rows.values())if(r.k===k&&(r.status==='paid'||r.status==='chargeback'||r.started))return true;
    return false;
  }
  function introAvailable(k){return !!k&&!introUsed(k);}
  function priceFor(k){return introAvailable(k)?FIRST:PRICE;}
  function offer(k){const intro=introAvailable(k);return {intro,price:intro?FIRST:PRICE,firstPrice:FIRST,dayPrice:PRICE};}
  function store(r,markIntro){
    const next=new Map(rows);next.set(r.id,r);
    const marks=new Set(intros);if(markIntro&&r.k)marks.add(r.k);
    flush(next,marks);if(r.status==='paid'&&r.started+DAY>now())displayed.set(r.id,r);else displayed.delete(r.id);return r;
  }
  function publicItem(r){return {id:r.id,x:r.x,y:r.y,name:r.name,color:r.color,pose:r.pose,until:r.started+DAY};}
  function snapshot(){const t=now(),items=[];
    for(const [id,r] of displayed){if(r.started+DAY<=t)displayed.delete(id);else items.push(publicItem(r));}
    return {now:t,items};
  }
  function result(r){return {ok:1,id:r.id,status:r.status,paid:r.rub||undefined,until:r.started?r.started+DAY:undefined,url:r.status==='pending'?r.url:undefined,...offer(r.k)};}
  function forCallback(body){
    if(typeof body.payload==='string'&&body.payload.startsWith('statue-'))return body.payload;
    if(typeof body.id==='string')for(const r of rows.values())if(r.tx===body.id)return r.id;
    return null;
  }
  async function reconcile(id,tx){
    const row=rows.get(id);
    if(!row||!tx||row.tx&&row.tx!==tx)return;
    const live=await gateway.remote(tx);
    if(!live||live.id!=null&&live.id!==tx||live.payload&&live.payload!==id||
      (!row.tx||!live.id)&&live.payload!==id)return;
    const r=rows.get(id);if(r.tx&&r.tx!==tx||r.status==='chargeback')return;
    // Сумма сверяется с ценой, которую сервер сам записал при выставлении счёта. Старые счета без цены были по PRICE.
    const expected=r.rub>0?r.rub:PRICE;
    if(live.status==='CONFIRMED'&&r.status!=='paid'&&r.status!=='underpaid'&&chargedKop(live,expected)!==null){
      // Второй счёт по пробной цене, оплаченный после того, как пробные сутки уже использованы, статую не ставит.
      if(expected<PRICE&&introUsed(r.k)){store({...r,tx,status:'underpaid',url:null});return;}
      store({...r,tx,status:'paid',started:now(),url:null},true);changed();
    }else if(live.status==='CHARGEBACKED'){
      store({...r,tx,status:'chargeback',url:null});changed();
    }else if(live.status==='CANCELED'&&r.status!=='paid'){
      store({...r,tx,status:'canceled',url:null});
    }
  }
  async function callback(headers,body,id){
    if(!gateway.authenticated(headers))return 401;
    const row=rows.get(id);if(!row)return 200;
    try{await reconcile(id,row.tx||body.id);return 200;}catch(e){return 503;}
  }
  async function checkout(account,body,urls,ip){
    if(!gateway.on()||storageError)return {err:'off'};
    const {x,y,request,email}=body,pose=body.pose==='wave'?'wave':'classic';
    if(!Number.isFinite(x)||!Number.isFinite(y)||!Number.isSafeInteger(x*2)||!Number.isSafeInteger(y*2))return {err:'bounds'};
    if(typeof request!=='string'||!/^[a-f0-9-]{36}$/i.test(request))return {err:'request'};
    if(typeof email!=='string'||email.length>80||!/^\S+@\S+\.\S+$/.test(email))return {err:'email'};
    const id='statue-'+crypto.createHash('sha256').update(account.k+'|'+request).digest('hex').slice(0,32);
    return placeOrder({account,body,id,rows:rows,now,priceFor,offer,first:FIRST,regular:PRICE,result,status,
      match:r=>r.x===x&&r.y===y&&(r.pose==='wave'?'wave':'classic')===pose,
      create:async(rub,emailTag)=>{
      const issue=await checkPoint(x,y);if(issue)return {err:issue};
      if(rub!==priceFor(account.k))return {err:'quote',...offer(account.k)};
      const r=store({id,k:account.k,emailTag,name:account.name,color:account.color,pose,x,y,status:'creating',at:now(),rub});
      const made=await gateway.invoice(account.k,{rub,title:'Именная статуя в Казани на 24 часа'},id,
        {ok:orderReturnUrl(urls.ok,id),fail:orderReturnUrl(urls.fail,id)},ip,email);
      if(made.err)return made;
      const latest=rows.get(id);
      if(latest.status!=='creating')return result(latest);
      return result(store({...r,tx:made.transactionId,url:made.url,expiresAt:made.expiresAt,status:'pending'}));
    }});
  }
  async function recover(){
    if(!gateway.on())return;
    const t=now();
    for(const r of [...rows.values()].filter(r=>r.status==='pending'&&r.tx&&t-(lastCheck.get(r.id)??-Infinity)>=(t-r.at<DAY?60000:3600000)).slice(0,6)){
      lastCheck.set(r.id,t);
      try{await status(r.k,r.id);}catch{} // the webhook and next reconciliation can still finish this order
    }
  }
  async function status(k,id){
    let r=rows.get(id);if(!r||r.k!==k)return {err:'unknown'};
    if(r.status==='pending'&&r.tx){
      if(!checking.has(id))checking.set(id,reconcile(id,r.tx).finally(()=>checking.delete(id)));
      await checking.get(id);r=rows.get(id);
    }
    return result(r);
  }
  return {checkout,status,snapshot,forCallback,callback,recover,offer,introAvailable,priceFor};
}
module.exports={Statues,PRICE,FIRST,DAY};
