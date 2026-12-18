// Баланс и бонус по тарифу счёта начисляет сервер после сверки с Platega.
// В кошелёк одежды эти деньги не кладутся и другому игроку не уходят. Вывести нельзя.
'use strict';
const crypto=require('crypto');
const {isIP}=require('node:net');
const API='https://api.payplatform.cc';
const pricing=require('../../site/js/topup-pricing.js');
const {MIN,MAX,tariff}=pricing;
const RATE=tariff.rate;
const LEGACY_RATE=100;

// В API сумма указана в рублях. Не округляем дроби меньше копейки и не принимаем
// произвольные значения, которые Number() способен превратить в число.
function kopecks(value){
  if(typeof value==='string'&&/^\d+(?:\.\d+)?$/.test(value))value=Number(value);
  if(!Number.isFinite(value)||value<0)return null;
  const n=Math.round(value*100);
  return Number.isSafeInteger(n)&&Math.abs(value*100-n)<1e-6?n:null;
}
// Общая проверка ответа GET для карты, статуи и охраны. У некоторых методов
// комиссия входит в сумму платежа. Сохраняем верхний предел 20% и не даём скидку.
function chargedKop(live,rub){
  const details=live?.paymentDetails,amount=kopecks(details?.amount),expected=kopecks(rub);
  if(details?.currency!=='RUB'||!expected||amount===null||amount<expected||amount*5>expected*6)return null;
  return amount;
}

function same(a,b){const x=Buffer.from(String(a||'')),y=Buffer.from(String(b||''));return x.length>0&&x.length===y.length&&crypto.timingSafeEqual(x,y);}
function headers(merchant,secret){return {'X-MerchantId':merchant,'X-Secret':secret,'Content-Type':'application/json'};}
function orderReturnUrl(address,id){
  if(!URL.canParse(address))return address;
  const url=new URL(address);
  if(url.protocol!=='https:'&&url.protocol!=='http:')return address;
  url.searchParams.set('order',id);
  return url.href;
}
async function verifyMerchant(merchant,secret,fetchFn=fetch){
  if(!merchant||!secret)return 'auth';
  try{
    const r=await fetchFn(API+'/balance/all',{headers:headers(merchant,secret),redirect:'error',signal:AbortSignal.timeout(8000)});
    if(r.status===401||r.status===403)return 'auth';
    if(!r.ok)return 'unavailable';
    const data=await r.json(),rows=Array.isArray(data)?data:[data];
    return rows.every(v=>v&&typeof v.currency==='string'&&Number.isFinite(v.amount))?'ok':'unavailable';
  }catch{return 'unavailable';}
}
function readShop(text){
  const out=[];
  const re=/\{id:'([^']+)'[\s\S]*?title:'([^']*)'[\s\S]*?rub:(\d+)/g;
  let m;while((m=re.exec(text)))out.push({id:m[1],title:m[2],rub:+m[3]});
  return out;
}
// Слоты внешности: сервер пропускает в присутствии только эти id, и только в своём слоте.
function readWear(text){
  const slot={hat:'h',scarf:'s',glasses:'g',bag:'b',frame:'f'};
  const out={h:[],s:[],g:[],b:[],f:[]};
  const re=/\{id:'([^']+)',\s*kind:'([^']+)'/g;
  let m;while((m=re.exec(text))){const k=slot[m[2]];if(k&&/^[a-z0-9-]{1,24}$/.test(m[1]))out[k].push(m[1]);}
  return out;
}
function Platega(o){
  o=o||{};
  const now=o.now||Date.now,fs=o.fs,file=o.file,fetchFn=o.fetch||fetch;
  const merchant=String(o.merchantId||''),secret=String(o.secret||'');
  const shop=Array.isArray(o.shop)?o.shop:[];
  let db={orders:[],bal:{},mail:Object.create(null)},storageError=false;
  const creating=new Map();
  function load(){if(!file||!fs)return;try{
    const j=JSON.parse(fs.readFileSync(file,'utf8'));
    if(!j||!Array.isArray(j.orders))throw new Error('orders');
    db={orders:j.orders,bal:j.bal&&typeof j.bal==='object'?j.bal:{},mail:Object.assign(Object.create(null),j.mail)};
  }catch(e){if(e.code!=='ENOENT')storageError=true;}}
  function flush(){if(storageError)throw new Error('payment storage');if(!file||!fs)return;fs.writeFileSync(file+'.tmp',JSON.stringify(db));fs.renameSync(file+'.tmp',file);}
  load();
  function item(id){
    const m=/^top-(\d+)$/.exec(String(id||''));
    if(m){
      const rub=+m[1],q=pricing.quote(rub);
      if(!q)return null;
      const title=rub+' ₽ = '+q.game+' игровых ₽'+(q.bonus?' (бонус '+q.percent+'% включён)':'');
      return {id:'top-'+rub,title,rub,top:true,game:q.game};
    }
    return shop.find(s=>s&&s.id===id&&s.rub>0)||null;
  }
  function order(id){return db.orders.find(x=>x.id===id)||null;}
  function byTx(tx){return db.orders.find(x=>x.tx===tx)||null;}
  async function remote(tx){
    const r=await fetchFn(API+'/transaction/'+encodeURIComponent(tx),{headers:headers(merchant,secret),redirect:'error',signal:AbortSignal.timeout(12000)});
    if(!r.ok)throw new Error('status '+r.status);
    return r.json();
  }
  async function invoice(k,it,id,urls,ip,email){
    if(!merchant||!secret)return {err:'off'};
    if(!mailOk(email))return {err:'email'};
    const body={paymentDetails:{amount:it.rub,currency:'RUB'},description:it.title.slice(0,64),return:urls.ok,failedUrl:urls.fail,payload:id,
      metadata:{userId:crypto.createHash('sha256').update(k).digest('hex').slice(0,16),user_email:email}};
    if(typeof ip==='string'&&isIP(ip))body.metadata.clientIp=ip;
    const r=await fetchFn(API+'/v2/transaction/process',{method:'POST',headers:headers(merchant,secret),redirect:'error',body:JSON.stringify(body),signal:AbortSignal.timeout(12000)});
    const j=await r.json().catch(()=>null),url=j&&(j.redirect||j.url);
    if(!r.ok||typeof url!=='string'||!URL.canParse(url)||new URL(url).protocol!=='https:'||
      typeof j.transactionId!=='string'||!j.transactionId||j.transactionId.length>128){
      try{console.error('platega invoice fail',r.status,JSON.stringify(j).slice(0,300));}catch(e){}
      return {err:'platega',status:r.status,detail:j&&(j.message||j.error||j.detail)||''};
    }
    const time=/^(\d+):([0-5]\d):([0-5]\d)$/.exec(j.expiresIn);
    const ttl=time?(Number(time[1])*3600+Number(time[2])*60+Number(time[3]))*1000:12*60*1000;
    return {url,transactionId:j.transactionId,expiresAt:now()+ttl};
  }
  function authenticated(h){return same(h['x-merchantid']||h['X-MerchantId'],merchant)&&same(h['x-secret']||h['X-Secret'],secret);}
  function balance(k){return db.bal&&db.bal[k]>0?db.bal[k]:0;}
  function owned(k){const ids=[];for(const x of db.orders)if(x.k===k&&x.status==='paid'&&x.kind!=='top'&&!/^top-/.test(x.item)&&!ids.includes(x.item))ids.push(x.item);return ids;}
  function taken(k){const ids=new Set();for(const x of db.orders)if(x.k===k&&x.status==='chargeback'&&x.kind!=='top')ids.add(x.item);return ids;}
  function apply(k,state){
    if(!state||typeof state!=='object')return state;
    const have=owned(k),drop=taken(k);if(!have.length&&!drop.size)return state;
    const prog=state.prog&&typeof state.prog==='object'?Object.assign({},state.prog):{};
    let inv=Array.isArray(prog.inv)?prog.inv.filter(id=>!drop.has(id)):[];
    let changed=inv.length!==(Array.isArray(state.prog&&state.prog.inv)?state.prog.inv.length:0);
    for(const id of have)if(!drop.has(id)&&!inv.includes(id)){inv.push(id);changed=true;}
    const wear=prog.wear&&typeof prog.wear==='object'?Object.assign({},prog.wear):null;
    if(wear)for(const slot of Object.keys(wear))if(drop.has(wear[slot])){delete wear[slot];changed=true;}
    if(!changed)return state;
    return Object.assign({},state,{prog:Object.assign({},prog,{inv,wear:wear||prog.wear})});
  }
  function mailOk(v){return typeof v==='string'&&v.length<=80&&
    /^[a-z0-9_%+-]+(?:\.[a-z0-9_%+-]+)*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(v);}
  const telegramMail=v=>/^\d+@telegram\.org$/i.test(v);
  function savedEmail(k,created){
    const saved=db.mail[k],legacy=typeof saved==='string',email=legacy?saved:saved?.email;
    if(!mailOk(email)||telegramMail(email))return '';
    if(!legacy)return saved.created===created?email:'';
    // У старых записей был только логин. После удаления это же имя мог занять новый игрок.
    if(!Number.isSafeInteger(created)||created<=0||
      !db.orders.some(r=>r.k===k&&r.kind==='top'&&!r.emailTag&&r.at>=(created+1)*1000))return '';
    return email;
  }
  function forgetEmail(k){
    const previous=db.mail[k],orders=db.orders;
    const redact=r=>r.k===k&&(r.email||r.emailTag);
    if(storageError)throw new Error('payment storage');
    if(previous!==undefined||orders.some(redact)){
      delete db.mail[k];
      db.orders=orders.map(r=>{
        if(!redact(r))return r;
        const {email,emailTag,...order}=r;return order;
      });
      try{flush();}catch(e){if(previous!==undefined)db.mail[k]=previous;db.orders=orders;throw e;}
    }
    for(const [key,req] of creating)if(req.k===k)creating.delete(key);
  }
  async function create(k,itemId,urls,ip,email,created=0,expectedGame){
    if(storageError||!merchant||!secret)return {err:'off'};
    const it=item(itemId);if(!it||!it.top)return {err:'no_top'};
    // Сумма от клиента служит лишь проверкой, что в открытой вкладке ещё актуальные цены.
    if(expectedGame!==undefined&&expectedGame!==it.game)return {err:'quote'};
    if(email!=null&&typeof email!=='string')return {err:'email'};
    const explicit=(email||'').trim().toLowerCase(),saved=savedEmail(k,created),who=explicit||saved;
    if(!mailOk(who))return {err:'email'};
    const emailTag=crypto.createHash('sha256').update(JSON.stringify([k,created,who])).digest('hex');
    const fresh=(who===saved||telegramMail(who))&&db.orders.find(x=>
      x.k===k&&x.item===it.id&&x.emailTag===emailTag&&x.status==='pending'&&x.url&&
      x.game===it.game&&JSON.stringify(x.tariff)===JSON.stringify(tariff)&&now()<(x.expiresAt??x.at+12*60*1000));
    if(fresh)return {ok:1,url:fresh.url,id:fresh.id,bal:balance(k),game:fresh.game};
    const key=JSON.stringify([k,it.id,emailTag]);
    if(creating.has(key))return creating.get(key).promise;
    const request={k};
    async function issue(){
      const id=crypto.randomUUID();
      const returnUrls={ok:orderReturnUrl(urls.ok,id),fail:orderReturnUrl(urls.fail,id)};
      const j=await invoice(k,it,id,returnUrls,ip,who);if(j.err)return j;
      if(creating.get(key)!==request)return {err:'auth'};
      db.orders.push({id,k,item:it.id,rub:it.rub,game:it.game,tariff,tx:j.transactionId,url:j.url,status:'pending',kind:'top',at:now(),expiresAt:j.expiresAt,emailTag});
      const previous=db.mail[k];
      const migrating=typeof previous==='string'&&previous===saved;
      if(!telegramMail(who)&&(explicit||migrating))db.mail[k]={email:who,created};
      try{flush();}catch(e){db.orders.pop();if(previous===undefined)delete db.mail[k];else db.mail[k]=previous;throw e;}
      return {ok:1,url:j.url,id,bal:balance(k),game:it.game};
    }
    creating.set(key,request);request.promise=issue();
    try{return await request.promise;}finally{if(creating.get(key)===request)creating.delete(key);}
  }
  function spend(k,itemId){
    const it=item(itemId);if(!it||it.top)return {err:'no_item'};
    if(owned(k).includes(it.id))return {err:'owned',bal:balance(k)};
    if(balance(k)<it.rub)return {err:'funds',bal:balance(k),need:it.rub};
    db.bal[k]=balance(k)-it.rub;
    db.orders.push({id:crypto.randomUUID(),k,item:it.id,rub:it.rub,status:'paid',kind:'spend',at:now()});
    flush();
    return {ok:1,bal:balance(k),item:it.id};
  }
  // Запись заказа и недоставленные операции кошелька сохраняются одним rename.
  function saveRow(row,next){
    const i=db.orders.indexOf(row);db.orders[i]=next;
    try{flush();}catch(e){db.orders[i]=row;throw e;}
  }
  // Без снимка тарифа это ранее выставленный счёт по базовому курсу.
  function total(row){return row.game??Math.round(row.rub*LEGACY_RATE);}
  function move(row,game,kopecks,id,back=false){
    return {orderId:row.id,id,rub:kopecks/100,game,...(back?{back:1}:{})};
  }
  function reconcile(id,live,event){
    // Пока GET был в сети, колбэк или второй браузер могли уже поменять заказ.
    const row=order(id);
    if(!row||!live||live.id!==row.tx||live.payload&&live.payload!==id)return;
    if(row.status==='chargeback')return;
    const state=live.status;
    if(state==='CANCELED'){
      if(row.status==='pending')saveRow(row,{...row,status:'canceled'});
      return;
    }
    if(!['CONFIRMED','PARTIALLY_REFUNDED','CHARGEBACKED'].includes(state))return;
    const charged=chargedKop(live,row.rub);
    if(charged===null)return;
    const wasPaid=row.status==='paid'||row.status==='partial';
    if(row.kind!=='top'){
      // Старые счета до введения пополнения городской карты.
      if(state==='CONFIRMED'&&!wasPaid){
        const old=balance(row.k);db.bal[row.k]=old+row.rub;
        try{saveRow(row,{...row,status:'paid',paidAt:now()});}catch(e){db.bal[row.k]=old;throw e;}
      }
      return;
    }
    const game=total(row),paidKop=Math.round(row.rub*100),prev=row.refundedGame||0;
    // У старых счетов один игровой рубль равен одной копейке.
    const prevKop=row.refundedKop??prev;
    let refundedKop=prevKop;
    if(state==='PARTIALLY_REFUNDED'){
      // Колбэк присылает накопительный итог. Дубли и старые события не двигают баланс.
      if(event?.id!==row.tx||event.status!==state||event.refundStatus!=='Succeeded'||event.currency!=='RUB')return;
      const original=kopecks(event.amount),returned=kopecks(event.refundedAmount);
      if(original!==paidKop&&original!==charged&&original!==row.chargedKop)return;
      if(returned===null||returned<=prevKop||returned>=original)return;
      if(event.refundableAmount!=null&&kopecks(event.refundableAmount)!==original-returned)return;
      // Комиссия сама не даёт игровых денег. Снимаем возврат в валюте счёта в пределах номинала.
      refundedKop=Math.min(returned,paidKop);
    }else if(state==='CHARGEBACKED'){
      if(event?.status===state&&event.refundStatus==='Declined')return;
      refundedKop=paidKop;
    }else if(wasPaid)return;
    const left=paidKop-refundedKop;
    const remaining=!refundedKop?game:!left?0:row.tariff?pricing.calculate(left,row.tariff).game:left;
    const refunded=game-remaining;
    const moves=[...(row.moves||[])];
    if(!wasPaid&&remaining>0)moves.push(move(row,game,paidKop,row.id));
    if(refunded>prev&&(wasPaid||remaining>0)){
      const op=left?row.id+'p'+refundedKop:row.id;
      moves.push(move(row,refunded-prev,refundedKop-prevKop,op,true));
    }
    const status=!left?'chargeback':refundedKop?'partial':'paid';
    saveRow(row,{...row,status,paidAt:row.paidAt||now(),chargedKop:row.chargedKop??charged,game,refundedGame:refunded,refundedKop,moves});
  }
  function ack(k,m){
    const row=order(m.orderId);
    if(!row||row.k!==k||!row.moves?.length)return;
    const moves=row.moves.filter(x=>x.id!==m.id||!!x.back!==!!m.back);
    if(moves.length!==row.moves.length)saveRow(row,{...row,moves});
  }
  function status(k,id){
    const row=order(id);
    if(!row||row.k!==k||row.kind!=='top')return null;
    return {id,status:row.moves?.length?'pending':row.status,rub:row.rub,game:row.status==='chargeback'?0:total(row)-(row.refundedGame||0)};
  }
  async function callback(hdrs,body){
    if(!authenticated(hdrs||{}))return {err:'auth',code:401};
    if(storageError)return {err:'retry',code:503};
    const row=typeof body?.id==='string'&&byTx(body.id);
    if(!row)return {err:'unknown',code:200};
    if(body.payload&&body.payload!==row.id)return {err:'payload',code:200};
    let live;try{
      live=await remote(row.tx);
      if(!live||live.id!==row.tx||live.status==='PENDING'&&body.status&&body.status!=='PENDING')return {err:'retry',code:503};
      reconcile(row.id,live,body);
    }catch{return {err:'retry',code:503};}
    return {ok:1,code:200,k:row.k,id:row.id,status:live?.status,moves:order(row.id).moves||[]};
  }
  async function pull(k,id){
    const due=id?[order(id)]:db.orders.filter(x=>x.k===k&&x.kind==='top'&&x.status==='pending').slice(-5);
    for(const row of due){
      if(!merchant||!secret||!row||row.k!==k||row.kind!=='top'||!row.tx||row.status==='chargeback')continue;
      let live;try{live=await remote(row.tx);}catch{continue;}
      reconcile(row.id,live);
    }
    return db.orders.filter(x=>x.k===k&&(!id||x.id===id)).flatMap(x=>x.moves||[]);
  }
  return {invoice,remote,authenticated,on:()=>!!(merchant&&secret&&!storageError),item,owned,apply,create,spend,callback,pull,ack,status,balance,hasEmail:(k,created=0)=>!!savedEmail(k,created),forgetEmail,tops:()=>pricing.presets,min:()=>MIN,max:()=>MAX,orders:()=>db.orders};
}
function opId(prefix,id){const s=(String(prefix||'')+String(id||'').replace(/[^A-Za-z0-9]/g,'')).slice(0,48);return s.length>=6?s:null;}
module.exports={Platega,readShop,readWear,RATE,MIN,MAX,opId,verifyMerchant,chargedKop,orderReturnUrl};
